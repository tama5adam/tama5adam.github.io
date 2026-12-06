// Horizontal Bar Chart: Regional Investment Ranking
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';
import { calculateEipiScores } from '../utils/eipi.js';

const scoreLabelPlugin = {
  id: 'ecoScoreLabels',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts || !opts.enabled) return;
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data) return;
    const ds = chart.data.datasets[0];
    ctx.save();
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = opts.color || '#5A6A62';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    meta.data.forEach((bar, i) => {
      const v = ds.data[i];
      if (v == null || !Number.isFinite(v)) return;
      const text = typeof opts.format === 'function' ? opts.format(v, i) : String(v);
      const x = Math.min(bar.x + 8, chart.chartArea.right - 34);
      const y = bar.y;
      if (bar.x > chart.chartArea.right - 42) {
        ctx.textAlign = 'right';
        ctx.fillStyle = opts.insideColor || '#F7F7F2';
        ctx.fillText(text, bar.x - 8, y);
        ctx.textAlign = 'left';
        ctx.fillStyle = opts.color || '#5A6A62';
      } else {
        ctx.fillText(text, x, y);
      }
    });
    ctx.restore();
  }
};

export class HorizontalBar extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.sortBy = 'investmentScore';
    this.sortDesc = true;
    this.currentLevel = 'nuts2';
    this.currentRegion = 'ALL';
    this._onResize = () => { if (this.data && this.canvas && this.canvas.offsetParent !== null) this.render(this.data, { animate: false }); };
    window.addEventListener('resize', this._onResize);
  }

  setView(level, regionCode) {
    this.currentLevel = level || 'nuts2';
    this.currentRegion = regionCode || 'ALL';
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const level = this.currentLevel || 'nuts2';
    const scores = calculateEipiScores(data, year, level);
    const selected = this.currentRegion;
    const hasSelection = level === 'county' && selected && selected !== 'ALL';

    const scored = scores.map(s => {
      const yearData = level === 'county'
        ? (data?.counties?.[s.code]?.[year] || {})
        : (data?.nuts2?.[s.code]?.years?.[year] || {});
      return {
        code: s.code,
        name: s.name,
        investmentScore: s.score,
        biodiversityIndex: yearData.biodiversityIndex,
        protectedAreaPct: yearData.protectedAreaPct,
        totalArrivals: yearData.totalArrivals,
        tourismGrowth: yearData.tourismGrowth
      };
    });

    scored.sort((a, b) => b.investmentScore - a.investmentScore);

    return {
      labels: scored.map(d => d.name),
      values: scored.map(d => d.investmentScore),
      colors: scored.map(d => {
        const isSel = hasSelection && d.code === selected;
        const muted = hasSelection && !isSel;
        const base = level === 'county' ? '#5A9A88' : regionColor(d.code);
        return muted ? colorWithAlpha('#9AA7A1', 0.25) : colorWithAlpha(isSel ? '#173D32' : base, 0.82);
      }),
      borderColors: scored.map(d => {
        const isSel = hasSelection && d.code === selected;
        const muted = hasSelection && !isSel;
        const base = level === 'county' ? '#5A9A88' : regionColor(d.code);
        return muted ? colorWithAlpha('#9AA7A1', 0.35) : colorWithAlpha(isSel ? '#173D32' : base, 1);
      }),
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
        layout: { padding: { top: 4, right: 44, bottom: 0, left: 0 } },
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
                  `Score: ${Number(d.investmentScore).toFixed(1)} / 100 (EIPI)`,
                  `Biodiversity: ${Number(d.biodiversityIndex).toFixed(1)}`,
                  `Protected area: ${Number(d.protectedAreaPct).toFixed(1)}%`,
                  `Arrivals: ${Number(d.totalArrivals).toLocaleString('en-RO')}`,
                  `Growth: ${Number(d.tourismGrowth) >= 0 ? '+' : ''}${Number(d.tourismGrowth).toFixed(1)}%`,
                  `Year: ${year}`
                ];
              }
            }
          },
          ecoScoreLabels: {
            enabled: true,
            color: c.textMuted,
            insideColor: '#F7F7F2',
            format: (v) => v.toFixed(1)
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            title: { display: true, text: 'Investment potential score (0–100, EIPI)', color: c.textSecondary, font: t.typography.axisTitle },
            min: 0, max: 100,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: formatAxisNumber }
          },
          y: {
            ...this.options.scales.y,
            type: 'category',
            labels: labels,
            grid: { display: false },
            ticks: { ...(this.options.scales?.y?.ticks || {}), color: c.textPrimary, font: { ...t.typography.tick, size: 11 }, autoSkip: false, padding: 8, callback: (v, i) => labels[i] ?? v }
          }
        }
      },
      plugins: [scoreLabelPlugin]
    };
  }

  setSort(field, desc) { this.sortBy = field; this.sortDesc = desc; if (this.data) this.render(this.data); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}
