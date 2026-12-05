// Main Application Entry Point
import { CONFIG } from './config.js';
import { getDataForView } from './data/mockData.js';
import { loadDashboardData, loadBirdData, getDataSource } from './data/dataSource.js';
import { Sidebar } from './ui/Sidebar.js';
import { Toolbar } from './ui/Toolbar.js';
import { KPIStrip } from './ui/KPIStrip.js';
import { ChoroplethMap } from './charts/ChoroplethMap.js';
import { ScatterPlot } from './charts/ScatterPlot.js';
import { MultiLineChart } from './charts/MultiLineChart.js';
import { BubbleChart } from './charts/BubbleChart.js';
import { HeatmapCalendar } from './charts/HeatmapCalendar.js';
import { HorizontalBar } from './charts/HorizontalBar.js';
import { CorrelationMatrix } from './charts/CorrelationMatrix.js';
import { getBirdKpis, getSpeciesMonthly } from './data/birdData.js';
import { destroyAllCharts, resizeAllCharts } from './charts/ChartBase.js';

// Chart instances
const charts = {
  choropleth: null,
  scatter: null,
  multiLine: null,
  bubble: null,
  heatmap: null,
  horizontalBar: null,
  correlation: null
};

// UI components
let sidebar, toolbar, kpiStrip;

// State
let currentView = 'overview';
let currentLevel = 'nuts2';
let currentRegion = 'ALL';
let currentYear = CONFIG.YEARS[CONFIG.YEARS.length - 1];
let currentIndicator = 'biodiversityIndex';
const mapIndicatorByView = {
  overview: CONFIG.MAP_INDICATORS_BY_PAGE.overview.default,
  biodiversity: CONFIG.MAP_INDICATORS_BY_PAGE.biodiversity.default,
  tourism: CONFIG.MAP_INDICATORS_BY_PAGE.tourism.default,
  investment: CONFIG.MAP_INDICATORS_BY_PAGE.investment.default
};
let dashboardData = null;
let birdData = null;
const dataSource = getDataSource();

// View configurations - what each view emphasizes
const VIEW_CONFIGS = {
  overview: {
    title: 'Overview',
    subtitle: 'Key indicators across Romania\'s development regions',
    choroplethIndicator: 'biodiversityIndex',
    scatterFocus: 'biodiversity-tourism',
    showHeatmap: true,
    heatmapRegion: 'current'
  },
  biodiversity: {
    title: 'Biodiversity Analysis',
    subtitle: 'Species richness and protected areas by region',
    choroplethIndicator: 'biodiversityIndex',
    scatterFocus: 'biodiversity-protected',
    showHeatmap: false,
    heatmapRegion: 'current'
  },
  tourism: {
    title: 'Tourism & Seasonality',
    subtitle: 'Monthly trends and seasonal patterns',
    choroplethIndicator: 'totalArrivals',
    scatterFocus: 'tourism-growth',
    showHeatmap: true,
    heatmapRegion: 'current'
  },
  investment: {
    title: 'Investment Opportunities',
    subtitle: 'Regional potential for ecotourism development',
    choroplethIndicator: 'biodiversityIndex',
    scatterFocus: 'biodiversity-tourism',
    showHeatmap: false,
    heatmapRegion: 'current'
  }
};

function showDataError(error) {
  console.error('[ECOINTELLIGENCE] Data load failed:', error);
  const main = document.getElementById('main');
  if (main) {
    main.innerHTML = `<div style="padding:24px;margin:24px;border:1px solid #C9A3A3;background:#FFF7F7;color:#5A2A2A;border-radius:8px;">
      <h2 style="margin:0 0 8px 0;font-size:18px;">Data unavailable</h2>
      <p style="margin:0;">${String(error?.message || error)}</p>
      <p style="margin:8px 0 0 0;font-size:12px;color:#6A4A4A;">Mode: <code>${dataSource}</code>. Real mode never falls back to mock data.</p>
    </div>`;
  }
}

// Initialize app
async function initApp() {
  console.log('[ECOINTELLIGENCE] Initializing...', { dataSource });

  sidebar = new Sidebar();
  toolbar = new Toolbar();
  kpiStrip = new KPIStrip();

  wireEvents();
  await initCharts();
  try {
    dashboardData = await loadDashboardData({ source: dataSource });
    birdData = await loadBirdData({ source: dataSource });
    if (charts.choropleth) charts.choropleth.setBirdData(birdData);
  } catch (error) {
    showDataError(error);
    return;
  }
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  if (!years.includes(currentYear)) currentYear = years[years.length - 1];
  populateSelectors();
  renderAll();

  window.addEventListener('resize', debounce(() => {
    resizeAllCharts();
    if (charts.choropleth?.map) charts.choropleth.map.invalidateSize();
  }, 250));

  console.log('[ECOINTELLIGENCE] Ready');
}

