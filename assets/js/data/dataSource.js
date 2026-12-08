// Data source adapter. Default: mock. Real mode never falls back to mock/simulated for unavailable indicators.
import { MOCK_DATA, getDataForView, getTimeSeries, getMonthlySeries } from './mockData.js';
import { BIRD_DATA, getBirdKpis, getSpeciesMonthly } from './birdData.js';
import { CONFIG } from '../config.js';
import { cleanScientificName } from '../utils/speciesNames.js';

const REAL_TOURISM_CSV = 'data/processed/eurostat/tourism_nights_monthly.csv';
const REAL_ARRIVALS_CSV = 'data/processed/eurostat/tourism_arrivals_annual.csv';
const REAL_ARRIVALS_ACCOMMODATION_CSV = 'data/processed/eurostat/tourism_arrivals_by_accommodation.csv';
const REAL_BIRD_SPECIES_MONTHLY_CSV = 'data/processed/gbif/bird_species_monthly.csv';
const REAL_BIRD_SPECIES_REGIONAL_CSV = 'data/processed/gbif/bird_species_regional.csv';
const REAL_GBIF_METADATA = 'data/raw/gbif/0005290-261203113834103.metadata.json';
const REAL_BIRD_IMAGES = 'assets/data/bird-images.json';
const REAL_BIRD_DATASETS = 'data/processed/gbif/bird_datasets_annual.csv';
const REAL_BIRD_VALIDATION = 'data/processed/gbif/validation.json';
const REAL_INSSE_COUNTY_CSV = 'data/processed/insse/tourism_county_monthly.csv';

const REAL_COUNTY_NIGHTS_ANNUAL_CSV = 'data/processed/eurostat/county_tourism_nights_annual.csv';
const REAL_BODI_COUNTY_CSV = 'data/processed/gbif/bodi_county_annual.csv';
const REAL_COUNTY_SPECIES_YEAR_CSV = 'data/processed/gbif/county_species_year.csv';
const REAL_COUNTY_SPECIES_MONTHLY_EXPLORER_CSV = 'data/processed/gbif/county_species_monthly_explorer.csv';

export function getDataSource() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('data');
  const stored = (() => { try { return localStorage.getItem('ecointel_data_source'); } catch { return null; } })();
  const source = (fromUrl || stored || 'mock').toLowerCase();
  return source === 'real' ? 'real' : 'mock';
}

export function setDataSource(source) {
  const next = source === 'real' ? 'real' : 'mock';
  try { localStorage.setItem('ecointel_data_source', next); } catch {}
  const url = new URL(window.location.href);
  url.searchParams.set('data', next);
  window.location.href = url.toString();
}

function unavailableError(kind, path) {
  const err = new Error(`Real ${kind} data is unavailable (${path}). Real mode does not fall back to mock data.`);
  err.code = 'REAL_DATA_UNAVAILABLE';
  return err;
}

async function fetchText(path) {
  // Support both browser (fetch) and Node sanity checks (fs fallback).
  if (typeof window === 'undefined' && typeof process !== 'undefined') {
    try {
      const fs = await import('node:fs/promises');
      return await fs.readFile(path, 'utf8');
    } catch {
      throw unavailableError('dataset', path);
    }
  }
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw unavailableError('dataset', path);
  return res.text();
}

