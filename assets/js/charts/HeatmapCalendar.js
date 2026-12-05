// Heatmap: Monthly Tourism Seasonality (regions x months)
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { colorWithAlpha } from './chartTheme.js';

export class HeatmapCalendar extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.currentLevel = 'nuts2';
    this.currentRegion = 'RO32';
    this.mode = 'year'; // year | avg
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const regions = (data.nuts2Metadata || CONFIG.NUTS2_REGIONS);
    const labelsY = regions.map(r => r.name);
    const labelsX = CONFIG.MONTHS;
    const matrixData = [];
    let min = Infinity, max = -Infinity;

    regions.forEach((r, row) => {
      const region = data.nuts2[r.code];
      labelsX.forEach((month, col) => {
        let v = 0;
        if (this.mode === 'avg') {
          const vals = CONFIG.YEARS.map(y => region?.years?.[y]?.months?.[col]?.overnightStays ?? 0);
          v = vals.reduce((a,b)=>a+b,0) / vals.length;
        } else {
          v = region?.years?.[year]?.months?.[col]?.overnightStays ?? 0;
        }
        if (v < min) min = v;
        if (v > max) max = v;
        matrixData.push({ x: month, y: r.name, v, region: r.name, month, year: this.mode==='avg' ? '2022–2025 avg' : year });
      });
    });
    if (!isFinite(min)) { min = 0; max = 1; }
    return { matrixData, labelsX, labelsY, min, max, yearLabel: this.mode==='avg' ? '2022–2025 average' : year };
  }

  getChartConfig(chartData) {
    const { matrixData, labelsX, labelsY, min, max } = chartData;
    const t = this.getTheme(); const c = t.colors;
    const seq = t.palette.sequential;
    const colorScale = (value) => {
      if (value == null || !isFinite(value)) return c.grid;
      const tnorm = max === min ? 0.5 : (value - min) / (max - min);
      const idx = Math.min(Math.max(Math.floor(tnorm * (seq.length - 1)), 0), seq.length - 1);
      return seq[idx];
    };
    return {
      type: 'matrix',
      data: {
        datasets: [{
          label: 'Overnight stays',
          data: matrixData,
          width: ({chart}) => (chart.chartArea || {}).width ? (chart.chartArea.width / labelsX.length) - 3 : 20,
          height: ({chart}) => (chart.chartArea || {}).height ? (chart.chartArea.height / labelsY.length) - 3 : 20,
          borderWidth: 1,
          borderColor: t.dark ? 'rgba(34,34,32,0.9)' : 'rgba(247,247,242,0.95)',
          borderRadius: 2,
          backgroundColor: (ctx) => ctx.raw ? colorScale(ctx.raw.v) : c.grid,
          hoverBackgroundColor: (ctx) => ctx.raw ? colorScale(ctx.raw.v) : c.grid,
          hoverBorderColor: colorWithAlpha(c.textPrimary, 0.35)
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: this.options.animation,
        plugins: {
          legend: { display: false },
          title: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            displayColors: false,
            callbacks: {
              title: (items) => { const r = items[0].raw; return `${r.region} — ${r.month}`; },
              label: (ctx) => [`Overnight stays: ${Math.round(ctx.raw.v).toLocaleString('en-RO')}`, `Period: ${ctx.raw.year}`]
            }
          }
        },
        scales: {
          x: { type: 'category', labels: labelsX, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: t.typography.tick } },
          y: { type: 'category', labels: labelsY, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: t.typography.tick, padding: 6 } }
        }
      }
    };
  }

  setLevel(level) { this.currentLevel = level; }
  setRegion(level, regionCode, { silent = false } = {}) { this.currentLevel = level; this.currentRegion = regionCode; if (!silent && this.data) this.render(this.data, { animate: true }); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}