function wireEvents() {
  sidebar.on('viewChange', (view) => {
    currentView = view;
    applyViewConfig(view);
    renderAll();
    // Reflow map after visibility/size class changes.
    requestAnimationFrame(() => { charts.choropleth?.resize?.(); charts.choropleth?.render?.(dashboardData); });
  });
  sidebar.on('indicatorChange', (indicator) => {
    const meta = CONFIG.INDICATORS.find(i => i.key === indicator);
    const allowed = new Set((CONFIG.MAP_INDICATORS_BY_PAGE[currentView]?.options) || []);
    if (!meta || !allowed.has(indicator) || meta.mapAvailable === false) return;
    currentIndicator = indicator;
    mapIndicatorByView[currentView] = indicator;
    if (charts.choropleth) charts.choropleth.setIndicator(indicator);
    syncMapHeader(indicator, currentYear);
  });
  sidebar.on('collapseChange', (collapsed) => {
    setTimeout(() => resizeAllCharts(), 300);
  });

  toolbar.on('regionChange', (region) => {
    currentRegion = region;
    if (charts.choropleth) charts.choropleth.setSelectedRegion(region === 'ALL' || region === 'RO' ? null : region);
    renderAll();
  });
  toolbar.on('levelChange', (level) => {
    currentLevel = level;
    updateRegionSelector(level);
    if (charts.choropleth) charts.choropleth.setGeographicLevel(level);
    currentRegion = getDefaultRegionForLevel(level);
    const regionSelect = document.getElementById('regionSelect');
    if (regionSelect) regionSelect.value = currentRegion;
    if (charts.choropleth) charts.choropleth.setSelectedRegion(currentRegion === 'ALL' ? null : currentRegion);
    renderAll();
    syncMapHeader(currentIndicator || getIndicatorForView(currentView), currentYear);
  });
  toolbar.on('export', () => exportDashboard());
  toolbar.on('themeChange', () => {
    // Re-render in place so chart configs pick up theme tokens (no chart recreation).
    renderAll();
    if (charts.choropleth) charts.choropleth.render(dashboardData);
    if (typeof birdChart !== 'undefined' && birdChart) renderBirdIntel();
  });
  toolbar.on('sidebarToggle', () => sidebar.toggleCollapse());
  toolbar.on('yearChange', (year) => {
    currentYear = year;
    renderForYearChange(year);
  });
  const resetBtn = document.getElementById('resetFiltersBtn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    currentLevel = 'national';
    currentRegion = 'RO';
    document.getElementById('levelSelect').value = 'national';
    updateRegionSelector('national');
    const regionSelect = document.getElementById('regionSelect');
    if (regionSelect) regionSelect.value = 'RO';
    if (charts.choropleth) { charts.choropleth.setGeographicLevel('national'); charts.choropleth.setSelectedRegion(null); }
    toolbar.setYear(currentYear, { emit: false });
    renderAll();
  });
}

function getIndicatorOptionsForView(view) {
  const cfg = CONFIG.MAP_INDICATORS_BY_PAGE[view] || CONFIG.MAP_INDICATORS_BY_PAGE.overview;
  return (cfg.options || []).map(key => CONFIG.INDICATORS.find(i => i.key === key)).filter(Boolean);
}

function getIndicatorForView(view) {
  const cfg = CONFIG.MAP_INDICATORS_BY_PAGE[view] || CONFIG.MAP_INDICATORS_BY_PAGE.overview;
  const remembered = mapIndicatorByView[view];
  const allowed = new Set(cfg.options || []);
  const byKey = (k) => CONFIG.INDICATORS.find(i => i.key === k);
  const isUsable = (k) => {
    const meta = byKey(k);
    return !!(meta && allowed.has(k) && meta.mapAvailable !== false);
  };
  if (remembered && isUsable(remembered)) return remembered;
  if (isUsable(cfg.default)) return cfg.default;
  const first = (cfg.options || []).find(isUsable);
  return first || cfg.default;
}

function populateSelectors() {
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  sidebar.updateYearOptions(years);
  toolbar.setYears(years, currentYear);
  sidebar.updateIndicatorOptions(getIndicatorOptionsForView(currentView), currentIndicator);
  toolbar.updateLevelOptions();
  updateRegionSelector('nuts2');
  const regionSelect = document.getElementById('regionSelect');
  if (regionSelect) regionSelect.value = currentRegion;
}