function parseCsv(text) {
  // Small CSV parser (no embedded newlines in this dataset). Handles quoted fields.
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.length > 0);
  if (!lines.length) return [];
  const parseLine = (line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i+1] === '"') { cur += '"'; i++; }
        else if (ch === '"') { q = false; }
        else cur += ch;
      } else {
        if (ch === '"') q = true;
        else if (ch === ',') { out.push(cur); cur = ''; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = parseLine(lines[0]).map(h => h.trim());
  return lines.slice(1).map(line => {
    const cols = parseLine(line);
    const row = {};
    headers.forEach((h, i) => { row[h] = cols[i] ?? ''; });
    return row;
  });
}

function toNumberOrNull(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (s === '' || s.toLowerCase() === 'null' || s.toLowerCase() === 'na' || s.toLowerCase() === 'n/a') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function monthIndexFromCode(code) {
  // M01 -> 0
  const m = String(code || '').match(/^M(\d{2})$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 12) return null;
  return n - 1;
}

export function normalizeGeoLevel(value) {
  const level = String(value || '').trim().toLowerCase();
  if (level === 'national' || level === 'nuts2' || level === 'county') return level;
  return null;
}

function buildRealDashboardFromEurostat(csvText, arrivalsCsvText, arrivalsAccommodationCsvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) throw unavailableError('tourism CSV', REAL_TOURISM_CSV);

  const required = ['region_code', 'region_name', 'geo_level', 'year', 'month', 'overnight_stays', 'unit', 'source', 'dataset', 'extraction_date'];
  const missingCols = required.filter(c => !(c in rows[0]));
  if (missingCols.length) {
    const err = new Error(`Real tourism CSV is invalid (${REAL_TOURISM_CSV}): missing columns ${missingCols.join(', ')}`);
    err.code = 'REAL_DATA_INVALID';
    throw err;
  }

  const arrivalsRows = parseCsv(arrivalsCsvText || '');
  if (!arrivalsRows.length) throw unavailableError('arrivals CSV', REAL_ARRIVALS_CSV);
  const arrivalsRequired = ['region_code', 'geo_level', 'year', 'residence', 'arrivals', 'unit', 'source', 'data_status'];
  const arrivalsMissing = arrivalsRequired.filter(c => !(c in arrivalsRows[0]));
  if (arrivalsMissing.length) {
    const err = new Error(`Real arrivals CSV is invalid (${REAL_ARRIVALS_CSV}): missing columns ${arrivalsMissing.join(', ')}`);
    err.code = 'REAL_DATA_INVALID';
    throw err;
  }

  const arrivalsAccommodationRows = parseCsv(arrivalsAccommodationCsvText || '');
  if (!arrivalsAccommodationRows.length) throw unavailableError('accommodation arrivals CSV', REAL_ARRIVALS_ACCOMMODATION_CSV);
  const arrivalsAccommodationRequired = ['region_code', 'geo_level', 'year', 'residence', 'accommodation_type', 'arrivals', 'unit', 'source', 'data_status'];
  const arrivalsAccommodationMissing = arrivalsAccommodationRequired.filter(c => !(c in arrivalsAccommodationRows[0]));
  if (arrivalsAccommodationMissing.length) {
    const err = new Error(`Real accommodation arrivals CSV is invalid (${REAL_ARRIVALS_ACCOMMODATION_CSV}): missing columns ${arrivalsAccommodationMissing.join(', ')}`);
    err.code = 'REAL_DATA_INVALID';
    throw err;
  }

  // Keep national separate from NUTS2 (never add national to regional totals).
  const regional = rows.filter(r => r.geo_level === 'nuts2');
  const national = rows.filter(r => r.geo_level === 'national' && r.region_code === 'RO');

  const yearsSet = new Set();
  const byRegionYear = new Map(); // key: geo|code|year
  const upsert = (geoLevel, code, name, year) => {
    const key = `${geoLevel}|${code}|${year}`;
    if (!byRegionYear.has(key)) {
      byRegionYear.set(key, {
        geoLevel, code, name, year,
        months: Array.from({ length: 12 }, (_, i) => ({ month: CONFIG.MONTHS[i], touristArrivals: null, overnightStays: null, occupancyRate: null })),
        totalOvernightStays: null,
        totalArrivals: null,
        arrivalsDomestic: null,
        arrivalsForeign: null,
        avgStayDuration: null,
        averageLengthOfStay: null,
        tourismGrowth: null,
        _hasMissing: false,
        _monthCount: 0,
      });
    }
    return byRegionYear.get(key);
  };

  const ingest = (r, geoLevel) => {
    const code = String(r.region_code || '').trim();
    const name = String(r.region_name || '').trim() || code;
    const year = Number(r.year);
    const mi = monthIndexFromCode(r.month);
    if (!code || !Number.isFinite(year) || mi == null) return;
    yearsSet.add(year);
    const rec = upsert(geoLevel, code, name, year);
    const val = toNumberOrNull(r.overnight_stays);
    rec.months[mi].overnightStays = val; // null preserved
    rec._monthCount += 1;
    if (val == null) rec._hasMissing = true;
  };

  regional.forEach(r => ingest(r, 'nuts2'));
  national.forEach(r => ingest(r, 'national'));

  // finalize totals (null stays null if missing)
  for (const rec of byRegionYear.values()) {
    const vals = rec.months.map(m => m.overnightStays);
    const anyMissing = vals.some(v => v == null);
    const sum = vals.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0);
    // If all 12 present -> numeric total; if some missing -> keep total as null to avoid implying completeness.
    rec.totalOvernightStays = anyMissing ? null : sum;
    rec._hasMissing = anyMissing;
  }

  const arrivalsByKey = new Map(); // key: geo|code|year|residence
  arrivalsRows.forEach(r => {
    const code = String(r.region_code || '').trim();
    const geoLevel = r.geo_level === 'national' && code === 'RO' ? 'national' : 'nuts2';
    const year = Number(r.year);
    const residence = String(r.residence || '').trim().toUpperCase();
    if (!code || !Number.isFinite(year) || !['TOTAL', 'DOM', 'FOR'].includes(residence)) return;
    yearsSet.add(year);
    arrivalsByKey.set(`${geoLevel}|${code}|${year}|${residence}`, toNumberOrNull(r.arrivals));
  });

  const accommodationTypes = ['I551', 'I552', 'I553', 'I551-I553'];
  const arrivalsAccommodationByKey = new Map(); // key: geo|code|year|residence|accommodation
  arrivalsAccommodationRows.forEach(r => {
    const code = String(r.region_code || '').trim();
    const geoLevel = r.geo_level === 'national' && code === 'RO' ? 'national' : 'nuts2';
    const year = Number(r.year);
    const residence = String(r.residence || '').trim().toUpperCase();
    const accommodation = String(r.accommodation_type || '').trim();
    if (!code || !Number.isFinite(year) || !['TOTAL', 'DOM', 'FOR'].includes(residence) || !accommodationTypes.includes(accommodation)) return;
    yearsSet.add(year);
    arrivalsAccommodationByKey.set(`${geoLevel}|${code}|${year}|${residence}|${accommodation}`, toNumberOrNull(r.arrivals));
  });

  const getAccommodation = (geoLevel, code, year, residence, accommodation) =>
    arrivalsAccommodationByKey.get(`${geoLevel}|${code}|${year}|${residence}|${accommodation}`) ?? null;

  const years = Array.from(yearsSet).sort((a,b)=>a-b);
  const meta = {
    source: 'REAL DATA (Eurostat) — annual tourist arrivals and monthly overnight stays; other indicators unavailable or simulated as labeled',
    dataset: 'tour_occ_arn2 + tour_occ_nin2m',
    datasetTitle: 'Arrivals at tourist accommodation establishments by NUTS 2 region (annual) + Nights spent (monthly)',
    provider: 'Eurostat',
    extractionDate: (rows.find(r => r.extraction_date)?.extraction_date) || null,
    unit: (rows.find(r => r.unit)?.unit) || 'NR',
    notes: [
      'Real Eurostat tourist arrivals (tour_occ_arn2) for RO NUTS2 regions and national aggregate (RO), 2022–2025, by residence (TOTAL/DOM/FOR).',
      'Real Eurostat arrivals by accommodation type (I551 hotels, I552 holiday/short-stay, I553 camping, I551-I553 combined) are stored separately and never mixed when calculating totals.',
      'Real Eurostat overnight stays (tour_occ_nin2m) for RO NUTS2 regions and national aggregate (RO), 2022–2025, monthly.',
      'Annual average length of stay = annual overnight stays / annual TOTAL arrivals; calculated only when both are available for the same region/year.',
      'National aggregate is stored separately and is not added to regional totals.',
      'Missing values remain null (displayed as n/a).',
      'Biodiversity/investment indicators remain simulated and are explicitly labeled as simulated where shown.'
    ],
    coverage: { yearsList: years, level: 'nuts2+national', indicators: ['tourist_arrivals', 'arrivals_by_accommodation', 'overnight_stays', 'average_length_of_stay'] }
  };

  // Build dashboard object compatible with existing charts/components.
  // REAL Eurostat arrivals and overnight stays are used for tourism indicators.
  // Biodiversity/protected/population are carried from the simulated baseline ONLY for context and are labeled simulated in UI.
  const counties = {}; // no real county tourism integrated
  (CONFIG.COUNTIES || []).forEach(c => { counties[c.code] = {}; years.forEach(y => { counties[c.code][y] = null; }); });

  const finalize = (rec) => {
    const arrivals = rec.totalArrivals;
    const nights = rec.totalOvernightStays;
    const avgStay = (Number.isFinite(arrivals) && Number.isFinite(nights) && arrivals > 0) ? (nights / arrivals) : null;
    rec.avgStayDuration = avgStay;
    rec.averageLengthOfStay = avgStay;
  };

  const nuts2 = {};
  (CONFIG.NUTS2_REGIONS || []).forEach(r => {
    const yearsObj = {};
    years.forEach(y => {
      const rec = byRegionYear.get(`nuts2|${r.code}|${y}`) || upsert('nuts2', r.code, r.name, y);
      rec.totalArrivals = arrivalsByKey.get(`nuts2|${r.code}|${y}|TOTAL`) ?? null;
      rec.arrivalsDomestic = arrivalsByKey.get(`nuts2|${r.code}|${y}|DOM`) ?? null;
      rec.arrivalsForeign = arrivalsByKey.get(`nuts2|${r.code}|${y}|FOR`) ?? null;
      rec.arrivalsByAccommodation = Object.fromEntries(accommodationTypes.map(acc => [acc, {
        TOTAL: getAccommodation('nuts2', r.code, y, 'TOTAL', acc),
        DOM: getAccommodation('nuts2', r.code, y, 'DOM', acc),
        FOR: getAccommodation('nuts2', r.code, y, 'FOR', acc)
      }]));
      finalize(rec);
      const mock = MOCK_DATA?.nuts2?.[r.code]?.years?.[y] || {};
      yearsObj[y] = {
        year: y,
        totalArrivals: rec.totalArrivals, // REAL Eurostat
        arrivalsDomestic: rec.arrivalsDomestic, // REAL Eurostat
        arrivalsForeign: rec.arrivalsForeign, // REAL Eurostat
        arrivalsByAccommodation: rec.arrivalsByAccommodation, // REAL Eurostat, separate categories
        totalOvernightStays: rec.totalOvernightStays, // REAL Eurostat
        avgStayDuration: rec.avgStayDuration, // derived: annual nights / annual TOTAL arrivals
        averageLengthOfStay: rec.averageLengthOfStay,
        avgOccupancy: null, // unavailable in real mode
        // Simulated context indicators (clearly labeled in UI/banner); not Eurostat tourism data.
        biodiversityIndex: null, // filled after real GBIF bird data loads
        protectedAreaPct: Number.isFinite(mock.protectedAreaPct) ? mock.protectedAreaPct : null,
        tourismGrowth: null, // filled below from real arrivals
        population: (CONFIG.COUNTIES || []).filter(c => c.nuts2 === r.code).reduce((s,c)=>s + (c.population||0), 0) || mock.population || null,
        months: (rec ? rec.months : CONFIG.MONTHS.map(m => ({ month: m, touristArrivals: null, overnightStays: null, occupancyRate: null }))).map(m => ({
          month: m.month,
          touristArrivals: null, // monthly arrivals not integrated
          overnightStays: m.overnightStays, // REAL Eurostat (null preserved)
          occupancyRate: null,
        })),
        source: {
          touristArrivals: 'Eurostat tour_occ_arn2 (real)',
          arrivalsByAccommodation: 'Eurostat tour_occ_arn2 (real; I551/I552/I553/I551-I553 kept separate)',
          overnightStays: 'Eurostat tour_occ_nin2m (real)',
          averageLengthOfStay: 'derived: Eurostat annual overnight stays / annual TOTAL arrivals',
          biodiversityIndex: 'real GBIF occurrence-based exploratory BBI; not abundance',
          protectedAreaPct: 'simulated (mock)'
        }
      };
    });
    // tourismGrowth from real annual TOTAL arrivals (never from PCH_PRE).
    years.forEach((y, idx) => {
      if (idx === 0) { yearsObj[y].tourismGrowth = null; return; }
      const prev = yearsObj[years[idx - 1]]?.totalArrivals;
      const curr = yearsObj[y]?.totalArrivals;
      yearsObj[y].tourismGrowth = (Number.isFinite(prev) && Number.isFinite(curr) && prev !== 0) ? ((curr / prev) - 1) * 100 : null;
    });
    nuts2[r.code] = { code: r.code, name: r.name, counties: r.counties, years: yearsObj };
  });

  const nationalOut = {};
  years.forEach(y => {
    const rec = byRegionYear.get(`national|RO|${y}`) || upsert('national', 'RO', 'Romania', y);
    rec.totalArrivals = arrivalsByKey.get(`national|RO|${y}|TOTAL`) ?? null;
    rec.arrivalsDomestic = arrivalsByKey.get(`national|RO|${y}|DOM`) ?? null;
    rec.arrivalsForeign = arrivalsByKey.get(`national|RO|${y}|FOR`) ?? null;
    rec.arrivalsByAccommodation = Object.fromEntries(accommodationTypes.map(acc => [acc, {
      TOTAL: getAccommodation('national', 'RO', y, 'TOTAL', acc),
      DOM: getAccommodation('national', 'RO', y, 'DOM', acc),
      FOR: getAccommodation('national', 'RO', y, 'FOR', acc)
    }]));
    finalize(rec);
    const mockN = MOCK_DATA?.national?.[y] || {};
    nationalOut[y] = {
      year: y,
      totalArrivals: rec.totalArrivals,
      arrivalsDomestic: rec.arrivalsDomestic,
      arrivalsForeign: rec.arrivalsForeign,
      arrivalsByAccommodation: rec.arrivalsByAccommodation,
      totalOvernightStays: rec.totalOvernightStays, // REAL Eurostat national aggregate (separate)
      avgStayDuration: rec.avgStayDuration,
      averageLengthOfStay: rec.averageLengthOfStay,
      avgOccupancy: null,
      biodiversityIndex: null, // filled after real GBIF bird data loads
      protectedAreaPct: Number.isFinite(mockN.protectedAreaPct) ? mockN.protectedAreaPct : null, // simulated
      tourismGrowth: null,
      population: null, // real population comes from Eurostat county annual overlay when available
      months: (rec ? rec.months : CONFIG.MONTHS.map(m => ({ month: m, touristArrivals: null, overnightStays: null, occupancyRate: null }))).map(m => ({
        month: m.month,
        touristArrivals: null,
        overnightStays: m.overnightStays, // REAL Eurostat
        occupancyRate: null,
      })),
      source: {
        touristArrivals: 'Eurostat tour_occ_arn2 (real, national aggregate; separate from regional totals)',
        arrivalsByAccommodation: 'Eurostat tour_occ_arn2 (real; I551/I552/I553/I551-I553 kept separate)',
        overnightStays: 'Eurostat tour_occ_nin2m (real, national aggregate; separate from regional totals)',
        averageLengthOfStay: 'derived: Eurostat annual overnight stays / annual TOTAL arrivals (national aggregate)',
          biodiversityIndex: 'real GBIF occurrence-based exploratory BBI; not abundance',
          protectedAreaPct: 'simulated (mock)'
      }
    };
  });
  years.forEach((y, idx) => {
    if (idx === 0) { nationalOut[y].tourismGrowth = null; return; }
    const prev = nationalOut[years[idx - 1]]?.totalArrivals;
    const curr = nationalOut[y]?.totalArrivals;
    nationalOut[y].tourismGrowth = (Number.isFinite(prev) && Number.isFinite(curr) && prev !== 0) ? ((curr / prev) - 1) * 100 : null;
  });

  return {
    metadata: meta,
    counties,
    nuts2,
    national: nationalOut,
    countyMetadata: CONFIG.COUNTIES,
    nuts2Metadata: CONFIG.NUTS2_REGIONS,
  };
}

