// Multi-line Chart: Tourism Growth by Region
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class MultiLineChart extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.selectedRegions = new Set(CONFIG.NUTS2_REGIONS.map(r => r.code));
  }

  buildData(data) {
    const regions = data.nuts2 || {};
    const datasets = [];
    const selectedYear = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const t = this.getTheme();

    Object.entries(regions).forEach(([code, region]) => {
      if (!this.selectedRegions.has(code)) return;
      const color = regionColor(code);
      const years = CONFIG.YEARS.map(year => {
        const d = region.years[year];
        return d ? { x: year, y: d.totalArrivals / 1000 } : null;
      }).filter(Boolean);

      datasets.push({
        label: region.name,
        data: years,
        borderColor: color,
        backgroundColor: colorWithAlpha(color, 0.08),
        borderWidth: 2,
        pointRadius: (ctx) => (ctx.raw?.x === selectedYear ? 4.5 : 0),
        pointHoverRadius: 5,
        pointBackgroundColor: (ctx) => (ctx.raw?.x === selectedYear ? color : 'transparent'),
        pointBorderColor: (ctx) => (ctx.raw?.x === selectedYear ? t.colors.surface : 'transparent'),
        pointBorderWidth: (ctx) => (ctx.raw?.x === selectedYear ? 2 : 0),
        tension: 0.35,
        fill: false,
        spanGaps: true
      });
    });

    const maxY = Math.max(1, ...datasets.flatMap(ds => ds.data.map(p => p.y || 0)));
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
          legend: { display: false },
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

registerChart('multiLineChart', new MultiLineChart('multiLineChart'));