function updateRegionSelector(level) {
  let regions = [];
  if (level === 'national') {
    regions = [{ code: 'RO', name: 'Romania (National)' }];
  } else if (level === 'nuts2') {
    regions = [{ code: 'ALL', name: 'All regions (Romania)' }, ...CONFIG.NUTS2_REGIONS.map(r => ({ code: r.code, name: r.name }))];
  } else {
    regions = [{ code: 'ALL', name: 'All counties (Romania)' }, ...CONFIG.COUNTIES.map(c => ({ code: c.code, name: c.name }))];
  }
  toolbar.updateRegionOptions(regions);
}

function getDefaultRegionForLevel(level) {
  if (level === 'national') return 'RO';
  return 'ALL';
}

async function initCharts() {
  charts.choropleth = new ChoroplethMap('choroplethMap');
  await charts.choropleth.init('/data/boundaries/romania-nuts2.geojson');
  if (birdData) charts.choropleth.setBirdData(birdData);

  charts.scatter = new ScatterPlot('scatterPlot');
  charts.multiLine = new MultiLineChart('multiLineChart');
  charts.bubble = new BubbleChart('bubbleChart');
  charts.heatmap = new HeatmapCalendar('heatmapCalendar');
  charts.horizontalBar = new HorizontalBar('horizontalBar');
  charts.correlation = new CorrelationMatrix('correlationMatrix');
}

function applyViewConfig(view) {
  const config = VIEW_CONFIGS[view];
  if (!config) return;

  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  if (pageTitle) pageTitle.textContent = config.title;
  if (pageSubtitle) pageSubtitle.textContent = config.subtitle;

  const indicator = getIndicatorForView(view);
  currentIndicator = indicator;
  mapIndicatorByView[view] = indicator; // remember resolved (may fall back from unavailable)
  if (charts.choropleth) charts.choropleth.setIndicator(indicator);
  sidebar.updateIndicatorOptions(getIndicatorOptionsForView(view), indicator);
  syncMapHeader(indicator, currentYear);

  const pageCards = {
    overview: ['cardChoropleth','cardScatter','cardMultiLine','cardBubble'],
    biodiversity: ['cardChoropleth','cardScatter','cardBirdIntel'],
    tourism: ['cardChoropleth','cardMultiLine','cardHeatmap'],
    investment: ['cardChoropleth','cardHorizontalBar','cardBubble','cardCorrelation']
  };
  const visible = new Set(pageCards[currentView] || pageCards.overview);
  document.querySelectorAll('.chart-card').forEach(card => {
    card.style.display = visible.has(card.id) ? '' : 'none';
  });
  // Map is prominent on overview/biodiversity, compact (half) on tourism/investment.
  const choropleth = document.getElementById('cardChoropleth');
  if (choropleth) {
    const compact = currentView === 'tourism' || currentView === 'investment';
    choropleth.classList.toggle('map-compact', compact);
    choropleth.classList.toggle('full-width', !compact);
  }
}

function getIndicatorMeta(key) {
  return CONFIG.INDICATORS.find(i => i.key === key) || { key, label: key, unit: '', mapTitle: 'Regional Indicator Map', mapSubtitle: 'Indicator by region', legendTitle: key, format: v => v };
}

function syncMapHeader(indicatorKey, year) {
  const meta = getIndicatorMeta(indicatorKey);
  const levelLabel = currentLevel === 'national' ? 'Romania (national)' : currentLevel === 'nuts2' ? 'NUTS 2 regions' : 'Counties (41 + Bucharest)';
  const titleEl = document.getElementById('choroplethTitle');
  const subEl = document.getElementById('choroplethSubtitle');
  if (titleEl) titleEl.textContent = meta.mapTitle || meta.label;
  const availabilityNote = meta.mapAvailable === false ? ' (unavailable — no validated data)' : '';
  const levelNote = (meta.supportedLevels && !meta.supportedLevels.includes(currentLevel)) ? ' (NUTS2/national data only; county shows n/a)' : '';
  if (subEl) subEl.textContent = `${levelLabel} — ${meta.mapSubtitle || meta.label} (${year})${availabilityNote}${levelNote}`;
}

function safeRender(name, fn) {
  try { fn(); } catch (e) { console.error('[render]', name, e); const c = charts[name]; if (c?.hideLoader) try{c.hideLoader();}catch(_){} }
}

