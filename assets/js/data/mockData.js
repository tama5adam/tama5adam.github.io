// Mock Data Generator for ECOINTELLIGENCE Romania
// Generates realistic but simulated tourism/biodiversity data
// All data is MOCK DATA - clearly labeled as such

import { CONFIG, createSeededRandom } from '../config.js';
import { BIRD_DATA, computeBirdStats } from './birdData.js';

const random = createSeededRandom(CONFIG.SEED);

// Simulated county-level species richness (MODELLED, not bird observation records).
// This is a separate concept from birdData.js observation records (NUTS2/national only).
// It is used only as a county-level illustrative richness signal; it MUST NOT be presented
// as actual county bird observations. County BBI is null because observation records are unavailable.
const BIRD_SPECIES = [
  'ciconia-ciconia','ardea-cinerea','aquila-chrysaetos','phalacrocorax-carbo',
  'pelecanus-onocrotalus','strix-aluco','merops-apiaster','dendrocopos-major'
];
const BIRD_REGION_WEIGHTS = { RO11:0.9, RO12:1.1, RO21:1.0, RO22:1.6, RO31:0.7, RO32:0.4, RO41:0.8, RO42:0.9 };
const BIRD_SPECIES_SEASON = {
  'ciconia-ciconia':[0,0,1,4,6,5,4,4,2,0,0,0],
  'ardea-cinerea':[1,1,2,4,5,5,5,5,4,3,2,1],
  'aquila-chrysaetos':[2,2,3,3,4,4,4,4,3,3,2,2],
  'phalacrocorax-carbo':[1,1,2,4,6,6,6,6,5,3,2,1],
  'pelecanus-onocrotalus':[0,0,1,5,8,8,7,7,5,2,0,0],
  'strix-aluco':[3,3,3,2,2,2,2,2,3,3,3,3],
  'merops-apiaster':[0,0,0,2,6,8,8,7,3,0,0,0],
  'dendrocopos-major':[3,3,4,4,3,3,3,3,4,4,3,3]
};

function buildCountySimulatedRichness() {
  const rnd = createSeededRandom(CONFIG.SEED + 17);
  const byCounty = {};
  CONFIG.COUNTIES.forEach(county => {
    byCounty[county.code] = {};
    const regionW = BIRD_REGION_WEIGHTS[county.nuts2] || 1;
    // County ecological modifier: mountain/delta/coastal/capital get different species pools.
    const isMountain = ['BV','SB','HR','CV','AB','CJ','BN','MM','SV','NT','BC','VS','IS','BT','CS','HD','GJ','VL','PH','AG','MS'].includes(county.code);
    const isDelta = county.code === 'TL';
    const isCoastal = county.code === 'CT';
    const isCapital = county.code === 'B';
    const habitat = clamp(0.45 + (isMountain?0.25:0) + (isDelta?0.35:0) + (isCoastal?0.18:0) - (isCapital?0.2:0) + gaussianRandom(0,0.08), 0.15, 0.98);
    CONFIG.YEARS.forEach((year, yi) => {
      let richness = 0;
      BIRD_SPECIES.forEach(sp => {
        const base = 8 + rnd()*18;
        const trend = 1 + yi*0.05;
        const seasonSum = BIRD_SPECIES_SEASON[sp].reduce((a,b)=>a+b,0);
        // probability-like simulated presence: varies by region, habitat, species, year.
        const expected = base * seasonSum * regionW * trend * (0.35 + habitat);
        // deterministic-ish threshold: some counties/years miss some species
        const presenceNoise = rnd();
        const threshold = clamp(55 / (expected + 1), 0.05, 0.95);
        if (presenceNoise > threshold * (1.05 - habitat*0.35)) richness += 1;
      });
      // Keep within realistic bounds and vary by county/year.
      const floor = isDelta ? 6 : isMountain ? 4 : 2;
      const cap = isDelta ? 8 : isMountain ? 8 : isCapital ? 5 : 7;
      byCounty[county.code][year] = clamp(richness, floor, cap);
    });
  });
  return byCounty;
}