async function loadCountyAnnualTourism() {
  try {
    const rows = parseCsv(await fetchText(REAL_COUNTY_NIGHTS_ANNUAL_CSV));
    const out = {};
    rows.forEach(r => {
      const county = String(r.county_code || '').trim();
      const year = String(r.year || '').trim();
      const nights = toNumberOrNull(r.overnight_stays);
      const pop = toNumberOrNull(r.population);
      if (!county || !year) return;
      if (!out[county]) out[county] = {};
      out[county][year] = {
        overnightStays: nights,
        population: pop,
        nightsPer1000: (Number.isFinite(nights) && Number.isFinite(pop) && pop > 0) ? (nights / pop) * 1000 : null,
        source: r.source || 'Eurostat tour_occ_nin3 + demo_r_pjanaggr3'
      };
    });
    return out;
  } catch { return {}; }
}

async function loadCountyBodi() {
  try {
    const rows = parseCsv(await fetchText(REAL_BODI_COUNTY_CSV));
    const out = {};
    rows.forEach(r => {
      const county = String(r.county_code || '').trim();
      const year = String(r.year || '').trim();
      if (!county || !year) return;
      if (!out[county]) out[county] = {};
      const insufficient = String(r.insufficient_data).toLowerCase() === 'true';
      out[county][year] = {
        biodiversityIndex: insufficient ? null : toNumberOrNull(r.bodi),
        bodi: toNumberOrNull(r.bodi),
        bodiRecordCount: toNumberOrNull(r.record_count),
        bodiObservedRichness: toNumberOrNull(r.observed_richness),
        bodiRarefiedRichness: toNumberOrNull(r.rarefied_richness),
        bodiRarefiedShannon: toNumberOrNull(r.rarefied_shannon),
        bodiInsufficient: insufficient,
        bodiLowConfidence: String(r.low_confidence).toLowerCase() === 'true',
        bodiReferenceScope: r.reference_scope || 'all_counties_same_year'
      };
    });
    return out;
  } catch { return {}; }
}