function renderForYearChange(year) {
  // Year-only update: no loaders, no chart reinit, no boundary reload.
  currentYear = year;
  safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, year, currentView, getBirdKpis(birdData, year)));
  syncMapHeader(currentIndicator || getIndicatorForView(currentView), year);
  safeRender('choropleth', () => { charts.choropleth?.setYear(year); });
  safeRender('scatter', () => { charts.scatter?.setYear(year); });
  safeRender('multiLine', () => {
    if (!charts.multiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL')
      ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.multiLine.setRegions(codes, { silent: true });
    charts.multiLine.setYear(year);
  });
  safeRender('bubble', () => { charts.bubble?.setYear(year); });
  safeRender('heatmap', () => { charts.heatmap?.setYear(year); });
  safeRender('horizontalBar', () => { charts.horizontalBar?.setYear(year); });
  safeRender('correlation', () => { charts.correlation?.setYear(year); });
  safeRender('bird', () => { window.__ecoYear = year; renderBirdIntel(); });
}

function renderAll() {
  // Full render (view/level/region/filter change): no blanket loader flash; charts update in place.
  const birdKpis = getBirdKpis(birdData, currentYear);
  safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, currentYear, currentView, birdKpis));

  syncMapHeader(currentIndicator || getIndicatorForView(currentView), currentYear);
  safeRender('choropleth', () => { if (charts.choropleth) { charts.choropleth.setYear(currentYear); charts.choropleth.render(dashboardData); } });
  safeRender('scatter', () => { if (charts.scatter) { charts.scatter.setYear(currentYear); charts.scatter.render(dashboardData); } });
  safeRender('multiLine', () => {
    if (!charts.multiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL')
      ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.multiLine.setRegions(codes, { silent: true });
    charts.multiLine.setYear(currentYear);
    charts.multiLine.render(dashboardData);
  });
  safeRender('bubble', () => { if (charts.bubble) { charts.bubble.setYear(currentYear); charts.bubble.render(dashboardData); } });
  safeRender('heatmap', () => { if (charts.heatmap) { charts.heatmap.setRegion(currentLevel, currentRegion, { silent: true }); charts.heatmap.setYear(currentYear); charts.heatmap.render(dashboardData); } });
  safeRender('horizontalBar', () => { if (charts.horizontalBar) { charts.horizontalBar.setYear(currentYear); charts.horizontalBar.render(dashboardData); } });
  safeRender('correlation', () => { if (charts.correlation) { charts.correlation.setRegion(currentLevel, currentRegion, { silent: true }); charts.correlation.setYear(currentYear); charts.correlation.render(dashboardData); } });
  safeRender('bird', () => renderBirdIntel());
}

