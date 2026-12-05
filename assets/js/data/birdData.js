// SIMULATED bird observation data for frontend demonstration only.
// NOT real GBIF observations. Clearly labeled MOCK DATA.
import { CONFIG, createSeededRandom } from '../config.js';

const rnd = createSeededRandom(CONFIG.SEED + 7);

const SPECIES = [
  { id: 'ciconia-ciconia', common: 'White Stork', scientific: 'Ciconia ciconia', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/White_Stork_%28Ciconia_ciconia%29_%285cropped%29.jpg/320px-White_Stork_%28Ciconia_ciconia%29_%285cropped%29.jpg' },
  { id: 'ardea-cinerea', common: 'Grey Heron', scientific: 'Ardea cinerea', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/Grey_Heron_%28Ardea_cinerea%29-2.jpg/320px-Grey_Heron_%28Ardea_cinerea%29-2.jpg' },
  { id: 'aquila-chrysaetos', common: 'Golden Eagle', scientific: 'Aquila chrysaetos', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Golden_Eagle_in_flight_-_5.jpg/320px-Golden_Eagle_in_flight_-_5.jpg' },
  { id: 'phalacrocorax-carbo', common: 'Great Cormorant', scientific: 'Phalacrocorax carbo', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Phalacrocorax_carbo_Vic.jpg/320px-Phalacrocorax_carbo_Vic.jpg' },
  { id: 'pelecanus-onocrotalus', common: 'Great White Pelican', scientific: 'Pelecanus onocrotalus', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Whitepelican_edit_shadowlift.jpg/320px-Whitepelican_edit_shadowlift.jpg' },
  { id: 'strix-aluco', common: 'Tawny Owl', scientific: 'Strix aluco', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Strix_aluco_3_%28Martin_Mecnarowski%29.jpg/320px-Strix_aluco_3_%28Martin_Mecnarowski%29.jpg' },
  { id: 'merops-apiaster', common: 'European Bee-eater', scientific: 'Merops apiaster', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Gu%C3%AApier_d%27Europe_Merops_apiaster_-_European_Bee-eater_%2848604346216%29.jpg/320px-Gu%C3%AApier_d%27Europe_Merops_apiaster_-_European_Bee-eater_%2848604346216%29.jpg' },
  { id: 'dendrocopos-major', common: 'Great Spotted Woodpecker', scientific: 'Dendrocopos major', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Dendrocopos_major_2_%28Martin_Mecnarowski%29.jpg/320px-Dendrocopos_major_2_%28Martin_Mecnarowski%29.jpg' }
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

function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }

export function generateBirdData() {
  // records[year][regionCode][speciesId][month] = observations
  const records = {};
  CONFIG.YEARS.forEach((year, yi) => {
    records[year] = {};
    CONFIG.NUTS2_REGIONS.forEach(r => {
      records[year][r.code] = {};
      SPECIES.forEach(sp => {
        const base = 8 + rnd()*18;
        const trend = 1 + yi*0.05;
        records[year][r.code][sp.id] = CONFIG.MONTHS.map((m, mi) => {
          const season = SPECIES_SEASON[sp.id][mi];
          const weight = REGION_WEIGHTS[r.code] || 1;
          const noise = 0.75 + rnd()*0.5;
          return Math.round(base * season * weight * trend * noise);
        });
      });
    });
  });
  return { metadata: { source: 'SIMULATED — demo only, not GBIF', note: 'Observation counts are simulated for demonstration. Recorded observations do not equal actual population size or migration volume.' }, species: SPECIES, records };
}

export const BIRD_DATA = generateBirdData();

export function getBirdKpis(data = BIRD_DATA, year = 2025) {
  // Backward compat: getBirdKpis(year)
  if (typeof data === 'number') { year = data; data = BIRD_DATA; }
  const src = data || BIRD_DATA;
  const yearRec = src.records?.[year] || {};
  let totalObs = 0;
  const speciesTotals = {};
  const regionsWithObs = new Set();
  const speciesList = src.species || SPECIES;
  speciesList.forEach(sp => { speciesTotals[sp.id] = 0; });
  Object.entries(yearRec).forEach(([region, bySpecies]) => {
    let regionTotal = 0;
    Object.entries(bySpecies).forEach(([spId, months]) => {
      const sum = months.reduce((a,b)=>a+b,0);
      speciesTotals[spId] += sum;
      totalObs += sum;
      regionTotal += sum;
    });
    if (regionTotal > 0) regionsWithObs.add(region);
  });
  let topId = speciesList[0]?.id;
  Object.entries(speciesTotals).forEach(([id, v]) => { if (v > speciesTotals[topId]) topId = id; });
  const top = speciesList.find(s=>s.id===topId);
  return {
    totalSpecies: speciesList.length,
    totalObservations: totalObs,
    topSpecies: top ? top.common : '—',
    regionsWithObservations: regionsWithObs.size,
    speciesTotals
  };
}

export function getSpeciesMonthly(data = BIRD_DATA, year, regionCode, speciesId) {
  // Backward compat: getSpeciesMonthly(year, regionCode, speciesId)
  if (typeof data === 'number') { speciesId = regionCode; regionCode = year; year = data; data = BIRD_DATA; }
  const src = data || BIRD_DATA;
  const months = CONFIG.MONTHS.map(()=>0);
  const yearRec = src.records?.[year] || {};
  const regions = regionCode === 'national' ? Object.keys(yearRec) : [regionCode];
  regions.forEach(r => {
    const arr = yearRec[r]?.[speciesId];
    if (!arr) return;
    arr.forEach((v,i)=>{ months[i]+=v; });
  });
  return months;
}
