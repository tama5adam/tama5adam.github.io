// KPI Strip Component
import { CONFIG, formatCompact } from '../config.js';
import { getEipiForRegion, getTopEipiRegion } from '../utils/eipi.js';

export class KPIStrip {
  constructor() {
    this.container = document.getElementById('kpiStrip');
    this.kpis = [];
  }

  render(data, level = 'national', regionCode = null, year = null, view = 'overview', birdKpis = null) {
    if (!this.container) return;

    const targetYear = year || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    let regionData;

    if (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') {
      regionData = data.national[targetYear];
    } else if (level === 'nuts2') {
      regionData = data.nuts2[regionCode]?.years[targetYear];
    } else {
      regionData = data.counties[regionCode]?.[targetYear];
    }

    if (!regionData) {
      this.container.innerHTML = '<div class="kpi-card"><div class="kpi-label">No data</div></div>';
      return;
    }

    // Calculate YoY change for delta
    const prevYear = targetYear - 1;
    let prevData;
    if (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') {
      prevData = data.national[prevYear];
    } else if (level === 'nuts2') {
      prevData = data.nuts2[regionCode]?.years[prevYear];
    } else {
      prevData = data.counties[regionCode]?.[prevYear];
    }

    const kpiSets = {
      overview: ['arrivals','overnight','occupancy','biodiversity'],
      biodiversity: ['species','observations','topSpecies','regionsBird'],
      tourism: ['arrivals','overnight','capacity','stay'],
      investment: ['eipi','topRegion','biodiversityPotential','conservation']
    };
    const set = kpiSets[view] || kpiSets.overview;
    const eipiLevel = (level === 'county') ? 'county' : 'nuts2';
    const eipiEntry = getEipiForRegion(data, targetYear, (level === 'national' || regionCode === 'ALL' || regionCode === 'RO') ? 'RO' : regionCode, eipiLevel);
    const topEipi = getTopEipiRegion(data, targetYear, eipiLevel);
    const isMock = String(data?.metadata?.source || '').includes('MOCK');
    const kpiDefs = {
      arrivals: { label: 'Tourist Arrivals', value: regionData.totalArrivals, format: v => v == null ? 'n/a' : formatCompact(v), delta: (prevData && prevData.totalArrivals != null && regionData.totalArrivals != null && prevData.totalArrivals !== 0) ? ((regionData.totalArrivals / prevData.totalArrivals) - 1) * 100 : null, deltaLabel: 'YoY' },
      overnight: { label: 'Overnight Stays', value: regionData.totalOvernightStays, format: v => v == null ? 'n/a' : formatCompact(v), delta: (prevData && prevData.totalOvernightStays != null && regionData.totalOvernightStays != null && prevData.totalOvernightStays !== 0) ? ((regionData.totalOvernightStays / prevData.totalOvernightStays) - 1) * 100 : null, deltaLabel: 'YoY' },
      occupancy: { label: 'Avg Occupancy', value: regionData.avgOccupancy, format: v => v == null ? 'n/a' : (v.toFixed(1) + '%'), delta: (prevData && prevData.avgOccupancy != null && regionData.avgOccupancy != null) ? regionData.avgOccupancy - prevData.avgOccupancy : null, deltaLabel: 'pp' },
      biodiversity: { label: 'Exploratory Bird Biodiversity Index', value: regionData.biodiversityIndex, format: v => v == null ? 'n/a' : v.toFixed(1), delta: (prevData && prevData.biodiversityIndex != null && regionData.biodiversityIndex != null) ? regionData.biodiversityIndex - prevData.biodiversityIndex : null, deltaLabel: 'pts' },
      species: { label: 'Total Bird Species Recorded', value: birdKpis?.totalSpecies ?? null, format: v => (v == null ? 'n/a' : (typeof v==='number'? formatCompact(v):v)), delta: null, deltaLabel: '' },
      observations: { label: 'Total Bird Observations', value: birdKpis?.totalObservations ?? null, format: v => (v == null ? 'n/a' : (typeof v==='number'? formatCompact(v):v)), delta: null, deltaLabel: '' },
      topSpecies: { label: 'Most Frequently Recorded Species', value: birdKpis?.topSpecies ?? 'n/a', format: v => (v == null || v === '' ? 'n/a' : v), delta: null, deltaLabel: '' },
      regionsBird: { label: 'Regions with Bird Observations', value: birdKpis?.regionsWithObservations ?? null, format: v => (v == null ? 'n/a' : (typeof v==='number'? String(v):v)), delta: null, deltaLabel: '' },
      protected: { label: 'Protected Area Share', value: regionData.protectedAreaPct, format: v => v == null ? 'n/a' : (v.toFixed(1) + '%'), delta: null, deltaLabel: '' },
      capacity: { label: 'Accommodation Capacity', value: regionData.accommodationCapacity ?? (isMock && regionData.totalArrivals != null ? Math.round(regionData.totalArrivals*0.1) : null), format: v => v == null ? 'n/a' : formatCompact(v), delta: null, deltaLabel: '' },
      stay: { label: 'Avg Length of Stay (nights)', value: regionData.averageLengthOfStay ?? regionData.avgStayDuration ?? null, format: v => v == null ? 'n/a' : v.toFixed(1), delta: null, deltaLabel: '' },
      eipi: { label: 'EIPI Score', value: eipiEntry?.score ?? null, format: v => v == null ? 'n/a' : v.toFixed(1), delta: null, deltaLabel: '' },
      topRegion: { label: 'Top Investment Region', value: topEipi?.name ?? '—', format: v => v ?? '—', delta: null, deltaLabel: '' },
      biodiversityPotential: { label: 'Exploratory Bird Biodiversity Index', value: regionData.biodiversityIndex, format: v => v == null ? 'n/a' : v.toFixed(1), delta: null, deltaLabel: '' },
      conservation: { label: 'Conservation Value', value: regionData.protectedAreaPct, format: v => v == null ? 'n/a' : (v.toFixed(1) + '%'), delta: null, deltaLabel: '' }
    };
    this.kpis = set.map(k => kpiDefs[k]);

    const prev = this._lastValues || {};
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.container.innerHTML = this.kpis.map((kpi, i) => this.renderKPI(kpi, i)).join('');
    const valueEls = this.container.querySelectorAll('[data-kpi-value]');
    valueEls.forEach((el, i) => {
      const kpi = this.kpis[i];
      const key = `${view}:${level}:${regionCode}:${kpi.label}`;
      const next = Number.isFinite(kpi.value) ? Number(kpi.value) : null;
      const prevVal = prev[key];
      if (!reduceMotion && Number.isFinite(prevVal) && Number.isFinite(next) && prevVal !== next) {
        this.animateValue(el, prevVal, next, kpi.format);
      } else {
        el.textContent = kpi.format(kpi.value);
      }
      prev[key] = next;
    });
    this._lastValues = prev;
  }

