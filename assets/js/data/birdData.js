// SIMULATED bird observation data for frontend demonstration only.
// NOT real GBIF observations. Clearly labeled MOCK DATA.
import { CONFIG, createSeededRandom } from '../config.js';
import { cleanScientificName } from '../utils/speciesNames.js';

const rnd = createSeededRandom(CONFIG.SEED + 7);

const SPECIES = [
  { id: 'ciconia-ciconia', common: 'White Stork', scientific: 'Ciconia ciconia', photo: 'assets/img/birds/white-stork.jpg', credit: 'Carlos Delgado / Wikimedia Commons, CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Ciconia_ciconia_-_01.jpg' },
  { id: 'ardea-cinerea', common: 'Grey Heron', scientific: 'Ardea cinerea', photo: 'assets/img/birds/grey-heron.jpg', credit: 'Bengt Nyman / Wikimedia Commons (Flickr), CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Ardea_cinerea_EM1A2714_(27349354381).jpg' },
  { id: 'aquila-chrysaetos', common: 'Golden Eagle', scientific: 'Aquila chrysaetos', photo: 'assets/img/birds/golden-eagle.jpg', credit: 'Tony Hisgett / Wikimedia Commons (Flickr), CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Golden_Eagle_in_flight_-_5.jpg' },
  { id: 'phalacrocorax-carbo', common: 'Great Cormorant', scientific: 'Phalacrocorax carbo', photo: 'assets/img/birds/great-cormorant.jpg', credit: 'JJ Harrison / Wikimedia Commons, CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Phalacrocorax_carbo_Vic.jpg' },
  { id: 'pelecanus-onocrotalus', common: 'Great White Pelican', scientific: 'Pelecanus onocrotalus', photo: 'assets/img/birds/great-white-pelican.jpg', credit: 'Dakoman / Wikimedia Commons, CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Whitepelican_edit_shadowlift.jpg' },
  { id: 'strix-aluco', common: 'Tawny Owl', scientific: 'Strix aluco', photo: 'assets/img/birds/tawny-owl.jpg', credit: 'Martin Mecnarowski / Wikimedia Commons, CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Strix_aluco_3_(Martin_Mecnarowski).jpg' },
  { id: 'merops-apiaster', common: 'European Bee-eater', scientific: 'Merops apiaster', photo: 'assets/img/birds/european-bee-eater.jpg', credit: 'Dûrzan cîrano / Wikimedia Commons, CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:%C5%9Eahl%C3%BBr-33.jpg' },
  { id: 'dendrocopos-major', common: 'Great Spotted Woodpecker', scientific: 'Dendrocopos major', photo: 'assets/img/birds/great-spotted-woodpecker.jpg', credit: 'Gerry Zambonini / Wikimedia Commons, CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Greater_Spotted_Woodpecker_(41554059345).jpg' }
];

const REGION_WEIGHTS = {
  'RO11': 0.9, 'RO12': 1.1, 'RO21': 1.0, 'RO22': 1.6, 'RO31': 0.7, 'RO32': 0.4, 'RO41': 0.8, 'RO42': 0.9
};
// seasonality peaks by species (month index 0-11)
const SPECIES_SEASON = {
  'ciconia-ciconia':        [0,0,1,4,6,5,4,4,2,0,0,0],
  'ardea-cinerea':          [1,1,2,4,5,5,5,5,4,3,2,1],
  'aquila-chrysaetos':      [2,2,3,3,4,4,4,4,3,3,2,2],
  'phalacrocorax-carbo':    [1,1,2,4,6,6,6,6,5,3,2,1],
  'pelecanus-onocrotalus':  [0,0,1,5,8,8,7,7,5,2,0,0],
  'strix-aluco':            [3,3,3,2,2,2,2,2,3,3,3,3],
  'merops-apiaster':        [0,0,0,2,6,8,8,7,3,0,0,0],
  'dendrocopos-major':      [3,3,4,4,3,3,3,3,4,4,3,3]
};

