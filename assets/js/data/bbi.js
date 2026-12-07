import { CONFIG } from '../config.js';

const BODI_METHOD = {
  formula: 'BODI = (0.70 * R_norm + 0.30 * H_norm) * 100',
  richness: 'R = number of species with at least one occurrence record',
  shannon: 'H = -sum(p_i * ln(p_i)), p_i = occurrence records for species i / total occurrence records',
  normalization: 'R_norm = R / R_reference; H_norm = H / ln(R_reference)',
  reference_basis: 'maximum observed species richness across the compared units only (NUTS2 regions or counties being compared). National aggregate is never used as reference.',
  minimum_records: 'A unit must have at least 100 occurrence records to be scored; otherwise flagged as "insufficient data."',
  rarefaction: 'Hurlbert rarefaction at n=100: rarefied richness E[S_100] and rarefied Shannon on subsampled counts.',  interpretation: 'Exploratory occurrence-based diversity only; occurrence records are not abundance and recording effort strongly affects the result.',
  limitations: [
    'GBIF occurrence records are not abundance measurements.',
    'Recording effort and survey coverage vary by region and year.',
    'The data-driven reference is the observed maximum among compared units, not a species pool or carrying capacity.',
    'Not a definitive ecosystem-health or conservation-ranking index.'
  ]
};

function key(regionCode, year) {
  return `${regionCode}|${year}`;
}

function addCount(target, species, count) {
  const n = Number(count) || 0;
  if (!Number.isFinite(n)) return;
  target.set(species, (target.get(species) || 0) + n);
}

function countsFromMonthly(rows) {
  const byRegion = new Map();
  const national = new Map();
  (rows || []).forEach(r => {
    const region = r.region_code;
    const year = String(r.year);
    if (!byRegion.has(key(region, year))) byRegion.set(key(region, year), new Map());
    if (!national.has(year)) national.set(year, new Map());
    addCount(byRegion.get(key(region, year)), r.species, r.occurrence_records);
    addCount(national.get(year), r.species, r.occurrence_records);
  });
  return { byRegion, national };
}

function countsFromRecords(records) {
  const byRegion = new Map();
  const national = new Map();
  Object.entries(records || {}).forEach(([year, regions]) => {
    if (!national.has(year)) national.set(year, new Map());
    Object.entries(regions || {}).forEach(([region, bySpecies]) => {
      if (!byRegion.has(key(region, year))) byRegion.set(key(region, year), new Map());
      Object.entries(bySpecies || {}).forEach(([species, months]) => {
        const count = (months || []).reduce((s, v) => s + (Number(v) || 0), 0);
        addCount(byRegion.get(key(region, year)), species, count);
        addCount(national.get(year), species, count);
      });
    });
  });
  return { byRegion, national };
}

function rarefiedRichness(counts, n) {
  const N = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
  if (n >= N || n <= 0) return Object.keys(counts).length;
  let S = 0;
  Object.values(counts).forEach(ni => {
    const niN = Number(ni) || 0;
    if (N - niN >= n) {
      // C(N-ni, n) / C(N, n) — compute via log to avoid overflow
      let logProb = 0;
      for (let i = 0; i < n; i++) {
        logProb += Math.log(N - niN - i) - Math.log(N - i);
      }
      S += (1 - Math.exp(logProb));
    } else {
      S += 1;
    }
  });
  return S;
}

function rarefiedShannon(counts, n) {
  const N = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
  if (n >= N || n <= 0) {
    const values = Object.values(counts).map(Number).filter(v => v > 0);
    const total = values.reduce((a, b) => a + b, 0);
    let shannon = 0;
    values.forEach(c => { const p = c / total; if (p > 0) shannon -= p * Math.log(p); });
    return shannon;
  }
  const scale = n / N;
  const rarefied = Object.values(counts).map(c => (Number(c) || 0) * scale).filter(v => v > 0);
  const total = rarefied.reduce((a, b) => a + b, 0);
  let shannon = 0;
  rarefied.forEach(c => { const p = c / total; if (p > 0) shannon -= p * Math.log(p); });
  return shannon;
}

