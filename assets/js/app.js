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
import { ReportPage } from './ui/ReportPage.js';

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
let sidebar, toolbar, kpiStrip, reportPage;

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
  reportPage = new ReportPage();

  wireEvents();
  await initCharts();
  try {
    dashboardData = await loadDashboardData({ source: dataSource });
    birdData = await loadBirdData({ source: dataSource });
    window.__ECO_BIRD_DATA__ = birdData;
    if (charts.choropleth) charts.choropleth.setBirdData(birdData);
    if (charts.correlation?.setBirdData) charts.correlation.setBirdData(birdData);
  } catch (error) {
    showDataError(error);
    return;
  }
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  if (!years.includes(currentYear)) currentYear = years[years.length - 1];
  populateSelectors();
  // Ensure startup reflects real default state (not hardcoded HTML defaults).
  const levelSelect = document.getElementById('levelSelect');
  if (levelSelect) levelSelect.value = currentLevel;
  applyViewConfig(currentView);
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
    if (reportPage?.refresh) reportPage.refresh();
  });
  toolbar.on('sidebarToggle', () => sidebar.toggleCollapse());
  toolbar.on('yearChange', (year) => {
    currentYear = year;
    renderForYearChange(year);
  });
  const resetBtn = document.getElementById('resetFiltersBtn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    // Restore exact startup defaults (view stays).
    currentLevel = 'nuts2';
    currentRegion = 'ALL';
    currentYear = (dashboardData?.metadata?.coverage?.yearsList || CONFIG.YEARS).slice(-1)[0] || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    mapIndicatorByView[currentView] = (CONFIG.MAP_INDICATORS_BY_PAGE[currentView] || CONFIG.MAP_INDICATORS_BY_PAGE.overview).default;
    currentIndicator = getIndicatorForView(currentView);

    const levelSelect = document.getElementById('levelSelect');
    if (levelSelect) levelSelect.value = currentLevel;
    updateRegionSelector(currentLevel);
    const regionSelect = document.getElementById('regionSelect');
    if (regionSelect) regionSelect.value = 'ALL';
    if (charts.choropleth) { charts.choropleth.setGeographicLevel('nuts2'); charts.choropleth.setSelectedRegion(null); }
    toolbar.setYear(currentYear, { emit: false });
    applyViewConfig(currentView);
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
  if (birdData) {
    charts.choropleth.setBirdData(birdData);
    if (charts.correlation?.setBirdData) charts.correlation.setBirdData(birdData);
  }

  charts.scatter = new ScatterPlot('scatterPlot');
  charts.multiLine = new MultiLineChart('multiLineChart');
  charts.bubble = new BubbleChart('bubbleChart');
  charts.heatmap = new HeatmapCalendar('heatmapCalendar');
  charts.horizontalBar = new HorizontalBar('horizontalBar');
  charts.correlation = new CorrelationMatrix('correlationMatrix');
}

function initReportCharts() {
  // Reuse existing chart components (no new chart code/types); render into report-embedded canvases.
  charts.reportMultiLine = new MultiLineChart('reportMultiLineChart');
  charts.reportHorizontalBar = new HorizontalBar('reportHorizontalBar');
}

function applyViewConfig(view) {
  const isReport = view === 'report';
  const config = VIEW_CONFIGS[view] || { title: 'Report', subtitle: 'Integrated investment brief and methodology' };

  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  if (pageTitle) pageTitle.textContent = config.title;
  if (pageSubtitle) pageSubtitle.textContent = config.subtitle;

  const dashboardEls = ['kpiStrip', 'chartGrid'];
  dashboardEls.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = isReport ? 'none' : ''; });
  if (reportPage) { if (isReport) reportPage.show(); else reportPage.hide(); }

  // Report view keeps existing dashboard state/filters; hide map indicator controls (not used).
  const indicatorControl = document.getElementById('indicatorSelect')?.closest('.sidebar-section');
  if (indicatorControl) indicatorControl.style.display = isReport ? 'none' : '';

  if (isReport) {
    // Build/reuse report-embedded charts (existing components) once DOM exists.
    if (!charts.reportMultiLine || !charts.reportHorizontalBar) initReportCharts();
    syncChartSubtitles(currentYear);
    return;
  }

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
    // Do not touch report-embedded cards.
    if (card.id === 'reportCardMultiLine' || card.id === 'reportCardHorizontalBar') return;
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

