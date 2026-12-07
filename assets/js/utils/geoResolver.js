// geoResolver: resolves which geographic level and value to display
// for a given indicator and user selection.
//
// Rule: county value → labelled parent-region value → "n/a"
// No level selector in UI; resolution is per-indicator and automatic.

import { INDICATOR_REGISTRY } from '../data/indicatorRegistry.js';
import { CONFIG } from '../config.js';

// County → NUTS2 lookup (from CONFIG.COUNTIES)
const COUNTY_TO_NUTS2 = {};
(CONFIG.COUNTIES || []).forEach(c => { COUNTY_TO_NUTS2[c.code] = c.nuts2; });

// NUTS3 → county code mapping (GISCO 2021)
const NUTS3_TO_COUNTY = {
  'RO111': 'BH', 'RO112': 'BN', 'RO113': 'CJ', 'RO114': 'MM', 'RO115': 'SM', 'RO116': 'SJ',
  'RO121': 'AB', 'RO122': 'BV', 'RO123': 'CV', 'RO124': 'HR', 'RO125': 'MS', 'RO126': 'SB',
  'RO211': 'BC', 'RO212': 'BT', 'RO213': 'IS', 'RO214': 'NT', 'RO215': 'SV', 'RO216': 'VS',
  'RO221': 'BR', 'RO222': 'BZ', 'RO223': 'CT', 'RO224': 'GL', 'RO225': 'TL', 'RO226': 'VN',
  'RO311': 'AG', 'RO312': 'CL', 'RO313': 'DB', 'RO314': 'GR', 'RO315': 'IL', 'RO316': 'PH', 'RO317': 'TR',
  'RO321': 'B', 'RO322': 'IF',
  'RO411': 'DJ', 'RO412': 'GJ', 'RO413': 'MH', 'RO414': 'OT', 'RO415': 'VL',
  'RO421': 'AR', 'RO422': 'CS', 'RO423': 'HD', 'RO424': 'TM',
};

// NUTS2 → county codes
const NUTS2_TO_COUNTIES = {};
(CONFIG.NUTS2_REGIONS || []).forEach(r => {
  NUTS2_TO_COUNTIES[r.code] = r.counties || [];
});

/**
 * Resolve geographic level for an indicator given a user selection.
 *
 * @param {string} indicatorKey - key from INDICATOR_REGISTRY
 * @param {{ type: 'all'|'region'|'county', code: string|null }} selection
 * @returns {{ level: 'county'|'nuts2'|'national'|null, fallback: boolean, label: string }}
 */
export function resolveGeoLevel(indicatorKey, selection) {
  const ind = INDICATOR_REGISTRY[indicatorKey];
  if (!ind) return { level: null, fallback: false, label: 'unknown indicator' };

  const levels = ind.levels;
  const sel = selection || { type: 'all', code: null };

  if (sel.type === 'county' && sel.code) {
    // County selected
    if (levels.includes('county')) return { level: 'county', fallback: false, label: 'county' };
    const parent = COUNTY_TO_NUTS2[sel.code];
    if (parent && levels.includes('nuts2')) return { level: 'nuts2', fallback: true, label: `region (${parent})` };
    if (levels.includes('national')) return { level: 'national', fallback: true, label: 'national' };
    return { level: null, fallback: false, label: 'n/a' };
  }

  if (sel.type === 'region' && sel.code) {
    // Region selected
    if (levels.includes('nuts2')) return { level: 'nuts2', fallback: false, label: 'region' };
    if (levels.includes('national')) return { level: 'national', fallback: true, label: 'national' };
    return { level: null, fallback: false, label: 'n/a' };
  }

  // All counties (default)
  if (levels.includes('county')) return { level: 'county', fallback: false, label: 'county' };
  if (levels.includes('nuts2')) return { level: 'nuts2', fallback: true, label: 'region' };
  if (levels.includes('national')) return { level: 'national', fallback: true, label: 'national' };
  return { level: null, fallback: false, label: 'n/a' };
}

/**
 * Get parent region code for a county.
 */
export function parentRegion(countyCode) {
  return COUNTY_TO_NUTS2[countyCode] || null;
}

/**
 * Get county codes for a region.
 */
export function regionCounties(regionCode) {
  return NUTS2_TO_COUNTIES[regionCode] || [];
}

/**
 * Get county code from NUTS3 ID.
 */
export function nuts3ToCountyCode(nuts3Id) {
  return NUTS3_TO_COUNTY[nuts3Id] || null;
}
export function hasRealData(indicatorKey, level) {
  const ind = INDICATOR_REGISTRY[indicatorKey];
  if (!ind || !ind.realAvailable) return false;
  return ind.levels.includes(level);
}