export function computeBbiFromCounts(counts, referenceRichness, minRecords = 100, rarefyN = 100) {
  const values = (counts instanceof Map ? [...counts.values()] : Object.values(counts || {}))
    .map(Number)
    .filter(v => Number.isFinite(v) && v > 0);
  const total = values.reduce((a, b) => a + b, 0);
  const richness = values.length;
  if (total <= 0 || richness < 2) {
    return { insufficient: true, reason: total <= 0 ? 'zero occurrence records' : 'insufficient species richness', richness, shannon: null, bbi: null, rNorm: null, hNorm: null, totalOccurrences: total };
  }
  if (total < minRecords) {
    return { insufficient: true, reason: `insufficient data (fewer than ${minRecords} records)`, richness, shannon: null, bbi: null, rNorm: null, hNorm: null, totalOccurrences: total, low_confidence: true };
  }
  if (!Number.isFinite(referenceRichness) || referenceRichness <= 1) {
    return { insufficient: true, reason: 'invalid reference richness', richness, shannon: null, bbi: null, rNorm: null, hNorm: null, totalOccurrences: total };
  }
  const countsObj = counts instanceof Map ? Object.fromEntries(counts) : (counts || {});
  const low_confidence = total < 300;
  const rRichness = rarefiedRichness(countsObj, rarefyN);
  const rShannon = rarefiedShannon(countsObj, rarefyN);
  const rNorm = Math.min(1, rRichness / referenceRichness);
  const hNorm = rShannon / Math.log(referenceRichness);
  const bbi = (0.70 * rNorm + 0.30 * hNorm) * 100;
  return {
    insufficient: false,
    richness,
    rarefiedRichness: rRichness,
    rarefiedShannon: rShannon,
    shannon: rShannon,
    bbi,
    rNorm,
    hNorm,
    totalOccurrences: total,
    referenceRichness,
    low_confidence
  };
}

export function buildBbiLookup(birdData) {
  const monthly = birdData?.speciesMonthly;
  const counts = monthly?.length ? countsFromMonthly(monthly) : countsFromRecords(birdData?.records);
  const years = [...new Set([...CONFIG.YEARS.map(String), ...Object.keys(counts.national)])].sort();
  const allRichness = [];
  counts.byRegion.forEach(value => allRichness.push(value instanceof Map ? value.size : Object.keys(value || {}).filter(k => Number(value[k]) > 0).length));
  // National is NOT included in reference — normalize within compared units only
  const referenceRichness = allRichness.length ? Math.max(...allRichness) : null;

  const byRegion = {};
  CONFIG.NUTS2_REGIONS.forEach(r => { byRegion[r.code] = {}; });
  const national = {};
  years.forEach(year => {
    national[year] = computeBbiFromCounts(counts.national.get(year), referenceRichness);
    CONFIG.NUTS2_REGIONS.forEach(r => {
      byRegion[r.code][year] = computeBbiFromCounts(counts.byRegion.get(key(r.code, year)), referenceRichness);
    });
  });

  return {
    referenceRichness,
    method: { ...BODI_METHOD, reference_species_richness: referenceRichness },
    byRegion,
    national
  };
}

function components(stats) {
  if (!stats || stats.insufficient) return null;
  return {
    R: stats.richness,
    R_norm: stats.rNorm,
    H: stats.shannon,
    H_norm: stats.hNorm,
    total_occurrences: stats.totalOccurrences,
    reference_species_richness: stats.referenceRichness
  };
}

