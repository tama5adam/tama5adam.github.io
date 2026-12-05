// Data source adapter. Default: mock. Real mode never falls back to mock.
import { MOCK_DATA, getDataForView, getTimeSeries, getMonthlySeries } from './mockData.js';
import { BIRD_DATA, getBirdKpis, getSpeciesMonthly } from './birdData.js';

export function getDataSource() {
  const params = new URLSearchParams(window.location.search);
  const source = (params.get('data') || 'mock').toLowerCase();
  return source === 'real' ? 'real' : 'mock';
}

function unavailableError(kind, path) {
  const err = new Error(`Real ${kind} data is unavailable (${path}). Real mode does not fall back to mock data.`);
  err.code = 'REAL_DATA_UNAVAILABLE';
  return err;
}

async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw unavailableError('dataset', path);
  return res.json();
}

function assertDashboardShape(data, path) {
  const required = ['metadata', 'national', 'nuts2', 'counties', 'nuts2Metadata', 'countyMetadata'];
  const missing = required.filter(k => !(k in (data || {})));
  if (missing.length) {
    const err = new Error(`Real dashboard dataset is invalid (${path}): missing ${missing.join(', ')}`);
    err.code = 'REAL_DATA_INVALID';
    throw err;
  }
  return data;
}

export async function loadDashboardData({ source = getDataSource() } = {}) {
  if (source === 'real') {
    const path = 'data/frontend/real/dashboard.json';
    const data = await fetchJson(path);
    return assertDashboardShape(data, path);
  }
  return MOCK_DATA;
}

export async function loadBirdData({ source = getDataSource() } = {}) {
  if (source === 'real') {
    const path = 'data/frontend/real/birds.json';
    const data = await fetchJson(path);
    if (!data || !data.records || !data.species) {
      const err = new Error(`Real bird dataset is invalid (${path}): missing records/species`);
      err.code = 'REAL_DATA_INVALID';
      throw err;
    }
    return data;
  }
  return BIRD_DATA;
}

// Re-export helpers used by existing code; they operate on the loaded dashboard object.
export { getDataForView, getTimeSeries, getMonthlySeries, getBirdKpis, getSpeciesMonthly };