function levelLabel() {
  return currentLevel === 'national' ? 'Romania (national)' : currentLevel === 'nuts2' ? 'NUTS 2 regions' : 'Counties (42)';
}

function selectedScopeLabel() {
  if (currentLevel === 'county' && currentRegion && currentRegion !== 'ALL') {
    const c = CONFIG.COUNTIES.find(x => x.code === currentRegion);
    return c ? `County: ${c.name}` : `County: ${currentRegion}`;
  }
  if (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL') {
    const r = CONFIG.NUTS2_REGIONS.find(x => x.code === currentRegion);
    return r ? `Region: ${r.name}` : `Region: ${currentRegion}`;
  }
  return levelLabel();
}

function syncChartSubtitles(year) {
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  const period = `${years[0]}–${years[years.length - 1]}`;
  const scope = selectedScopeLabel();
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('scatterSubtitle', `${scope} — biodiversity vs tourism (${year}). Selected county highlighted when in county view.`);
  const countySel = currentLevel === 'county' && currentRegion && currentRegion !== 'ALL';
  set('multiLineSubtitle', countySel
    ? `Selected county vs Romania national — yearly arrivals (${period}), selected year ${year}.`
    : `${scope} — yearly arrivals (${period}), selected year ${year}.`);
  set('bubbleSubtitle', `${scope} — protected areas vs tourism, bubble size = BBI (${year}). BBI unavailable at county level.`);
  set('heatmapSubtitle', `Overnight stays by NUTS 2 region and month — ${year} (mock data).`);
  set('horizontalBarSubtitle', `${scope} — composite ecotourism potential score (EIPI, ${year}).`);
  set('correlationSubtitle', `Indicator interdependencies — Pearson correlations across NUTS2-year observations (${period}, simulated mock data).`);
}

function syncMapHeader(indicatorKey, year) {
  const meta = getIndicatorMeta(indicatorKey);
  const scope = levelLabel();
  const titleEl = document.getElementById('choroplethTitle');
  const subEl = document.getElementById('choroplethSubtitle');
  if (titleEl) titleEl.textContent = meta.mapTitle || meta.label;
  const availabilityNote = meta.mapAvailable === false ? ' (unavailable — no validated data)' : '';
  const levelNote = (meta.supportedLevels && !meta.supportedLevels.includes(currentLevel)) ? ' (NUTS2/national data only; county shows n/a)' : '';
  if (subEl) subEl.textContent = `${scope} — ${meta.mapSubtitle || meta.label} (${year})${availabilityNote}${levelNote}`;
  syncChartSubtitles(year);
}

function safeRender(name, fn) {
  try { fn(); } catch (e) { console.error('[render]', name, e); const c = charts[name]; if (c?.hideLoader) try{c.hideLoader();}catch(_){} }
}

function isCardVisible(id) {
  const el = document.getElementById(id);
  return !!(el && el.offsetParent !== null && getComputedStyle(el).display !== 'none');
}

