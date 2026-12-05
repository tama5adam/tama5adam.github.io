// Bubble Chart: Protected Areas vs Tourism vs Biodiversity
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class BubbleChart extends ChartBase {
  constructor(canvasId, options = {}) { super(canvasId, options); }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const regions = data.nuts2 || {};
    const t = this.getTheme();
    const datasets = [];

    Object.entries(regions).forEach(([code, region]) => {
      const yearData = region.years[year];
      if (!yearData) return;
      const color = regionColor(code);
      const r = Math.max(6, Math.min(26, (yearData.biodiversityIndex / 100) * 28));
      datasets.push({
        label: region.name,
        data: [{
          x: yearData.protectedAreaPct,
          y: yearData.totalArrivals / 1000,
          r,
          region: code,
          name: region.name,
          biodiversity: yearData.biodiversityIndex,
          protectedArea: yearData.protectedAreaPct,
          arrivals: yearData.totalArrivals,
          growth: yearData.tourismGrowth
        }],
        backgroundColor: colorWithAlpha(color, 0.55),
        borderColor: colorWithAlpha(color, 0.95),
        borderWidth: 1.5,
        hoverBorderWidth: 2,
        hoverBackgroundColor: colorWithAlpha(color, 0.75),
        parsing: false
      });
    });

    return { datasets, year };
  }

  getChartConfig(chartData) {
    const { datasets, year } = chartData;
    const t = this.getTheme(); const c = t.colors;
    // Size legend proxy via a dummy invisible dataset note in tooltip/footer not needed; keep simple.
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
                  `Protected area: ${d.protectedArea.toFixed(1)}%`,
                  `Tourist arrivals: ${d.arrivals.toLocaleString('en-RO')}`,
                  `Biodiversity index: ${d.biodiversity.toFixed(1)} (bubble size)`,
                  `YoY growth: ${d.growth >= 0 ? '+' : ''}${d.growth.toFixed(1)}%`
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

registerChart('bubbleChart', new BubbleChart('bubbleChart'));
