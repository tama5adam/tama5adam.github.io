// Color utilities
import { CONFIG } from '../config.js';

export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

export function colorWithAlpha(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function interpolateColor(color1, color2, t) {
  const c1 = hexToRgb(color1);
  const c2 = hexToRgb(color2);
  const r = Math.round(c1.r + (c2.r - c1.r) * t);
  const g = Math.round(c1.g + (c2.g - c1.g) * t);
  const b = Math.round(c1.b + (c2.b - c1.b) * t);
  return rgbToHex(r, g, b);
}

export function getSequentialColor(value, min, max, palette = CONFIG.COLORS.sequential) {
  if (max === min) return palette[Math.floor(palette.length / 2)];
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const idx = Math.min(Math.max(Math.floor(t * (palette.length - 1)), 0), palette.length - 1);
  return palette[idx];
}

export function getDivergingColor(value, palette = CONFIG.COLORS.diverging) {
  // value: -1 to 1
  const t = Math.max(0, Math.min(1, (value + 1) / 2));
  const idx = Math.min(Math.max(Math.floor(t * (palette.length - 1)), 0), palette.length - 1);
  return palette[idx];
}

export function getCategoricalColor(index, palette = CONFIG.COLORS.categorical) {
  return palette[index % palette.length];
}

// Chart.js gradient helpers
export function createVerticalGradient(ctx, colorStops, height = 400) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  colorStops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  return gradient;
}

export function createHorizontalGradient(ctx, colorStops, width = 400) {
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  colorStops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  return gradient;
}