  animateValue(el, from, to, format) {
    const start = performance.now();
    const dur = 800;
    // reserve width to prevent layout shift during number animation
    const fromText = format(from);
    const toText = format(to);
    const maxChars = Math.max((fromText||'').length, (toText||'').length, (el.textContent||'').length);
    el.style.display = 'inline-block';
    el.style.minWidth = `calc(${maxChars}ch + 2px)`;
    el.style.fontVariantNumeric = 'tabular-nums';
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const e = t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2,2)/2;
      const v = from + (to - from) * e;
      el.textContent = format(v);
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = format(to);
    };
    requestAnimationFrame(step);
  }

  renderKPI(kpi, idx=0) {
    const formattedValue = kpi.format(kpi.value);
    let deltaHtml = '<div class="kpi-delta placeholder">+0.0</div>';
    if (kpi.delta !== null && kpi.delta !== undefined) {
      const isPositive = kpi.delta > 0;
      const deltaClass = isPositive ? 'positive' : 'negative';
      const sign = isPositive ? '+' : '';
      deltaHtml = `<div class="kpi-delta ${deltaClass}">${sign}${kpi.delta.toFixed(1)}${kpi.deltaLabel}</div>`;
    }

    return `
      <div class="kpi-card">
        <div class="kpi-label">${kpi.label}</div>
        <div class="kpi-value" data-kpi-value="${idx}">${formattedValue}</div>
        ${deltaHtml}
      </div>
    `;
  }
}