// Regional ecological suitability by species (deterministic).
// 0 = not present in region (ecologically implausible/absent). >0 = relative suitability multiplier.
// Reflects broad landscapes: mountain (RO12/RO11), wetland-delta/coastal (RO22), urban (RO32), agricultural plains (RO31/RO42/RO21), mixed (RO41).
const SPECIES_REGION_SUITABILITY = {
  'ciconia-ciconia':        { RO11: 0.8, RO12: 0.7, RO21: 1.0, RO22: 1.0, RO31: 1.1, RO32: 0.25, RO41: 0.9, RO42: 1.0 },
  'ardea-cinerea':          { RO11: 0.8, RO12: 0.8, RO21: 1.0, RO22: 1.3, RO31: 0.8, RO32: 0.35, RO41: 0.8, RO42: 0.7 },
  'aquila-chrysaetos':      { RO11: 1.2, RO12: 1.3, RO21: 0.2, RO22: 0.0, RO31: 0.0, RO32: 0.0, RO41: 0.7, RO42: 0.15 },
  'phalacrocorax-carbo':    { RO11: 0.4, RO12: 0.3, RO21: 0.8, RO22: 1.5, RO31: 0.4, RO32: 0.15, RO41: 0.5, RO42: 0.3 },
  'pelecanus-onocrotalus':  { RO11: 0.0, RO12: 0.0, RO21: 0.1, RO22: 1.8, RO31: 0.0, RO32: 0.0, RO41: 0.0, RO42: 0.0 },
  'strix-aluco':            { RO11: 1.1, RO12: 1.2, RO21: 0.9, RO22: 0.7, RO31: 0.6, RO32: 0.3, RO41: 0.8, RO42: 0.7 },
  'merops-apiaster':        { RO11: 0.4, RO12: 0.5, RO21: 0.8, RO22: 1.3, RO31: 1.0, RO32: 0.2, RO41: 0.9, RO42: 0.9 },
  'dendrocopos-major':      { RO11: 1.2, RO12: 1.3, RO21: 1.0, RO22: 0.8, RO31: 0.5, RO32: 0.2, RO41: 0.9, RO42: 0.6 }
};

// Deterministic year modulation for borderline presence (slight variation across years, no random flips).
// Values are small multipliers by year index (2022..2025). A species becomes observed only when
// suitability*yearMod produces >0 and rounded monthly totals exceed 0.
const SPECIES_YEAR_MOD = {
  'ciconia-ciconia':        [1.00, 1.02, 1.04, 1.06],
  'ardea-cinerea':          [1.00, 1.01, 1.03, 1.04],
  'aquila-chrysaetos':      [0.95, 1.00, 1.05, 1.08],
  'phalacrocorax-carbo':    [0.98, 1.00, 1.03, 1.05],
  'pelecanus-onocrotalus':  [0.96, 1.00, 1.04, 1.07],
  'strix-aluco':            [1.00, 1.00, 1.01, 1.02],
  'merops-apiaster':        [0.92, 0.97, 1.02, 1.08],
  'dendrocopos-major':      [1.00, 1.01, 1.01, 1.02]
};

function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }

export function generateBirdData() {
  // records[year][regionCode][speciesId][month] = observations
  // Species presence/absence emerges from deterministic suitability + year modulation + seasonal pattern.
  // Richness is calculated from unique species with >=1 observation (not assigned directly).
  const records = {};
  CONFIG.YEARS.forEach((year, yi) => {
    records[year] = {};
    CONFIG.NUTS2_REGIONS.forEach(r => {
      records[year][r.code] = {};
      SPECIES.forEach(sp => {
        const base = 8 + rnd()*18; // deterministic (seeded) base scale per species-region-year draw order
        const suitability = (SPECIES_REGION_SUITABILITY[sp.id] || {})[r.code] ?? 0;
        const yearMod = (SPECIES_YEAR_MOD[sp.id] || [1,1,1,1])[yi] ?? 1;
        records[year][r.code][sp.id] = CONFIG.MONTHS.map((m, mi) => {
          if (suitability <= 0) return 0; // ecologically absent
          const season = SPECIES_SEASON[sp.id][mi];
          if (season <= 0) return 0;
          const weight = REGION_WEIGHTS[r.code] || 1;
          const noise = 0.78 + rnd()*0.44; // small deterministic noise (seeded), does not create presence
          // Borderline species: low suitability can yield 0 in some years/months after rounding.
          const value = base * season * weight * suitability * yearMod * noise;
          // deterministic floor: very low values become 0 (species not actually observed)
          if (value < 1.2) return 0;
          return Math.round(value);
        });
      });
    });
  });
  return { metadata: { source: 'SIMULATED — demo only, not GBIF', note: 'Observation counts are simulated for demonstration. Species presence/absence and counts vary by region/ecology and year (deterministic, seeded). Recorded observations do not equal actual population size or migration volume.' }, species: SPECIES, records };
}

export const BIRD_DATA = generateBirdData();

