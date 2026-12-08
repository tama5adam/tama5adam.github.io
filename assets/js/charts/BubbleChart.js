// Bubble Chart: Protected Areas vs Tourism vs Biodiversity
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class BubbleChart extends ChartBase {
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

    const datasets = items.map(it => {
      const yearData = it.row;
      if (!Number.isFinite(yearData.protectedAreaPct) || !Number.isFinite(yearData.totalArrivals)) return null;
      const isSelected = hasSelection ? it.code === selected : true;
      const muted = hasSelection && !isSelected;
      const color = muted ? '#9AA7A1' : it.color;
      const bbi = Number.isFinite(yearData.biodiversityIndex) ? yearData.biodiversityIndex : null;
      const rBase = bbi == null ? 8 : Math.max(6, Math.min(26, (bbi / 100) * 28));
      const r = muted ? Math.max(4, rBase * 0.7) : (isSelected && hasSelection ? rBase * 1.15 : rBase);
      return {
        label: it.name,
        data: [{
          x: yearData.protectedAreaPct,
          y: yearData.totalArrivals / 1000,
          r,
          region: it.code,
          name: it.name,
          biodiversity: yearData.biodiversityIndex,
          protectedArea: yearData.protectedAreaPct,
          arrivals: yearData.totalArrivals,
          growth: yearData.tourismGrowth,
          year
        }],
        backgroundColor: muted ? colorWithAlpha(color, 0.18) : colorWithAlpha(color, 0.55),
        borderColor: muted ? colorWithAlpha(color, 0.35) : colorWithAlpha(color, 0.95),
        borderWidth: isSelected && hasSelection ? 2 : 1.5,
        hoverBorderWidth: 2,
        hoverBackgroundColor: colorWithAlpha(it.color, 0.75),
        order: isSelected && hasSelection ? 1 : 2,
        parsing: false
      };
    }).filter(Boolean);

    if (!datasets.length) return { emptyMessage: 'No data available for this selection (requires arrivals and protected-area values).', datasets: [], year, hasData: false };
    return { datasets, year, hasData: true };
  }

  getChartConfig(chartData) {
    const { datasets, year } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'bubble',
      data: { datasets },
      options: {
        ...this.options,
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.raw?.name || '',
              label: (context) => {
                const d = context.raw;
                return [
                  `Protected area: ${Number(d.protectedArea).toFixed(1)}%`,
                  `Tourist arrivals: ${Number(d.arrivals).toLocaleString('en-RO')}`,
                  `Biodiversity index: ${Number(d.biodiversity).toFixed(1)} (bubble size)`,
                  `YoY growth: ${Number(d.growth) >= 0 ? '+' : ''}${Number(d.growth).toFixed(1)}%`,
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
            title: { display: true, text: 'Protected area share (%)', color: c.textSecondary, font: t.typography.axisTitle },
            min: 0, max: 60,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: v => `${v}%` }
          },
          y: {
            ...this.options.scales.y,
            title: { display: true, text: 'Tourist arrivals (thousands)', color: c.textSecondary, font: t.typography.axisTitle },
            beginAtZero: true,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.y.ticks, color: c.textMuted, callback: formatAxisNumber }
          }
        }
      }
    };
  }

  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}
