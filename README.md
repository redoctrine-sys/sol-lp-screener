# 💧 SOL LP Screener

**Solana Liquidity Imbalance Scanner** — Menemukan token Solana dengan ketimpangan liquidity terhadap market cap, cocok untuk peluang LP di Meteora.

## ✨ Fitur

- 🔄 **Auto-refresh** setiap 30 detik dari DexScreener
- 📊 **7 Metrik Rasio**: Liq/MCap, Liq/Vol (30m, 1h, 6h, 24h), Token Age, Meteora Fees
- 🔗 **Quick Links**: Klik tombol **G** (GMGN), **M** (Meteora), **D** (DexScreener) di setiap token
- 🎯 **Filter & Sortir**: DEX, umur token, market cap, liquidity minimum, txns/jam
- ⚡ **Token Baru**: Badge "NEW" untuk token < 1 jam, auto-highlight
- 💰 **Meteora Fees 1h**: Data fee LP dari Meteora pools
- 📱 Responsive mobile

## 🚀 Deploy ke Vercel (Cara Mudah)

### Langkah 1 — Upload ke GitHub

1. Buka [github.com](https://github.com) → Login atau daftar
2. Klik tombol **"+"** → **"New repository"**
3. Beri nama: `sol-lp-screener`
4. Klik **"Create repository"**
5. Di halaman repo yang baru dibuat, klik **"uploading an existing file"**
6. **Drag & drop** semua file dari folder ini ke browser
7. Klik **"Commit changes"**

### Langkah 2 — Deploy ke Vercel

1. Buka [vercel.com](https://vercel.com) → Login dengan akun GitHub
2. Klik **"Add New Project"**
3. Pilih repository `sol-lp-screener`
4. Vercel otomatis mendeteksi Next.js — klik **"Deploy"**
5. Tunggu ~2 menit → Website siap! ✅

## 🖥️ Jalankan Lokal (Opsional)

```bash
npm install
npm run dev
# Buka http://localhost:3000
```

## 📊 Cara Membaca Data

| Warna Liq/MCap | Arti |
|---|---|
| 🟢 Hijau (< 2%) | Hot — Liquidity sangat rendah vs MCap |
| 🔵 Biru (2–5%) | Good — Potensi LP bagus |
| ⚪ Abu (5–15%) | Normal |
| 🟡 Kuning (15–30%) | Liquidity tinggi |
| 🔴 Merah (> 30%) | Bahaya — Over-liquid |

### Tombol Quick Links di setiap token:
- **G** (ungu) → GMGN.ai — cek chart, holder, smart money
- **M** (biru) → Meteora pools — langsung bisa add LP
- **D** (hijau) → DexScreener — chart lengkap

## ⚠️ Disclaimer

Ini bukan financial advice. Selalu lakukan riset mandiri (DYOR) sebelum berinvestasi atau menyediakan likuiditas.

---

Data sources: [DexScreener API](https://docs.dexscreener.com) · [Meteora DLMM API](https://dlmm-api.meteora.ag)