function exportDashboard() {
  const exportData = {
    timestamp: new Date().toISOString(),
    view: currentView,
    level: currentLevel,
    region: currentRegion,
    year: currentYear,
    indicator: currentIndicator,
    data: getDataForView(dashboardData, currentLevel, currentRegion, currentYear),
    kpis: kpiStrip.kpis
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ecointelligence-${currentView}-${currentLevel}-${currentRegion}-${currentYear}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

let birdChart = null;
let selectedBird = null;

function renderBirdIntel() {
  const list = document.getElementById('birdSpeciesList');
  const detail = document.getElementById('birdSpeciesDetail');
  if (!list || !birdData) return;
  if (!selectedBird) selectedBird = birdData.species[0]?.id || null;
  const year = currentYear;
  const region = (currentLevel === 'nuts2' && currentRegion !== 'ALL') ? currentRegion : 'national';
  const kpis = getBirdKpis(birdData, year);
  const totals = kpis.speciesTotals || {};
  list.innerHTML = birdData.species.map(sp => {
    const active = sp.id === selectedBird;
    return `<button data-bird="${sp.id}" style="display:flex;gap:10px;align-items:center;padding:8px;border:1px solid ${active?'var(--forest)':'var(--border-light)'};background:${active?'color-mix(in srgb, var(--sage) 18%, var(--white))':'var(--white)'};border-radius:8px;cursor:pointer;text-align:left">
      <img src="${sp.photo}" alt="${sp.common}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;flex-shrink:0">
      <div><div style="font-size:13px;color:var(--text-primary);font-weight:600">${sp.common}</div><div style="font-size:11px;color:var(--text-muted);font-style:italic">${sp.scientific}</div><div style="font-size:11px;color:var(--text-muted)">${(totals[sp.id]||0).toLocaleString()} obs. (${year})</div></div>
    </button>`;
  }).join('');
  list.querySelectorAll('[data-bird]').forEach(btn => btn.addEventListener('click', () => { selectedBird = btn.dataset.bird; renderBirdIntel(); }));

  const sp = birdData.species.find(s=>s.id===selectedBird) || birdData.species[0];
  const months = getSpeciesMonthly(birdData, year, region, sp.id);
  if (detail) {
    const regionLabel = region === 'national' ? 'Romania (all NUTS2)' : (CONFIG.NUTS2_REGIONS.find(r=>r.code===region)?.name || region);
    detail.innerHTML = `<div style="display:flex;gap:16px;align-items:flex-start;margin-top:8px;"><img src="${sp.photo}" alt="${sp.common}" style="width:120px;height:90px;object-fit:cover;border-radius:8px"><div><div style="font-weight:600;color:var(--text-primary)">${sp.common} <span style="font-weight:400;color:var(--text-muted);font-style:italic">(${sp.scientific})</span></div><div style="margin-top:4px;color:var(--text-secondary)">Recorded observations (${year}, ${regionLabel}): <strong>${months.reduce((a,b)=>a+b,0).toLocaleString()}</strong></div><div style="margin-top:4px;font-size:12px;color:var(--text-muted)">Simulated demo data. Recorded observations do not equal actual population size or migration volume.</div></div></div>`;
  }

  const canvas = document.getElementById('birdSeasonality');
  if (!canvas || typeof Chart === 'undefined') return;
  const ctx = canvas.getContext('2d');
  const labels = CONFIG.MONTHS;
  const regionLabel = region === 'national' ? 'Romania' : (CONFIG.NUTS2_REGIONS.find(r=>r.code===region)?.name || region);
  const isDark = document.documentElement.classList.contains('dark') || (!document.documentElement.classList.contains('light') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const grid = isDark ? 'rgba(232,228,216,0.08)' : 'rgba(23,61,50,0.08)';
  const muted = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#7A8A82';
  const secondary = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim() || '#4A5D54';
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim() || '#173D32';
  const forest = getComputedStyle(document.documentElement).getPropertyValue('--forest').trim() || '#173D32';
  const dataset = { label: `${sp.common} observations`, data: months, backgroundColor: isDark ? 'rgba(127,174,147,0.72)' : 'rgba(31,106,90,0.72)', borderColor: forest, borderWidth: 0, borderRadius: 4, maxBarThickness: 28 };
  const title = `${sp.common} — monthly recorded observations (${year}, ${regionLabel})`;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anim = reduceMotion ? { duration: 0 } : { duration: 800, easing: 'easeInOutCubic' };
  if (birdChart) {
    birdChart.data.labels = labels;
    if (birdChart.data.datasets[0]) { Object.assign(birdChart.data.datasets[0], dataset); birdChart.data.datasets[0].data = months; } else { birdChart.data.datasets = [dataset]; }
    birdChart.options.plugins.title = { display: true, text: title, color: primary, font: { size: 12, weight: '500', family: "'Inter', system-ui, sans-serif" } };
    birdChart.options.scales.y.grid.color = grid;
    birdChart.options.scales.y.ticks.color = muted;
    birdChart.options.scales.y.title = { display: true, text: 'Recorded observations (simulated)', color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } };
    birdChart.options.scales.x.ticks.color = muted;
    birdChart.options.scales.x.grid = { display: false };
    birdChart.options.animation = anim;
    birdChart.options.transitions = { active: { animation: anim } };
    birdChart.update(reduceMotion ? 'none' : undefined);
  } else {
    birdChart = new Chart(ctx, {
      type: 'bar',
      data: { labels, datasets: [dataset] },
      options: {
        responsive:true, maintainAspectRatio:false, animation: anim, transitions: { active: { animation: anim } },
        plugins:{ legend:{display:false}, title:{display:true, text:title, color: primary, font: { size: 12, weight: '500', family: "'Inter', system-ui, sans-serif" } }, tooltip: { backgroundColor: isDark ? 'rgba(34,34,32,0.96)' : 'rgba(15,40,32,0.94)', titleColor:'#F7F7F2', bodyColor:'#F7F7F2', borderColor:'rgba(168,185,154,0.35)', borderWidth:1 } },
        scales:{ y:{ beginAtZero:true, border:{display:false}, grid:{ color:grid }, ticks:{ color: muted }, title:{display:true,text:'Recorded observations (simulated)', color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } } }, x:{ border:{display:false}, grid:{display:false}, ticks:{ color: muted } } }
      }
    });
  }
}

function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

document.addEventListener('DOMContentLoaded', initApp);

window.ECOINTELLIGENCE = {
  charts,
  sidebar,
  toolbar,
  kpiStrip,
  state: () => ({ currentView, currentLevel, currentRegion, currentYear, currentIndicator, dataSource }),
  getData: () => dashboardData,
  getBirdData: () => birdData
};