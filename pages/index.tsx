// pages/index.tsx
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Head from 'next/head';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Token {
  pairAddress: string; tokenAddress: string;
  name: string; symbol: string; imageUrl: string;
  dexId: string; tvlSource: string;
  priceUsd: number; marketCap: number; liquidity: number;
  fee24h: number; feeTvlRatio: number;
  volM5: number; vol30m: number; vol1h: number; vol6h: number; vol24h: number;
  vl5m: number; vl30m: number; vl1h: number; vl6h: number; vl24h: number;
  liqMcap: number; ageMinutes: number; boosted: boolean;
  buys24h: number; sells24h: number;
  dexUrl: string; gmgnUrl: string; meteoraUrl: string;
}

// ── Formatters ────────────────────────────────────────────────────────────────
const f$ = (n: number) => {
  if (!n || !isFinite(n)) return '—';
  if (n >= 1e9) return `$${(n/1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n/1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n/1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
};
const fP = (n: number, d = 1) => {
  if (!n || !isFinite(n)) return '—';
  if (n >= 10000) return '>9999%';
  if (n >= 1000) return `${Math.round(n)}%`;
  if (n >= 100)  return `${n.toFixed(0)}%`;
  return `${n.toFixed(d)}%`;
};
const fAge = (m: number) => {
  if (m < 1)    return '<1m';
  if (m < 60)   return `${m}m`;
  if (m < 1440) { const h=Math.floor(m/60), r=m%60; return r ? `${h}h${r}m` : `${h}h`; }
  const d=Math.floor(m/1440), h=Math.floor((m%1440)/60);
  return h ? `${d}d${h}h` : `${d}d`;
};
const fNum = (n: number) => {
  if (!n || !isFinite(n)) return '0';
  if (n >= 1e6) return `${(n/1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n/1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
};

// ── Color helpers ─────────────────────────────────────────────────────────────
const vlCls = (r: number) => {
  if (r <= 0) return 'vl0'; if (r >= 500) return 'vl6';
  if (r >= 200) return 'vl5'; if (r >= 100) return 'vl4';
  if (r >= 30) return 'vl3'; if (r >= 5) return 'vl2';
  return 'vl1';
};
const lmCls = (r: number) => {
  if (!r || r <= 0) return 'c-dim';
  if (r < 2)  return 'lm-a'; if (r < 5)  return 'lm-b';
  if (r < 15) return 'lm-c'; if (r < 30) return 'lm-d';
  if (r < 50) return 'lm-e'; return 'lm-f';
};
const ageCls = (m: number) => {
  if (m < 60)    return 'age-new';
  if (m < 1440)  return 'age-day';
  if (m < 10080) return 'age-week';
  return 'age-old';
};

// ── Search: convert raw DexScreener pair to Token ────────────────────────────
function pairToToken(p: any): Token | null {
  if (!p?.pairAddress || p?.chainId !== 'solana') return null;
  const liq = Number(p.liquidity?.usd ?? 0);
  const mc  = Number(p.marketCap ?? p.fdv ?? 0);
  const m5  = Number(p.volume?.m5  ?? 0);
  const h1  = Number(p.volume?.h1  ?? 0);
  const h6  = Number(p.volume?.h6  ?? 0);
  const h24 = Number(p.volume?.h24 ?? 0);
  const vol30m = m5 * 6;
  const vl = (v: number) => liq > 0 && v > 0 ? (v / liq) * 100 : 0;
  const age = p.pairCreatedAt
    ? Math.max(0, Math.floor((Date.now() - Number(p.pairCreatedAt)) / 60000))
    : 0;
  return {
    pairAddress:  p.pairAddress,
    tokenAddress: p.baseToken?.address ?? '',
    name:         p.baseToken?.name    ?? '?',
    symbol:       p.baseToken?.symbol  ?? '?',
    imageUrl:     p.info?.imageUrl     ?? '',
    dexId: 'dsc', tvlSource: 'dsc',
    priceUsd: parseFloat(p.priceUsd ?? '0') || 0,
    marketCap: mc, liquidity: liq,
    fee24h: 0, feeTvlRatio: 0,
    volM5: m5, vol30m, vol1h: h1, vol6h: h6, vol24h: h24,
    vl5m: vl(m5), vl30m: vl(vol30m), vl1h: vl(h1), vl6h: vl(h6), vl24h: vl(h24),
    liqMcap:    mc > 0 ? (liq / mc) * 100 : 0,
    ageMinutes: age,
    buys24h:  Number(p.txns?.h24?.buys  ?? 0),
    sells24h: Number(p.txns?.h24?.sells ?? 0),
    boosted:  Number(p.boosts?.active   ?? 0) > 0,
    dexUrl:     p.url ?? `https://dexscreener.com/solana/${p.pairAddress}`,
    gmgnUrl:    `https://gmgn.ai/sol/token/${p.baseToken?.address}`,
    meteoraUrl: `https://app.meteora.ag/pools?search=${p.baseToken?.address}`,
  };
}

// ── Row ───────────────────────────────────────────────────────────────────────
const Row = React.memo(({ t, rank }: { t: Token; rank: number }) => {
  const [imgErr, setImgErr] = useState(false);

  const copy = (ev: React.MouseEvent) => {
    ev.stopPropagation();
    navigator.clipboard.writeText(t.tokenAddress).catch(() => {});
  };
  const vl = (v: number) => (
    <span className={`mono ${vlCls(v)}`} style={v >= 100 ? { fontWeight: 600 } : {}}>
      {fP(v)}
    </span>
  );

  const totalTx  = t.buys24h + t.sells24h;
  const buyPct   = totalTx > 0 ? (t.buys24h  / totalTx) * 100 : 0;
  const sellPct  = totalTx > 0 ? (t.sells24h / totalTx) * 100 : 0;
  const barColor = buyPct >= 55 ? '#38d870' : buyPct >= 45 ? '#e09030' : '#e03858';

  const srcColor = t.tvlSource === 'dlmm' ? '#2a9d8f' : t.tvlSource === 'damm' ? '#9173e1' : '#28405c';

  return (
    <tr onClick={() => window.open(t.dexUrl, '_blank')}>
      <td>{rank}</td>

      {/* TOKEN */}
      <td>
        <div className="tc">
          <div className="ti">
            {t.imageUrl && !imgErr
              ? <img src={t.imageUrl} alt="" onError={() => setImgErr(true)} />
              : t.symbol.slice(0, 2)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span className="tsym">{t.symbol}</span>
              {t.ageMinutes < 60 && <span className="badge bnew">new</span>}
              {t.vl5m >= 200      && <span className="badge bhot">hot</span>}
              {t.boosted          && <span className="badge bboost">⚡</span>}
            </div>
            <div className="tname">{t.name}</div>
          </div>
          <div style={{ display: 'flex', gap: 3, marginLeft: 4 }}>
            <a href={t.gmgnUrl}    target="_blank" rel="noopener noreferrer" className="lnk lg" onClick={e => e.stopPropagation()}>G</a>
            <a href={t.meteoraUrl} target="_blank" rel="noopener noreferrer" className="lnk lm" onClick={e => e.stopPropagation()}>M</a>
            <a href={t.dexUrl}     target="_blank" rel="noopener noreferrer" className="lnk ld" onClick={e => e.stopPropagation()}>D</a>
            <button className="lnk lc" onClick={copy} style={{ border: 'none' }}>⎘</button>
          </div>
        </div>
      </td>

      {/* TVL */}
      <td>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span className="mono c-mc">{t.liquidity > 0 ? f$(t.liquidity) : '—'}</span>
          <span style={{ fontSize: 9, color: srcColor, fontWeight: 700, letterSpacing: '.04em' }}>
            {t.tvlSource.toUpperCase()}
          </span>
        </div>
      </td>

      {/* AGE */}
      <td><span className={`mono ${ageCls(t.ageMinutes)}`}>{fAge(t.ageMinutes)}</span></td>

      {/* MCAP */}
      <td><span className="mono c-mc">{t.marketCap > 0 ? f$(t.marketCap) : '—'}</span></td>

      {/* LIQ/MC */}
      <td><span className={`mono ${lmCls(t.liqMcap)}`}>{fP(t.liqMcap)}</span></td>

      {/* FEE 24H */}
      <td><span className="mono c-fee">{t.fee24h > 0 ? f$(t.fee24h) : '—'}</span></td>

      {/* FEE/TVL */}
      <td className="s"><span className="mono c-fee">{t.feeTvlRatio > 0 ? fP(t.feeTvlRatio, 2) : '—'}</span></td>

      {/* V/L */}
      <td className="s">{vl(t.vl5m)}</td>
      <td>{vl(t.vl30m)}</td>
      <td>{vl(t.vl6h)}</td>

      {/* VOLUME */}
      <td className="s"><span className="mono c-vol">{t.volM5  > 0 ? f$(t.volM5)  : '—'}</span></td>
      <td>             <span className="mono c-vol">{t.vol30m > 0 ? f$(t.vol30m) : '—'}</span></td>
      <td>             <span className="mono c-vol">{t.vol6h  > 0 ? f$(t.vol6h)  : '—'}</span></td>

      {/* B/S 24H */}
      <td style={{ paddingRight: 14 }}>
        {totalTx > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', height: 3, borderRadius: 2, overflow: 'hidden', background: '#1a2a3e', marginBottom: 1 }}>
              <div style={{ width: `${buyPct}%`, background: barColor, transition: 'width .3s' }} />
              <div style={{ flex: 1, background: '#e03858', opacity: .7 }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'JetBrains Mono,monospace' }}>
              <span style={{ color: '#2a4468', fontSize: 9, width: 8 }}>B</span>
              <span style={{ color: '#38d870', minWidth: 34, textAlign: 'right' }}>{fNum(t.buys24h)}</span>
              <span style={{ color: '#38d870', opacity: .6, fontSize: 10, minWidth: 28, textAlign: 'right' }}>{buyPct.toFixed(0)}%</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'JetBrains Mono,monospace' }}>
              <span style={{ color: '#2a4468', fontSize: 9, width: 8 }}>S</span>
              <span style={{ color: '#e03858', minWidth: 34, textAlign: 'right' }}>{fNum(t.sells24h)}</span>
              <span style={{ color: '#e03858', opacity: .6, fontSize: 10, minWidth: 28, textAlign: 'right' }}>{sellPct.toFixed(0)}%</span>
            </div>
          </div>
        ) : <span className="c-dim">—</span>}
      </td>
    </tr>
  );
});
Row.displayName = 'Row';