async function loadCountySpeciesYear() {
  try {
    const rows = parseCsv(await fetchText(REAL_COUNTY_SPECIES_YEAR_CSV));
    const out = {}; // year -> county -> species -> count
    rows.forEach(r => {
      const county = String(r.county_code || '').trim();
      const year = String(r.year || '').trim();
      const species = String(r.species || '').trim();
      const count = toNumberOrNull(r.record_count) || 0;
      if (!county || !year || !species) return;
      out[year] = out[year] || {};
      out[year][county] = out[year][county] || {};
      out[year][county][species] = (out[year][county][species] || 0) + count;
    });
    return out;
  } catch { return {}; }
}

async function loadCountySpeciesMonthlyExplorer() {
  try {
    const rows = parseCsv(await fetchText(REAL_COUNTY_SPECIES_MONTHLY_EXPLORER_CSV));
    const out = {}; // year -> county -> speciesId(cleaned slug later) -> [12]
    rows.forEach(r => {
      const county = String(r.county_code || '').trim();
      const year = String(r.year || '').trim();
      const month = Number(r.month);
      const species = String(r.species || '').trim();
      const count = toNumberOrNull(r.record_count) || 0;
      if (!county || !year || !species || !Number.isFinite(month) || month < 1 || month > 12) return;
      out[year] = out[year] || {};
      out[year][county] = out[year][county] || {};
      out[year][county][species] = out[year][county][species] || Array(12).fill(0);
      out[year][county][species][month - 1] += count;
    });
    return out;
  } catch { return {}; }
}

