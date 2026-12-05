// Horizontal Bar Chart: Regional Investment Ranking
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';

export class HorizontalBar extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.sortBy = 'investmentScore';
    this.sortDesc = true;
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const regions = data.nuts2 || {};
    const scored = Object.entries(regions).map(([code, region]) => {
      const yearData = region.years[year];
      if (!yearData) return null;
      // Keep existing mock score logic (demo only).
      const biodiversityScore = (yearData.biodiversityIndex / 100) * 30;
      const tourismScore = Math.min(30, (yearData.totalArrivals / 5000000) * 30);
      const growthScore = Math.min(20, Math.max(0, (yearData.tourismGrowth + 5) * 2));
      const protectedScore = (yearData.protectedAreaPct / 50) * 20;
      const investmentScore = biodiversityScore + tourismScore + growthScore + protectedScore;
      return { code, name: region.name, investmentScore, biodiversityIndex: yearData.biodiversityIndex, protectedAreaPct: yearData.protectedAreaPct, totalArrivals: yearData.totalArrivals, tourismGrowth: yearData.tourismGrowth };
    }).filter(Boolean);

    // Keep stable category order during playback so bars animate by value, not by reordering.
    const order = ['RO11','RO12','RO21','RO22','RO31','RO32','RO41','RO42'];
    scored.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));

    return {
      labels: scored.map(d => d.name),
      values: scored.map(d => d.investmentScore),
      colors: scored.map(d => colorWithAlpha(regionColor(d.code), 0.78)),
      borderColors: scored.map(d => regionColor(d.code)),
      scored,
      year
    };
  }

  getChartConfig(chartData) {
    const { labels, values, colors, borderColors, scored, year } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Investment potential score',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 5,
          borderSkipped: false,
          maxBarThickness: 28
        }]
      },
      options: {
        ...this.options,
        indexAxis: 'y',
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = scored[context.dataIndex];
                return [
                  `Score: ${d.investmentScore.toFixed(1)} / 100 (mock composite)`,
                  `Biodiversity: ${d.biodiversityIndex.toFixed(1)}`,
                  `Protected area: ${d.protectedAreaPct.toFixed(1)}%`,
                  `Arrivals: ${d.totalArrivals.toLocaleString('en-RO')}`,
                  `Growth: ${d.tourismGrowth >= 0 ? '+' : ''}${d.tourismGrowth.toFixed(1)}%`
                ];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            title: { display: true, text: 'Investment potential score (0–100, mock composite)', color: c.textSecondary, font: t.typography.axisTitle },
            min: 0, max: 100,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: formatAxisNumber }
          },
          y: {
            ...this.options.scales.y,
            grid: { display: false },
            ticks: { ...this.options.scales.y.ticks, color: c.textMuted, font: { ...t.typography.tick, size: 11 } }
          }
        }
      }
    };
  }

  setSort(field, desc) { this.sortBy = field; this.sortDesc = desc; if (this.data) this.render(this.data); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}

registerChart('horizontalBar', new HorizontalBar('horizontalBar'));
