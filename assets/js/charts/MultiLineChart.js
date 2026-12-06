// Multi-line Chart: Tourism Growth by Region / County
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class MultiLineChart extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.selectedRegions = new Set(CONFIG.NUTS2_REGIONS.map(r => r.code));
    this.currentLevel = 'nuts2';
    this.currentRegion = 'ALL';
  }

  setView(level, regionCode) {
    this.currentLevel = level || 'nuts2';
    this.currentRegion = regionCode || 'ALL';
  }

  _seriesForSelection(data) {
    const years = (data?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
    if (this.currentLevel === 'county' && this.currentRegion && this.currentRegion !== 'ALL') {
      const county = CONFIG.COUNTIES.find(c => c.code === this.currentRegion);
      const nuts2Code = county?.nuts2;
      const nuts2Name = CONFIG.NUTS2_REGIONS.find(r => r.code === nuts2Code)?.name || nuts2Code;
      const countyName = county?.name || this.currentRegion;
      const series = [];

      // Selected county line (multi-year) when available.
      const countyYears = years.map(year => {
        const row = data?.counties?.[this.currentRegion]?.[year];
        const v = row?.totalArrivals;
        return Number.isFinite(v) ? { x: year, y: v / 1000 } : null;
      }).filter(Boolean);
      if (countyYears.length) {
        series.push({
          key: `county-${this.currentRegion}`,
          label: `${countyName} (county)`,
          color: '#D97745',
          values: countyYears
        });
      } else if (nuts2Code && data?.nuts2?.[nuts2Code]) {
        // Fallback: NUTS2 region of selected county.
        series.push({
          key: nuts2Code,
          label: `${nuts2Name} (NUTS2 of ${countyName})`,
          color: regionColor(nuts2Code),
          values: years.map(year => {
            const d = data.nuts2[nuts2Code].years?.[year];
            return d ? { x: year, y: d.totalArrivals / 1000 } : null;
          }).filter(Boolean)
        });
      }
      return { series };
    }

    const regions = data.nuts2 || {};
    const series = Object.entries(regions).map(([code, region]) => {
      if (!this.selectedRegions.has(code)) return null;
      const color = regionColor(code);
      const values = years.map(year => {
        const d = region.years?.[year];
        return d ? { x: year, y: d.totalArrivals / 1000 } : null;
      }).filter(Boolean);
      return { key: code, label: region.name, color, values };
    }).filter(Boolean);
    return { series };
  }

  buildData(data) {
    const t = this.getTheme();
    const selectedYear = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const years = (data?.metadata?.coverage?.yearsList) || CONFIG.YEARS;
    const { series } = this._seriesForSelection(data);
    const datasets = [];

    series.forEach(s => {
      datasets.push({
        label: s.label,
        data: s.values,
        borderColor: s.color,
        backgroundColor: colorWithAlpha(s.color, 0.08),
        borderWidth: s.pointOnly ? 0 : 2,
        pointRadius: s.pointOnly ? 6 : (ctx) => (ctx.raw?.x === selectedYear ? 4.5 : 0),
        pointHoverRadius: s.pointOnly ? 8 : 5,
        pointBackgroundColor: s.pointOnly ? s.color : (ctx) => (ctx.raw?.x === selectedYear ? s.color : 'transparent'),
        pointBorderColor: s.pointOnly ? t.colors.surface : (ctx) => (ctx.raw?.x === selectedYear ? t.colors.surface : 'transparent'),
        pointBorderWidth: s.pointOnly ? 2 : (ctx) => (ctx.raw?.x === selectedYear ? 2 : 0),
        showLine: !s.pointOnly,
        tension: 0.35,
        fill: false,
        spanGaps: true
      });
    });

    // National line (comparison)
    const nat = years.map(year => {
      const v = data?.national?.[year]?.totalArrivals;
      return Number.isFinite(v) ? { x: year, y: v / 1000 } : null;
    }).filter(Boolean);
    if (nat.length) {
      datasets.push({
        label: 'Romania (national)',
        data: nat,
        borderColor: '#173D32',
        backgroundColor: 'transparent',
        borderWidth: 2.5,
        borderDash: [6, 4],
        pointRadius: (ctx) => (ctx.raw?.x === selectedYear ? 4 : 0),
        pointHoverRadius: 5,
        pointBackgroundColor: '#173D32',
        pointBorderColor: t.colors.surface,
        pointBorderWidth: (ctx) => (ctx.raw?.x === selectedYear ? 2 : 0),
        tension: 0.25,
        fill: false,
        spanGaps: true
      });
    }

    const maxY = Math.max(1, ...datasets.flatMap(ds => (ds.data || []).map(p => p.y || 0)));
    datasets.push({
      label: `Selected year (${selectedYear})`,
      data: [{ x: selectedYear, y: 0 }, { x: selectedYear, y: maxY * 1.05 }],
      borderColor: colorWithAlpha(t.colors.textMuted, 0.45),
      borderWidth: 1,
      borderDash: [4, 4],
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      tension: 0
    });

    return { datasets, selectedYear };
  }

  getChartConfig(chartData) {
    const t = this.getTheme();
    const c = t.colors;
    return {
      type: 'line',
      data: { datasets: chartData.datasets },
      options: {
        ...this.options,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: c.textSecondary, usePointStyle: true, pointStyle: 'line', boxWidth: 18, boxHeight: 8, padding: 10, font: { ...t.typography.legend, size: 10 }, filter: (item) => !String(item.text || '').startsWith('Selected year') }
          },
          tooltip: {
            ...this.options.plugins.tooltip,
            filter: (item) => !String(item.dataset.label || '').startsWith('Selected year'),
            callbacks: {
              title: (items) => items[0] ? `Year ${items[0].parsed.x}` : '',
              label: (ctx) => `${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString('en-RO')}k arrivals`
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            title: { display: true, text: 'Year', color: c.textSecondary, font: t.typography.axisTitle },
            min: 2022, max: 2025,
            grid: { display: false },
            ticks: { ...this.options.scales.x.ticks, stepSize: 1, callback: v => String(v), color: c.textMuted }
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

  toggleRegion(code) {
    if (this.selectedRegions.has(code)) this.selectedRegions.delete(code);
    else this.selectedRegions.add(code);
    if (this.data) this.render(this.data);
  }

  setRegions(codes, { silent = false } = {}) {
    this.selectedRegions = new Set(codes);
    if (!silent && this.data) this.render(this.data);
  }

  setYear(year) {
    this.currentYear = year;
    if (this.data) this.render(this.data, { animate: true });
  }
}