export async function loadDashboardData({ source = getDataSource() } = {}) {
  if (source === 'real') {
    const [csvText, arrivalsCsvText, arrivalsAccommodationCsvText, countyAnnual, countyBodi] = await Promise.all([
      fetchText(REAL_TOURISM_CSV),
      fetchText(REAL_ARRIVALS_CSV),
      fetchText(REAL_ARRIVALS_ACCOMMODATION_CSV),
      loadCountyAnnualTourism(),
      loadCountyBodi(),
    ]);
    const data = buildRealDashboardFromEurostat(csvText, arrivalsCsvText, arrivalsAccommodationCsvText);
    const counties = { ...(data.counties || {}) };
    Object.entries(countyAnnual).forEach(([code, years]) => {
      counties[code] = counties[code] || {};
      Object.entries(years).forEach(([year, v]) => {
        counties[code][year] = { ...(counties[code][year] || {}), ...v, year: Number(year) };
      });
    });
    Object.entries(countyBodi).forEach(([code, years]) => {
      counties[code] = counties[code] || {};
      Object.entries(years).forEach(([year, v]) => {
        counties[code][year] = { ...(counties[code][year] || {}), ...v, year: Number(year) };
      });
    });
    data.counties = counties;
    data.sources = { ...(data.sources || {}), countyTourism: 'Eurostat tour_occ_nin3 + demo_r_pjanaggr3 (annual, county)', countyBodi: 'Computed from GBIF county species counts (Hurlbert rarefaction n=100)' };
    return data;
  }
  return MOCK_DATA;
}