// Helper: Gaussian random (Box-Muller)
function gaussianRandom(mean = 0, stdDev = 1) {
  const u1 = random();
  const u2 = random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return z * stdDev + mean;
}

// Helper: Clamp value
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Generate base characteristics for each county (consistent across years)
function generateCountyBase(county) {
  // Tourism baseline varies by region type
  const nuts2 = CONFIG.NUTS2_REGIONS.find(r => r.code === county.nuts2);
  const isCapital = county.code === 'B';
  const isCoastal = ['CT', 'TL'].includes(county.code);
  const isMountain = ['BV', 'SB', 'HR', 'CV', 'AB', 'CJ', 'BN', 'MM', 'SV', 'NT', 'BC', 'VS', 'IS', 'BT'].includes(county.code);
  const isDelta = ['TL'].includes(county.code);

  // Base tourism intensity (monthly arrivals per 1000 population).
  // Tuned so national totals land around ~10–15M arrivals / ~30M nights per year (simulated).
  let baseIntensity = 30; // default
  if (isCapital) baseIntensity = 145;
  else if (isCoastal) baseIntensity = 105;
  else if (isMountain) baseIntensity = 52;
  else if (isDelta) baseIntensity = 25;
  else baseIntensity = 25 + Math.abs(gaussianRandom(0, 8));

  // Protected area percentage (separate conservation indicator; NOT used in BBI).
  let protectedBase = 10 + Math.abs(gaussianRandom(0, 8));
  if (isMountain) protectedBase += 15;
  if (isDelta) protectedBase += 20;
  protectedBase = clamp(protectedBase, 2, 55);

  // Accommodation capacity per 1000 population
  let capacityBase = baseIntensity * 0.18 + Math.abs(gaussianRandom(0, 3));

  return {
    tourismIntensity: baseIntensity,
    protectedAreaPct: protectedBase,
    accommodationCapacityBase: capacityBase,
    // Yearly growth trend
    tourismGrowthTrend: gaussianRandom(0.03, 0.02) // ~3% base growth
  };
}

// Generate monthly seasonality pattern
function generateSeasonality(county) {
  const isCoastal = ['CT', 'TL'].includes(county.code);
  const isMountain = ['BV', 'SB', 'HR', 'CV', 'AB', 'CJ', 'BN', 'MM', 'SV', 'NT', 'BC', 'VS', 'IS', 'BT'].includes(county.code);
  const isCapital = county.code === 'B';

  // Base monthly multipliers (sum to ~12)
  let pattern;
  if (isCoastal) {
    // Coastal: sharp summer peak
    pattern = [0.3, 0.3, 0.4, 0.6, 0.9, 1.4, 2.2, 2.1, 1.3, 0.7, 0.4, 0.3];
  } else if (isMountain) {
    // Mountain: dual peak (winter + summer)
    pattern = [1.3, 1.4, 0.9, 0.7, 0.8, 1.0, 1.2, 1.3, 0.9, 0.7, 0.6, 1.2];
  } else if (isCapital) {
    // Capital: relatively flat, slight spring/autumn peaks
    pattern = [0.8, 0.7, 0.9, 1.1, 1.2, 1.0, 0.9, 0.9, 1.1, 1.2, 0.9, 1.0];
  } else {
    // Rural: moderate summer peak
    pattern = [0.5, 0.5, 0.6, 0.8, 1.0, 1.3, 1.5, 1.4, 1.0, 0.8, 0.6, 0.5];
  }

  // Add noise
  return pattern.map(p => clamp(p * (1 + gaussianRandom(0, 0.05)), 0.2, 2.5));
}

