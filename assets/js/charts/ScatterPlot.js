// Scatter Plot: Biodiversity vs Tourism
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class ScatterPlot extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const regions = data.nuts2 || {};
    const t = this.getTheme();
    const points = [];

    Object.entries(regions).forEach(([code, region]) => {
      const yearData = region.years[year];
      if (!yearData) return;
      const color = regionColor(code);
      points.push({
        x: yearData.biodiversityIndex,
        y: yearData.totalArrivals / 1000,
        year,
        region: code,
        name: region.name,
        protectedArea: yearData.protectedAreaPct,
        growth: yearData.tourismGrowth,
        arrivals: yearData.totalArrivals,
        _color: color
      });
    });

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

    const datasets = points.map(p => ({
      label: p.name,
      data: [p],
      backgroundColor: colorWithAlpha(p._color, 0.72),
      borderColor: t.dark ? colorWithAlpha('#F7F7F2', 0.28) : colorWithAlpha('#FFFFFF', 0.95),
      borderWidth: 1.5,
      pointRadius: 7,
      pointHoverRadius: 10,
      pointHoverBorderWidth: 2.5,
      pointHoverBorderColor: p._color,
      pointHoverBackgroundColor: p._color,
      hoverBackgroundColor: p._color,
      showLine: false,
      parsing: false
    }));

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

    return { datasets, year };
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
                return [
                  `Biodiversity Index: ${Number(d.x).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`,
                  `Tourist Arrivals: ${Number(d.arrivals ?? d.y * 1000).toLocaleString('en-US')}`,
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
            title: { display: true, text: 'Tourist arrivals (thousands)', color: c.textSecondary, font: t.typography.axisTitle },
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

registerChart('scatterPlot', new ScatterPlot('scatterPlot'));
