// Main Application Entry Point
import { CONFIG } from './config.js';
import { getDataForView } from './data/mockData.js';
import { loadDashboardData, loadBirdData, getDataSource, setDataSource } from './data/dataSource.js';
import { Sidebar } from './ui/Sidebar.js';
import { Toolbar } from './ui/Toolbar.js';
import { KPIStrip } from './ui/KPIStrip.js';
import { ChoroplethMap } from './charts/ChoroplethMap.js';
import { ScatterPlot } from './charts/ScatterPlot.js';
import { MultiLineChart } from './charts/MultiLineChart.js';
import { BubbleChart } from './charts/BubbleChart.js';
import { HeatmapCalendar } from './charts/HeatmapCalendar.js';
import { HorizontalBar } from './charts/HorizontalBar.js';
import { PieChart } from './charts/PieChart.js';
import { CorrelationMatrix } from './charts/CorrelationMatrix.js';
import { getBirdKpis, getSpeciesMonthly } from './data/birdData.js';
import { buildBbiLookup, applyBbiToDashboard, buildBbiExportData } from './data/bbi.js';
import { speciesPresentation, matchesSpeciesSearch, cleanScientificName } from './utils/speciesNames.js';
import { destroyAllCharts, resizeAllCharts } from './charts/ChartBase.js';
import { ReportPage } from './ui/ReportPage.js';

// Chart instances
const charts = {
  choropleth: null,
  scatter: null,
  multiLine: null,
  bubble: null,
  heatmap: null,
  birdHeatmap: null,
  horizontalBar: null,
  birdSpeciesBar: null,
  accommodationTypesBar: null,
  correlation: null
};

// UI components
let sidebar, toolbar, kpiStrip, reportPage;