export async function loadInsseCountyTourism({ source = getDataSource() } = {}) {
  if (source !== 'real') return [];
  const text = await fetchText(REAL_INSSE_COUNTY_CSV);
  return parseCsv(text).map(r => ({
    ...r,
    geo_level: normalizeGeoLevel(r.geo_level),
    year: Number(r.year),
    month: Number(r.month),
    value: toNumberOrNull(r.value)
  }));
}

function slug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function buildRealBirdData(monthlyRows, regionalRows, metadata, images, datasets, validation) {
  const years = CONFIG.YEARS;
  const speciesTotals = new Map();
  regionalRows.forEach(r => {
    const count = toNumberOrNull(r.occurrence_records) || 0;
    speciesTotals.set(r.species, (speciesTotals.get(r.species) || 0) + count);
  });
  const species = [...speciesTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([raw]) => {
      const scientific = cleanScientificName(raw);
      const image = (images || []).find(e => cleanScientificName(e.scientific_name) === scientific || e.scientific_name === raw);
      return {
        id: slug(scientific),
        common: image?.common_name || scientific,
        scientific,
        photo: image?.image_path || null,
        credit: image?.attribution || null,
        source: image?.source_url || null,
        license: image?.license || null,
        imageSource: image?.image_source || null
      };
    });
  const speciesIndex = new Map();
  [...speciesTotals.keys()].forEach(raw => speciesIndex.set(raw, slug(cleanScientificName(raw))));
  const records = {};
  years.forEach(y => { records[y] = {}; CONFIG.NUTS2_REGIONS.forEach(r => { records[y][r.code] = {}; }); });
  monthlyRows.forEach(r => {
    const sid = speciesIndex.get(r.species);
    if (!sid || !records[r.year]?.[r.region_code]) return;
    const month = Number(r.month) - 1;
    if (!records[r.year][r.region_code][sid]) records[r.year][r.region_code][sid] = CONFIG.MONTHS.map(() => 0);
    records[r.year][r.region_code][sid][month] = toNumberOrNull(r.occurrence_records) || 0;
  });
  return {
    metadata: {
      source: 'REAL GBIF occurrence data — recorded observations, not abundance',
      note: 'Occurrence counts reflect recording effort, not bird populations. Observed richness is not complete species richness. BBI is an exploratory occurrence-based diversity index, not abundance or ecosystem health.',
      doi: metadata?.doi || null,
      extraction_date: metadata?.created || null,
      total_records: metadata?.totalRecords || null
    },
    species,
    records,
    speciesRegional: regionalRows,
    speciesMonthly: monthlyRows,
    datasetsAnnual: datasets,
    validation
  };
}