// --- BBI (Bird Biodiversity Index) ---
// BBI = 0.70 * R_norm + 0.30 * H_norm
// R = species richness (number of unique species with >=1 observation in the given area/year)
// H = Shannon diversity index computed from species observation counts: H = -sum(p_i * ln(p_i)), p_i = count_i / total
// Normalization (consistent across regions and years, within the simulated NUTS2 dataset):
//   R_norm = R / S_max, where S_max = total species in dataset (8). Range [0,1].
//   H_norm = H / ln(S_max) (Pielou-evenness-scaled Shannon, max when all species equally observed). Range [0,1].
// Returns null when data is insufficient (no observation records / zero total observations).

function shannonFromCounts(countsBySpecies) {
  const values = Object.values(countsBySpecies || {}).filter(v => Number.isFinite(v) && v > 0);
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return { H: null, total: 0, richness: 0 };
  let H = 0;
  for (const c of values) {
    const p = c / total;
    if (p > 0) H -= p * Math.log(p);
  }
  return { H, total, richness: values.length };
}

function aggregateSpeciesCounts(recordsYear, regionCodes) {
  const counts = {};
  if (!recordsYear) return counts;
  for (const code of regionCodes) {
    const bySpecies = recordsYear[code];
    if (!bySpecies) continue;
    for (const [spId, months] of Object.entries(bySpecies)) {
      const sum = (months || []).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
      counts[spId] = (counts[spId] || 0) + sum;
    }
  }
  return counts;
}

export function computeBirdStats(data = BIRD_DATA, year, level = 'national', regionCode = 'RO') {
  const src = data || BIRD_DATA;
  const yearRec = src?.records?.[year];
  const speciesList = src?.species || SPECIES;
  const sMax = speciesList.length || 8;
  if (!yearRec) return { richness: null, shannon: null, bbi: null, rNorm: null, hNorm: null, totalObservations: null, speciesCounts: {}, insufficient: true };

  // County-level bird observation records are unavailable.
  if (level === 'county') {
    return { richness: null, shannon: null, bbi: null, rNorm: null, hNorm: null, totalObservations: null, speciesCounts: {}, insufficient: true, unavailable: true, reason: 'County-level bird observation records unavailable (NUTS2 simulated dataset).' };
  }

  let regionCodes;
  if (level === 'nuts2' && regionCode && regionCode !== 'ALL' && regionCode !== 'RO') regionCodes = [regionCode];
  else regionCodes = Object.keys(yearRec); // national / ALL

  const speciesCounts = aggregateSpeciesCounts(yearRec, regionCodes);
  const { H, total, richness } = shannonFromCounts(speciesCounts);
  if (total <= 0 || H == null) {
    return { richness: 0, shannon: null, bbi: null, rNorm: 0, hNorm: null, totalObservations: 0, speciesCounts, insufficient: true };
  }
  const rNorm = richness / sMax;
  const hNorm = H / Math.log(sMax); // normalized Shannon diversity (scaled by ln(S_max)); max 1 when all species equally observed
  const bbi = (0.70 * rNorm + 0.30 * hNorm) * 100; // 0-100 scale
  return {
    richness,
    shannon: H,
    bbi,
    rNorm,
    hNorm,
    totalObservations: total,
    speciesCounts,
    insufficient: false,
    sMax,
    normalization: { rNorm: `R/${sMax}`, hNorm: `H/ln(${sMax})`, formula: 'BBI = 0.70*R_norm + 0.30*H_norm (scaled 0-100)' }
  };
}

// Precompute BBI for all NUTS2 regions and national, all years (reproducible, from simulated bird dataset).
export function buildBBILookup(data = BIRD_DATA) {
  const src = data || BIRD_DATA;
  const years = CONFIG.YEARS;
  const out = { national: {}, nuts2: {} };
  for (const year of years) {
    out.national[year] = computeBirdStats(src, year, 'national', 'RO');
    for (const r of CONFIG.NUTS2_REGIONS) {
      if (!out.nuts2[r.code]) out.nuts2[r.code] = {};
      out.nuts2[r.code][year] = computeBirdStats(src, year, 'nuts2', r.code);
    }
  }
  return out;
}