// State
let currentView = 'overview';
let currentLevel = 'county';
let currentRegion = 'ALL';
let currentYear = CONFIG.YEARS[CONFIG.YEARS.length - 1];
let currentIndicator = 'biodiversityIndex';
let arrivalsView = 'volume';
let heatmapView = 'seasonal';
let showNationalTrend = false;
let birdHeatmapMetric = 'index';
let birdHeatmapRichness = false;
let dashboardData = null;
let birdData = null;
let dataSource = getDataSource();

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
      <p style="margin:8px 0 0 0;font-size:12px;color:#6A4A4A;">Mode: <code>${dataSource}</code>. Real mode never falls back to mock/simulated data for unavailable indicators.</p>
      <p style="margin:8px 0 0 0;"><button id="switchToMockBtn" style="padding:8px 10px;border:1px solid #999;background:#fff;border-radius:6px;cursor:pointer;">Switch to Simulated data</button></p>
    </div>`;
    const btn = document.getElementById('switchToMockBtn');
    if (btn) btn.addEventListener('click', () => setDataSource('mock'));
  }
}

function updateDataSourceBanner() {
  let el = document.getElementById('dataSourceBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dataSourceBanner';
    el.style.cssText = 'margin:10px 0 0 0;padding:8px 12px;border:1px solid var(--border-light);border-radius:8px;font-size:12px;line-height:1.5;background:var(--white);color:var(--text-secondary);';
    const kpi = document.getElementById('kpiStrip');
    if (kpi && kpi.parentNode) kpi.parentNode.insertBefore(el, kpi);
  }
  const badge = document.getElementById('modeBadge');
  if (badge) {
    const real = dataSource === 'real';
    badge.textContent = real ? 'REAL DATA' : 'SIMULATED';
    badge.style.background = real ? '#EAF3EA' : '#F7F3E8';
    badge.style.color = real ? '#2F6A56' : '#7A5A1A';
    badge.style.borderColor = real ? '#B7D4BF' : '#E6D7A8';
  }
  el.innerHTML = `Birds: GBIF (real). Tourism: Eurostat (real). Investment indicators: not yet available.`;
}

// Initialize app
async function initApp() {
  console.log('[ECOINTELLIGENCE] Initializing...', { dataSource });

  sidebar = new Sidebar();
  toolbar = new Toolbar();
  kpiStrip = new KPIStrip();
  reportPage = new ReportPage();

  wireEvents();
  sidebar.setDataSource(dataSource);
  updateDataSourceBanner();
  await initCharts();
  try {
    dashboardData = await loadDashboardData({ source: dataSource });
    birdData = await loadBirdData({ source: dataSource });
    window.__ECO_BIRD_DATA__ = birdData;
    if (dataSource === 'real') {
      birdData.bbiLookup = buildBbiLookup(birdData);
      applyBbiToDashboard(dashboardData, birdData.bbiLookup);
    }
    if (charts.choropleth) charts.choropleth.setBirdData(birdData);
    if (charts.correlation?.setBirdData) charts.correlation.setBirdData(birdData);
    if (charts.birdSpeciesBar?.setBirdData) charts.birdSpeciesBar.setBirdData(birdData);
    if (charts.birdHeatmap?.setBirdData) charts.birdHeatmap.setBirdData(birdData);
  } catch (error) {
    showDataError(error);
    return;
  }
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  if (!years.includes(currentYear)) currentYear = years[years.length - 1];
  populateSelectors();
  updateDataSourceBanner();
  applyViewConfig(currentView);
  renderAll();

  window.addEventListener('resize', debounce(() => {
    resizeAllCharts();
    if (charts.choropleth?.map) charts.choropleth.map.invalidateSize();
  }, 250));

  console.log('[ECOINTELLIGENCE] Ready');
}

function setRegion(region, { source = 'app' } = {}) {
  const next = region || 'ALL';
  const prev = currentRegion;
  const same = next === prev;
  currentRegion = next;
  const isNuts2 = CONFIG.NUTS2_REGIONS.some(r => r.code === next);
  currentLevel = (next !== 'ALL' && isNuts2) ? 'nuts2' : 'county';
  // Keep dropdown in sync when change came from map/reset/etc.
  if (source !== 'toolbar') {
    const regionSelect = document.getElementById('regionSelect');
    if (regionSelect && regionSelect.value !== next) regionSelect.value = next;
  }
  if (charts.choropleth) {
    charts.choropleth.setGeographicLevel('county');
    charts.choropleth.setSelectedRegion(next === 'ALL' ? null : next);
  }
  // Avoid redundant full render if nothing changed (prevents loops)
  if (same && source !== 'init') return;
  // setSelectedRegion already renders map; render other components
  renderAll({ skipMap: true });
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
    if (!meta || meta.mapAvailable === false) return;
    currentIndicator = indicator;
    if (charts.choropleth) charts.choropleth.setIndicator(indicator);
    syncMapHeader(indicator, currentYear);
  });
  sidebar.on('collapseChange', (collapsed) => {
    setTimeout(() => resizeAllCharts(), 300);
  });

  toolbar.on('regionChange', (region) => {
    setRegion(region, { source: 'toolbar' });
  });
  toolbar.on('export', () => exportDashboard());
  sidebar.on('dataSourceChange', (src) => {
    // Reload via URL/localStorage-backed mode switch (keeps modes separate).
    setDataSource(src);
  });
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
  document.getElementById('arrivalsViewVolume')?.addEventListener('click', () => setArrivalsView('volume'));
  document.getElementById('arrivalsViewComposition')?.addEventListener('click', () => setArrivalsView('composition'));
  document.getElementById('heatmapViewSeasonal')?.addEventListener('click', () => setHeatmapView('seasonal'));
  document.getElementById('heatmapViewVolume')?.addEventListener('click', () => setHeatmapView('volume'));
  document.getElementById('nationalTrendToggle')?.addEventListener('click', () => setNationalTrend(!showNationalTrend));
  document.getElementById('birdSearch')?.addEventListener('input', (e) => { birdSearch = e.target.value || ''; renderBirdIntel(); });
  document.getElementById('birdSearchClear')?.addEventListener('click', () => { birdSearch = ''; const input = document.getElementById('birdSearch'); if (input) input.value = ''; renderBirdIntel(); });
  document.getElementById('birdHeatmapMetricIndex')?.addEventListener('click', () => setBirdHeatmapMetric('index', false));
  document.getElementById('birdHeatmapMetricVolume')?.addEventListener('click', () => setBirdHeatmapMetric('volume', false));
  document.getElementById('birdHeatmapRichness')?.addEventListener('click', () => setBirdHeatmapMetric('index', !birdHeatmapRichness));
  const resetBtn = document.getElementById('resetFiltersBtn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    // Restore exact startup defaults (view stays).
    currentYear = (dashboardData?.metadata?.coverage?.yearsList || CONFIG.YEARS).slice(-1)[0] || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    currentIndicator = getIndicatorForView(currentView);
    updateRegionSelector();
    toolbar.setYear(currentYear, { emit: false });
    applyViewConfig(currentView);
    setRegion('ALL', { source: 'reset' });
  });
}

function getDefaultIndicatorForView(view) {
  return (CONFIG.MAP_INDICATORS_BY_PAGE[view] || CONFIG.MAP_INDICATORS_BY_PAGE.overview).default;
}

function getIndicatorForView(view) {
  return getDefaultIndicatorForView(view);
}

function populateSelectors() {
  const years = (dashboardData?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
  sidebar.updateYearOptions(years);
  toolbar.setYears(years, currentYear);

  updateRegionSelector();
  const regionSelect = document.getElementById('regionSelect');
  if (regionSelect) regionSelect.value = currentRegion;
}

function updateRegionSelector() {
  const regions = [
    { code: 'ALL', name: 'All counties (Romania)' },
    ...CONFIG.COUNTIES.map(c => ({ code: c.code, name: c.name }))
  ];
  toolbar.updateRegionOptions(regions);
}

function getDefaultRegionForLevel(level) {
  if (level === 'national') return 'RO';
  return 'ALL';
}

async function initCharts() {
  charts.choropleth = new ChoroplethMap('choroplethMap');
  charts.choropleth.onRegionSelect = (code) => {
    const next = (currentRegion === code) ? 'ALL' : code;
    setRegion(next, { source: 'map' });
  };
  await charts.choropleth.init('/data/boundaries/romania-counties.geojson');
  charts.choropleth.setGeographicLevel('county');
  if (birdData) {
    charts.choropleth.setBirdData(birdData);
    if (charts.correlation?.setBirdData) charts.correlation.setBirdData(birdData);
    if (charts.birdSpeciesBar?.setBirdData) charts.birdSpeciesBar.setBirdData(birdData);
    if (charts.birdHeatmap?.setBirdData) charts.birdHeatmap.setBirdData(birdData);
  }

  charts.scatter = new ScatterPlot('scatterPlot');
  charts.multiLine = new MultiLineChart('multiLineChart');
  charts.bubble = new BubbleChart('bubbleChart');
  charts.heatmap = new HeatmapCalendar('heatmapCalendar');
  charts.birdHeatmap = new HeatmapCalendar('birdHeatmapCalendar');
  charts.horizontalBar = new HorizontalBar('horizontalBar');
  charts.birdSpeciesBar = new HorizontalBar('birdSpeciesChart');
  charts.accommodationTypesBar = new PieChart('accommodationTypesChart');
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


  if (isReport) {
    // Build/reuse report-embedded charts (existing components) once DOM exists.
    if (!charts.reportMultiLine || !charts.reportHorizontalBar) initReportCharts();
    syncChartSubtitles(currentYear);
    return;
  }

  const indicator = getIndicatorForView(view);
  currentIndicator = indicator;

  if (charts.choropleth) charts.choropleth.setIndicator(currentIndicator);
  syncMapHeader(currentIndicator, currentYear);

  const pageCards = {
    overview: ['cardChoropleth','cardScatter','cardMultiLine','cardBubble'],
    biodiversity: ['cardChoropleth','cardScatter','cardBirdSpecies','cardBirdIntel'],
    tourism: ['cardChoropleth','cardMultiLine','cardHorizontalBar','cardAccommodationTypes','cardHeatmap'],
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
  renderBirdKpis();
}

function getIndicatorMeta(key) {
  return CONFIG.INDICATORS.find(i => i.key === key) || { key, label: key, unit: '', mapTitle: 'Regional Indicator Map', mapSubtitle: 'Indicator by region', legendTitle: key, format: v => v };
}

function levelLabel() {
  if (currentRegion === 'ALL') return 'All counties (Romania)';
  return currentLevel === 'nuts2' ? 'NUTS 2 regions' : 'Counties (42)';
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

function setArrivalsView(view) {
  arrivalsView = view === 'composition' ? 'composition' : 'volume';
  if (charts.horizontalBar) charts.horizontalBar.setArrivalsView(arrivalsView);
  syncChartSubtitles(currentYear);
}

function setHeatmapView(view) {
  heatmapView = view === 'volume' ? 'volume' : 'seasonal';
  if (charts.heatmap) charts.heatmap.setNormalized(heatmapView === 'seasonal');
  syncChartSubtitles(currentYear);
}

function setNationalTrend(show) {
  showNationalTrend = !!show;
  if (charts.multiLine) charts.multiLine.setNationalVisible(showNationalTrend);
  syncChartSubtitles(currentYear);
}

function setBirdHeatmapMetric(metric, richness) {
  birdHeatmapMetric = metric === 'volume' ? 'volume' : 'index';
  birdHeatmapRichness = !!richness;
  if (charts.birdHeatmap) {
    charts.birdHeatmap.setBirdMetric(birdHeatmapRichness ? 'richness' : 'observations');
    charts.birdHeatmap.setBirdNormalized(birdHeatmapMetric === 'index');
    charts.birdHeatmap.setYear(currentYear);
  }
  syncChartSubtitles(currentYear);
  renderBirdKpis();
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
    : `${scope} — yearly arrivals (${period}), selected year ${year}${showNationalTrend ? ' — national total shown' : ' — NUTS2 regions only'}.`);
  document.getElementById('nationalTrendToggle')?.classList.toggle('active', showNationalTrend);
  const multiLineTitle = document.getElementById('multiLineTitle');
  if (multiLineTitle) multiLineTitle.textContent = currentView === 'tourism' ? 'Annual Tourist Arrivals' : 'Tourism Growth';
  set('bubbleSubtitle', `${scope} — protected areas vs tourism, bubble size = BBI (${year}). BBI unavailable at county level.`);
  const heatmapSource = dataSource === 'real' ? 'Eurostat (real)' : 'mock data';
  set('heatmapSubtitle', heatmapView === 'seasonal'
    ? `Monthly overnight stays — seasonal index by NUTS 2 region (region annual average = 100) — ${year} (${heatmapSource}).`
    : `Overnight stays by NUTS 2 region and month — ${year} (${heatmapSource}).`);
  const heatmapLegend = document.getElementById('heatmapLegend');
  if (heatmapLegend) {
    heatmapLegend.innerHTML = heatmapView === 'seasonal'
      ? `<div class="legend-title">Seasonal index (100 = region average)</div><div class="legend-gradient"></div><div class="legend-labels"><span>0</span><span>100</span><span>200+</span></div><div>Above 100 = above-average month; below 100 = below-average month. n/a = missing observation.</div>`
      : `<div class="legend-title">Overnight stays</div><div>Darker cells indicate more overnight stays. n/a = missing observation; missing values are not shown as zero.</div>`;
  }
  if (currentView === 'tourism') {
    set('horizontalBarSubtitle', arrivalsView === 'composition'
      ? `${scope} — domestic vs foreign arrivals composition (%), selected year ${year}.`
      : `${scope} — regional tourist arrivals, domestic vs foreign (${period}), selected year ${year}.`);
    const hBarTitle = document.getElementById('horizontalBarTitle');
    if (hBarTitle) hBarTitle.textContent = 'Regional Arrivals Comparison';
    const actions = document.getElementById('arrivalsViewActions');
    if (actions) actions.style.display = 'flex';
    document.getElementById('arrivalsViewVolume')?.classList.toggle('active', arrivalsView === 'volume');
    document.getElementById('arrivalsViewComposition')?.classList.toggle('active', arrivalsView === 'composition');
  } else {
    set('horizontalBarSubtitle', `${scope} — composite ecotourism potential score (EIPI, ${year}).`);
    const hBarTitle = document.getElementById('horizontalBarTitle');
    if (hBarTitle) hBarTitle.textContent = 'Investment Ranking';
    const actions = document.getElementById('arrivalsViewActions');
    if (actions) actions.style.display = 'none';
  }
  set('birdSpeciesSubtitle', `${scope} — top recorded bird species by occurrence count (${year}) — GBIF occurrences, not abundance.`);
  const birdHeatmapLegend = document.getElementById('birdHeatmapLegend');
  if (birdHeatmapLegend) {
    const metricLabel = birdHeatmapRichness ? 'observed species richness' : 'recorded observations';
    birdHeatmapLegend.innerHTML = birdHeatmapMetric === 'index'
      ? `<div class="legend-title">Seasonal index (100 = region average)</div><div class="legend-gradient"></div><div class="legend-labels"><span>0</span><span>100</span><span>200+</span></div><div>Monthly ${metricLabel} relative to that region’s monthly average. Not a migration or breeding measure.</div>`
      : `<div class="legend-title">${metricLabel}</div><div>Darker cells indicate more ${metricLabel}. n/a = missing observation; missing values are not shown as zero.</div>`;
    document.getElementById('birdHeatmapMetricIndex')?.classList.toggle('active', birdHeatmapMetric === 'index');
    document.getElementById('birdHeatmapMetricVolume')?.classList.toggle('active', birdHeatmapMetric === 'volume');
    document.getElementById('birdHeatmapRichness')?.classList.toggle('active', birdHeatmapRichness);
    set('birdHeatmapSubtitle', `Monthly ${birdHeatmapRichness ? 'observed species richness' : 'recorded observations'} by NUTS2 region — ${birdHeatmapMetric === 'index' ? 'seasonal index (region average = 100)' : 'recorded values'} — ${year}.`);
  }
  document.getElementById('heatmapViewSeasonal')?.classList.toggle('active', heatmapView === 'seasonal');
  document.getElementById('heatmapViewVolume')?.classList.toggle('active', heatmapView === 'volume');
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
  if (currentView === 'biodiversity') {
    const kpiEl = document.getElementById('kpiStrip');
    if (kpiEl) { kpiEl.innerHTML = ''; kpiEl.style.display = 'none'; }
  } else {
    const kpiEl = document.getElementById('kpiStrip');
    if (kpiEl) kpiEl.style.display = '';
    safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, year, currentView, getBirdKpis(birdData, year, currentLevel, currentRegion)));
  }
  renderBirdKpis();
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
    charts.multiLine.setNationalVisible(showNationalTrend);
    charts.multiLine.setYear(year);
  });
  if (isCardVisible('cardBubble')) safeRender('bubble', () => { charts.bubble?.setView(currentLevel, currentRegion); charts.bubble?.setYear(year); });
  if (isCardVisible('cardHeatmap')) safeRender('heatmap', () => { charts.heatmap?.setYear(year); });
  if (isCardVisible('cardHorizontalBar')) safeRender('horizontalBar', () => { if (charts.horizontalBar) { charts.horizontalBar.setMode(currentView === 'tourism' ? 'arrivals' : 'eipi'); charts.horizontalBar.setView(currentLevel, currentRegion); charts.horizontalBar.setYear(year); } });
  if (isCardVisible('cardAccommodationTypes')) safeRender('accommodationTypesBar', () => { if (charts.accommodationTypesBar) { charts.accommodationTypesBar.setView(currentLevel, currentRegion); charts.accommodationTypesBar.setYear(year); } });
  if (isCardVisible('cardCorrelation')) safeRender('correlation', () => { charts.correlation?.setYear(year); });
  if (isCardVisible('cardBirdHeatmap')) safeRender('birdHeatmap', () => { if (charts.birdHeatmap) { charts.birdHeatmap.setBirdData(birdData); charts.birdHeatmap.setRegion(currentLevel, currentRegion, { silent: true }); charts.birdHeatmap.setBirdMetric(birdHeatmapRichness ? 'richness' : 'observations'); charts.birdHeatmap.setBirdNormalized(birdHeatmapMetric === 'index'); charts.birdHeatmap.setYear(year); } });
  if (isCardVisible('cardBirdSpecies')) safeRender('birdSpeciesBar', () => { if (charts.birdSpeciesBar) { charts.birdSpeciesBar.setBirdData(birdData); charts.birdSpeciesBar.setMode('birdSpecies'); charts.birdSpeciesBar.setView(currentLevel, currentRegion); charts.birdSpeciesBar.setYear(year); } });
  if (isCardVisible('cardBirdIntel')) safeRender('bird', () => { window.__ecoYear = year; renderBirdIntel(); });
  // Report embeds (reuse existing components)
  if (isCardVisible('reportCardMultiLine')) safeRender('reportMultiLine', () => {
    if (!charts.reportMultiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL') ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.reportMultiLine.setView(currentLevel, currentRegion); charts.reportMultiLine.setRegions(codes, { silent: true }); charts.reportMultiLine.setYear(year);
  });
  if (isCardVisible('reportCardHorizontalBar')) safeRender('reportHorizontalBar', () => { if (!charts.reportHorizontalBar) return; charts.reportHorizontalBar.setView(currentLevel, currentRegion); charts.reportHorizontalBar.setYear(year); });
}

function renderAll({ skipMap = false } = {}) {
  // Full render (view/level/region/filter change): no blanket loader flash; charts update in place.
  // Only render charts whose cards are currently visible to avoid 0-size canvas initialization.
  const birdKpis = getBirdKpis(birdData, currentYear, currentLevel, currentRegion);
  if (currentView === 'biodiversity') {
    const kpiEl = document.getElementById('kpiStrip');
    if (kpiEl) { kpiEl.innerHTML = ''; kpiEl.style.display = 'none'; }
  } else {
    const kpiEl = document.getElementById('kpiStrip');
    if (kpiEl) kpiEl.style.display = '';
    safeRender('kpi', () => kpiStrip.render(dashboardData, currentLevel, currentRegion, currentYear, currentView, birdKpis));
  }

  if (currentView !== 'report') syncMapHeader(currentIndicator || getIndicatorForView(currentView), currentYear);
  else syncChartSubtitles(currentYear);
  if (!skipMap && isCardVisible('cardChoropleth')) safeRender('choropleth', () => { if (charts.choropleth) { charts.choropleth.setYear(currentYear); charts.choropleth.render(dashboardData); } });
  if (isCardVisible('cardScatter')) safeRender('scatter', () => { if (charts.scatter) { charts.scatter.setYear(currentYear); charts.scatter.setView(currentLevel, currentRegion); charts.scatter.render(dashboardData); } });
  if (isCardVisible('cardMultiLine')) safeRender('multiLine', () => {
    if (!charts.multiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL')
      ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.multiLine.setView(currentLevel, currentRegion);
    charts.multiLine.setRegions(codes, { silent: true });
    charts.multiLine.setNationalVisible(showNationalTrend);
    charts.multiLine.setYear(currentYear);
    charts.multiLine.render(dashboardData);
  });
  if (isCardVisible('cardBubble')) safeRender('bubble', () => { if (charts.bubble) { charts.bubble.setYear(currentYear); charts.bubble.setView(currentLevel, currentRegion); charts.bubble.render(dashboardData); } });
  if (isCardVisible('cardHeatmap')) safeRender('heatmap', () => { if (charts.heatmap) { charts.heatmap.setRegion(currentLevel, currentRegion, { silent: true }); charts.heatmap.setNormalized(heatmapView === 'seasonal'); charts.heatmap.setYear(currentYear); charts.heatmap.render(dashboardData); } });
  if (isCardVisible('cardHorizontalBar')) safeRender('horizontalBar', () => { if (charts.horizontalBar) { charts.horizontalBar.setMode(currentView === 'tourism' ? 'arrivals' : 'eipi'); charts.horizontalBar.setYear(currentYear); charts.horizontalBar.setView(currentLevel, currentRegion); charts.horizontalBar.render(dashboardData); } });
  if (isCardVisible('cardAccommodationTypes')) safeRender('accommodationTypesBar', () => { if (charts.accommodationTypesBar) { charts.accommodationTypesBar.setYear(currentYear); charts.accommodationTypesBar.setView(currentLevel, currentRegion); charts.accommodationTypesBar.render(dashboardData); } });
  if (isCardVisible('cardCorrelation')) safeRender('correlation', () => { if (charts.correlation) { charts.correlation.setRegion(currentLevel, currentRegion, { silent: true }); charts.correlation.setYear(currentYear); charts.correlation.render(dashboardData); } });
  if (isCardVisible('cardBirdHeatmap')) safeRender('birdHeatmap', () => { if (charts.birdHeatmap) { charts.birdHeatmap.setBirdData(birdData); charts.birdHeatmap.setRegion(currentLevel, currentRegion, { silent: true }); charts.birdHeatmap.setBirdMetric(birdHeatmapRichness ? 'richness' : 'observations'); charts.birdHeatmap.setBirdNormalized(birdHeatmapMetric === 'index'); charts.birdHeatmap.setYear(currentYear); charts.birdHeatmap.render(dashboardData); } });
  if (isCardVisible('cardBirdSpecies')) safeRender('birdSpeciesBar', () => { if (charts.birdSpeciesBar) { charts.birdSpeciesBar.setBirdData(birdData); charts.birdSpeciesBar.setMode('birdSpecies'); charts.birdSpeciesBar.setYear(currentYear); charts.birdSpeciesBar.setView(currentLevel, currentRegion); charts.birdSpeciesBar.render(dashboardData); } });
  renderBirdKpis();
  if (isCardVisible('cardBirdIntel')) safeRender('bird', () => renderBirdIntel());

  // Report embeds (reuse existing components)
  if (isCardVisible('reportCardMultiLine')) safeRender('reportMultiLine', () => {
    if (!charts.reportMultiLine) return;
    const codes = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL') ? [currentRegion] : CONFIG.NUTS2_REGIONS.map(r => r.code);
    charts.reportMultiLine.setView(currentLevel, currentRegion); charts.reportMultiLine.setRegions(codes, { silent: true }); charts.reportMultiLine.setYear(currentYear); charts.reportMultiLine.render(dashboardData);
  });
  if (isCardVisible('reportCardHorizontalBar')) safeRender('reportHorizontalBar', () => {
    if (!charts.reportHorizontalBar) return;
    charts.reportHorizontalBar.setMode('eipi'); charts.reportHorizontalBar.setView(currentLevel, currentRegion); charts.reportHorizontalBar.setYear(currentYear); charts.reportHorizontalBar.render(dashboardData);
  });
}

function buildBiodiversityExport() {
  const records = birdData?.records || {};
  const years = Object.keys(records).sort();
  const species = birdData?.species || [];
  const speciesById = new Map(species.map(s => [s.id, s]));
  const allRegions = CONFIG.NUTS2_REGIONS.map(r => r.code);
  const selectedRegions = (currentLevel === 'nuts2' && currentRegion && currentRegion !== 'ALL' && currentRegion !== 'RO')
    ? [currentRegion]
    : allRegions;
  const isReal = String(birdData?.metadata?.source || '').startsWith('REAL GBIF');
  const monthlyRows = birdData?.speciesMonthly || [];
  const hasMonthlyRows = monthlyRows.length > 0;

  const annualMap = new Map();
  if (hasMonthlyRows) {
    monthlyRows.forEach(r => {
      const key = `${r.region_code}|${r.year}`;
      let entry = annualMap.get(key);
      if (!entry) {
        entry = { species: new Set(), occurrence_records: 0 };
        annualMap.set(key, entry);
      }
      const count = Number(r.occurrence_records) || 0;
      entry.occurrence_records += count;
      if (count > 0) entry.species.add(r.species);
    });
  }

  const richness = [];
  years.forEach(year => {
    selectedRegions.forEach(regionCode => {
      let observedSpecies = 0;
      let occurrenceRecords = 0;
      if (hasMonthlyRows) {
        const entry = annualMap.get(`${regionCode}|${year}`);
        observedSpecies = entry?.species.size || 0;
        occurrenceRecords = entry?.occurrence_records || 0;
      } else {
        const bySpecies = records[year]?.[regionCode] || {};
        observedSpecies = Object.entries(bySpecies).filter(([, months]) => (months || []).some(v => Number(v) > 0)).length;
        occurrenceRecords = Object.values(bySpecies).reduce((s, months) => s + (months || []).reduce((a, b) => a + (Number(b) || 0), 0), 0);
      }
      const datasetRow = (birdData?.datasetsAnnual || []).find(r => r.region_code === regionCode && String(r.year) === String(year));
      richness.push({
        region_code: regionCode,
        year,
        observed_species: observedSpecies,
        occurrence_records: occurrenceRecords,
        unique_datasets: datasetRow ? Number(datasetRow.unique_datasets) : null
      });
    });
  });

  const seasonality = [];
  const seasonalityUnknownMonth = [];
  const monthRows = new Map();
  if (hasMonthlyRows) {
    monthlyRows.forEach(r => {
      const key = `${r.region_code}|${r.year}|${r.month}`;
      let entry = monthRows.get(key);
      if (!entry) {
        entry = { species: new Set(), occurrence_records: 0, rows: 0 };
        monthRows.set(key, entry);
      }
      const count = Number(r.occurrence_records) || 0;
      entry.occurrence_records += count;
      entry.rows += 1;
      if (count > 0) entry.species.add(r.species);
    });
  }
  years.forEach(year => {
    selectedRegions.forEach(regionCode => {
      CONFIG.MONTHS.forEach((month, index) => {
        let observedSpecies = 0;
        let occurrenceRecords = 0;
        let sourceRowPresent = true;
        if (hasMonthlyRows) {
          const entry = monthRows.get(`${regionCode}|${year}|${index + 1}`);
          observedSpecies = entry?.species.size || 0;
          occurrenceRecords = entry?.occurrence_records || 0;
          sourceRowPresent = !!entry;
        } else {
          const bySpecies = records[year]?.[regionCode] || {};
          observedSpecies = Object.values(bySpecies).filter(months => Number(months?.[index]) > 0).length;
          occurrenceRecords = Object.values(bySpecies).reduce((s, months) => s + (Number(months?.[index]) || 0), 0);
        }
        seasonality.push({
          region_code: regionCode,
          year,
          month: index + 1,
          observed_species: observedSpecies,
          occurrence_records: occurrenceRecords,
          source_row_present: sourceRowPresent,
          data_status: sourceRowPresent ? 'reported' : 'no_records'
        });
      });
      if (hasMonthlyRows) {
        const unknown = monthRows.get(`${regionCode}|${year}|`);
        if (unknown) {
          seasonalityUnknownMonth.push({
            region_code: regionCode,
            year,
            month: null,
            observed_species: unknown.species.size,
            occurrence_records: unknown.occurrence_records,
            data_status: 'month_not_reported'
          });
        }
      }
    });
  });

  let speciesRegional = (birdData?.speciesRegional || []).map(r => ({
    ...r,
    occurrence_records: Number(r.occurrence_records) || 0
  }));
  if (!speciesRegional.length) {
    years.forEach(year => allRegions.forEach(regionCode => {
      const bySpecies = records[year]?.[regionCode] || {};
      Object.entries(bySpecies).forEach(([sid, months]) => {
        const count = (months || []).reduce((a, b) => a + (Number(b) || 0), 0);
        if (count > 0) speciesRegional.push({ region_code: regionCode, year, species: speciesById.get(sid)?.scientific || sid, occurrence_records: count });
      });
    }));
  }

  const selected = speciesById.get(selectedBird);
  let selectedSpecies = null;
  if (selected) {
    const { common, scientific } = speciesPresentation(selected, null);
    const monthly = getSpeciesMonthly(birdData, currentYear, currentRegion, selected.id, currentLevel);
    const months = Array.isArray(monthly) ? monthly : (monthly?.months || CONFIG.MONTHS.map(() => null));
    const unknownMonthRows = hasMonthlyRows
      ? monthlyRows.filter(r => cleanScientificName(r.species) === selected.scientific && String(r.year) === String(currentYear) && selectedRegions.includes(r.region_code) && r.month === '')
      : [];
    const unknownMonthObservations = unknownMonthRows.reduce((s, r) => s + (Number(r.occurrence_records) || 0), 0);
    const total = months.reduce((a, b) => a + (Number(b) || 0), 0) + unknownMonthObservations;
    const regions = allRegions.filter(code => (records[currentYear]?.[code]?.[selected.id] || []).some(v => Number(v) > 0));
    selectedSpecies = {
      id: selected.id,
      common_name: common,
      scientific_name: scientific,
      year: currentYear,
      region_filter: currentRegion,
      occurrence_records: total,
      monthly_observations: months,
      unknown_month_observations: unknownMonthObservations,
      regions_recorded: regions,
      photo: selected.photo || null,
      photo_credit: selected.credit || null,
      photo_license: selected.license || null,
      photo_source: selected.source || null
    };
  }

  return {
    mode: isReal ? 'real' : 'simulated',
    source: birdData?.metadata?.source || 'unknown',
    richness_annual: richness,
    occurrence_counts_annual: richness.map(r => ({ region_code: r.region_code, year: r.year, occurrence_records: r.occurrence_records })),
    seasonality_monthly: seasonality,
    seasonality_unknown_month: seasonalityUnknownMonth,
    species_occurrences_regional: speciesRegional,
    bbi: buildBbiExportData(dashboardData, birdData?.bbiLookup),
    selected_species: selectedSpecies
  };
}

function exportDashboard() {
  const isReal = String(birdData?.metadata?.source || '').startsWith('REAL GBIF');
  const birdKpis = getBirdKpis(birdData, currentYear, currentLevel, currentRegion);
  const exportData = {
    metadata: {
      generated_at: new Date().toISOString(),
      application: 'ECOINTELLIGENCE',
      view: currentView,
      data_mode: isReal ? 'real' : 'simulated',
      source: birdData?.metadata?.source || 'unknown',
      scientific_note: 'Occurrence records are recording effort, not bird abundance. Observed richness is not complete species richness.'
    },
    filters: {
      level: currentLevel,
      region: currentRegion,
      year: currentYear,
      indicator: currentIndicator,
      selected_species: selectedBird
    },
    kpis: {
      biodiversity: birdKpis,
      dashboard: kpiStrip.kpis
    },
    tourism: getDataForView(dashboardData, currentLevel, currentRegion, currentYear),
    biodiversity: buildBiodiversityExport(),
    data_sources: {
      mode: isReal ? 'real' : 'simulated',
      bird: {
        source: birdData?.metadata?.source || 'simulated bird dataset',
        doi: birdData?.metadata?.doi || null,
        extraction_date: birdData?.metadata?.extraction_date || null,
        total_records: birdData?.metadata?.total_records || null,
        validation: birdData?.validation || null,
        bbi_methodology: birdData?.bbiLookup?.method || null,
        image_licenses: [...new Set((birdData?.species || []).map(s => s.license).filter(Boolean))]
      },
      tourism: dashboardData?.metadata?.sources || null
    }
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
let birdSearch = '';

function renderBirdKpis() {
  const strip = document.getElementById('birdKpiStrip');
  const context = document.getElementById('bioContextLine');
  if (!strip) return;
  if (currentView !== 'biodiversity' || !birdData) { strip.style.display = 'none'; if (context) context.style.display='none'; return; }
  strip.style.display = 'grid';
  strip.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
  const kpis = getBirdKpis(birdData, currentYear, currentLevel, currentRegion);
  const isReal = String(birdData.metadata?.source || '').startsWith('REAL GBIF');
  const isCountySel = currentLevel === 'county' && currentRegion !== 'ALL';
  const all = Object.entries(dashboardData?.counties || {}).map(([code, yrs]) => {
    const y = yrs?.[String(currentYear)] || yrs?.[currentYear] || {};
    const v = y.biodiversityIndex ?? y.bodi;
    return { code, name: (CONFIG.COUNTIES||[]).find(c=>c.code===code)?.name || code, v: (v == null ? null : Number(v)), insufficient: y.bodiInsufficient === true, lowConf: y.bodiLowConfidence === true, records: y.bodiRecordCount ?? null };
  });
  const valid = all.filter(x => x.v != null).sort((a,b)=>b.v-a.v);
  const median = (arr) => { if (!arr.length) return null; const m=Math.floor(arr.length/2); return arr.length%2?arr[m]:(arr[m-1]+arr[m])/2; };
  const med = median(valid.map(x=>x.v).slice().sort((a,b)=>a-b));
  const min = valid.length ? valid[valid.length-1].v : null;
  const max = valid.length ? valid[0].v : null;
  const reliable = all.filter(x => !x.insufficient).length;

  let cards;
  if (isCountySel) {
    const row = dashboardData?.counties?.[currentRegion]?.[String(currentYear)] || dashboardData?.counties?.[currentRegion]?.[currentYear] || {};
    const bodi = row.biodiversityIndex ?? row.bodi ?? null;
    const richness = row.bodiObservedRichness ?? kpis.totalSpecies ?? null;
    const insufficient = row.bodiInsufficient === true;
    const lowConf = row.bodiLowConfidence === true;
    const rank = valid.findIndex(x => x.code === currentRegion);
    const rankLabel = rank >= 0 ? `Rank #${rank+1} of 42` : 'Rank n/a';
    const bodiNote = insufficient ? 'insufficient data (<100 records)' : (lowConf ? `${rankLabel} · low confidence: few records` : rankLabel);
    const top = kpis.topSpecies && kpis.topSpecies !== 'n/a' ? kpis.topSpecies : 'n/a';
    const topSci = (birdData?.species || []).find(s => s.common === top)?.scientific || '';
    const topCount = (() => {
      const totals = kpis.speciesTotals || {};
      let bestId=null; Object.entries(totals).forEach(([id,v])=>{ if(bestId==null||v>totals[bestId]) bestId=id; });
      return bestId ? (totals[bestId]||0) : null;
    })();
    cards = [
      { label:'BODI', value: bodi == null ? (insufficient ? 'Insufficient' : 'n/a') : Number(bodi).toFixed(1), note: bodiNote },
      { label:'Species recorded', value: richness == null ? 'n/a' : Number(richness).toLocaleString(), note: insufficient ? 'insufficient data (<100 records)' : (lowConf ? 'low confidence: few records' : `selected year ${currentYear}`) },
      { label:'Most frequently recorded species', value: top, sub: topSci, note: topCount == null ? '' : `${Number(topCount).toLocaleString()} records` , species:true }
    ];
    const parent = (CONFIG.COUNTIES || []).find(c => c.code === currentRegion)?.nuts2;
    const parentName = (CONFIG.NUTS2_REGIONS || []).find(r => r.code === parent)?.name || parent || 'n/a';
    const countyName = (CONFIG.COUNTIES || []).find(c => c.code === currentRegion)?.name || currentRegion;
    const rec = row.bodiRecordCount ?? kpis.totalObservations;
    if (context) { context.style.display='block'; context.textContent = `${countyName} · ${parentName} (${parent || '—'}) · ${rec == null ? 'n/a' : Number(rec).toLocaleString()} records · ${currentYear}`; }
  } else {
    const top = kpis.topSpecies && kpis.topSpecies !== 'n/a' ? kpis.topSpecies : 'n/a';
    const topSci = (birdData?.species || []).find(s => s.common === top)?.scientific || '';
    const topCount = (() => { const totals=kpis.speciesTotals||{}; let bestId=null; Object.entries(totals).forEach(([id,v])=>{ if(bestId==null||v>totals[bestId]) bestId=id; }); return bestId ? (totals[bestId]||0) : null; })();
    const best = valid[0];
    cards = [
      { label:'Median BODI (counties)', value: med == null ? 'n/a' : Number(med).toFixed(1), note: (min==null||max==null) ? '' : `Range ${Number(min).toFixed(1)}–${Number(max).toFixed(1)} · ${reliable} of 42 counties with reliable data` },
      { label:'Highest-scoring county', value: best ? best.name : 'n/a', note: best ? `BODI ${Number(best.v).toFixed(1)}` : '' },
      { label:'Most frequently recorded species', value: top, sub: topSci, note: topCount == null ? '' : `${Number(topCount).toLocaleString()} records`, species:true }
    ];
    if (context) { context.style.display='block'; context.textContent = `All counties · Romania · ${currentYear}`; }
  }
  strip.innerHTML = cards.map(c => `
    <div class="kpi-card">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value" style="${c.species ? 'font-family:var(--font-sans, inherit);font-size:24px;line-height:1.2;white-space:normal;overflow-wrap:anywhere;font-variant-numeric:normal;' : 'white-space:normal;overflow-wrap:anywhere;'}">${c.value}</div>
      ${c.sub ? `<div style="font-size:12px;color:var(--text-secondary);font-style:italic;line-height:1.35;white-space:normal;overflow-wrap:anywhere;margin-top:-2px;">${c.sub}</div>` : ''}
      ${c.note ? `<div class="kpi-delta" style="color:var(--text-muted);min-height:auto;height:auto;white-space:normal;overflow-wrap:anywhere;">${c.note}</div>` : ''}
    </div>`).join('');
  const quality = document.getElementById('birdQuality');
  if (quality) {
    const v = birdData.validation;
    const regionText = v?.by_region ? Object.entries(v.by_region).map(([k, n]) => `${k}: ${Number(n).toLocaleString()}`).join(' · ') : 'n/a';
    const yearText = v?.by_year ? Object.entries(v.by_year).map(([k, n]) => `${k}: ${Number(n).toLocaleString()}`).join(' · ') : 'n/a';
    const coordPct = v?.downloaded_records ? ((v.missing_coordinates ? (v.downloaded_records - v.missing_coordinates) / v.downloaded_records * 100 : 100)).toFixed(1) + '%' : 'n/a';
    const assignPct = v?.assignment_rate != null ? (v.assignment_rate * 100).toFixed(1) + '%' : 'n/a';
    const datasets = v?.by_region ? Object.keys(v.by_region).length : 'n/a';
    quality.innerHTML = `<strong>Observation effort & data quality</strong><br>Records by region: ${regionText}<br>Records by year: ${yearText}<br>Contributing datasets: ${datasets} · With coordinates: ${coordPct} · Assigned to NUTS2: ${assignPct}<br>Higher occurrence counts reflect recording effort, not higher bird abundance.`;
  }
}

