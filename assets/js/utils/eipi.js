/**
 * Shared EIPI (Ecotourism Investment Potential Index) calculation.
 * EIPI = 0.40 * B + 0.35 * C + 0.25 * O
 * where B, C, O are normalized to 0-100 using min-max across the selected geographic set for the selected year.
 */
import { CONFIG } from '../config.js';

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function normalize(value, min, max) {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return null;
  if (max === min) return 50;
  return clamp(((value - min) / (max - min)) * 100, 0, 100);
}

function getYearRows(data, year, level = 'nuts2') {
  if (level === 'county') {
    const counties = data?.countyMetadata || CONFIG.COUNTIES;
    return counties.map((meta) => {
      const row = data?.counties?.[meta.code]?.[year];
      if (!row) return null;
      return {
        code: meta.code,
        name: meta.name || meta.code,
        biodiversityIndex: Number.isFinite(row.biodiversityIndex) ? row.biodiversityIndex : null,
        protectedAreaPct: Number.isFinite(row.protectedAreaPct) ? row.protectedAreaPct : null,
        tourismGrowth: Number.isFinite(row.tourismGrowth) ? row.tourismGrowth : null,
        row
      };
    }).filter(Boolean);
  }

  const regions = data?.nuts2 || {};
  return Object.entries(regions).map(([code, region]) => {
    const row = region?.years?.[year];
    if (!row) return null;
    return {
      code,
      name: region.name || CONFIG.NUTS2_REGIONS.find(r => r.code === code)?.name || code,
      biodiversityIndex: Number.isFinite(row.biodiversityIndex) ? row.biodiversityIndex : null,
      protectedAreaPct: Number.isFinite(row.protectedAreaPct) ? row.protectedAreaPct : null,
      tourismGrowth: Number.isFinite(row.tourismGrowth) ? row.tourismGrowth : null,
      row
    };
  }).filter(Boolean);
}

export function calculateEipiScores(data, year, level = 'nuts2') {
  const rows = getYearRows(data, year, level);
  if (!rows.length) return [];

  const bVals = rows.map(r => r.biodiversityIndex).filter(Number.isFinite);
  const cVals = rows.map(r => r.protectedAreaPct).filter(Number.isFinite);
  const oVals = rows.map(r => r.tourismGrowth).filter(Number.isFinite);

  const bMin = Math.min(...bVals), bMax = Math.max(...bVals);
  const cMin = Math.min(...cVals), cMax = Math.max(...cVals);
  const oMin = Math.min(...oVals), oMax = Math.max(...oVals);

  return rows.map(r => {
    const B = normalize(r.biodiversityIndex, bMin, bMax);
    const C = normalize(r.protectedAreaPct, cMin, cMax);
    const O = normalize(r.tourismGrowth, oMin, oMax);
    const score = (B == null || C == null || O == null) ? null : (0.40 * B + 0.35 * C + 0.25 * O);
    return {
      code: r.code,
      name: r.name,
      score,
      components: { B, C, O },
      raw: { biodiversityIndex: r.biodiversityIndex, protectedAreaPct: r.protectedAreaPct, tourismGrowth: r.tourismGrowth }
    };
  }).filter(r => Number.isFinite(r.score));
}

export function getTopEipiRegion(data, year, level = 'nuts2') {
  const scores = calculateEipiScores(data, year, level);
  if (!scores.length) return null;
  scores.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scores[0];
}

export function getEipiForRegion(data, year, regionCode, level = 'nuts2') {
  const scores = calculateEipiScores(data, year, level);
  if (!scores.length) return null;
  if (!regionCode || regionCode === 'ALL' || regionCode === 'RO') {
    // National summary: average of selected-level EIPI scores (explicitly derived, not a fabricated region).
    const avg = scores.reduce((s, r) => s + r.score, 0) / scores.length;
    return { code: 'RO', name: 'Romania', score: avg, isAverage: true };
  }
  return scores.find(r => r.code === regionCode) || null;
}
