// Horizontal Bar Chart: Regional arrivals comparison (tourism) or investment ranking.
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { regionColor, colorWithAlpha, formatAxisNumber } from './chartTheme.js';
import { calculateEipiScores } from '../utils/eipi.js';
import { cleanScientificName } from '../utils/speciesNames.js';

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

const birdSpeciesLabelPlugin = {
  id: 'ecoBirdSpeciesLabels',
  afterDatasetsDraw(chart, args, opts) {
    if (!opts || !opts.labels) return;
    const { ctx, chartArea, scales } = chart;
    const y = scales.y;
    if (!y) return;
    ctx.save();
    ctx.fillStyle = opts.color || '#7A8A82';
    ctx.font = 'italic 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    opts.labels.forEach((label, i) => {
      if (!label) return;
      const pos = y.getPixelForValue(i);
      ctx.fillText(label, chartArea.left + 4, pos + 9);
    });
    ctx.restore();
  }
};

export class HorizontalBar extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.mode = 'eipi';
    this.sortBy = 'investmentScore';
    this.sortDesc = true;
    this.currentLevel = 'nuts2';
    this.currentRegion = 'ALL';
    this.residence = 'TOTAL';
    this.arrivalsView = 'volume';
    this.birdData = null;
    this._onResize = () => { if (this.data && this.canvas && this.canvas.offsetParent !== null) this.render(this.data, { animate: false }); };
    window.addEventListener('resize', this._onResize);
  }

  setMode(mode) {
    this.mode = ['arrivals', 'visitingTypes', 'accommodationTypes', 'birdSpecies'].includes(mode) ? mode : 'eipi';
    if (this.data) this.render(this.data, { animate: false });
  }

  setResidence(residence) {
    this.residence = ['TOTAL', 'DOM', 'FOR'].includes(String(residence).toUpperCase()) ? String(residence).toUpperCase() : 'TOTAL';
    if (this.data) this.render(this.data, { animate: false });
  }

  setArrivalsView(view) {
    this.arrivalsView = view === 'composition' ? 'composition' : 'volume';
    if (this.data) this.render(this.data, { animate: false });
  }

  setBirdData(data) {
    this.birdData = data || null;
    if (this.data) this.render(this.data, { animate: false });
  }

  setView(level, regionCode) {
    this.currentLevel = level || 'nuts2';
    this.currentRegion = regionCode || 'ALL';
  }

  _arrivalRows(data, year) {
    const selected = this.currentRegion;
    const level = this.currentLevel || 'nuts2';
    const rows = [];

    if (level === 'national' || selected === 'RO') {
      const d = data?.national?.[year];
      if (d) rows.push({ code: 'RO', name: 'Romania (national)', totalArrivals: d.totalArrivals, arrivalsDomestic: d.arrivalsDomestic, arrivalsForeign: d.arrivalsForeign });
      return rows;
    }

    const regions = data?.nuts2 || {};
    Object.entries(regions).forEach(([code, region]) => {
      if (selected && selected !== 'ALL' && selected !== code) return;
      const d = region?.years?.[year];
      if (!d) return;
      rows.push({ code, name: region.name || code, totalArrivals: d.totalArrivals, arrivalsDomestic: d.arrivalsDomestic, arrivalsForeign: d.arrivalsForeign });
    });
    rows.sort((a, b) => (b.totalArrivals ?? -1) - (a.totalArrivals ?? -1));
    return rows;
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    if (this.mode === 'arrivals') return this._buildArrivalsData(data, year);
    if (this.mode === 'visitingTypes') return this._buildVisitingTypesData(data, year);
    if (this.mode === 'accommodationTypes') return this._buildAccommodationTypesData(data, year);
    if (this.mode === 'birdSpecies') return this._buildBirdSpeciesData(year);
    return this._buildEipiData(data, year);
  }

  _buildAccommodationTypesData(data, year) {
    const residence = this.residence || 'TOTAL';
    const selected = this.currentRegion;
    const level = this.currentLevel || 'nuts2';
    const accommodationDefs = [
      { key: 'I551', label: 'Hotels' },
      { key: 'I552', label: 'Holiday and short-stay accommodation' },
      { key: 'I553', label: 'Camping' }
    ];

    const readValue = (row, accKey) => row?.arrivalsByAccommodation?.[accKey]?.[residence] ?? null;

    let rows = [];
    if (level === 'national' || selected === 'RO') {
      const d = data?.national?.[year];
      rows = accommodationDefs.map(def => ({ key: def.key, name: def.label, value: readValue(d, def.key) }));
    } else if (selected && selected !== 'ALL') {
      const d = data?.nuts2?.[selected]?.years?.[year];
      rows = accommodationDefs.map(def => ({ key: def.key, name: def.label, value: readValue(d, def.key) }));
    } else {
      // Overview: sum the three individual categories across all eight NUTS2 regions.
      rows = accommodationDefs.map(def => {
        const values = Object.values(data?.nuts2 || {}).map(region => readValue(region?.years?.[year], def.key));
        const present = values.filter(Number.isFinite);
        return { key: def.key, name: def.label, value: present.length ? present.reduce((s, v) => s + v, 0) : null };
      });
    }

    const hasData = rows.some(r => Number.isFinite(r.value));
    if (!hasData) {
      return {
        mode: 'accommodationTypes',
        emptyMessage: 'Accommodation-type arrivals are unavailable for this selection.',
        labels: [],
        values: [],
        rows: [],
        year,
        residence,
        hasData: false
      };
    }

    return {
      mode: 'accommodationTypes',
      labels: rows.map(r => r.name),
      values: rows.map(r => r.value),
      colors: rows.map((r, i) => colorWithAlpha(['#173D32', '#3D7A6B', '#A8B99A'][i], 0.85)),
      borderColors: rows.map((r, i) => colorWithAlpha(['#173D32', '#3D7A6B', '#A8B99A'][i], 1)),
      rows,
      year,
      residence,
      hasData: true
    };
  }

  _buildVisitingTypesData(data, year) {
    const isMock = String(data?.metadata?.source || '').includes('MOCK');
    if (!isMock) {
      return {
        mode: 'visitingTypes',
        emptyMessage: 'Visiting-type data is unavailable in real mode (not included in the Eurostat arrivals extract).',
        labels: [],
        values: [],
        rows: [],
        year,
        hasData: false
      };
    }

    // Simulated distribution for mock/demo mode only. Not used in real mode.
    const rows = [
      { name: 'Holiday', value: 41.8 },
      { name: 'Visiting friends/relatives', value: 27.4 },
      { name: 'Business', value: 16.1 },
      { name: 'Medical', value: 8.3 },
      { name: 'Other', value: 6.4 }
    ].sort((a, b) => b.value - a.value).slice(0, 5);

    return {
      mode: 'visitingTypes',
      labels: rows.map(d => d.name),
      values: rows.map(d => d.value),
      colors: rows.map((d, i) => colorWithAlpha(['#173D32', '#2A5A4E', '#3D7A6B', '#5A9A88', '#A8B99A'][i], 0.85)),
      borderColors: rows.map((d, i) => colorWithAlpha(['#173D32', '#2A5A4E', '#3D7A6B', '#5A9A88', '#A8B99A'][i], 1)),
      rows,
      year,
      hasData: true
    };
  }

  _buildArrivalsData(data, year) {
    const level = this.currentLevel || 'nuts2';
    const selected = this.currentRegion;
    const rows = this._arrivalRows(data, year);
    const hasSelection = selected && selected !== 'ALL' && selected !== 'RO';
    const composition = this.arrivalsView === 'composition';

    const pct = (part, total) => {
      const p = Number(part); const t = Number(total);
      return Number.isFinite(p) && Number.isFinite(t) && t > 0 ? (p / t) * 100 : null;
    };

    return {
      mode: 'arrivals',
      composition,
      labels: rows.map(d => d.name),
      domestic: rows.map(d => composition ? pct(d.arrivalsDomestic, d.totalArrivals) : d.arrivalsDomestic),
      foreign: rows.map(d => composition ? pct(d.arrivalsForeign, d.totalArrivals) : d.arrivalsForeign),
      totals: rows.map(d => d.totalArrivals),
      colors: rows.map(d => {
        const isSel = hasSelection && d.code === selected;
        const muted = hasSelection && !isSel;
        const base = level === 'county' ? '#5A9A88' : regionColor(d.code);
        return muted ? colorWithAlpha('#9AA7A1', 0.25) : colorWithAlpha(isSel ? '#173D32' : base, 0.82);
      }),
      borderColors: rows.map(d => {
        const isSel = hasSelection && d.code === selected;
        const muted = hasSelection && !isSel;
        const base = level === 'county' ? '#5A9A88' : regionColor(d.code);
        return muted ? colorWithAlpha('#9AA7A1', 0.35) : colorWithAlpha(isSel ? '#173D32' : base, 1);
      }),
      rows,
      year
    };
  }

  _buildBirdSpeciesData(year) {
    const bd = this.birdData;
    const selected = this.currentRegion;
    const level = this.currentLevel || 'nuts2';
    const aggregate = level === 'national' || selected === 'ALL' || selected === 'RO' || level === 'county';
    let totals = {};
    const commonByScientific = new Map((bd?.species || []).map(s => [cleanScientificName(s.scientific), s.common]));
    if (bd?.speciesRegional?.length) {
      const filtered = bd.speciesRegional.filter(r => String(r.year) === String(year) && (aggregate || r.region_code === selected));
      filtered.forEach(r => {
        const scientific = cleanScientificName(r.species);
        const label = commonByScientific.get(scientific) || scientific;
        if (!totals[r.species]) totals[r.species] = { value: 0, scientific, label };
        totals[r.species].value += Number(r.occurrence_records) || 0;
      });
    } else if (bd?.records?.[year]) {
      const regionCodes = aggregate ? Object.keys(bd.records[year]) : [selected];
      const names = new Map((bd.species || []).map(s => [s.id, s.common || s.scientific]));
      const scientific = new Map((bd.species || []).map(s => [s.id, s.scientific || s.common]));
      regionCodes.forEach(code => {
        const bySpecies = bd.records[year][code] || {};
        Object.entries(bySpecies).forEach(([sid, months]) => {
          const value = (months || []).reduce((a, b) => a + (Number(b) || 0), 0);
          const name = names.get(sid) || sid;
          if (!totals[name]) totals[name] = { value: 0, scientific: scientific.get(sid) || sid, label: name };
          totals[name].value += value;
        });
      });
    }
    const rows = Object.entries(totals)
      .map(([key, d]) => ({ name: d.label || key, value: d.value, scientific: d.scientific }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
    if (!rows.length) return { mode: 'birdSpecies', emptyMessage: 'GBIF bird species data are unavailable for this selection.', labels: [], values: [], rows: [], year, hasData: false };
    return {
      mode: 'birdSpecies',
      labels: rows.map(r => r.name),
      values: rows.map(r => r.value),
      colors: rows.map((r, i) => colorWithAlpha(['#173D32', '#2A5A4E', '#3D7A6B', '#5A9A88', '#7FAE93', '#A8B99A', '#C4D4B8', '#D7E6DB', '#B7CBA8', '#8FB08F'][i], 0.88)),
      borderColors: rows.map((r, i) => colorWithAlpha(['#173D32', '#2A5A4E', '#3D7A6B', '#5A9A88', '#7FAE93', '#A8B99A', '#C4D4B8', '#D7E6DB', '#B7CBA8', '#8FB08F'][i], 1)),
      rows,
      year,
      hasData: true
    };
  }

  _buildEipiData(data, year) {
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
      mode: 'eipi',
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
    if (chartData.mode === 'arrivals') return this._arrivalsChartConfig(chartData);
    if (chartData.mode === 'visitingTypes') return this._visitingTypesChartConfig(chartData);
    if (chartData.mode === 'accommodationTypes') return this._accommodationTypesChartConfig(chartData);
    if (chartData.mode === 'birdSpecies') return this._birdSpeciesChartConfig(chartData);
    return this._eipiChartConfig(chartData);
  }

  _accommodationTypesChartConfig(chartData) {
    const { labels, values, colors, borderColors, rows, year, residence } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Tourist arrivals',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 5,
          borderSkipped: false,
          maxBarThickness: 26
        }]
      },
      options: {
        ...this.options,
        indexAxis: 'y',
        layout: { padding: { top: 4, right: 48, bottom: 0, left: 0 } },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = rows[context.dataIndex];
                return [
                  `Arrivals: ${Number.isFinite(d.value) ? Number(d.value).toLocaleString('en-RO') : 'n/a'}`,
                  `Residence: ${residence}`,
                  `Year: ${year}`
                ];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            title: { display: true, text: 'Tourist arrivals', color: c.textSecondary, font: t.typography.axisTitle },
            beginAtZero: true,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: formatAxisNumber }
          },
          y: {
            ...this.options.scales.y,
            type: 'category',
            labels,
            grid: { display: false },
            ticks: { ...(this.options.scales?.y?.ticks || {}), color: c.textPrimary, font: { ...t.typography.tick, size: 11 }, autoSkip: false, padding: 8, callback: (v, i) => labels[i] ?? v }
          }
        }
      }
    };
  }

  _visitingTypesChartConfig(chartData) {
    const { labels, values, colors, borderColors, rows, year } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Share of arrivals',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 5,
          borderSkipped: false,
          maxBarThickness: 24
        }]
      },
      options: {
        ...this.options,
        indexAxis: 'y',
        layout: { padding: { top: 4, right: 36, bottom: 0, left: 0 } },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = rows[context.dataIndex];
                return [`Share: ${Number(d.value).toFixed(1)}%`, `Year: ${year}`];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            title: { display: true, text: 'Share of arrivals (%)', color: c.textSecondary, font: t.typography.axisTitle },
            min: 0, max: 50,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: v => `${v}%` }
          },
          y: {
            ...this.options.scales.y,
            type: 'category',
            labels,
            grid: { display: false },
            ticks: { ...(this.options.scales?.y?.ticks || {}), color: c.textPrimary, font: { ...t.typography.tick, size: 11 }, autoSkip: false, padding: 8, callback: (v, i) => labels[i] ?? v }
          }
        }
      }
    };
  }

  _birdSpeciesChartConfig(chartData) {
    const { labels, values, colors, borderColors, rows, year } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'bar',
      plugins: [birdSpeciesLabelPlugin],
      data: {
        labels,
        datasets: [{
          label: 'Recorded occurrences',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 22
        }]
      },
      options: {
        ...this.options,
        indexAxis: 'y',
        layout: { padding: { top: 4, right: 48, bottom: 0, left: 0 } },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: { display: false },
          birdSpeciesLabels: { labels: rows.map(r => r.scientific), color: '#7A8A82' },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = rows[context.dataIndex];
                return [`Recorded occurrences: ${Number(d.value).toLocaleString('en-RO')}`, `Scientific name: ${d.scientific}`, `Year: ${year}`, 'Occurrences ≠ abundance'];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            title: { display: true, text: 'Recorded occurrences', color: c.textSecondary, font: t.typography.axisTitle },
            beginAtZero: true,
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: formatAxisNumber }
          },
          y: {
            ...this.options.scales.y,
            type: 'category',
            labels,
            grid: { display: false },
            ticks: { ...(this.options.scales?.y?.ticks || {}), color: c.textPrimary, font: { ...t.typography.tick, size: 11 }, autoSkip: false, padding: 8, callback: (v, i) => labels[i] ?? v }
          }
        }
      }
    };
  }

  _arrivalsChartConfig(chartData) {
    const { labels, domestic, foreign, totals, colors, borderColors, rows, year, composition } = chartData;
    const t = this.getTheme(); const c = t.colors;
    const axisTitle = composition ? 'Share of arrivals (%)' : 'Tourist arrivals (thousands)';
    const tickCallback = composition ? (v) => `${v}%` : formatAxisNumber;

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: composition ? 'Domestic share' : 'Domestic arrivals',
            data: domestic,
            backgroundColor: colors,
            borderColor: borderColors,
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 28
          },
          {
            label: composition ? 'Foreign share' : 'Foreign arrivals',
            data: foreign,
            backgroundColor: colors.map(col => colorWithAlpha('#A8B99A', 0.9)),
            borderColor: borderColors,
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 28
          }
        ]
      },
      options: {
        ...this.options,
        indexAxis: 'y',
        layout: { padding: { top: 4, right: 48, bottom: 0, left: 0 } },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: c.textSecondary, usePointStyle: true, pointStyle: 'rect', boxWidth: 12, boxHeight: 8, padding: 10, font: { ...t.typography.legend, size: 10 } }
          },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = rows[context.dataIndex];
                const total = Number(d.totalArrivals);
                const dom = Number(d.arrivalsDomestic);
                const forArr = Number(d.arrivalsForeign);
                const domPct = total > 0 ? (dom / total) * 100 : null;
                const forPct = total > 0 ? (forArr / total) * 100 : null;
                return [
                  `Total: ${Number.isFinite(total) ? total.toLocaleString('en-RO') : 'n/a'}`,
                  `Domestic: ${Number.isFinite(dom) ? dom.toLocaleString('en-RO') : 'n/a'}${domPct == null ? '' : ` (${domPct.toFixed(1)}%)`}`,
                  `Foreign: ${Number.isFinite(forArr) ? forArr.toLocaleString('en-RO') : 'n/a'}${forPct == null ? '' : ` (${forPct.toFixed(1)}%)`}`,
                  `Year: ${year}`
                ];
              }
            }
          }
        },
        scales: {
          ...this.options.scales,
          x: {
            ...this.options.scales.x,
            type: 'linear',
            stacked: true,
            title: { display: true, text: axisTitle, color: c.textSecondary, font: t.typography.axisTitle },
            beginAtZero: true,
            ...(composition ? { min: 0, max: 100 } : {}),
            grid: { color: c.grid },
            ticks: { ...this.options.scales.x.ticks, color: c.textMuted, callback: tickCallback }
          },
          y: {
            ...this.options.scales.y,
            type: 'category',
            stacked: true,
            labels,
            grid: { display: false },
            ticks: { ...(this.options.scales?.y?.ticks || {}), color: c.textPrimary, font: { ...t.typography.tick, size: 11 }, autoSkip: false, padding: 8, callback: (v, i) => labels[i] ?? v }
          }
        }
      }
    };
  }

  _eipiChartConfig(chartData) {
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