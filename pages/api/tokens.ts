// pages/api/tokens.ts
// Field names verified from real Meteora DLMM API response:
// Response shape: { total, pages, current_page, page_size, data: Pool[] }
// Pool shape:
//   address: string
//   name: string  (e.g. "SOL-USDC")
//   token_x: { address, name, symbol, decimals, price, market_cap, ... }
//   token_y: { address, name, symbol, decimals, price, market_cap, ... }
//   tvl: number
//   fees:          { "30m", "1h", "2h", "4h", "12h", "24h" }
//   fee_tvl_ratio: { "30m", "1h", "2h", "4h", "12h", "24h" }  (already %, e.g. 0.51 = 0.51%)
//   volume:        { "30m", "1h", "2h", "4h", "12h", "24h" }
//   is_blacklisted: bool
//   created_at: number (ms timestamp, 0 = unknown)

import type { NextApiRequest, NextApiResponse } from 'next';

const DLMM_BASE = 'https://dlmm.datapi.meteora.ag';
const DAMM_BASE = 'https://damm-v2.datapi.meteora.ag';
const DSC_BASE  = 'https://api.dexscreener.com';

// Mints we never want to appear as the "token" (quote / stable / blue chip)
const QUOTE_MINTS = new Set([
  'So11111111111111111111111111111111111111112',    // WSOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So',  // mSOL
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // JitoSOL
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1',  // bSOL
  '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', // Portal ETH
  'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',  // cbBTC
]);

