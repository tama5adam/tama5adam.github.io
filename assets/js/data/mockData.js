// Mock Data Generator for ECOINTELLIGENCE Romania
// Generates realistic but simulated tourism/biodiversity data
// All data is MOCK DATA - clearly labeled as such

import { CONFIG, createSeededRandom } from '../config.js';

const random = createSeededRandom(CONFIG.SEED);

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

  // Base tourism intensity (arrivals per 1000 population)
  let baseIntensity = 200; // default
  if (isCapital) baseIntensity = 1200;
  else if (isCoastal) baseIntensity = 800;
  else if (isMountain) baseIntensity = 450;
  else if (isDelta) baseIntensity = 150;
  else baseIntensity = 180 + gaussianRandom(0, 50);

  // Biodiversity index (0-100)
  let biodiversityBase = 40 + gaussianRandom(0, 12);
  if (isMountain) biodiversityBase += 20;
  if (isDelta) biodiversityBase += 15;
  biodiversityBase = clamp(biodiversityBase, 20, 95);

  // Protected area percentage
  let protectedBase = 10 + Math.abs(gaussianRandom(0, 8));
  if (isMountain) protectedBase += 15;
  if (isDelta) protectedBase += 20;
  protectedBase = clamp(protectedBase, 2, 55);

  // Accommodation capacity per 1000 population
  let capacityBase = baseIntensity * 0.15 + gaussianRandom(0, 5);

  return {
    tourismIntensity: baseIntensity,
    biodiversityIndex: biodiversityBase,
    protectedAreaPct: protectedBase,
    accommodationCapacityBase: capacityBase,
    // Yearly growth trends
    tourismGrowthTrend: gaussianRandom(0.03, 0.02), // ~3% base growth
    biodiversityTrend: gaussianRandom(0.005, 0.003)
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
function generateCountyData(county, base) {
  const seasonality = generateSeasonality(county);
  const yearlyData = {};

  CONFIG.YEARS.forEach((year, yearIdx) => {
    // Year-over-year growth
    const growthFactor = Math.pow(1 + base.tourismGrowthTrend, yearIdx);
    const biodiversityFactor = 1 + base.biodiversityTrend * yearIdx;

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
    const biodiversityIndex = clamp(base.biodiversityIndex * biodiversityFactor + gaussianRandom(0, 1), 20, 95);
    const protectedAreaPct = clamp(base.protectedAreaPct + gaussianRandom(0, 0.5), 2, 55);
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
      biodiversityIndex,
      protectedAreaPct,
      tourismGrowth,
      population: Math.round(county.population * Math.pow(1.001, yearIdx))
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

  CONFIG.COUNTIES.forEach(county => {
    countyBases[county.code] = generateCountyBase(county);
    countyData[county.code] = generateCountyData(county, countyBases[county.code]);
  });

  // Aggregate to NUTS 2 regions
  const nuts2Data = {};
  CONFIG.NUTS2_REGIONS.forEach(region => {
    const regionCounties = region.counties.map(c => countyData[c]);
    const years = {};

    CONFIG.YEARS.forEach(year => {
      const yearData = regionCounties.map(c => c[year]);
      years[year] = {
        year,
        totalArrivals: yearData.reduce((s, d) => s + d.totalArrivals, 0),
        totalOvernightStays: yearData.reduce((s, d) => s + d.totalOvernightStays, 0),
        avgOccupancy: yearData.reduce((s, d) => s + d.avgOccupancy, 0) / yearData.length,
        biodiversityIndex: yearData.reduce((s, d) => s + d.biodiversityIndex, 0) / yearData.length,
        protectedAreaPct: yearData.reduce((s, d) => s + d.protectedAreaPct, 0) / yearData.length,
        tourismGrowth: yearData.reduce((s, d) => s + d.tourismGrowth, 0) / yearData.length,
        population: yearData.reduce((s, d) => s + d.population, 0),
        // Monthly aggregates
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
    nationalData[year] = {
      year,
      totalArrivals: allCounties.reduce((s, d) => s + d.totalArrivals, 0),
      totalOvernightStays: allCounties.reduce((s, d) => s + d.totalOvernightStays, 0),
      avgOccupancy: allCounties.reduce((s, d) => s + d.avgOccupancy, 0) / allCounties.length,
      biodiversityIndex: allCounties.reduce((s, d) => s + d.biodiversityIndex, 0) / allCounties.length,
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
      methodology: 'Procedurally generated with fixed seed for reproducibility. Includes seasonal patterns, regional differentiation, and consistent cross-indicator relationships.',
      seed: CONFIG.SEED,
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
  if (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') return getAggregatedData(src, 'national', 'ALL', year);
  if (level === 'nuts2') return src.nuts2?.[regionCode]?.years?.[year];
  if (level === 'county') return src.counties?.[regionCode]?.[year];
  return null;
}

// Aggregates from county-level data. Totals are summed. Rates use available denominators;
// where denominators are missing (land area for protected share), we use a population-weighted mean
// to avoid inventing land-area values.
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
  const biodiversityIndex = rows.reduce((a,x)=>a + (x.d.biodiversityIndex||0) * (x.d.population||1), 0) / popSum;
  const tourismGrowth = rows.reduce((a,x)=>a + (x.d.tourismGrowth||0) * (x.d.totalArrivals||1), 0) / (totalArrivals||1);
  return {
    year,
    totalArrivals,
    totalOvernightStays,
    avgOccupancy,
    biodiversityIndex,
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