export async function loadBirdData({ source = getDataSource() } = {}) {
  if (source === 'real') {
    const [monthlyText, regionalText, metadataText, imagesText, datasetsText, validationText, countySpeciesYear, countyMonthlyExplorer] = await Promise.all([
      fetchText(REAL_BIRD_SPECIES_MONTHLY_CSV),
      fetchText(REAL_BIRD_SPECIES_REGIONAL_CSV),
      fetchText(REAL_GBIF_METADATA),
      fetchText(REAL_BIRD_IMAGES),
      fetchText(REAL_BIRD_DATASETS),
      fetchText(REAL_BIRD_VALIDATION),
      loadCountySpeciesYear(),
      loadCountySpeciesMonthlyExplorer(),
    ]);
    const data = buildRealBirdData(
      parseCsv(monthlyText),
      parseCsv(regionalText),
      JSON.parse(metadataText),
      JSON.parse(imagesText),
      parseCsv(datasetsText),
      JSON.parse(validationText)
    );
    // Attach county-level aggregates for selected-county UI (no rarefaction here)
    data.countySpeciesYear = countySpeciesYear;
    // Map monthly explorer by scientific name to species id
    const bySci = new Map(data.species.map(s => [s.scientific, s.id]));
    const countyRecords = {};
    Object.entries(countyMonthlyExplorer || {}).forEach(([year, counties]) => {
      countyRecords[year] = countyRecords[year] || {};
      Object.entries(counties).forEach(([county, speciesMap]) => {
        countyRecords[year][county] = countyRecords[year][county] || {};
        Object.entries(speciesMap).forEach(([scientific, months]) => {
          const sid = bySci.get(cleanScientificName(scientific)) || bySci.get(scientific);
          if (sid) countyRecords[year][county][sid] = months;
        });
      });
    });
    data.countyRecords = countyRecords;
    return data;
  }
  return BIRD_DATA;
}

// Re-export helpers used by existing code; they operate on the loaded dashboard object.
export { getDataForView, getTimeSeries, getMonthlySeries, getBirdKpis, getSpeciesMonthly };