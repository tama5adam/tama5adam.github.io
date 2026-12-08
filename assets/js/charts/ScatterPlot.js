// Scatter Plot: Biodiversity vs Tourism
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class ScatterPlot extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.currentLevel = 'nuts2';
    this.currentRegion = 'ALL';
  }

  setView(level, regionCode) {
    this.currentLevel = level || 'nuts2';
    this.currentRegion = regionCode || 'ALL';
  }

  _items(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    if (this.currentLevel === 'county') {
      return (data?.countyMetadata || CONFIG.COUNTIES).map(meta => {
        const row = data?.counties?.[meta.code]?.[year];
        if (!row) return null;
        return { code: meta.code, name: meta.name, row, color: '#5A9A88' };
      }).filter(Boolean);
    }
    return Object.entries(data?.nuts2 || {}).map(([code, region]) => {
      const row = region?.years?.[year];
      if (!row) return null;
      return { code, name: region.name, row, color: regionColor(code) };
    }).filter(Boolean);
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const t = this.getTheme();
    const items = this._items(data);
    const selected = this.currentRegion;
    const hasSelection = this.currentLevel === 'county' && selected && selected !== 'ALL';
    const useCountyTourism = this.currentLevel === 'county';

    const points = items.map(it => {
      const x = Number.isFinite(it.row.biodiversityIndex) ? it.row.biodiversityIndex : null;
      // County real data has nightsPer1000/overnightStays but not arrivals; fall back gracefully.
      const yRaw = useCountyTourism
        ? (Number.isFinite(it.row.nightsPer1000) ? it.row.nightsPer1000 : (Number.isFinite(it.row.totalOvernightStays) ? it.row.totalOvernightStays / 1000 : (Number.isFinite(it.row.totalArrivals) ? it.row.totalArrivals / 1000 : null)))
        : (Number.isFinite(it.row.totalArrivals) ? it.row.totalArrivals / 1000 : (Number.isFinite(it.row.totalOvernightStays) ? it.row.totalOvernightStays / 1000 : null));
      return {
        x,
        y: yRaw,
        year,
        region: it.code,
        name: it.name,
        protectedArea: it.row.protectedAreaPct,
        growth: it.row.tourismGrowth,
        arrivals: it.row.totalArrivals,
        nightsPer1000: it.row.nightsPer1000,
        overnightStays: it.row.totalOvernightStays,
        _yMode: useCountyTourism ? (Number.isFinite(it.row.nightsPer1000) ? 'nightsPer1000' : 'nightsK') : (Number.isFinite(it.row.totalArrivals) ? 'arrivalsK' : 'nightsK'),
        _color: hasSelection && it.code === selected ? '#D97745' : it.color,
        _selected: hasSelection ? it.code === selected : true
      };
    }).filter(p => p.x != null && p.y != null && Number.isFinite(p.y));

    // Subtle trendline (linear regression) for analytical context.
    let trend = [];
    if (points.length >= 2) {
      const n = points.length;
      const mx = points.reduce((s,p)=>s+p.x,0)/n;
      const my = points.reduce((s,p)=>s+p.y,0)/n;
      const den = points.reduce((s,p)=>s+(p.x-mx)*(p.x-mx),0) || 1;
      const slope = points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/den;
      const intercept = my - slope*mx;
      const xs = points.map(p=>p.x);
      const minX = Math.min(...xs) - 2, maxX = Math.max(...xs) + 2;
      trend = [{x:minX, y: intercept + slope*minX}, {x:maxX, y: intercept + slope*maxX}];
    }

    const datasets = points.map(p => {
      const muted = hasSelection && !p._selected;
      const base = muted ? colorWithAlpha('#9AA7A1', 0.25) : colorWithAlpha(p._color, 0.72);
      const border = muted ? colorWithAlpha('#9AA7A1', 0.35) : (t.dark ? colorWithAlpha('#F7F7F2', 0.28) : colorWithAlpha('#FFFFFF', 0.95));
      return {
        label: p.name,
        data: [p],
        backgroundColor: base,
        borderColor: border,
        borderWidth: p._selected && hasSelection ? 2 : 1.5,
        pointRadius: p._selected && hasSelection ? 9 : (muted ? 4.5 : 7),
        pointHoverRadius: p._selected && hasSelection ? 11 : 9,
        pointHoverBorderWidth: 2.5,
        pointHoverBorderColor: p._color,
        pointHoverBackgroundColor: p._color,
        hoverBackgroundColor: p._color,
        order: p._selected && hasSelection ? 1 : 2,
        showLine: false,
        parsing: false
      };
    });

    if (trend.length) {
      datasets.push({
        label: 'Trend',
        type: 'line',
        data: trend,
        borderColor: colorWithAlpha(t.colors.textMuted, 0.45),
        borderWidth: 1.25,
        borderDash: [4, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        tension: 0,
        parsing: false
      });
    }

    const hasData = datasets.some(ds => (ds.data||[]).length && ds.label !== 'Trend');
    if (!hasData) return { emptyMessage: 'No data available for this selection (requires biodiversity and tourism values).', datasets: [], year, hasData: false };
    return { datasets, year, hasData: true };
  }

  getChartConfig(chartData) {
    const { datasets, year } = chartData;
    const t = this.getTheme();
    const c = t.colors;
    return {
      type: 'scatter',
      data: { datasets },
      options: {
        ...this.options,
        interaction: { mode: 'nearest', intersect: true },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            filter: (item) => item.dataset.label !== 'Trend',
            displayColors: true,
            callbacks: {
              title: (items) => items[0]?.raw?.name || '',
              label: (context) => {
                const d = context.raw;
                const yLabel = d._yMode === 'nightsPer1000'
                  ? `Nights per 1,000 inhabitants: ${Number(d.nightsPer1000).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                  : (d._yMode === 'arrivalsK'
                    ? `Tourist Arrivals: ${Number(d.arrivals ?? d.y * 1000).toLocaleString('en-US')}`
                    : `Overnight stays: ${d.overnightStays == null ? 'n/a' : Number(d.overnightStays).toLocaleString('en-US')}`);
                return [
                  `BODI: ${Number(d.x).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`,
                  yLabel,
                  `Year: ${d.year ?? year}`
                ];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            title: { display: true, text: 'Biodiversity index', color: c.textSecondary, font: t.typography.axisTitle },
            min: 20, max: 100,
            grid: { display: true, color: c.grid, drawTicks: false },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted }
          },
          y: {
            ...this.options.scales.y,
            title: { display: true, text: (this.currentLevel === 'county' ? 'Nights per 1,000 inhabitants' : 'Tourist arrivals (thousands)'), color: c.textSecondary, font: t.typography.axisTitle },
            beginAtZero: true,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.y.ticks, color: c.textMuted, callback: formatAxisNumber }
          }
        }
      }
    };
  }

  setYear(year) {
    this.currentYear = year;
    if (this.data) this.render(this.data, { animate: true });
  }
}
