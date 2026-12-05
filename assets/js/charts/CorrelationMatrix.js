// Correlation Matrix Heatmap
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { colorWithAlpha } from './chartTheme.js';

export class CorrelationMatrix extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.currentLevel = 'nuts2';
    this.currentRegion = 'RO32';
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    let regionData;
    if (this.currentLevel === 'national') regionData = data.national[year];
    else if (this.currentLevel === 'nuts2') regionData = data.nuts2[this.currentRegion]?.years[year];
    else regionData = data.counties[this.currentRegion]?.[year];
    if (!regionData) return { matrix: [], labels: [], year, regionName: this.getRegionName(data) };

    const indicatorMetas = CONFIG.INDICATORS.filter(ind => ind.correlation);
    const indicators = indicatorMetas.map(ind => ind.key);
    const matrix = [];
    for (let i = 0; i < indicators.length; i++) {
      for (let j = 0; j < indicators.length; j++) {
        const key1 = indicators[i], key2 = indicators[j];
        const val1 = regionData[key1], val2 = regionData[key2];
        let correlation = 1;
        if (i !== j && val1 !== undefined && val2 !== undefined) correlation = this.getProxyCorrelation(key1, key2);
        matrix.push({ x: indicatorMetas[i].label, y: indicatorMetas[j].label, v: correlation, label1: indicatorMetas[i].label, label2: indicatorMetas[j].label, value1: val1, value2: val2 });
      }
    }
    return { matrix, labels: indicatorMetas.map(i => i.label), year, regionName: this.getRegionName(data) };
  }

  getProxyCorrelation(key1, key2) {
    const correlations = {
      'biodiversityIndex-protectedAreaPct': 0.65,
      'biodiversityIndex-touristArrivals': -0.25,
      'biodiversityIndex-overnightStays': -0.2,
      'biodiversityIndex-accommodationCapacity': -0.3,
      'biodiversityIndex-tourismGrowth': 0.15,
      'biodiversityIndex-avgStayDuration': 0.1,
      'biodiversityIndex-population': -0.4,
      'protectedAreaPct-touristArrivals': -0.35,
      'protectedAreaPct-overnightStays': -0.3,
      'protectedAreaPct-accommodationCapacity': -0.4,
      'protectedAreaPct-tourismGrowth': 0.2,
      'protectedAreaPct-avgStayDuration': 0.15,
      'protectedAreaPct-population': -0.5,
      'touristArrivals-overnightStays': 0.95,
      'touristArrivals-accommodationCapacity': 0.85,
      'touristArrivals-tourismGrowth': -0.1,
      'touristArrivals-avgStayDuration': 0.05,
      'touristArrivals-population': 0.7,
      'overnightStays-accommodationCapacity': 0.8,
      'overnightStays-tourismGrowth': -0.1,
      'overnightStays-avgStayDuration': 0.1,
      'overnightStays-population': 0.65,
      'accommodationCapacity-tourismGrowth': -0.05,
      'accommodationCapacity-avgStayDuration': 0.1,
      'accommodationCapacity-population': 0.75,
      'tourismGrowth-avgStayDuration': 0.05,
      'tourismGrowth-population': -0.2,
      'avgStayDuration-population': -0.15
    };
    const key = [key1, key2].sort().join('-');
    return correlations[key] ?? (key1 === key2 ? 1 : 0);
  }

  getRegionName(data) {
    if (this.currentLevel === 'national') return 'Romania (National)';
    if (this.currentLevel === 'nuts2') { const region = data.nuts2[this.currentRegion]; return region ? region.name : this.currentRegion; }
    const county = data.countyMetadata?.find(c => c.code === this.currentRegion);
    return county ? county.name : this.currentRegion;
  }

  getChartConfig(chartData) {
    const { matrix, labels, year, regionName } = chartData;
    const t = this.getTheme(); const c = t.colors;
    const diverging = t.palette.diverging;
    const colorFor = (value) => {
      const idx = Math.min(Math.max(Math.floor(((value + 1) / 2) * (diverging.length - 1)), 0), diverging.length - 1);
      return diverging[idx];
    };
    return {
      type: 'matrix',
      data: {
        datasets: [{
          label: 'Correlation',
          data: matrix,
          width: ({ chart }) => (chart.chartArea || {}).width ? (chart.chartArea.width / labels.length) - 2 : 20,
          height: ({ chart }) => (chart.chartArea || {}).height ? (chart.chartArea.height / labels.length) - 2 : 20,
          borderWidth: 1,
          borderColor: t.dark ? 'rgba(34,34,32,0.9)' : 'rgba(255,255,255,0.9)',
          borderRadius: 2,
          backgroundColor: (ctx) => ctx.raw ? colorFor(ctx.raw.v) : c.grid,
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
              title: (items) => { const d = items[0].raw; return `${d.label1} × ${d.label2}`; },
              label: (ctx) => {
                const d = ctx.raw;
                const strength = Math.abs(d.v) > 0.66 ? 'strong' : Math.abs(d.v) > 0.33 ? 'moderate' : 'weak';
                const dir = d.v > 0.05 ? 'positive' : d.v < -0.05 ? 'negative' : 'neutral';
                return [`Correlation: ${d.v.toFixed(2)} (${strength} ${dir})`, 'Note: proxy relationship (demo)'];
              }
            }
          }
        },
        scales: {
          x: { type: 'category', labels, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 }, maxRotation: 45, minRotation: 35 } },
          y: { type: 'category', labels: [...labels].reverse(), offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 } } }
        }
      }
    };
  }

  setRegion(level, regionCode, { silent = false } = {}) { this.currentLevel = level; this.currentRegion = regionCode; if (!silent && this.data) this.render(this.data, { animate: true }); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}

registerChart('correlationMatrix', new CorrelationMatrix('correlationMatrix'));
