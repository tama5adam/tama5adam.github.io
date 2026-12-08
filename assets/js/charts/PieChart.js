// Pie Chart: Arrivals by Type of Accommodation.
import { ChartBase } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { colorWithAlpha } from './chartTheme.js';

const ACCOMMODATION_DEFS = [
  { key: 'I551', label: 'Hotels', color: '#173D32' },
  { key: 'I552', label: 'Holiday and short-stay', color: '#3D7A6B' },
  { key: 'I553', label: 'Camping', color: '#A8B99A' }
];

export class PieChart extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.currentLevel = 'nuts2';
    this.currentRegion = 'ALL';
    this.residence = 'TOTAL';
  }

  setYear(year) {
    this.currentYear = year;
    if (this.data) this.render(this.data, { animate: false });
  }

  setView(level, regionCode) {
    this.currentLevel = level || 'nuts2';
    this.currentRegion = regionCode || 'ALL';
  }

  setResidence(residence) {
    this.residence = ['TOTAL', 'DOM', 'FOR'].includes(String(residence).toUpperCase()) ? String(residence).toUpperCase() : 'TOTAL';
  }

  _read(row, accKey) {
    return row?.arrivalsByAccommodation?.[accKey]?.[this.residence] ?? null;
  }

  _mockShare(row) {
    const total = row?.totalArrivals;
    if (!Number.isFinite(total)) return null;
    return total;
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const isMock = String(data?.metadata?.source || '').includes('MOCK');
    const selected = this.currentRegion;
    const level = this.currentLevel || 'nuts2';

    let rows = [];
    if (level === 'national' || selected === 'RO') {
      const d = data?.national?.[year];
      rows = ACCOMMODATION_DEFS.map(def => ({ key: def.key, name: def.label, value: isMock ? this._mockShare(d) : this._read(d, def.key) }));
    } else if (selected && selected !== 'ALL') {
      const d = data?.nuts2?.[selected]?.years?.[year];
      rows = ACCOMMODATION_DEFS.map(def => ({ key: def.key, name: def.label, value: isMock ? this._mockShare(d) : this._read(d, def.key) }));
    } else {
      rows = ACCOMMODATION_DEFS.map(def => {
        const values = Object.values(data?.nuts2 || {}).map(region => {
          const d = region?.years?.[year];
          return isMock ? this._mockShare(d) : this._read(d, def.key);
        }).filter(Number.isFinite);
        return { key: def.key, name: def.label, value: values.length ? values.reduce((s, v) => s + v, 0) : null };
      });
    }

    if (isMock) {
      // Aesthetic simulated split for mock mode; preserves total arrivals scale.
      const total = rows[0]?.value;
      const shares = [0.66, 0.27, 0.07];
      rows = ACCOMMODATION_DEFS.map((def, i) => ({ key: def.key, name: def.label, value: Number.isFinite(total) ? Math.round(total * shares[i]) : null }));
    }

    const present = rows.filter(r => Number.isFinite(r.value));
    if (!present.length) {
      return { emptyMessage: 'Accommodation-type arrivals are unavailable for this selection.', labels: [], values: [], rows: [], year, hasData: false };
    }

    return {
      labels: rows.map(r => r.name),
      values: rows.map(r => r.value),
      colors: ACCOMMODATION_DEFS.map(def => colorWithAlpha(def.color, 0.88)),
      borderColors: ACCOMMODATION_DEFS.map(def => def.color),
      rows,
      year,
      residence: this.residence,
      hasData: true
    };
  }

  getChartConfig(chartData) {
    const { labels, values, colors, borderColors, rows, year, residence } = chartData;
    const t = this.getTheme(); const c = t.colors;
    return {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          label: 'Tourist arrivals',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 2,
          hoverOffset: 8
        }]
      },
      options: {
        ...this.options,
        cutout: '58%',
        layout: { padding: 8 },
        plugins: {
          ...this.options.plugins,
          title: { display: false },
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: c.textSecondary, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 10, font: { ...t.typography.legend, size: 10 } }
          },
          tooltip: {
            ...this.options.plugins.tooltip,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => {
                const d = rows[context.dataIndex];
                const value = Number(d.value);
                const total = rows.reduce((s, r) => s + (Number.isFinite(r.value) ? Number(r.value) : 0), 0);
                const pct = total > 0 ? (value / total) * 100 : null;
                return [
                  `Arrivals: ${Number.isFinite(value) ? value.toLocaleString('en-RO') : 'n/a'}`,
                  `Share: ${pct == null ? 'n/a' : pct.toFixed(1) + '%'}`,
                  `Residence: ${residence}`,
                  `Year: ${year}`
                ];
              }
            }
          }
        },
        scales: {}
      }
    };
  }
}