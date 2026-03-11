// lib/helpers.ts

export function formatAge(minutes: number): string {
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return m > 0 ? `${h}h${m}m` : `${h}h`;
  }
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60);
  return h > 0 ? `${d}d${h}h` : `${d}d`;
}

export function fmt$(n: number): string {
  if (!n || isNaN(n)) return '$0';
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function fmtPct(n: number): string {
  if (!isFinite(n) || isNaN(n) || n === 0) return '—';
  if (n >= 10000) return '>9999%';
  if (n >= 1000) return `${Math.round(n)}%`;
  if (n >= 100) return `${n.toFixed(0)}%`;
  return `${n.toFixed(1)}%`;
}

export function vlColor(r: number): string {
  if (r <= 0) return '#3a4556';
  if (r >= 500) return '#ff4757';
  if (r >= 200) return '#fbbf24';
  if (r >= 100) return '#00ff9d';
  if (r >= 30) return '#38bdf8';
  if (r >= 5) return '#64748b';
  return '#334155';
}

export function pcColor(v: number): string {
  if (v > 20) return '#00ff9d';
  if (v > 5) return '#4ade80';
  if (v > 0) return '#86efac';
  if (v < -20) return '#ff4757';
  if (v < -5) return '#f87171';
  if (v < 0) return '#fca5a5';
  return '#64748b';
}

export function lmColor(r: number): string {
  if (r < 2) return '#00ff9d';
  if (r < 5) return '#38bdf8';
  if (r < 15) return '#64748b';
  if (r < 30) return '#fbbf24';
  return '#ff4757';
}

export function fmtPrice(p: number): string {
  if (!p) return '$0';
  if (p < 0.00000001) return p.toExponential(2).replace('e', 'e');
  if (p < 0.000001) return `$${p.toFixed(9)}`;
  if (p < 0.0001) return `$${p.toFixed(7)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toFixed(2)}`;
}
