// Configuration constants for ECOINTELLIGENCE Romania
export const CONFIG = {
  // NUTS 2 Regions (8 development regions)
  NUTS2_REGIONS: [
    { code: 'RO11', name: 'Nord-Vest', counties: ['BN', 'BH', 'CJ', 'MM', 'SM', 'SJ'] },
    { code: 'RO12', name: 'Centru', counties: ['AB', 'BV', 'CV', 'HR', 'MS', 'SB'] },
    { code: 'RO21', name: 'Nord-Est', counties: ['BC', 'BT', 'IS', 'NT', 'SV', 'VS'] },
    { code: 'RO22', name: 'Sud-Est', counties: ['BR', 'BZ', 'CT', 'GL', 'TL', 'VN'] },
    { code: 'RO31', name: 'Sud-Muntenia', counties: ['AG', 'CL', 'DB', 'GR', 'IL', 'PH', 'TR'] },
    { code: 'RO32', name: 'București-Ilfov', counties: ['B', 'IF'] },
    { code: 'RO41', name: 'Sud-Vest Oltenia', counties: ['DJ', 'GJ', 'MH', 'OT', 'VL'] },
    { code: 'RO42', name: 'Vest', counties: ['AR', 'CS', 'HD', 'TM'] }
  ],

  // All 41 counties + Bucharest (42 total)
  COUNTIES: [
    { code: 'AB', name: 'Alba', nuts2: 'RO12', population: 325000 },
    { code: 'AR', name: 'Arad', nuts2: 'RO42', population: 410000 },
    { code: 'AG', name: 'Argeș', nuts2: 'RO31', population: 570000 },
    { code: 'BC', name: 'Bacău', nuts2: 'RO21', population: 600000 },
    { code: 'BH', name: 'Bihor', nuts2: 'RO11', population: 550000 },
    { code: 'BN', name: 'Bistrița-Năsăud', nuts2: 'RO11', population: 280000 },
    { code: 'BT', name: 'Botoșani', nuts2: 'RO21', population: 390000 },
    { code: 'BV', name: 'Brașov', nuts2: 'RO12', population: 550000 },
    { code: 'BR', name: 'Brăila', nuts2: 'RO22', population: 280000 },
    { code: 'BZ', name: 'Buzău', nuts2: 'RO22', population: 420000 },
    { code: 'CS', name: 'Caraș-Severin', nuts2: 'RO42', population: 260000 },
    { code: 'CL', name: 'Călărași', nuts2: 'RO31', population: 280000 },
    { code: 'CJ', name: 'Cluj', nuts2: 'RO11', population: 700000 },
    { code: 'CT', name: 'Constanța', nuts2: 'RO22', population: 650000 },
    { code: 'CV', name: 'Covasna', nuts2: 'RO12', population: 200000 },
    { code: 'DB', name: 'Dâmbovița', nuts2: 'RO31', population: 480000 },
    { code: 'DJ', name: 'Dolj', nuts2: 'RO41', population: 600000 },
    { code: 'GL', name: 'Galați', nuts2: 'RO22', population: 500000 },
    { code: 'GR', name: 'Giurgiu', nuts2: 'RO31', population: 260000 },
    { code: 'GJ', name: 'Gorj', nuts2: 'RO41', population: 310000 },
    { code: 'HR', name: 'Harghita', nuts2: 'RO12', population: 300000 },
    { code: 'HD', name: 'Hunedoara', nuts2: 'RO42', population: 380000 },
    { code: 'IL', name: 'Ialomița', nuts2: 'RO31', population: 260000 },
    { code: 'IS', name: 'Iași', nuts2: 'RO21', population: 720000 },
    { code: 'IF', name: 'Ilfov', nuts2: 'RO32', population: 450000 },
    { code: 'MM', name: 'Maramureș', nuts2: 'RO11', population: 450000 },
    { code: 'MH', name: 'Mehedinți', nuts2: 'RO41', population: 240000 },
    { code: 'MS', name: 'Mureș', nuts2: 'RO12', population: 520000 },
    { code: 'NT', name: 'Neamț', nuts2: 'RO21', population: 450000 },
    { code: 'OT', name: 'Olt', nuts2: 'RO41', population: 390000 },
    { code: 'PH', name: 'Prahova', nuts2: 'RO31', population: 700000 },
    { code: 'SM', name: 'Satu Mare', nuts2: 'RO11', population: 330000 },
    { code: 'SJ', name: 'Sălaj', nuts2: 'RO11', population: 210000 },
    { code: 'SB', name: 'Sibiu', nuts2: 'RO12', population: 400000 },
    { code: 'SV', name: 'Suceava', nuts2: 'RO21', population: 600000 },
    { code: 'TR', name: 'Teleorman', nuts2: 'RO31', population: 330000 },
    { code: 'TM', name: 'Timiș', nuts2: 'RO42', population: 650000 },
    { code: 'TL', name: 'Tulcea', nuts2: 'RO22', population: 200000 },
    { code: 'VS', name: 'Vaslui', nuts2: 'RO21', population: 370000 },
    { code: 'VL', name: 'Vâlcea', nuts2: 'RO41', population: 340000 },
    { code: 'VN', name: 'Vrancea', nuts2: 'RO22', population: 320000 },
    { code: 'B', name: 'București', nuts2: 'RO32', population: 1800000 }
  ],

  // Years and months
  YEARS: [2022, 2023, 2024, 2025],
  MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],

  // Color palette for charts
  COLORS: {
    forest: '#173D32',
    forestLight: '#1E4D40',
    sage: '#A8B99A',
    sageLight: '#C4D4B8',
    sageDark: '#8AA07A',
    beige: '#E8E4D8',
    offwhite: '#F7F7F2',
    white: '#FFFFFF',
    // Chart.js categorical palette
    categorical: [
      '#173D32', '#2A5A4E', '#3D7A6B', '#5A9A88', '#7BB8A5',
      '#A8B99A', '#C4D4B8', '#D4E4C8', '#E8E4D8', '#F0EDE5'
    ],
    // Sequential for choropleth
    sequential: [
      '#F7F7F2', '#E8E4D8', '#D4D0C0', '#B8C9A8', '#9AB08A',
      '#7BB8A5', '#5A9A88', '#3D7A6B', '#2A5A4E', '#173D32'
    ],
    // Diverging for correlation
    diverging: [
      '#C0392B', '#E74C3C', '#F39C12', '#F1C40F', '#F7F7F2',
      '#C4D4B8', '#A8B99A', '#8AA07A', '#5A9A88', '#173D32'
    ]
  },

  // Indicators for charts/map/correlation (centralized).
  // Map indicator accessors receive (row, ctx) where ctx: { year, level, regionCode, birdData, dashboardData }.
  // An indicator is map-selectable only when `mapAvailable` is true and its accessor returns real (non-fabricated) values.
  INDICATORS: [
    {
      key: 'biodiversityIndex',
      label: 'Bird Occurrence Diversity Index',
      description: 'Exploratory occurrence-based BODI (0–100) = 0.70*R_norm + 0.30*H_norm. R = observed species richness; H = Shannon diversity from occurrence records. Normalized within compared units only (never against national aggregate). Minimum 30 records required; otherwise "insufficient data." Occurrence records are not abundance.',
      unit: '0–100 (exploratory index)',
      mapTitle: 'Bird Occurrence Diversity Index',
      mapSubtitle: 'Occurrence-based diversity; not abundance or ecosystem health',
      legendTitle: 'Bird Occurrence Diversity Index (BODI)',
      pages: ['overview', 'biodiversity', 'investment'],
      mapAvailable: true,
      supportedLevels: ['national', 'nuts2', 'county'],
      correlation: true,
      dataAccessor: (row) => row?.biodiversityIndex,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'protectedAreaPct',
      label: 'Protected Area Share',
      description: 'Share of protected area (mock %).',
      unit: '%',
      mapTitle: 'Protected Area Share by Region',
      mapSubtitle: 'Protected area share by region',
      legendTitle: 'Protected Area Share',
      pages: ['overview', 'biodiversity', 'investment'],
      mapAvailable: true,
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => row?.protectedAreaPct,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1) + '%'
    },
    {
      key: 'touristArrivals',
      label: 'Tourist Arrivals',
      description: 'Total annual tourist arrivals (Eurostat tour_occ_arn2 in real mode; simulated in mock mode).',
      unit: 'arrivals',
      mapTitle: 'Tourist Arrivals by Region',
      mapSubtitle: 'Annual tourist arrivals by region',
      legendTitle: 'Tourist Arrivals',
      pages: ['overview', 'tourism'],
      mapAvailable: true,
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => row?.totalArrivals,
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString()
    },
    {
      key: 'overnightStays',
      label: 'Overnight Stays',
      description: 'Total overnight stays (annual).',
      unit: 'nights',
      mapTitle: 'Overnight Stays by Region',
      mapSubtitle: 'Annual overnight stays by region',
      legendTitle: 'Overnight Stays',
      pages: ['tourism'],
      mapAvailable: true,
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => row?.totalOvernightStays,
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString()
    },
    {
      key: 'nightsPer1000',
      label: 'Nights per 1,000 inhabitants',
      description: 'Annual overnight stays per 1,000 inhabitants (county).',
      unit: 'nights / 1,000 inhabitants',
      mapTitle: 'Tourism Pressure by County',
      mapSubtitle: 'Annual overnight stays per 1,000 inhabitants',
      legendTitle: 'Nights per 1,000 inhabitants',
      pages: ['tourism'],
      mapAvailable: true,
      supportedLevels: ['county', 'nuts2'],
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => row?.nightsPer1000 ?? (Number.isFinite(row?.totalOvernightStays) && Number.isFinite(row?.population) && row.population > 0 ? (row.totalOvernightStays / row.population) * 1000 : null),
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })
    },
    {
      key: 'accommodationCapacity',
      label: 'Accommodation Capacity',
      description: 'Accommodation capacity (places). Unavailable: no actual yearly capacity field in current dataset; proxy/estimated values are not shown.',
      unit: 'places',
      mapTitle: 'Accommodation Capacity by Region',
      mapSubtitle: 'Accommodation capacity by region',
      legendTitle: 'Accommodation Capacity',
      pages: ['tourism'],
      mapAvailable: false,
      colorScale: 'sequential',
      correlation: true,
      unavailableReason: 'No actual yearly accommodation-capacity field in current dataset (no proxy).',
      dataAccessor: (row) => row?.accommodationCapacity ?? null,
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString()
    },
    {
      key: 'tourismGrowth',
      label: 'Tourism Growth %',
      description: 'Year-over-year change in tourist arrivals: ((arrivals_y / arrivals_y-1) - 1) * 100.',
      unit: '% YoY (arrivals)',
      mapTitle: 'Tourism Growth by Region',
      mapSubtitle: 'Year-over-year tourist arrivals growth by region',
      legendTitle: 'Tourism Growth',
      pages: ['overview', 'tourism'],
      mapAvailable: true,
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => row?.tourismGrowth,
      format: (v) => v == null ? 'n/a' : ((Number(v) >= 0 ? '+' : '') + Number(v).toFixed(1) + '%')
    },
    {
      key: 'tourismIntensity',
      label: 'Tourism Intensity',
      description: 'Tourist arrivals per 1,000 residents: (totalArrivals / population) * 1000.',
      unit: 'arrivals / 1,000 residents',
      mapTitle: 'Tourism Intensity by Region',
      mapSubtitle: 'Tourist arrivals per 1,000 residents',
      legendTitle: 'Tourism Intensity',
      pages: ['tourism'],
      mapAvailable: true,
      colorScale: 'sequential',
      correlation: true,
      dataAccessor: (row) => (row?.totalArrivals != null && row?.population) ? (row.totalArrivals / row.population * 1000) : null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'totalBirdSpecies',
      label: 'Total Bird Species',
      description: 'Number of bird species with >=1 recorded observation in the selected year/area (real GBIF occurrences in real mode; simulated in mock mode). County level unavailable.',
      unit: 'species (recorded)',
      mapTitle: 'Bird Species Recorded by Region',
      mapSubtitle: 'Number of bird species with recorded observations',
      legendTitle: 'Total Bird Species',
      pages: ['biodiversity'],
      mapAvailable: true,
      supportedLevels: ['national', 'nuts2', 'county'],
      dataAccessor: (row, ctx) => {
        const bd = ctx?.birdData; const year = ctx?.year; const level = ctx?.level; const code = ctx?.regionCode;
        if (!bd?.records?.[year]) return null;
        const countSpecies = (regionCode) => {
          const bySp = bd.records[year][regionCode]; if (!bySp) return null;
          return Object.values(bySp).filter(months => (months || []).reduce((a,b)=>a+b,0) > 0).length;
        };
        if (level === 'national') {
          const regs = Object.keys(bd.records[year]);
          const seen = new Set();
          regs.forEach(r => { const bySp = bd.records[year][r] || {}; Object.entries(bySp).forEach(([sp, months]) => { if ((months||[]).reduce((a,b)=>a+b,0) > 0) seen.add(sp); }); });
          return seen.size || null;
        }
        if (level === 'nuts2') return countSpecies(code);
        return null; // county not supported by bird dataset
      },
      format: (v) => v == null ? 'n/a' : String(Math.round(v))
    },
    {
      key: 'birdObservations',
      label: 'Bird Observations',
      description: 'Total recorded bird observations in selected year/area (real GBIF occurrences in real mode; simulated in mock mode; observations != population/migration volume). NUTS2-based.',
      unit: 'observations (recorded)',
      mapTitle: 'Bird Observations by Region',
      mapSubtitle: 'Total recorded bird observations (simulated dataset)',
      legendTitle: 'Bird Observations',
      pages: ['biodiversity'],
      mapAvailable: true,
      supportedLevels: ['national', 'nuts2', 'county'],
      dataAccessor: (row, ctx) => {
        const bd = ctx?.birdData; const year = ctx?.year; const level = ctx?.level; const code = ctx?.regionCode;
        if (!bd?.records?.[year]) return null;
        const sumRegion = (regionCode) => {
          const bySp = bd.records[year][regionCode]; if (!bySp) return null;
          return Object.values(bySp).reduce((s, months) => s + (months || []).reduce((a,b)=>a+b,0), 0);
        };
        if (level === 'national') return Object.keys(bd.records[year]).reduce((s,r)=>s + (sumRegion(r)||0),0);
        if (level === 'nuts2') return sumRegion(code);
        return null; // county not supported
      },
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString()
    },
    {
      key: 'speciesRichness',
      label: 'Species Richness (bird records)',
      description: 'Species richness = number of unique bird species with >=1 recorded observation (from simulated bird observation records). NUTS2/national only. County-level bird observation records are unavailable; simulated county richness values exist in mock data but are not shown here as observation-based richness.',
      unit: 'species (unique, recorded)',
      mapTitle: 'Bird Species Richness by Region',
      mapSubtitle: 'Unique bird species with recorded observations (NUTS2/national)',
      legendTitle: 'Species Richness',
      pages: ['biodiversity'],
      mapAvailable: true,
      supportedLevels: ['national', 'nuts2', 'county'],
      dataAccessor: (row, ctx) => {
        // Use observation-record-based richness for NUTS2/national only.
        const bd = ctx?.birdData; const year = ctx?.year; const level = ctx?.level; const code = ctx?.regionCode;
        if (level === 'county') return null; // county observation records unavailable
        if (Number.isFinite(row?.speciesRichness) && (level === 'nuts2' || level === 'national')) return row.speciesRichness;
        if (!bd?.records?.[year]) return null;
        const countSpecies = (regionCode) => {
          const bySp = bd.records[year][regionCode]; if (!bySp) return null;
          return Object.values(bySp).filter(months => (months || []).reduce((a,b)=>a+b,0) > 0).length;
        };
        if (level === 'national') {
          const regs = Object.keys(bd.records[year]);
          const seen = new Set();
          regs.forEach(r => { const bySp = bd.records[year][r] || {}; Object.entries(bySp).forEach(([sp, months]) => { if ((months||[]).reduce((a,b)=>a+b,0) > 0) seen.add(sp); }); });
          return seen.size || null;
        }
        if (level === 'nuts2') return countSpecies(code);
        return null;
      },
      format: (v) => v == null ? 'n/a' : String(Math.round(v))
    },
    {
      key: 'avgStayDuration',
      label: 'Avg Length of Stay (nights)',
      description: 'Annual average length of stay = annual overnight stays / annual TOTAL tourist arrivals (Eurostat real mode). N/A when either component is unavailable.',
      unit: 'nights',
      mapTitle: 'Average Length of Stay by Region',
      mapSubtitle: 'Annual overnight stays per TOTAL arrival',
      legendTitle: 'Avg Length of Stay',
      pages: ['tourism'],
      mapAvailable: true,
      supportedLevels: ['national', 'nuts2', 'county'],
      colorScale: 'sequential',
      dataAccessor: (row) => row?.averageLengthOfStay ?? row?.avgStayDuration ?? null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'population',
      label: 'Population',
      description: 'Resident population.',
      unit: 'people',
      mapTitle: 'Population by Region',
      mapSubtitle: 'Population by region',
      legendTitle: 'Population',
      pages: [],
      mapAvailable: false,
      colorScale: 'sequential',
      dataAccessor: (row) => row?.population,
      format: (v) => v == null ? 'n/a' : Number(v).toLocaleString()
    },
    // Investment concepts (requested) — disabled until real/validated calculations exist.
    {
      key: 'eipi',
      label: 'EIPI',
      description: 'Ecotourism Investment Potential Index. Not available: requires normalized, validated component formula.',
      unit: 'index',
      mapTitle: 'EIPI by Region',
      mapSubtitle: 'Ecotourism Investment Potential Index',
      legendTitle: 'EIPI',
      pages: ['investment'],
      mapAvailable: false,
      colorScale: 'sequential',
      unavailableReason: 'Not calculated: EIPI requires normalized, validated components and a documented formula.',
      dataAccessor: () => null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'biodiversityPotential',
      label: 'Biodiversity Potential',
      description: 'Biodiversity potential score. Not available: no validated calculation implemented.',
      unit: 'score',
      mapTitle: 'Biodiversity Potential by Region',
      mapSubtitle: 'Biodiversity potential score',
      legendTitle: 'Biodiversity Potential',
      pages: ['investment'],
      mapAvailable: false,
      colorScale: 'sequential',
      unavailableReason: 'Not calculated: no validated biodiversity potential formula implemented.',
      dataAccessor: () => null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'conservationValue',
      label: 'Conservation Value',
      description: 'Conservation value score. Not available: no validated calculation implemented.',
      unit: 'score',
      mapTitle: 'Conservation Value by Region',
      mapSubtitle: 'Conservation value score',
      legendTitle: 'Conservation Value',
      pages: ['investment'],
      mapAvailable: false,
      colorScale: 'sequential',
      unavailableReason: 'Not calculated: no validated conservation value formula implemented.',
      dataAccessor: () => null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    },
    {
      key: 'tourismOpportunity',
      label: 'Tourism Opportunity',
      description: 'Tourism opportunity score. Not available: no validated calculation implemented.',
      unit: 'score',
      mapTitle: 'Tourism Opportunity by Region',
      mapSubtitle: 'Tourism opportunity score',
      legendTitle: 'Tourism Opportunity',
      pages: ['investment'],
      mapAvailable: false,
      colorScale: 'sequential',
      unavailableReason: 'Not calculated: no validated tourism opportunity formula implemented.',
      dataAccessor: () => null,
      format: (v) => v == null ? 'n/a' : Number(v).toFixed(1)
    }
  ],

  // Page-specific map indicator selection.
  // options lists requested indicators in order; unavailable ones are shown disabled (data-integrity).
  MAP_INDICATORS_BY_PAGE: {
    overview: { default: 'biodiversityIndex', options: ['biodiversityIndex', 'touristArrivals', 'tourismGrowth', 'protectedAreaPct'] },
    biodiversity: { default: 'biodiversityIndex', options: ['totalBirdSpecies', 'birdObservations', 'biodiversityIndex', 'speciesRichness'] },
    tourism: { default: 'nightsPer1000', options: ['nightsPer1000', 'touristArrivals', 'overnightStays', 'avgStayDuration', 'accommodationCapacity', 'tourismGrowth', 'tourismIntensity'] },
    investment: { default: 'eipi', options: ['eipi', 'biodiversityPotential', 'conservationValue', 'tourismOpportunity'] }
  },

  // Chart defaults
  CHART_DEFAULTS: {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 750, easing: 'easeOutQuart' },
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0F2820',
        titleColor: '#F7F7F2',
        bodyColor: '#F7F7F2',
        borderColor: '#A8B99A',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 6,
        displayColors: true,
        titleFont: { size: 13, weight: '600' },
        bodyFont: { size: 12, family: 'JetBrains Mono' }
      }
    },
    scales: {
      x: {
        grid: { display: false, drawBorder: false },
        ticks: { color: '#7A8A82', font: { size: 11 } }
      },
      y: {
        grid: { color: '#E0DDD0', drawBorder: false },
        ticks: { color: '#7A8A82', font: { size: 11 } }
      }
    }
  },

  // Random seed for reproducibility
  SEED: 42
};

// Seeded random number generator
export function createSeededRandom(seed = CONFIG.SEED) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// Format numbers
export function formatNumber(num, decimals = 0) {
  if (num >= 1e6) return (num / 1e6).toFixed(decimals) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(decimals) + 'K';
  return num.toFixed(decimals);
}

export function formatCompact(num) {
  if (num === null || num === undefined || !Number.isFinite(Number(num))) return 'n/a';
  return new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short' }).format(Number(num));
}