// Generate data for a single county across all years/months
function generateCountyData(county, base, richnessByYear = {}) {
  const seasonality = generateSeasonality(county);
  const yearlyData = {};

  CONFIG.YEARS.forEach((year, yearIdx) => {
    // Year-over-year growth
    const growthFactor = Math.pow(1 + base.tourismGrowthTrend, yearIdx);

    const months = {};
    CONFIG.MONTHS.forEach((month, monthIdx) => {
      const seasonalMult = seasonality[monthIdx];
      const noise = 1 + gaussianRandom(0, 0.08);

      const arrivals = Math.round(
        county.population * (base.tourismIntensity / 1000) * growthFactor * seasonalMult * noise
      );
      const avgStay = isMountain(county) ? 3.2 : isCoastal(county) ? 4.5 : 2.1;
      const overnightStays = Math.round(arrivals * avgStay * (1 + gaussianRandom(0, 0.05)));
      const capacity = Math.round(county.population * (base.accommodationCapacityBase / 1000) * growthFactor);

      months[month] = {
        year,
        month,
        monthIndex: monthIdx,
        touristArrivals: Math.max(0, arrivals),
        overnightStays: Math.max(0, overnightStays),
        accommodationCapacity: capacity,
        avgStayDuration: clamp(avgStay * (1 + gaussianRandom(0, 0.03)), 1.0, 7.0),
        occupancyRate: clamp(overnightStays / (capacity * 30) * 100, 5, 95)
      };
    });

    const totalArrivals = Object.values(months).reduce((s, m) => s + m.touristArrivals, 0);
    const totalOvernightStays = Object.values(months).reduce((s, m) => s + m.overnightStays, 0);
    const avgOccupancy = Object.values(months).reduce((s, m) => s + m.occupancyRate, 0) / 12;
    const protectedAreaPct = clamp(base.protectedAreaPct + gaussianRandom(0, 0.5), 2, 55);
    // Simulated/modelled county richness (NOT bird observation records). County bird observations unavailable.
    const speciesRichness = (richnessByYear && richnessByYear[year] != null) ? richnessByYear[year] : null;
    // BBI is not computed at county level because underlying bird observation records are unavailable.
    const biodiversityIndex = null;
    const prevYear = yearIdx > 0 ? CONFIG.YEARS[yearIdx - 1] : null;
    const tourismGrowth = yearIdx > 0
      ? ((totalArrivals / yearlyData[prevYear].totalArrivals) - 1) * 100
      : 0;

    yearlyData[year] = {
      year,
      months,
      totalArrivals,
      totalOvernightStays,
      avgOccupancy,
      biodiversityIndex, // null at county level (no county bird observation records)
      speciesRichness, // simulated/modelled only; not an observation record count
      speciesRichnessSource: 'simulated_modelled',
      protectedAreaPct,
      tourismGrowth,
      population: Math.round(county.population * Math.pow(1.001, yearIdx)),
      nightsPer1000: (totalOvernightStays / Math.max(1, Math.round(county.population * Math.pow(1.001, yearIdx)))) * 1000
    };
  });

  return yearlyData;
}

function isMountain(county) {
  return ['BV', 'SB', 'HR', 'CV', 'AB', 'CJ', 'BN', 'MM', 'SV', 'NT', 'BC', 'VS', 'IS', 'BT'].includes(county.code);
}

function isCoastal(county) {
  return ['CT', 'TL'].includes(county.code);
}