export function getBirdKpis(data = BIRD_DATA, year = 2025, level = 'national', regionCode = 'RO') {
  // Backward compat: getBirdKpis(year) or getBirdKpis(data, year)
  if (typeof data === 'number') { year = data; data = BIRD_DATA; level = 'national'; regionCode = 'RO'; }
  if (typeof year === 'string') { regionCode = level; level = year; year = 2025; }
  const src = data || BIRD_DATA;
  const yearRec = src.records?.[year] || {};
  const speciesList = src.species || SPECIES;
  // County-level selection: for ALL counties show national aggregate (Romania). For a specific county, use countySpeciesYear aggregates when available.
  if (level === 'county' && regionCode && regionCode !== 'ALL' && regionCode !== 'RO') {
    const yearMap = src.countySpeciesYear?.[String(year)] || src.countySpeciesYear?.[year] || {};
    const countyMap = yearMap[regionCode];
    if (countyMap) {
      const speciesTotals = {};
      speciesList.forEach(sp => { speciesTotals[sp.id] = 0; });
      let totalObs = 0;
      // countyMap keyed by scientific name (raw). Match by cleaned name.
      const bySci = new Map();
      speciesList.forEach(s => { bySci.set(s.scientific, s.id); bySci.set(cleanScientificName(s.scientific), s.id); });
      Object.entries(countyMap).forEach(([scientific, count]) => {
        const cleaned = cleanScientificName(scientific);
        const sid = bySci.get(cleaned) || bySci.get(scientific);
        const n = Number(count) || 0;
        if (sid) speciesTotals[sid] = (speciesTotals[sid] || 0) + n;
        totalObs += n;
      });
      let topId = null;
      Object.entries(speciesTotals).forEach(([id, v]) => { if (topId == null || v > speciesTotals[topId]) topId = id; });
      const top = speciesList.find(s => s.id === topId);
      const totalSpecies = Object.values(speciesTotals).filter(v => v > 0).length;
      return { totalSpecies, totalObservations: totalObs, topSpecies: totalObs > 0 && top ? top.common : 'n/a', regionsWithObservations: 1, speciesTotals };
    }
    const countyYear = src.countyRecords?.[year]?.[regionCode];
    if (!countyYear) {
      return { totalSpecies: null, totalObservations: null, topSpecies: 'n/a', regionsWithObservations: null, speciesTotals: {}, unavailable: true, reason: 'Bird observation data is not available at county level for this selection.' };
    }
  }
  const regionKeys = (level === 'nuts2' && regionCode && regionCode !== 'ALL' && regionCode !== 'RO')
    ? [regionCode]
    : Object.keys(yearRec);
  let totalObs = 0;
  const speciesTotals = {};
  const regionsWithObs = new Set();
  speciesList.forEach(sp => { speciesTotals[sp.id] = 0; });
  regionKeys.forEach((region) => {
    const bySpecies = yearRec[region];
    if (!bySpecies) return;
    let regionTotal = 0;
    Object.entries(bySpecies).forEach(([spId, months]) => {
      const sum = (months || []).reduce((a,b)=>a+b,0);
      if (speciesTotals[spId] == null) speciesTotals[spId] = 0;
      speciesTotals[spId] += sum;
      totalObs += sum;
      regionTotal += sum;
    });
    if (regionTotal > 0) regionsWithObs.add(region);
  });
  let topId = null;
  Object.entries(speciesTotals).forEach(([id, v]) => { if (topId == null || v > speciesTotals[topId]) topId = id; });
  const top = speciesList.find(s=>s.id===topId);
  const totalSpecies = Object.values(speciesTotals).filter(v => v > 0).length;
  return {
    totalSpecies,
    totalObservations: totalObs,
    topSpecies: totalObs > 0 && top ? top.common : 'n/a',
    regionsWithObservations: regionsWithObs.size,
    speciesTotals
  };
}

export function getSpeciesMonthly(data = BIRD_DATA, year, regionCode, speciesId, level = 'national') {
  // Backward compat: getSpeciesMonthly(year, regionCode, speciesId)
  if (typeof data === 'number') { speciesId = regionCode; regionCode = year; year = data; data = BIRD_DATA; level = 'national'; }
  const src = data || BIRD_DATA;
  const yearRec = src.records?.[year] || {};
  // County level: use monthly explorer table for selected county; if species has no records, return zeros (not unavailable).
  if (level === 'county' && regionCode && regionCode !== 'ALL' && regionCode !== 'RO' && regionCode !== 'national') {
    const countyYear = src.countyRecords?.[year]?.[regionCode] || src.countyRecords?.[String(year)]?.[regionCode];
    if (countyYear) {
      const arr = countyYear[speciesId];
      if (Array.isArray(arr) && arr.length === 12) return arr;
      // species exists in dataset but no records for this county/year
      return { unavailable: false, months: CONFIG.MONTHS.map(()=>0), noRecords: true };
    }
    return { unavailable: true, months: CONFIG.MONTHS.map(()=>null) };
  }
  const months = CONFIG.MONTHS.map(()=>0);
  const regions = (regionCode === 'national' || regionCode === 'RO' || regionCode === 'ALL')
    ? Object.keys(yearRec)
    : [regionCode];
  regions.forEach(r => {
    const arr = yearRec[r]?.[speciesId];
    if (!arr) return;
    arr.forEach((v,i)=>{ months[i] += v; });
  });
  return months;
}
