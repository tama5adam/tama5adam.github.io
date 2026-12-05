// Format utilities
export function formatNumber(num, decimals = 0) {
  if (num === null || num === undefined) return '—';
  if (num >= 1e9) return (num / 1e9).toFixed(decimals) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(decimals) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(decimals) + 'K';
  return num.toFixed(decimals);
}

export function formatCompact(num) {
  if (num === null || num === undefined) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 }).format(num);
}

export function formatPercent(num, decimals = 1) {
  if (num === null || num === undefined) return '—';
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(decimals)}%`;
}

export function formatDelta(current, previous, decimals = 1) {
  if (!previous || previous === 0) return null;
  return ((current / previous) - 1) * 100;
}

export function truncate(str, maxLength = 30) {
  if (!str) return '';
  return str.length > maxLength ? str.slice(0, maxLength - 1) + '…' : str;
}