function renderBirdIntel() {
  const list = document.getElementById('birdSpeciesList');
  const detail = document.getElementById('birdSpeciesDetail');
  const note = document.getElementById('birdDataNote');
  if (!list || !birdData) return;
  if (!selectedBird) selectedBird = birdData.species[0]?.id || null;
  const year = currentYear;
  const region = (currentRegion && currentRegion !== 'ALL' && currentRegion !== 'RO') ? currentRegion : 'national';
  const kpis = getBirdKpis(birdData, year, currentLevel, currentRegion);
  const totals = kpis.speciesTotals || {};
  const isCounty = currentLevel === 'county' && currentRegion !== 'ALL';

  const isReal = String(birdData.metadata?.source || '').startsWith('REAL GBIF');
  const filtered = birdData.species
    .filter(sp => matchesSpeciesSearch(sp, null, birdSearch))
    .sort((a, b) => (totals[b.id] || 0) - (totals[a.id] || 0));
  if (filtered.length && !filtered.some(sp => sp.id === selectedBird)) selectedBird = filtered[0].id;
  const speciesList = filtered.slice(0, 100);
  const searchCount = document.getElementById('birdSearchCount');
  if (searchCount) searchCount.textContent = `${filtered.length} matching species`;

  if (note) {
    const scope = (isCounty && currentRegion !== 'ALL')
      ? ((CONFIG.COUNTIES.find(c=>c.code===currentRegion)?.name) || currentRegion)
      : 'All counties (Romania)';
    note.textContent = `Monthly recorded observations for the selected species · ${scope} · ${year}`;
  }

  const footer = document.getElementById('birdDataFooter');
  if (footer) footer.textContent = isReal
    ? 'Real GBIF occurrence data. Occurrence counts reflect recording effort, not bird populations. Observed richness is not complete species richness.'
    : 'Bird photos: Wikimedia Commons (see per-species attribution). Simulated observation counts; not real GBIF data.';

  list.innerHTML = speciesList.map(sp => {
    const active = sp.id === selectedBird;
    const obsVal = (isCounty && !kpis.speciesTotals) ? null : (totals[sp.id] ?? 0);
    const obsLabel = (obsVal == null && isCounty && !kpis.speciesTotals) ? 'n/a' : `${Number(obsVal || 0).toLocaleString()} obs. (${year})`;
    const { common, scientific } = speciesPresentation(sp, null);
    const img = sp.photo
      ? `<img src="${sp.photo}" alt="${common}" loading="lazy" onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';" style="width:44px;height:44px;object-fit:cover;border-radius:6px;flex-shrink:0;background:#E8E4D8">`
      : `<div style="width:44px;height:44px;border-radius:6px;flex-shrink:0;background:#E8E4D8;color:#5A6A62;display:flex;align-items:center;justify-content:center;font-size:9px;text-align:center;padding:2px;">Photo n/a</div>`;
    return `<button data-bird="${sp.id}" class="bird-species-card ${active ? 'selected' : ''}" style="display:flex;gap:10px;align-items:center;padding:8px;border:1px solid var(--border-light);background:var(--white);border-radius:8px;cursor:pointer;text-align:left">
      ${img}
      <div><div style="font-size:13px;color:var(--text-primary);font-weight:600">${common}</div><div style="font-size:11px;color:var(--text-muted);font-style:italic">${scientific}</div><div style="font-size:11px;color:var(--text-muted)">${obsLabel}</div></div>
    </button>`;
  }).join('') || '<div style="padding:12px;color:var(--text-muted);font-size:12px;">No species match your search.</div>';
  list.querySelectorAll('[data-bird]').forEach(btn => btn.addEventListener('click', () => { selectedBird = btn.dataset.bird; renderBirdIntel(); }));

  const sp = birdData.species.find(s=>s.id===selectedBird) || birdData.species[0];
  const monthly = getSpeciesMonthly(birdData, year, (isCounty ? currentRegion : region), sp.id, isCounty ? 'county' : 'national');
  const months = Array.isArray(monthly) ? monthly : (monthly.months || CONFIG.MONTHS.map(()=>null));
  const unavailable = !!(monthly && monthly.unavailable === true);
  if (detail) {
    const regionLabel = isCounty
      ? ((CONFIG.COUNTIES.find(c=>c.code===currentRegion)?.name) || 'Selected county')
      : (region === 'national' ? 'Romania (all NUTS2)' : (CONFIG.NUTS2_REGIONS.find(r=>r.code===region)?.name || region));
    const total = unavailable ? null : months.reduce((a,b)=>a+(Number(b)||0),0);
    const totalLabel = total == null ? 'n/a' : total.toLocaleString();
    const { common, scientific } = speciesPresentation(sp, null);
    const recordedRegions = (birdData.records?.[year] ? CONFIG.NUTS2_REGIONS.filter(r => (birdData.records[year][r.code]?.[sp.id] || []).some(v => Number(v) > 0)) : []);
    const regionText = recordedRegions.length ? recordedRegions.map(r => r.name).join(', ') : 'No recorded regions for selected filters';
    const credit = sp.credit ? `<div style="margin-top:6px;font-size:11px;color:var(--text-muted)">Photo: ${sp.credit}${sp.source ? ` · <a href="${sp.source}" target="_blank" rel="noopener" style="color:inherit">source</a>` : ''}${sp.license ? ` · ${sp.license}` : ''}</div>` : '';
    const img = sp.photo
      ? `<div style="width:160px;flex-shrink:0"><img src="${sp.photo}" alt="${common}" loading="eager" onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';" style="width:160px;height:120px;object-fit:cover;border-radius:8px;background:#E8E4D8;display:block"><div style="display:none;width:160px;height:120px;border-radius:8px;background:#E8E4D8;color:#5A6A62;align-items:center;justify-content:center;font-size:11px;text-align:center;padding:6px;">Photo unavailable</div></div>`
      : `<div style="width:160px;height:120px;border-radius:8px;background:#E8E4D8;color:#5A6A62;display:flex;align-items:center;justify-content:center;font-size:11px;text-align:center;padding:6px;flex-shrink:0;">No verified photo</div>`;
    const noRecordsMsg = (monthly && monthly.noRecords) || (total === 0 && !unavailable);
    detail.innerHTML = `<div style="display:flex;gap:16px;align-items:flex-start;margin-top:8px;">${img}<div><div style="font-weight:600;color:var(--text-primary)">${common} <span style="font-weight:400;color:var(--text-muted);font-style:italic">${scientific}</span></div><div style="margin-top:4px;color:var(--text-secondary)">Recorded observations (${year}, ${regionLabel}): <strong>${totalLabel}</strong></div><div style="margin-top:4px;font-size:12px;color:var(--text-muted)">Regions recorded: ${regionText}</div><div style="margin-top:4px;font-size:12px;color:var(--text-muted)">${unavailable ? 'County-level bird observations are not available. No national fallback shown.' : (noRecordsMsg ? 'No records for this species in the selected county/year.' : (isReal ? 'Real GBIF occurrences. Recorded observations do not equal actual population size or migration volume.' : 'Simulated demo data. Recorded observations do not equal actual population size or migration volume.'))}</div>${credit}</div></div>`;
  }

  const canvas = document.getElementById('birdSeasonality');
  if (!canvas || typeof Chart === 'undefined') return;
  const hasObs = !unavailable && months.some(v => Number(v) > 0);
  const isCountySel = currentLevel === 'county' && currentRegion !== 'ALL';
  if (!hasObs) {
    if (isCountySel) {
      canvas.style.display = 'none';
      let msg = document.getElementById('birdSeasonalityMsg');
      if (!msg) { msg = document.createElement('div'); msg.id='birdSeasonalityMsg'; msg.style.cssText='padding:16px;color:var(--text-muted);font-size:12px;'; canvas.parentNode.insertBefore(msg, canvas.nextSibling); }
      msg.style.display = 'block';
      msg.textContent = 'No records for this species in the selected county/year.';
    } else {
      canvas.style.display = 'none';
    }
    return;
  }
  const msg = document.getElementById('birdSeasonalityMsg'); if (msg) msg.style.display='none';
  canvas.style.display = '';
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
    birdChart.options.scales.y.title = { display: true, text: isCounty ? 'No county-level data (n/a)' : (isReal ? 'Recorded GBIF observations' : 'Recorded observations (simulated)'), color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } };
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
        scales:{ y:{ beginAtZero:true, border:{display:false}, grid:{ color:grid }, ticks:{ color: muted }, title:{display:true,text:isCounty ? 'No county-level data (n/a)' : (isReal ? 'Recorded GBIF observations' : 'Recorded observations (simulated)'), color: secondary, font: { size: 11, family: "'Inter', system-ui, sans-serif" } } }, x:{ border:{display:false}, grid:{display:false}, ticks:{ color: muted } } }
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