// ── Column widths: # TOKEN TVL MCAP Liq/MC Fee24h Fee/TVL | VL×4 | Vol×3 | Age B/S ──
// # TOKEN TVL AGE MCAP MC/TVL FEE24H FEE/TVL | VL5M VL30M VL6H | VOL5M VOL30M VOL6H | BS
const COLS = [32, 210, 82, 64, 90, 80, 80, 74,  74,74,74,  72,72,72,  120];

const TABS  = [{ k:'all',l:'All'},{ k:'new',l:'New Pairs'},{ k:'micro',l:'Micro Cap'},{ k:'hot',l:'Hot V/L'}];
const AGES  = [{ v:1,l:'1h'},{ v:6,l:'6h'},{ v:24,l:'24h'},{ v:168,l:'7d'},{ v:99999,l:'All'}];
const DEXS  = [{ v:'all',l:'All'},{ v:'dlmm',l:'DLMM'},{ v:'damm',l:'DAMM v2'}];
const SORTS = [
  { v:'vl5m',l:'V/L 5M'}, { v:'vl30m',l:'V/L 30M'}, { v:'vl6h',l:'V/L 6H'}, { v:'vl24h',l:'V/L 24H'},
  { v:'volM5',l:'Vol 5M'}, { v:'vol30m',l:'Vol 30M'}, { v:'vol6h',l:'Vol 6H'},
  { v:'marketCap',l:'MCap'}, { v:'liqMcap',l:'Liq/MC'}, { v:'ageMinutes',l:'Age'},
  { v:'fee24h',l:'Fee 24h'}, { v:'feeTvlRatio',l:'Fee/TVL'}, { v:'buyRatio',l:'Buy %'},
];