// ── HTTP helper ───────────────────────────────────────────────────────────────
async function get(url: string, timeoutMs = 15000): Promise<any> {
  try {
    const r = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    const txt = await r.text();
    if (!txt || txt.trim()[0] === '<') return null;
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

// ── Normalised pool ───────────────────────────────────────────────────────────
interface MPool {
  poolAddress: string;
  tokenMint:   string;   // the non-quote side
  tokenSymbol: string;
  tokenName:   string;
  tokenPrice:  number;
  tokenMcap:   number;
  tvl:         number;
  fee24h:      number;   // fees["24h"]  absolute USD
  ftv24h:      number;   // fee_tvl_ratio["24h"]  (e.g. 0.51 means 0.51%)
  vol30m:      number;
  vol1h:       number;
  vol6h:       number;
  vol24h:      number;
  createdAt:   number;   // ms timestamp (0 = unknown)
  source:      'dlmm' | 'damm';
}

function parsePool(raw: any, source: 'dlmm' | 'damm'): MPool | null {
  if (!raw?.address) return null;
  if (raw.is_blacklisted) return null;

  const addrX: string = raw.token_x?.address ?? '';
  const addrY: string = raw.token_y?.address ?? '';
  if (!addrX || !addrY) return null;

  // Figure out which side is the "interesting" token (non-quote)
  const xIsQuote = QUOTE_MINTS.has(addrX);
  const yIsQuote = QUOTE_MINTS.has(addrY);
  if (xIsQuote && yIsQuote) return null; // both stable/bluechip, skip

  const isXToken = !xIsQuote; // token_x is our target when it's not a quote
  const tokenMint    = isXToken ? addrX : addrY;
  const tokenDetails = isXToken ? raw.token_x : raw.token_y;

  const tvl       = Number(raw.tvl ?? 0);
  const fee24h    = Number(raw.fees?.['24h'] ?? 0);
  const ftv24h    = Number(raw.fee_tvl_ratio?.['24h'] ?? 0);
  const createdAt = Number(raw.created_at ?? 0);
  const nowMs     = Date.now();
  const ageHours  = createdAt > 0 ? (nowMs - createdAt) / 3600000 : 999;

  // Filter: pools older than 2h must have >= $100 fee/24h
  // Pools under 2h old are shown regardless (new pool potential)
  if (ageHours >= 2 && fee24h < 100) return null;

  return {
    poolAddress: raw.address,
    tokenMint,
    tokenSymbol: tokenDetails?.symbol ?? '',
    tokenName:   tokenDetails?.name   ?? '',
    tokenPrice:  Number(tokenDetails?.price ?? 0),
    tokenMcap:   Number(tokenDetails?.market_cap ?? 0),
    tvl,
    fee24h,
    ftv24h,
    vol30m: Number(raw.volume?.['30m'] ?? 0),
    vol1h:  Number(raw.volume?.['1h']  ?? 0),
    vol6h:  Number(raw.volume?.['4h']  ?? 0) + Number(raw.volume?.['2h'] ?? 0), // approximate 6h
    vol24h: Number(raw.volume?.['24h'] ?? 0),
    createdAt,
    source,
  };
}

// ── Fetch all qualifying pools with pagination ────────────────────────────────
async function fetchMeteoraPools(base: string, source: 'dlmm' | 'damm'): Promise<MPool[]> {
  const results: MPool[] = [];
  let page = 1;
  const pageSize = 100;
  // Try different sort params — we don't know exact valid values
  // so just fetch without sorting and filter ourselves
  const url0 = `${base}/pools?page=${page}&page_size=${pageSize}`;
  const d0 = await get(url0);
  if (!d0) return results;

  const totalPages = Number(d0.pages ?? 1);
  const items0: any[] = Array.isArray(d0.data) ? d0.data : Array.isArray(d0) ? d0 : [];
  for (const raw of items0) {
    const pool = parsePool(raw, source);
    if (pool) results.push(pool);
  }

  // Fetch more pages (up to 10 pages = 1000 pools)
  const maxPages = Math.min(totalPages, 10);
  for (let p = 2; p <= maxPages; p++) {
    const url = `${base}/pools?page=${p}&page_size=${pageSize}`;
    const d = await get(url);
    if (!d) break;
    const items: any[] = Array.isArray(d.data) ? d.data : Array.isArray(d) ? d : [];
    if (items.length === 0) break;
    for (const raw of items) {
      const pool = parsePool(raw, source);
      if (pool) results.push(pool);
    }
  }

  return results;
}

// ── Deduplicate: per tokenMint keep the pool with highest TVL ─────────────────
function dedup(pools: MPool[]): MPool[] {
  const best = new Map<string, MPool>();
  for (const p of pools) {
    if (QUOTE_MINTS.has(p.tokenMint)) continue;
    const existing = best.get(p.tokenMint);
    if (!existing || p.tvl > existing.tvl) best.set(p.tokenMint, p);
  }
  return Array.from(best.values());
}

// ── DexScreener enrich: 30 addresses per request ─────────────────────────────
async function enrichDSC(mints: string[]): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  const BATCH = 30;
  const chunks: string[][] = [];
  for (let i = 0; i < mints.length; i += BATCH) chunks.push(mints.slice(i, i + BATCH));

  await Promise.all(chunks.map(async (chunk) => {
    const d = await get(`${DSC_BASE}/latest/dex/tokens/${chunk.join(',')}`);
    if (!d?.pairs) return;
    for (const pair of d.pairs as any[]) {
      if (pair?.chainId !== 'solana') continue;
      const addr: string = pair?.baseToken?.address ?? '';
      if (!addr) continue;
      const liq = Number(pair?.liquidity?.usd ?? 0);
      const existing = out.get(addr);
      if (!existing || liq > Number(existing?.liquidity?.usd ?? 0)) {
        out.set(addr, pair);
      }
    }
  }));

  return out;
}

// ── Main handler ──────────────────────────────────────────────────────────────
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  try {
    const now = Date.now();

    // 1. Fetch Meteora in parallel
    const [dlmmRaw, dammRaw] = await Promise.all([
      fetchMeteoraPools(DLMM_BASE, 'dlmm'),
      fetchMeteoraPools(DAMM_BASE, 'damm'),
    ]);

    // 2. Deduplicate
    const pools = dedup([...dlmmRaw, ...dammRaw]);

    // 3. Enrich from DexScreener
    const mints  = pools.map(p => p.tokenMint);
    const dscMap = mints.length > 0 ? await enrichDSC(mints) : new Map<string, any>();

    // 4. Build final token list
    const tokens = pools.map(pool => {
      const mint = pool.tokenMint;
      const dsc  = dscMap.get(mint);

      // Prefer DexScreener metadata, fall back to Meteora
      const symbol = (dsc?.baseToken?.symbol ?? pool.tokenSymbol ?? '').trim();
      const name   = (dsc?.baseToken?.name   ?? pool.tokenName   ?? '').trim();

      // Volume: Meteora has per-timeframe, DexScreener has m5/h1/h6/h24
      const m5    = Number(dsc?.volume?.m5  ?? 0);
      const h1    = Number(dsc?.volume?.h1  ?? pool.vol1h);
      const h6    = Number(dsc?.volume?.h6  ?? pool.vol6h);
      const h24   = Number(dsc?.volume?.h24 ?? pool.vol24h);
      const vol30m = m5 > 0 ? m5 * 6 : Number(dsc?.volume?.m5 ?? 0) * 6 || pool.vol30m;

      const liq = pool.tvl;
      const mc  = Number(dsc?.marketCap ?? dsc?.fdv ?? pool.tokenMcap ?? 0);
      const vl  = (v: number) => liq > 0 && v > 0 ? (v / liq) * 100 : 0;

      // Age: from DexScreener pairCreatedAt, or Meteora created_at
      const createdMs = pool.createdAt > 0 ? pool.createdAt
        : dsc?.pairCreatedAt ? Number(dsc.pairCreatedAt) : 0;
      const ageMinutes = createdMs > 0 ? Math.max(0, Math.floor((now - createdMs) / 60000)) : 0;

      return {
        pairAddress:  pool.poolAddress,
        tokenAddress: mint,
        name:         name   || symbol || mint.slice(0, 8),
        symbol:       symbol || name   || mint.slice(0, 6),
        imageUrl:     String(dsc?.info?.imageUrl ?? ''),
        dexId:        pool.source,
        tvlSource:    pool.source,           // 'dlmm' | 'damm'
        priceUsd:     parseFloat(dsc?.priceUsd ?? '0') || pool.tokenPrice,
        marketCap:    mc,
        liquidity:    liq,                   // Meteora TVL
        fee24h:       pool.fee24h,
        feeTvlRatio:  pool.ftv24h,           // already a % value e.g. 0.51
        volM5:  m5,
        vol30m,
        vol1h:  h1,
        vol6h:  h6,
        vol24h: h24,
        vl5m:   vl(m5),
        vl30m:  vl(vol30m),
        vl1h:   vl(h1),
        vl6h:   vl(h6),
        vl24h:  vl(h24),
        liqMcap:    mc > 0 ? (liq / mc) * 100 : 0,
        ageMinutes,
        buys24h:  Number(dsc?.txns?.h24?.buys  ?? 0),
        sells24h: Number(dsc?.txns?.h24?.sells ?? 0),
        boosted:  Number(dsc?.boosts?.active   ?? 0) > 0,
        dexUrl:     String(dsc?.url ?? `https://app.meteora.ag/pools/${pool.poolAddress}`),
        gmgnUrl:    `https://gmgn.ai/sol/token/${mint}`,
        meteoraUrl: pool.source === 'dlmm' ? `https://app.meteora.ag/dlmm/${pool.poolAddress}` : `https://app.meteora.ag/dammv2/${pool.poolAddress}`,
      };
    });

    return res.status(200).json({
      tokens,
      total: tokens.length,
      fetchedAt: now,
      _debug: {
        dlmm: dlmmRaw.length,
        damm: dammRaw.length,
        dedup: pools.length,
        dsc: dscMap.size,
      },
    });

  } catch (e: any) {
    return res.status(500).json({
      error: e.message,
      tokens: [],
      total:  0,
      fetchedAt: Date.now(),
    });
  }
}