// Main export: generate all mock data
export function generateMockData() {
  console.log('[MOCK DATA] Generating simulated data for ECOINTELLIGENCE Romania...');

  const countyBases = {};
  const countyData = {};

  // build county bases first (needed for scaling); county data generated after bird richness is available.
  CONFIG.COUNTIES.forEach(county => {
    countyBases[county.code] = generateCountyBase(county);
  });
  // Simulated/modelled county-level species richness (NOT bird observation records).
  const countyBirdRichness = buildCountySimulatedRichness();
  CONFIG.COUNTIES.forEach(county => {
    countyData[county.code] = generateCountyData(county, countyBases[county.code], countyBirdRichness[county.code]);
  });

  // Aggregate to NUTS 2 regions
  const nuts2Data = {};
  CONFIG.NUTS2_REGIONS.forEach(region => {
    const regionCounties = region.counties.map(c => countyData[c]);
    const years = {};

    CONFIG.YEARS.forEach(year => {
      const yearData = regionCounties.map(c => c[year]);
      // BBI and species richness derived from actual simulated bird observation records (NUTS2).
      // NOT averaged/summed from county simulated richness.
      const birdStats = computeBirdStats(BIRD_DATA, year, 'nuts2', region.code);
      years[year] = {
        year,
        totalArrivals: yearData.reduce((s, d) => s + d.totalArrivals, 0),
        totalOvernightStays: yearData.reduce((s, d) => s + d.totalOvernightStays, 0),
        avgOccupancy: yearData.reduce((s, d) => s + d.avgOccupancy, 0) / yearData.length,
        biodiversityIndex: birdStats.bbi, // BBI (0-100) from bird observation records; null if insufficient
        speciesRichness: birdStats.richness, // unique species with >=1 observation (from records)
        shannonIndex: birdStats.shannon,
        bbiComponents: { R: birdStats.richness, R_norm: birdStats.rNorm, H: birdStats.shannon, H_norm: birdStats.hNorm },
        protectedAreaPct: yearData.reduce((s, d) => s + d.protectedAreaPct, 0) / yearData.length,
        tourismGrowth: yearData.reduce((s, d) => s + d.tourismGrowth, 0) / yearData.length,
        population: yearData.reduce((s, d) => s + d.population, 0),
        // Monthly aggregates (sum tourism; occupancy averaged)
        months: CONFIG.MONTHS.map(month => ({
          month,
          touristArrivals: yearData.reduce((s, d) => s + d.months[month].touristArrivals, 0),
          overnightStays: yearData.reduce((s, d) => s + d.months[month].overnightStays, 0),
          occupancyRate: yearData.reduce((s, d) => s + d.months[month].occupancyRate, 0) / yearData.length
        }))
      };
    });

    nuts2Data[region.code] = {
      code: region.code,
      name: region.name,
      counties: region.counties,
      years
    };
  });

  // National totals
  const nationalData = {};
  CONFIG.YEARS.forEach(year => {
    const allCounties = CONFIG.COUNTIES.map(c => countyData[c.code][year]);
    // National BBI/richness from union of unique species across all NUTS2 observation records.
    const birdStats = computeBirdStats(BIRD_DATA, year, 'national', 'RO');
    nationalData[year] = {
      year,
      totalArrivals: allCounties.reduce((s, d) => s + d.totalArrivals, 0),
      totalOvernightStays: allCounties.reduce((s, d) => s + d.totalOvernightStays, 0),
      avgOccupancy: allCounties.reduce((s, d) => s + d.avgOccupancy, 0) / allCounties.length,
      biodiversityIndex: birdStats.bbi, // BBI from national union of observation records
      speciesRichness: birdStats.richness, // union of unique species (not sum of regional richness)
      shannonIndex: birdStats.shannon,
      bbiComponents: { R: birdStats.richness, R_norm: birdStats.rNorm, H: birdStats.shannon, H_norm: birdStats.hNorm },
      protectedAreaPct: allCounties.reduce((s, d) => s + d.protectedAreaPct, 0) / allCounties.length,
      tourismGrowth: allCounties.reduce((s, d) => s + d.tourismGrowth, 0) / allCounties.length,
      population: allCounties.reduce((s, d) => s + d.population, 0)
    };
  });

  const result = {
    metadata: {
      generatedAt: new Date().toISOString(),
      source: 'MOCK DATA - Simulated for demonstration purposes only',
      disclaimer: 'This data is entirely simulated. Do not use for real decision-making.',
      methodology: 'Procedurally generated with fixed seed for reproducibility. Tourism magnitudes are rescaled to realistic Romanian order (~10–15M arrivals, ~30M overnight stays/year) but remain simulated. Bird Biodiversity Index (BBI) is derived from simulated bird observation records (NUTS2/national): BBI = 0.70*R_norm + 0.30*H_norm, scaled 0-100. R = unique bird species richness (species with >=1 observation). H = Shannon diversity from species observation counts (-sum p_i*ln(p_i)). Normalization: R_norm=R/S_max, H_norm=H/ln(S_max) (normalized Shannon diversity), S_max=8. County-level bird observation records are unavailable; county speciesRichness is a simulated/modelled value only and county BBI is null. Protected-area share is a separate conservation indicator (not used in BBI).',
      bbi: {
        formula: 'BBI = 0.70 * R_norm + 0.30 * H_norm (scaled 0-100)',
        components: {
          R: 'Species richness = number of unique bird species with >=1 recorded observation (year/area).',
          H: "Shannon diversity index H = -sum(p_i * ln(p_i)), p_i = observations of species i / total observations."
        },
        normalization: {
          R_norm: 'R / S_max (S_max = 8 species in simulated dataset)',
          H_norm: 'H / ln(S_max) (normalized Shannon diversity; 1 when all species equally observed)',
          scope: 'Consistent across regions and years (S_max fixed to dataset species count).'
        },
        nullRule: 'Returns null when bird observation data is insufficient/unavailable (e.g., county level or zero observations).',
        reproducible: true
      },
      seed: CONFIG.SEED,
      units: { arrivals: 'count/year', overnightStays: 'nights/year', biodiversityIndex: 'BBI 0-100 (derived from bird richness+Shannon; no protected area)' },
      coverage: {
        counties: CONFIG.COUNTIES.length,
        nuts2Regions: CONFIG.NUTS2_REGIONS.length,
        years: CONFIG.YEARS.length,
        monthsPerYear: CONFIG.MONTHS.length
      }
    },
    counties: countyData,
    nuts2: nuts2Data,
    national: nationalData,
    countyMetadata: CONFIG.COUNTIES,
    nuts2Metadata: CONFIG.NUTS2_REGIONS
  };

  console.log('[MOCK DATA] Generated:', result.metadata.coverage);
  return result;
}