// ── Range filter widget ───────────────────────────────────────────────────────
const RF = ({ label, vMin, vMax, setMin, setMax, ph }: {
  label: string; vMin: string; vMax: string;
  setMin: (s: string) => void; setMax: (s: string) => void;
  ph?: [string, string];
}) => (
  <div className="rf">
    <span className="rf-lbl">{label}</span>
    <input className="rf-inp" type="number" placeholder={ph?.[0] ?? 'min'} value={vMin} onChange={e => setMin(e.target.value)} />
    <span className="rf-sep">–</span>
    <input className="rf-inp" type="number" placeholder={ph?.[1] ?? 'max'} value={vMax} onChange={e => setMax(e.target.value)} />
  </div>
);

const Colgroup = () => <colgroup>{COLS.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>;

// ── Main component ────────────────────────────────────────────────────────────
export default function Home() {
  const [tokens,       setTokens]       = useState<Token[]>([]);
  const [searchTokens, setSearchTokens] = useState<Token[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [busy,         setBusy]         = useState(false);
  const [searching,    setSearching]    = useState(false);
  const [error,        setError]        = useState<string | null>(null);
  const [updated,      setUpdated]      = useState(0);
  const [cd,           setCd]           = useState(30);
  const [auto,         setAuto]         = useState(true);

  // Tabs / quick filters
  const [tab,    setTab]     = useState('all');
  const [maxAge, setMaxAge]  = useState(99999);
  const [dex,    setDex]     = useState('all');
  const [sortBy, setSortBy]  = useState('feeTvlRatio');
  const [sortDir,setSortDir] = useState<'asc' | 'desc'>('desc');
  const [liqMin, setLiqMin]  = useState('');
  const [search, setSearch]  = useState('');

  // Range filters
  const [mcMin,   setMcMin]   = useState('');
  const [mcMax,   setMcMax]   = useState('');
  const [lmMin,   setLmMin]   = useState('');
  const [lmMax,   setLmMax]   = useState('');
  const [ageMin,  setAgeMin]  = useState('');
  const [ageMax,  setAgeMax]  = useState('');
  const [vl5Min,  setVl5Min]  = useState('');
  const [vl5Max,  setVl5Max]  = useState('');
  const [vl30Min, setVl30Min] = useState('');
  const [vl30Max, setVl30Max] = useState('');
  const [vl6Min,  setVl6Min]  = useState('');
  const [vl6Max,  setVl6Max]  = useState('');
  const [vl24Min, setVl24Min] = useState('');
  const [vl24Max, setVl24Max] = useState('');
  const [feeMin,  setFeeMin]  = useState('');
  const [feeMax,  setFeeMax]  = useState('');
  const [ftvMin,  setFtvMin]  = useState('');
  const [ftvMax,  setFtvMax]  = useState('');

  const t1 = useRef<any>(null), t2 = useRef<any>(null), stRef = useRef<any>(null);
  const bodyRef = useRef<HTMLDivElement>(null), headerRef = useRef<HTMLDivElement>(null);

  // ── Fetch main data ─────────────────────────────────────────────────────────
  const fetchData = useCallback(async (silent = false) => {
    silent ? setBusy(true) : setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/tokens');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      setTokens(d.tokens ?? []);
      setUpdated(Date.now());
      setCd(30);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    clearInterval(t1.current); clearInterval(t2.current);
    if (auto) {
      t1.current = setInterval(() => fetchData(true), 30000);
      t2.current = setInterval(() => setCd(c => Math.max(0, c - 1)), 1000);
    }
    return () => { clearInterval(t1.current); clearInterval(t2.current); };
  }, [auto, fetchData]);

  // ── Search via DexScreener ──────────────────────────────────────────────────
  useEffect(() => {
    clearTimeout(stRef.current);
    const sq = search.trim();
    if (!sq) { setSearchTokens([]); return; }
    stRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(sq)}`);
        if (!r.ok) throw new Error();
        const d = await r.json();
        const toks = (d?.pairs ?? []).map(pairToToken).filter(Boolean) as Token[];
        setSearchTokens(toks);
      } catch { setSearchTokens([]); }
      finally { setSearching(false); }
    }, 400);
    return () => clearTimeout(stRef.current);
  }, [search]);

  // ── Filter & sort ───────────────────────────────────────────────────────────
  const inR = (v: number, mn: string, mx: string) => {
    if (mn !== '' && !isNaN(+mn) && v < +mn) return false;
    if (mx !== '' && !isNaN(+mx) && v > +mx) return false;
    return true;
  };

  const isSearchMode = search.trim().length > 0;

  const filtered = useMemo(() => {
    const src = isSearchMode ? searchTokens : tokens;
    return src.filter(t => {
      if (isSearchMode) return true;
      if (tab === 'new'   && t.ageMinutes > 1440)   return false;
      if (tab === 'micro' && t.marketCap  > 500_000) return false;
      if (tab === 'hot'   && t.vl5m       < 200)     return false;
      if (maxAge < 99999  && t.ageMinutes > maxAge * 60) return false;
      if (dex !== 'all'   && t.tvlSource !== dex)    return false;
      if (liqMin !== ''   && t.liquidity  < +liqMin) return false;
      if (!inR(t.marketCap, mcMin,  mcMax))  return false;
      if (!inR(t.liqMcap,   lmMin,  lmMax))  return false;
      if (ageMin !== '' && !isNaN(+ageMin) && t.ageMinutes < +ageMin * 60) return false;
      if (ageMax !== '' && !isNaN(+ageMax) && t.ageMinutes > +ageMax * 60) return false;
      if (!inR(t.vl5m,  vl5Min,  vl5Max))  return false;
      if (!inR(t.vl30m, vl30Min, vl30Max)) return false;
      if (!inR(t.vl6h,  vl6Min,  vl6Max))  return false;
      if (!inR(t.vl24h, vl24Min, vl24Max)) return false;
      if (!inR(t.fee24h,      feeMin, feeMax)) return false;
      if (!inR(t.feeTvlRatio, ftvMin, ftvMax)) return false;
      return true;
    }).sort((a, b) => {
      let av: number, bv: number;
      if (sortBy === 'buyRatio') {
        const ta = a.buys24h + a.sells24h, tb = b.buys24h + b.sells24h;
        av = ta > 0 ? (a.buys24h / ta) * 100 : 0;
        bv = tb > 0 ? (b.buys24h / tb) * 100 : 0;
      } else {
        av = (a as any)[sortBy] ?? 0;
        bv = (b as any)[sortBy] ?? 0;
      }
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [tokens, searchTokens, isSearchMode, tab, maxAge, dex, liqMin,
    mcMin, mcMax, lmMin, lmMax, ageMin, ageMax,
    vl5Min, vl5Max, vl30Min, vl30Max, vl6Min, vl6Max, vl24Min, vl24Max,
    feeMin, feeMax, ftvMin, ftvMax,
    sortBy, sortDir]);

  const onSort = (f: string) => {
    if (sortBy === f) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortBy(f); setSortDir('desc'); }
  };
  const switchTab = (k: string) => {
    setTab(k);
    if (k === 'new') setMaxAge(24);
    else if (k === 'hot') { setMaxAge(99999); setSortBy('vl5m'); setSortDir('desc'); }
    else setMaxAge(99999);
  };
  const onBodyScroll = () => {
    if (headerRef.current && bodyRef.current)
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
  };

  const hasFilter = mcMin || mcMax || lmMin || lmMax || ageMin || ageMax ||
    vl5Min || vl5Max || vl30Min || vl30Max || vl6Min || vl6Max || vl24Min || vl24Max ||
    feeMin || feeMax || ftvMin || ftvMax;
  const clearFilters = () => {
    setMcMin(''); setMcMax(''); setLmMin(''); setLmMax('');
    setAgeMin(''); setAgeMax('');
    setVl5Min(''); setVl5Max(''); setVl30Min(''); setVl30Max('');
    setVl6Min(''); setVl6Max(''); setVl24Min(''); setVl24Max('');
    setFeeMin(''); setFeeMax(''); setFtvMin(''); setFtvMax('');
  };

  const timeStr = updated
    ? new Date(updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';

  const Th = ({ l, f, sec, sub }: { l: string; f: string; sec?: boolean; sub?: string }) => (
    <th className={`${sortBy === f ? (sortDir === 'desc' ? 'dsc' : 'asc') : ''}${sec ? ' s' : ''}`}
      onClick={() => onSort(f)}>
      {sub && <span className="sec-lbl">{sub}</span>}{l}
    </th>
  );

  const MIN_W = 1280;

  return (
    <>
      <Head>
        <title>SOL LP Screener</title>
        <meta name="viewport" content="width=device-width,initial-scale=1" />
      </Head>

      {/* ── BAR 1 top:0 h:46 ── */}
      <div id="bar1">
        <span style={{ fontSize: 17, flexShrink: 0 }}>💧</span>
        <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: '-.02em', color: '#ccdaec', flexShrink: 0 }}>
          SOL LP SCREENER
        </span>
        <span style={{ fontSize: 11, color: '#1e3050', flexShrink: 0 }}>Meteora · Solana</span>

        <div className="srch">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#28405c" strokeWidth="2.5">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input type="text" placeholder="Contract address or symbol…" value={search}
            onChange={e => setSearch(e.target.value)} spellCheck={false} autoComplete="off" />
          {searching && <svg className="spin" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#3abcd4" strokeWidth="3"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></svg>}
          {search && !searching && <button className="srch-x" onClick={() => setSearch('')}>✕</button>}
        </div>

        <div style={{ flex: 1 }} />
        {timeStr && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#28405c', flexShrink: 0 }}>
            <div className="dot" />{busy ? 'updating…' : `updated ${timeStr}`}
          </div>
        )}
        <button className={`btn ${auto ? 'on' : ''}`} onClick={() => setAuto(a => !a)}>
          {auto ? `⟳ ${cd}s` : '⏸'}
        </button>
        <button className="btn" onClick={() => fetchData()} disabled={loading || busy}>
          {loading
            ? <svg className="spin" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></svg>
            : '↻'} Refresh
        </button>
      </div>

      {/* ── BAR 2 top:46 h:40 ── */}
      <div id="bar2">
        {TABS.map(t => (
          <button key={t.k} className={`tab ${tab === t.k ? 'on' : ''}`} onClick={() => switchTab(t.k)}>{t.l}</button>
        ))}
        <div className="vd" />
        {AGES.map(c => (
          <button key={c.v} className={`chip ${maxAge === c.v ? 'on' : ''}`} onClick={() => setMaxAge(c.v)}>{c.l}</button>
        ))}
        <div className="vd" />
        <select className="sel" value={dex} onChange={e => setDex(e.target.value)}>
          {DEXS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <select className="sel" value={liqMin} onChange={e => setLiqMin(e.target.value)}>
          <option value="">TVL any</option>
          <option value="500">TVL $500+</option>
          <option value="1000">TVL $1K+</option>
          <option value="5000">TVL $5K+</option>
          <option value="10000">TVL $10K+</option>
        </select>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 11, color: '#28405c', flexShrink: 0 }}>Sort:</span>
        <select className="sel" value={sortBy} onChange={e => setSortBy(e.target.value)}>
          {SORTS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <button className="btn" style={{ padding: '0 9px', minWidth: 30 }}
          onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')}>
          {sortDir === 'desc' ? '↓' : '↑'}
        </button>
        <div className="vd" />
        <span style={{ fontSize: 11, flexShrink: 0 }}>
          <span style={{ color: '#3abcd4', fontWeight: 700 }}>{filtered.length}</span>
          <span style={{ color: '#1e3050' }}> / {isSearchMode ? searchTokens.length : tokens.length}</span>
        </span>
      </div>

      {/* ── BAR 3 top:86 h:76 (2 rows) ── */}
      <div id="bar3">
        <span style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 9, fontWeight: 700, color: '#28405c', flexShrink: 0, textTransform: 'uppercase', letterSpacing: '.06em' }}>FILTER</span>
          <RF label="MCap $"   vMin={mcMin}  vMax={mcMax}  setMin={setMcMin}  setMax={setMcMax} />
          <RF label="Liq/MC %" vMin={lmMin}  vMax={lmMax}  setMin={setLmMin}  setMax={setLmMax} />
          <RF label="Age (h)"  vMin={ageMin} vMax={ageMax} setMin={setAgeMin} setMax={setAgeMax} ph={['min h', 'max h']} />
          <RF label="Fee $"    vMin={feeMin} vMax={feeMax} setMin={setFeeMin}  setMax={setFeeMax} />
          <RF label="Fee/TVL%" vMin={ftvMin} vMax={ftvMax} setMin={setFtvMin}  setMax={setFtvMax} />
          <div style={{ flex: 1 }} />
          {hasFilter && <button className="btn red" onClick={clearFilters} style={{ fontSize: 10, height: 22, padding: '0 8px' }}>✕ Clear</button>}
        </span>
        <span style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 9, fontWeight: 700, color: '#28405c', flexShrink: 0, textTransform: 'uppercase', letterSpacing: '.06em' }}>V/L %</span>
          <RF label="5M"  vMin={vl5Min}  vMax={vl5Max}  setMin={setVl5Min}  setMax={setVl5Max} />
          <RF label="30M" vMin={vl30Min} vMax={vl30Max} setMin={setVl30Min} setMax={setVl30Max} />
          <RF label="6H"  vMin={vl6Min}  vMax={vl6Max}  setMin={setVl6Min}  setMax={setVl6Max} />
          <RF label="24H" vMin={vl24Min} vMax={vl24Max} setMin={setVl24Min} setMax={setVl24Max} />
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', gap: 7, fontSize: 10, color: '#28405c', flexShrink: 0 }}>
            {([['vl2', '5–30%'], ['vl3', '30–100%'], ['vl4', '100–200%'], ['vl5', '200–500%'], ['vl6', '>500%']] as [string,string][]).map(([c, l]) => (
              <span key={c}><span className={c}>■</span> {l}</span>
            ))}
          </div>
        </span>
      </div>

      {/* ── FIXED THEAD top:162 h:36 ── */}
      <div id="thead-fixed" ref={headerRef}>
        <table style={{ tableLayout: 'fixed', width: '100%', minWidth: MIN_W }}>
          <Colgroup />
          <thead>
            <tr>
              <th style={{ textAlign: 'left', cursor: 'default' }}>#</th>
              <th style={{ textAlign: 'left', cursor: 'default' }}>TOKEN</th>
              <Th l="TVL"      f="liquidity"    sec sub="meteora" />
              <Th l="AGE"      f="ageMinutes" />
              <Th l="MCAP"     f="marketCap" />
              <Th l="LIQ/MC"   f="liqMcap" />
              <Th l="FEE 24H"  f="fee24h" />
              <Th l="FEE/TVL"  f="feeTvlRatio"  sec sub="fee %" />
              <Th l="V/L 5M"   f="vl5m"   sec sub="vol/liq" />
              <Th l="V/L 30M"  f="vl30m" />
              <Th l="V/L 6H"   f="vl6h" />
              <Th l="5M"       f="volM5"   sec sub="volume usd" />
              <Th l="30M"      f="vol30m" />
              <Th l="6H"       f="vol6h" />
              <Th l="B/S 24H"  f="buyRatio"  sec sub="txns" />
            </tr>
          </thead>
        </table>
      </div>

      {/* ── PAGE paddingTop:198 ── */}
      <div id="page" style={{ paddingTop: 198 }}>
        {loading && tokens.length === 0 ? (
          <div className="empty">
            <svg className="spin" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#3abcd4" strokeWidth="2"
              style={{ display: 'block', margin: '0 auto 10px' }}>
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            Fetching Meteora pools…
          </div>
        ) : error ? (
          <div className="empty">
            <div style={{ color: '#d04060', marginBottom: 10 }}>⚠ {error}</div>
            <button className="btn" onClick={() => fetchData()}>↻ Try again</button>
          </div>
        ) : (
          <div className="tw" ref={bodyRef} onScroll={onBodyScroll}>
            <table className="main" style={{ minWidth: MIN_W }}>
              <Colgroup />
              <thead><tr /></thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={15} className="empty">
                    <div>{isSearchMode ? (searching ? 'Searching…' : `No results for "${search.trim()}"`) : 'No tokens match filters'}</div>
                    {!isSearchMode && <div style={{ fontSize: 12, marginTop: 6, color: '#1e3050' }}>Try clearing filters</div>}
                  </td></tr>
                ) : filtered.map((t, i) => (
                  <Row key={t.pairAddress} t={t} rank={i + 1} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{
          padding: '7px 14px', borderTop: '1px solid #18283c',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexWrap: 'wrap', gap: 4, fontSize: 11, color: '#1e3050',
        }}>
          <span>
            <a href="https://app.meteora.ag" target="_blank" rel="noopener" style={{ color: '#3abcd4' }}>Meteora</a>
            {' · '}
            <a href="https://dexscreener.com" target="_blank" rel="noopener" style={{ color: '#3abcd4' }}>DexScreener</a>
          </span>
          <span style={{ color: '#b08820' }}>⚠ DYOR</span>
        </div>
      </div>
    </>
  );
}