export function applyBbiToDashboard(dashboardData, lookup) {
  if (!dashboardData || !lookup) return;
  const years = dashboardData?.metadata?.coverage?.yearsList || CONFIG.YEARS;
  const apply = (row, stats) => {
    if (!row) return;
    if (stats && !stats.insufficient) {
      row.biodiversityIndex = stats.bbi;
      row.speciesRichness = stats.richness;
      row.shannonIndex = stats.shannon;
      row.bbiComponents = components(stats);
    } else {
      row.biodiversityIndex = null;
      row.speciesRichness = null;
      row.shannonIndex = null;
      row.bbiComponents = null;
      row.bbiStatus = stats?.reason || 'insufficient data';
    }
    if (row.source) row.source.biodiversityIndex = 'real GBIF occurrence-based exploratory BBI; not abundance';
  };
  years.forEach(year => {
    CONFIG.NUTS2_REGIONS.forEach(r => {
      apply(dashboardData.nuts2?.[r.code]?.years?.[year], lookup.byRegion?.[r.code]?.[year]);
    });
    apply(dashboardData.national?.[year], lookup.national?.[year]);
  });
}

export function buildBbiExportData(dashboardData, lookup) {
  const years = dashboardData?.metadata?.coverage?.yearsList || CONFIG.YEARS;
  const mode = lookup ? 'real' : (String(dashboardData?.metadata?.source || '').includes('MOCK') ? 'simulated' : 'real');
  const annual = [];
  const nationalAnnual = [];
  const readRow = (row, regionCode, year) => {
    const stats = lookup?.byRegion?.[regionCode]?.[year];
    const bbi = row?.biodiversityIndex ?? stats?.bbi ?? null;
    const comp = row?.bbiComponents || components(stats);
    return {
      region_code: regionCode,
      year,
      bbi,
      richness: row?.speciesRichness ?? stats?.richness ?? comp?.R ?? null,
      shannon: row?.shannonIndex ?? stats?.shannon ?? comp?.H ?? null,
      r_norm: comp?.R_norm ?? stats?.rNorm ?? null,
      h_norm: comp?.H_norm ?? stats?.hNorm ?? null,
      total_occurrences: comp?.total_occurrences ?? stats?.totalOccurrences ?? null,
      reference_species_richness: comp?.reference_species_richness ?? lookup?.referenceRichness ?? (mode === 'simulated' ? 8 : null),
      data_status: bbi == null ? (row?.bbiStatus || (stats?.insufficient ? stats.reason : 'insufficient')) : 'valid'
    };
  };
  years.forEach(year => {
    CONFIG.NUTS2_REGIONS.forEach(r => {
      annual.push(readRow(dashboardData?.nuts2?.[r.code]?.years?.[year], r.code, year));
    });
    const nationalStats = lookup?.national?.[year];
    const nationalRow = dashboardData?.national?.[year];
    const comp = nationalRow?.bbiComponents || components(nationalStats);
    const bbi = nationalRow?.biodiversityIndex ?? nationalStats?.bbi ?? null;
    nationalAnnual.push({
      region_code: 'RO',
      year,
      bbi,
      richness: nationalRow?.speciesRichness ?? nationalStats?.richness ?? comp?.R ?? null,
      shannon: nationalRow?.shannonIndex ?? nationalStats?.shannon ?? comp?.H ?? null,
      r_norm: comp?.R_norm ?? nationalStats?.rNorm ?? null,
      h_norm: comp?.H_norm ?? nationalStats?.hNorm ?? null,
      total_occurrences: comp?.total_occurrences ?? nationalStats?.totalOccurrences ?? null,
      reference_species_richness: comp?.reference_species_richness ?? lookup?.referenceRichness ?? (mode === 'simulated' ? 8 : null),
      data_status: bbi == null ? (nationalRow?.bbiStatus || (nationalStats?.insufficient ? nationalStats.reason : 'insufficient')) : 'valid'
    });
  });
  return {
    mode,
    method: lookup?.method || {
      formula: BODI_METHOD.formula,
      reference_basis: mode === 'simulated' ? 'existing simulated S_max = 8' : BODI_METHOD.reference_basis,
      interpretation: BODI_METHOD.interpretation
    },
    reference_species_richness: lookup?.referenceRichness ?? (mode === 'simulated' ? 8 : null),
    annual,
    national_annual: nationalAnnual
  };
}