function renderForYearChange(year) {
  // Year-only update: no loaders, no chart reinit, no boundary reload.
  currentYear = year;
  safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, year, currentView, getBirdKpis(birdData, year, currentLevel, currentRegion)));
  if (currentView !== 'report') syncMapHeader(currentIndicator || getIndicatorForView(currentView), year);
  else syncChartSubtitles(year);
  if (isCardVisible('cardChoropleth')) safeRender('choropleth', () => { charts.choropleth?.setYear(year); });
  if (isCardVisible('cardScatter')) safeRender('scatter', () => { charts.scatter?.setView(currentLevel, currentRegion); charts.scatter?.setYear(year); });
  if (isCardVisible('cardMultiLine')) safeRender('multiLine', () => {
    if (!charts.multiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL')
      ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.multiLine.setView(currentLevel, currentRegion);
    charts.multiLine.setRegions(codes, { silent: true });
    charts.multiLine.setYear(year);
  });
  if (isCardVisible('cardBubble')) safeRender('bubble', () => { charts.bubble?.setView(currentLevel, currentRegion); charts.bubble?.setYear(year); });
  if (isCardVisible('cardHeatmap')) safeRender('heatmap', () => { charts.heatmap?.setYear(year); });
  if (isCardVisible('cardHorizontalBar')) safeRender('horizontalBar', () => { charts.horizontalBar?.setView(currentLevel, currentRegion); charts.horizontalBar?.setYear(year); });
  if (isCardVisible('cardCorrelation')) safeRender('correlation', () => { charts.correlation?.setYear(year); });
  if (isCardVisible('cardBirdIntel')) safeRender('bird', () => { window.__ecoYear = year; renderBirdIntel(); });
  // Report embeds (reuse existing components)
  if (isCardVisible('reportCardMultiLine')) safeRender('reportMultiLine', () => {
    if (!charts.reportMultiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL') ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.reportMultiLine.setView(currentLevel, currentRegion); charts.reportMultiLine.setRegions(codes, { silent: true }); charts.reportMultiLine.setYear(year);
  });
  if (isCardVisible('reportCardHorizontalBar')) safeRender('reportHorizontalBar', () => { if (!charts.reportHorizontalBar) return; charts.reportHorizontalBar.setView(currentLevel, currentRegion); charts.reportHorizontalBar.setYear(year); });
}

function renderAll() {
  // Full render (view/level/region/filter change): no blanket loader flash; charts update in place.
  // Only render charts whose cards are currently visible to avoid 0-size canvas initialization.
  const birdKpis = getBirdKpis(birdData, currentYear, currentLevel, currentRegion);
  safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, currentYear, currentView, birdKpis));

  if (currentView !== 'report') syncMapHeader(currentIndicator || getIndicatorForView(currentView), currentYear);
  else syncChartSubtitles(currentYear);
  if (isCardVisible('cardChoropleth')) safeRender('choropleth', () => { if (charts.choropleth) { charts.choropleth.setYear(currentYear); charts.choropleth.render(dashboardData); } });
  if (isCardVisible('cardScatter')) safeRender('scatter', () => { if (charts.scatter) { charts.scatter.setYear(currentYear); charts.scatter.setView(currentLevel, currentRegion); charts.scatter.render(dashboardData); } });
  if (isCardVisible('cardMultiLine')) safeRender('multiLine', () => {
    if (!charts.multiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL')
      ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.multiLine.setView(currentLevel, currentRegion);
    charts.multiLine.setRegions(codes, { silent: true });
    charts.multiLine.setYear(currentYear);
    charts.multiLine.render(dashboardData);
  });
  if (isCardVisible('cardBubble')) safeRender('bubble', () => { if (charts.bubble) { charts.bubble.setYear(currentYear); charts.bubble.setView(currentLevel, currentRegion); charts.bubble.render(dashboardData); } });
  if (isCardVisible('cardHeatmap')) safeRender('heatmap', () => { if (charts.heatmap) { charts.heatmap.setRegion(currentLevel, currentRegion, { silent: true }); charts.heatmap.setYear(currentYear); charts.heatmap.render(dashboardData); } });
  if (isCardVisible('cardHorizontalBar')) safeRender('horizontalBar', () => { if (charts.horizontalBar) { charts.horizontalBar.setYear(currentYear); charts.horizontalBar.setView(currentLevel, currentRegion); charts.horizontalBar.render(dashboardData); } });
  if (isCardVisible('cardCorrelation')) safeRender('correlation', () => { if (charts.correlation) { charts.correlation.setRegion(currentLevel, currentRegion, { silent: true }); charts.correlation.setYear(currentYear); charts.correlation.render(dashboardData); } });
  if (isCardVisible('cardBirdIntel')) safeRender('bird', () => renderBirdIntel());

  // Report embeds (reuse existing components)
  if (isCardVisible('reportCardMultiLine')) safeRender('reportMultiLine', () => {
    if (!charts.reportMultiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL') ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.reportMultiLine.setView(currentLevel, currentRegion); charts.reportMultiLine.setRegions(codes, { silent: true }); charts.reportMultiLine.setYear(currentYear); charts.reportMultiLine.render(dashboardData);
  });
  if (isCardVisible('reportCardHorizontalBar')) safeRender('reportHorizontalBar', () => {
    if (!charts.reportHorizontalBar) return;
    charts.reportHorizontalBar.setView(currentLevel, currentRegion); charts.reportHorizontalBar.setYear(currentYear); charts.reportHorizontalBar.render(dashboardData);
  });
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
  const note = document.getElementById('birdDataNote');
  if (!list || !birdData) return;
  if (!selectedBird) selectedBird = birdData.species[0]?.id || null;
  const year = currentYear;
  const region = (currentLevel === 'nuts2' && currentRegion !== 'ALL') ? currentRegion : 'national';
  const kpis = getBirdKpis(birdData, year, currentLevel, currentRegion);
  const totals = kpis.speciesTotals || {};
  const isCounty = currentLevel === 'county';

  if (note) {
    note.textContent = isCounty
      ? 'County-level bird observations are not available in the simulated dataset (NUTS2 only). Showing n/a for county selection; national/NUTS2 values are not used as a county substitute.'
      : 'Simulated bird observation records (demo only; not GBIF). Observations ≠ population size.';
  }

  list.innerHTML = birdData.species.map(sp => {
    const active = sp.id === selectedBird;
    const obsVal = isCounty ? null : (totals[sp.id] ?? 0);
    const obsLabel = obsVal == null ? 'n/a' : `${Number(obsVal).toLocaleString()} obs. (${year})`;
    const img = `<img src="${sp.photo}" alt="${sp.common}" loading="lazy" onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';" style="width:44px;height:44px;object-fit:cover;border-radius:6px;flex-shrink:0;background:#E8E4D8"><div style="display:none;width:44px;height:44px;border-radius:6px;flex-shrink:0;background:#E8E4D8;color:#5A6A62;align-items:center;justify-content:center;font-size:9px;text-align:center;padding:2px;">No photo</div>`;
    return `<button data-bird="${sp.id}" style="display:flex;gap:10px;align-items:center;padding:8px;border:1px solid ${active?'var(--forest)':'var(--border-light)'};background:${active?'color-mix(in srgb, var(--sage) 18%, var(--white))':'var(--white)'};border-radius:8px;cursor:pointer;text-align:left">
      ${img}
      <div><div style="font-size:13px;color:var(--text-primary);font-weight:600">${sp.common}</div><div style="font-size:11px;color:var(--text-muted);font-style:italic">${sp.scientific}</div><div style="font-size:11px;color:var(--text-muted)">${obsLabel}</div></div>
    </button>`;
  }).join('');
  list.querySelectorAll('[data-bird]').forEach(btn => btn.addEventListener('click', () => { selectedBird = btn.dataset.bird; renderBirdIntel(); }));

  const sp = birdData.species.find(s=>s.id===selectedBird) || birdData.species[0];
  const monthly = getSpeciesMonthly(birdData, year, region, sp.id, currentLevel);
  const months = Array.isArray(monthly) ? monthly : (monthly.months || CONFIG.MONTHS.map(()=>null));
  const unavailable = isCounty || (monthly && monthly.unavailable);
  if (detail) {
    const regionLabel = isCounty
      ? ((CONFIG.COUNTIES.find(c=>c.code===currentRegion)?.name) || 'Selected county')
      : (region === 'national' ? 'Romania (all NUTS2)' : (CONFIG.NUTS2_REGIONS.find(r=>r.code===region)?.name || region));
    const total = unavailable ? null : months.reduce((a,b)=>a+(Number(b)||0),0);
    const totalLabel = total == null ? 'n/a' : total.toLocaleString();
    const credit = sp.credit ? `<div style="margin-top:6px;font-size:11px;color:var(--text-muted)">Photo: ${sp.credit}${sp.source ? ` · <a href="${sp.source}" target="_blank" rel="noopener" style="color:inherit">source</a>` : ''}</div>` : '';
    const img = `<div style="width:120px;flex-shrink:0"><img src="${sp.photo}" alt="${sp.common}" loading="lazy" onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';" style="width:120px;height:90px;object-fit:cover;border-radius:8px;background:#E8E4D8;display:block"><div style="display:none;width:120px;height:90px;border-radius:8px;background:#E8E4D8;color:#5A6A62;align-items:center;justify-content:center;font-size:11px;text-align:center;padding:6px;">Photo unavailable</div></div>`;
    detail.innerHTML = `<div style="display:flex;gap:16px;align-items:flex-start;margin-top:8px;">${img}<div><div style="font-weight:600;color:var(--text-primary)">${sp.common} <span style="font-weight:400;color:var(--text-muted);font-style:italic">(${sp.scientific})</span></div><div style="margin-top:4px;color:var(--text-secondary)">Recorded observations (${year}, ${regionLabel}): <strong>${totalLabel}</strong></div><div style="margin-top:4px;font-size:12px;color:var(--text-muted)">${unavailable ? 'County-level bird observations are not available (simulated NUTS2 dataset). No national fallback shown.' : 'Simulated demo data. Recorded observations do not equal actual population size or migration volume.'}</div>${credit}</div></div>`;
  }

  const canvas = document.getElementById('birdSeasonality');
  if (!canvas || typeof Chart === 'undefined') return;
  const ctx = canvas.getContext('2d');
  const labels = CONFIG.MONTHS;
  const regionLabel = isCounty
    ? ((CONFIG.COUNTIES.find(c=>c.code===currentRegion)?.name) || 'Selected county')
    : (region === 'national' ? 'Romania' : (CONFIG.NUTS2_REGIONS.find(r=>r.code===region)?.name || region));
  const isDark = document.documentElement.classList.contains('dark') || (!document.documentElement.classList.contains('light') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const grid = isDark ? 'rgba(232,228,216,0.08)' : 'rgba(23,61,50,0.08)';
  const muted = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#7A8A82';
  const secondary = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim() || '#4A5D54';
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim() || '#173D32';
  const forest = getComputedStyle(document.documentElement).getPropertyValue('--forest').trim() || '#173D32';
  const chartValues = (isCounty ? CONFIG.MONTHS.map(()=>0) : months);
  const dataset = { label: `${sp.common} observations`, data: chartValues, backgroundColor: isDark ? 'rgba(127,174,147,0.72)' : 'rgba(31,106,90,0.72)', borderColor: forest, borderWidth: 0, borderRadius: 4, maxBarThickness: 28 };
  const title = isCounty
    ? `${sp.common} — county-level bird observations unavailable (${regionLabel})`
    : `${sp.common} — monthly recorded observations (${year}, ${regionLabel})`;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anim = reduceMotion ? { duration: 0 } : { duration: 800, easing: 'easeInOutCubic' };
  if (birdChart) {
    birdChart.data.labels = labels;
    if (birdChart.data.datasets[0]) { Object.assign(birdChart.data.datasets[0], dataset); birdChart.data.datasets[0].data = chartValues; } else { birdChart.data.datasets = [dataset]; }
    birdChart.options.plugins.title = { display: true, text: title, color: primary, font: { size: 12, weight: '500', family: "'Inter', system-ui, sans-serif" } };
    birdChart.options.scales.y.grid.color = grid;
    birdChart.options.scales.y.ticks.color = muted;
    birdChart.options.scales.y.title = { display: true, text: isCounty ? 'No county-level data (n/a)' : 'Recorded observations (simulated)', color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } };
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
        scales:{ y:{ beginAtZero:true, border:{display:false}, grid:{ color:grid }, ticks:{ color: muted }, title:{display:true,text:isCounty ? 'No county-level data (n/a)' : 'Recorded observations (simulated)', color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } } }, x:{ border:{display:false}, grid:{display:false}, ticks:{ color: muted } } }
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