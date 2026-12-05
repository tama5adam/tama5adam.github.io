// Centralized Chart.js visualization theme for ECOINTELLIGENCE.
// Reads active CSS/theme state so charts respond to dark/light mode without recreation.
import { CONFIG } from '../config.js';

const FONT_SANS = "'Inter', system-ui, -apple-system, sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Fira Code', monospace";

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export function isDarkMode() {
  return document.documentElement.classList.contains('dark') ||
    (!document.documentElement.classList.contains('light') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

export function getChartTheme() {
  const dark = isDarkMode();
  // Read CSS variables (source of truth) with safe fallbacks.
  const forest = cssVar('--forest', dark ? '#2A5A4E' : '#173D32');
  const forestDark = cssVar('--forest-dark', dark ? '#1E3D35' : '#0F2820');
  const sage = cssVar('--sage', dark ? '#B8C9A8' : '#A8B99A');
  const sageLight = cssVar('--sage-light', dark ? '#D4E4C8' : '#C4D4B8');
  const textPrimary = cssVar('--text-primary', dark ? '#E8E4D8' : '#173D32');
  const textSecondary = cssVar('--text-secondary', dark ? '#C4D4B8' : '#4A5D54');
  const textMuted = cssVar('--text-muted', dark ? '#9AA098' : '#7A8A82');
  const borderLight = cssVar('--border-light', dark ? '#3A3A36' : '#E0DDD0');
  const surface = cssVar('--white', dark ? '#222220' : '#FFFFFF');
  const offwhite = cssVar('--offwhite', dark ? '#1A1A18' : '#F7F7F2');

  const grid = dark ? 'rgba(232,228,216,0.08)' : 'rgba(23,61,50,0.08)';
  const gridStrong = dark ? 'rgba(232,228,216,0.16)' : 'rgba(23,61,50,0.14)';
  const zeroLine = dark ? 'rgba(232,228,216,0.22)' : 'rgba(23,61,50,0.20)';

  return {
    dark,
    fontFamily: FONT_SANS,
    fontMono: FONT_MONO,
    colors: { forest, forestDark, sage, sageLight, textPrimary, textSecondary, textMuted, borderLight, surface, offwhite, grid, gridStrong, zeroLine },
    // Data palettes (kept stable across themes for meaning; borders/fills adjusted where needed)
    palette: {
      categorical: ['#1F6A5A', '#3A8C7A', '#7FAE8A', '#B7C9A8', '#D7C9A3', '#8C7A5A', '#5E8FB3', '#A7C4D8'],
      sequential: ['#F3F1EA', '#E3E6D8', '#C9D8C4', '#A9C5A8', '#7FAE93', '#5A947D', '#377863', '#1F5A49', '#173D32'],
      diverging: ['#8C3A2B', '#C06A5A', '#D9A39A', '#F2E9E6', '#F7F7F2', '#D7E6DB', '#A9C7B3', '#5E9A83', '#1F5A49'],
      positive: '#2F8F6B',
      negative: '#C86A5A',
      neutral: '#A8B99A'
    },
    typography: {
      title: { size: 13, weight: '600', family: FONT_SANS },
      axisTitle: { size: 11, weight: '500', family: FONT_SANS },
      tick: { size: 11, weight: '400', family: FONT_SANS },
      legend: { size: 11, weight: '500', family: FONT_SANS },
      tooltipTitle: { size: 12, weight: '600', family: FONT_SANS },
      tooltipBody: { size: 12, weight: '400', family: FONT_MONO }
    },
    layout: { padding: 8 },
    animation: { duration: 800, easing: 'easeInOutCubic' }
  };
}

export function formatNumber(value) {
  if (value == null || !Number.isFinite(Number(value))) return 'n/a';
  const n = Number(value);
  const abs = Math.abs(n);
  if (abs >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (abs >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  if (abs >= 100) return n.toFixed(0);
  if (abs >= 10) return n.toFixed(1).replace(/\.0$/, '');
  return n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function formatAxisNumber(value) {
  if (value == null || !Number.isFinite(Number(value))) return '';
  const n = Number(value);
  const abs = Math.abs(n);
  if (abs >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (abs >= 1000) return (n / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return String(n);
}

export function makeChartDefaults() {
  const t = getChartTheme();
  const c = t.colors;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: t.animation.duration, easing: t.animation.easing },
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    layout: { padding: { top: 4, right: 8, bottom: 0, left: 0 } },
    plugins: {
      legend: {
        display: false,
        labels: { color: c.textSecondary, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 14, font: t.typography.legend }
      },
      title: { display: false },
      tooltip: {
        enabled: true,
        backgroundColor: t.dark ? 'rgba(34,34,32,0.96)' : 'rgba(15,40,32,0.94)',
        titleColor: '#F7F7F2',
        bodyColor: '#F7F7F2',
        footerColor: '#D4E4C8',
        borderColor: t.dark ? 'rgba(168,185,154,0.35)' : 'rgba(168,185,154,0.35)',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        displayColors: true,
        boxWidth: 10,
        boxHeight: 10,
        boxPadding: 4,
        usePointStyle: true,
        caretSize: 6,
        titleFont: t.typography.tooltipTitle,
        bodyFont: t.typography.tooltipBody,
        footerFont: { size: 11, family: FONT_SANS }
      }
    },
    scales: {
      x: {
        border: { display: false },
        grid: { display: false, drawTicks: false },
        ticks: { color: c.textMuted, font: t.typography.tick, padding: 8, maxTicksLimit: 8 },
        title: { display: false, color: c.textSecondary, font: t.typography.axisTitle }
      },
      y: {
        border: { display: false },
        grid: { color: c.grid, drawTicks: false },
        ticks: { color: c.textMuted, font: t.typography.tick, padding: 10, maxTicksLimit: 6, callback: formatAxisNumber },
        title: { display: false, color: c.textSecondary, font: t.typography.axisTitle }
      }
    }
  };
}

// Apply theme colors to an existing chart instance in place (no recreation).
export function applyThemeToChart(chart) {
  if (!chart) return;
  const t = getChartTheme();
  const c = t.colors;
  const o = chart.options || {};
  o.plugins = o.plugins || {};
  o.plugins.legend = o.plugins.legend || {};
  o.plugins.legend.labels = { ...(o.plugins.legend.labels || {}), color: c.textSecondary, font: t.typography.legend };
  if (o.plugins.title) o.plugins.title.color = c.textPrimary;
  o.plugins.tooltip = { ...(o.plugins.tooltip || {}),
    backgroundColor: t.dark ? 'rgba(34,34,32,0.96)' : 'rgba(15,40,32,0.94)',
    titleColor: '#F7F7F2', bodyColor: '#F7F7F2', footerColor: '#D4E4C8',
    borderColor: t.dark ? 'rgba(168,185,154,0.35)' : 'rgba(168,185,154,0.35)',
    titleFont: t.typography.tooltipTitle, bodyFont: t.typography.tooltipBody
  };
  const styleScale = (scale, axis) => {
    if (!scale) return;
    scale.ticks = { ...(scale.ticks || {}), color: c.textMuted, font: t.typography.tick };
    scale.grid = { ...(scale.grid || {}), color: axis === 'y' ? c.grid : (scale.grid.display ? c.grid : 'transparent'), drawTicks: false };
    if (scale.border) scale.border.color = 'transparent';
    if (scale.title) scale.title = { ...(scale.title || {}), color: c.textSecondary, font: t.typography.axisTitle };
  };
  if (o.scales) {
    Object.entries(o.scales).forEach(([key, scale]) => styleScale(scale, key.startsWith('x') ? 'x' : 'y'));
  }
  chart.update('none');
}

export function applyThemeToAllCharts(charts) {
  Object.values(charts || {}).forEach(chart => {
    if (chart && chart.chart) applyThemeToChart(chart.chart); // our wrappers
    else if (chart && chart.options) applyThemeToChart(chart); // raw Chart.js
  });
}

// Color helpers
export function colorWithAlpha(hex, alpha) {
  if (!hex) return `rgba(0,0,0,${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(x=>x+x).join('') : h;
  const r = parseInt(full.slice(0,2),16), g = parseInt(full.slice(2,4),16), b = parseInt(full.slice(4,6),16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function regionColor(code) {
  const map = { RO11:'#1F6A5A', RO12:'#3E8B7A', RO21:'#6EA48F', RO22:'#2F7D6B', RO31:'#A7C4A0', RO32:'#7F9F86', RO41:'#5C8F7E', RO42:'#9DB8A7' };
  return map[code] || '#7FAE93';
}

export function semanticColor(value) {
  if (value == null || !Number.isFinite(Number(value))) return '#A8B99A';
  return Number(value) >= 0 ? '#2F8F6B' : '#C86A5A';
}