// Export for use in dashboard
export const MOCK_DATA = generateMockData();

// Helper to get data for a specific view
export function getDataForView(data = MOCK_DATA, level, regionCode, year) {
  // Backward compat: getDataForView(level, regionCode, year)
  if (typeof data === 'string') { year = regionCode; regionCode = level; level = data; data = MOCK_DATA; }
  const src = data || MOCK_DATA;
  if (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') return src.national?.[year] || getAggregatedData(src, 'national', 'ALL', year);
  if (level === 'nuts2') {
    if (regionCode === 'ALL') return src.national?.[year] || getAggregatedData(src, 'national', 'ALL', year);
    return src.nuts2?.[regionCode]?.years?.[year] || getAggregatedData(src, 'nuts2', regionCode, year);
  }
  if (level === 'county') {
    if (regionCode === 'ALL') return src.national?.[year] || getAggregatedData(src, 'national', 'ALL', year);
    return src.counties?.[regionCode]?.[year] || null;
  }
  return null;
}

// Aggregates from county-level data. Totals are summed. Rates use available denominators;
// where denominators are missing (land area for protected share), we use a population-weighted mean
// to avoid inventing land-area values.
// NOTE: BBI (biodiversityIndex) is NOT aggregated from county values; it is computed from
// bird observation records at NUTS2/national level. County BBI is null.
export function getAggregatedData(data = MOCK_DATA, level, regionCode, year) {
  // Backward compat: getAggregatedData(level, regionCode, year)
  if (typeof data === 'string') { year = regionCode; regionCode = level; level = data; data = MOCK_DATA; }
  const src = data || MOCK_DATA;
  const countiesMeta = src.countyMetadata || CONFIG.COUNTIES;
  const nuts2Meta = src.nuts2Metadata || CONFIG.NUTS2_REGIONS;
  let counties = [];
  if (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') {
    counties = countiesMeta.map(c => c.code);
  } else if (level === 'nuts2') {
    const r = nuts2Meta.find(x => x.code === regionCode);
    counties = r ? r.counties : [];
  } else {
    counties = [regionCode];
  }
  const rows = counties.map(code => ({ code, meta: countiesMeta.find(c=>c.code===code), d: src.counties?.[code]?.[year] })).filter(x => x.d);
  if (!rows.length) return null;
  const sum = (k) => rows.reduce((a,x)=>a + (x.d[k]||0), 0);
  const popSum = rows.reduce((a,x)=>a + (x.d.population||x.meta?.population||0), 0) || 1;
  const totalArrivals = sum('totalArrivals');
  const totalOvernightStays = sum('totalOvernightStays');
  // occupancy: weighted by overnight stays denominator proxy using monthly capacity
  let occNum = 0, occDen = 0;
  rows.forEach(x => {
    const months = x.d.months ? Object.values(x.d.months) : [];
    months.forEach(m => { occNum += (m.overnightStays||0); occDen += ((m.accommodationCapacity||0) * 30); });
  });
  const avgOccupancy = occDen > 0 ? (occNum / occDen) * 100 : (rows.reduce((a,x)=>a + (x.d.avgOccupancy||0),0)/rows.length);
  // protectedAreaPct: population-weighted mean (land area not available in mock)
  const protectedAreaPct = rows.reduce((a,x)=>a + (x.d.protectedAreaPct||0) * (x.d.population||1), 0) / popSum;
  // BBI/richness from bird observation records (NOT aggregated from county simulated richness).
  const birdStats = (level === 'national' || regionCode === 'ALL' || regionCode === 'RO')
    ? computeBirdStats(BIRD_DATA, year, 'national', 'RO')
    : (level === 'nuts2' ? computeBirdStats(BIRD_DATA, year, 'nuts2', regionCode) : { bbi: null, richness: null, shannon: null, rNorm: null, hNorm: null });
  const biodiversityIndex = birdStats.bbi;
  const speciesRichness = birdStats.richness;
  const tourismGrowth = rows.reduce((a,x)=>a + (x.d.tourismGrowth||0) * (x.d.totalArrivals||1), 0) / (totalArrivals||1);
  return {
    year,
    totalArrivals,
    totalOvernightStays,
    avgOccupancy,
    biodiversityIndex,
    speciesRichness,
    shannonIndex: birdStats.shannon,
    bbiComponents: { R: birdStats.richness, R_norm: birdStats.rNorm, H: birdStats.shannon, H_norm: birdStats.hNorm },
    protectedAreaPct,
    tourismGrowth,
    population: popSum,
    months: CONFIG.MONTHS.map((month, idx) => {
      const mRows = rows.map(x => x.d.months?.[month] || x.d.months?.[idx] || Object.values(x.d.months||{})[idx]).filter(Boolean);
      const tArr = mRows.reduce((a,m)=>a + (m.touristArrivals||0),0);
      const tOver = mRows.reduce((a,m)=>a + (m.overnightStays||0),0);
      const cap = mRows.reduce((a,m)=>a + ((m.accommodationCapacity||0)*30),0);
      return { month, touristArrivals: tArr, overnightStays: tOver, occupancyRate: cap>0 ? (tOver/cap)*100 : 0 };
    })
  };
}

// Helper for time series
export function getTimeSeries(data = MOCK_DATA, level, regionCode, indicator, years = CONFIG.YEARS) {
  if (typeof data === 'string') { years = indicator || CONFIG.YEARS; indicator = regionCode; regionCode = level; level = data; data = MOCK_DATA; }
  const src = data || MOCK_DATA;
  return years.map(year => {
    const d = getDataForView(src, level, regionCode, year);
    return { year, value: d?.[indicator] ?? null };
  }).filter(d => d.value !== null);
}

// Helper for monthly series
export function getMonthlySeries(data = MOCK_DATA, level, regionCode, year, indicator) {
  if (typeof data === 'string') { indicator = year; year = regionCode; regionCode = level; level = data; data = MOCK_DATA; }
  const src = data || MOCK_DATA;
  const d = getDataForView(src, level, regionCode, year);
  if (!d?.months) return [];
  return CONFIG.MONTHS.map((month, idx) => ({
    month,
    monthIndex: idx,
    value: (d.months[idx] || d.months[month])?.[indicator] ?? null
  })).filter(d => d.value !== null);
}