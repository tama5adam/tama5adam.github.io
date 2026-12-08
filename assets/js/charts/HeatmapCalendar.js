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
    this.normalized = true;
    this.birdData = null;
    this.birdMetric = 'observations';
    this.birdNormalized = true;
    this._onResize = () => { if (this.data && this.canvas && this.canvas.offsetParent !== null) this.render(this.data, { animate: false }); };
    window.addEventListener('resize', this._onResize);
  }

  buildData(data) {
    if (this.birdData) return this._buildBirdHeatmapData();
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const allRegions = (data?.nuts2Metadata || CONFIG.NUTS2_REGIONS);
    const selected = this.currentRegion;
    let regions = allRegions;
    if (this.currentLevel === 'county' && selected && selected !== 'ALL' && selected !== 'RO') {
      const county = CONFIG.COUNTIES.find(c => c.code === selected);
      regions = allRegions.filter(r => r.code === county?.nuts2);
    } else if (selected && selected !== 'ALL' && selected !== 'RO') {
      regions = allRegions.filter(r => r.code === selected);
    }
    const labelsY = regions.map(r => r.name);
    const fullMonths = CONFIG.MONTHS;
    const labelsX = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const matrixData = [];
    let min = Infinity, max = -Infinity;

    regions.forEach((r) => {
      const region = data?.nuts2?.[r.code];
      const rawValues = labelsX.map((month, col) => {
        const fullMonth = fullMonths[col] || month;
        if (this.mode === 'avg') {
          const vals = CONFIG.YEARS.map(y => region?.years?.[y]?.months?.[col]?.overnightStays).filter(n => Number.isFinite(n));
          return vals.length ? vals.reduce((a,b)=>a+b,0) / vals.length : null;
        }
        const raw = region?.years?.[year]?.months?.[col]?.overnightStays;
        return Number.isFinite(raw) ? raw : null;
      });
      const finite = rawValues.filter(Number.isFinite);
      const annualMean = finite.length ? finite.reduce((a,b)=>a+b,0) / finite.length : null;

      labelsX.forEach((month, col) => {
        const fullMonth = fullMonths[col] || month;
        const raw = rawValues[col];
        let v = raw;
        if (this.normalized) v = (raw != null && annualMean != null && annualMean !== 0) ? (raw / annualMean) * 100 : null;
        if (v != null) { if (v < min) min = v; if (v > max) max = v; }
        matrixData.push({
          x: month,
          y: r.name,
          v,
          raw,
          annualMean,
          region: r.name,
          month,
          monthFull: fullMonth,
          year: this.mode==='avg' ? '2022–2025 avg' : year
        });
      });
    });
    const hasData = matrixData.some(d => d.v != null);
    if (!isFinite(min)) { min = 0; max = 1; }
    if (this.normalized) { min = 0; max = 200; }
    return {
      matrixData,
      labelsX,
      labelsY,
      min,
      max,
      normalized: this.normalized,
      yearLabel: this.mode==='avg' ? '2022–2025 average' : year,
      hasData
    };
  }

  _hasMatrixController() {
    try { return !!(Chart?.registry?.getController?.('matrix')); } catch { return false; }
  }

  _buildBirdHeatmapData() {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const selected = this.currentRegion;
    const allRegions = CONFIG.NUTS2_REGIONS;
    const regions = (selected && selected !== 'ALL' && selected !== 'RO') ? allRegions.filter(r => r.code === selected) : allRegions;
    const labelsY = regions.map(r => r.name);
    const labelsX = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const matrixData = [];
    let min = Infinity, max = -Infinity;
    const valueLabel = this.birdMetric === 'richness' ? 'Observed species richness' : 'Recorded observations';
    regions.forEach(r => {
      const yearRec = this.birdData?.records?.[year]?.[r.code] || {};
      const rawValues = labelsX.map((month, col) => {
        if (this.birdMetric === 'richness') return Object.values(yearRec).filter(months => Number(months?.[col]) > 0).length;
        return Object.values(yearRec).reduce((s, months) => s + (Number(months?.[col]) || 0), 0);
      });
      const finite = rawValues.filter(Number.isFinite);
      const annualMean = finite.length ? finite.reduce((a,b)=>a+b,0) / finite.length : null;
      labelsX.forEach((month, col) => {
        const raw = rawValues[col];
        const v = this.birdNormalized ? (raw != null && annualMean != null && annualMean !== 0 ? (raw / annualMean) * 100 : null) : raw;
        if (v != null) { if (v < min) min = v; if (v > max) max = v; }
        matrixData.push({ x: month, y: r.name, v, raw, annualMean, region: r.name, month, monthFull: CONFIG.MONTHS[col] || month, year, valueLabel });
      });
    });
    const hasData = matrixData.some(d => d.v != null);
    if (!isFinite(min)) { min = 0; max = 1; }
    if (this.birdNormalized) { min = 0; max = 200; }
    return { matrixData, labelsX, labelsY, min, max, normalized: this.birdNormalized, yearLabel: year, hasData, valueLabel };
  }

  getChartConfig(chartData) {
    const { matrixData, labelsX, labelsY, min, max, normalized, valueLabel } = chartData;
    const t = this.getTheme(); const c = t.colors;
    const seq = normalized ? t.palette.diverging : t.palette.sequential;
    const colorScale = (value) => {
      if (value == null || !isFinite(value)) return c.grid;
      const tnorm = normalized
        ? Math.min(1, Math.max(0, value / 200))
        : (max === min ? 0.5 : (value - min) / (max - min));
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
              title: (items) => { const r = items[0].raw; return `${r.region} — ${r.monthFull || r.month}`; },
              label: (ctx) => {
                const r = ctx.raw;
                const rawLabel = r.raw == null ? 'n/a' : Math.round(r.raw).toLocaleString('en-RO');
                if (normalized) return [`Seasonal index: ${r.v == null ? 'n/a' : r.v.toFixed(1)} (100 = region average)`, `${valueLabel || 'Value'}: ${rawLabel}`, `Year: ${r.year}`];
                return [`${valueLabel || 'Value'}: ${rawLabel}`, `Year: ${r.year}`];
              }
            }
          }
        },
        layout: { padding: { top: 6, right: 10, bottom: 4, left: 4 } },
        scales: {
          x: { type: 'category', labels: labelsX, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 }, autoSkip: false, maxRotation: 0, minRotation: 0, padding: 4 } },
          y: { type: 'category', labels: labelsY, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 }, padding: 8, autoSkip: false } }
        }
      }
    };
  }

  render(data, { animate = true } = {}) {
    if (this.isDestroyed) return;
    if (!this.canvas) { this.hideLoader(); return; }
    this.data = data;
    try {
      this.options = { ...this.options, ...(this.getTheme ? {} : {}) };
      const chartData = this.buildData(data);
      if (!chartData.hasData) {
        this.showEmptyState('No monthly tourism data available for this selection.');
        this.hideLoader();
        return;
      }
      this.clearEmptyState();
      if (this._hasMatrixController()) {
        // Use Chart.js matrix path.
        return super.render(data, { animate });
      }
      this._renderCanvasMatrix(chartData, { animate });
    } catch (e) {
      console.error(`Chart render failed for #${this.canvasId}:`, e);
      this._renderEmpty('Unable to render heatmap.');
    }
    this.hideLoader();
  }

  _renderEmpty(message) {
    if (this.chart) { this.chart.destroy(); this.chart = null; }
    const canvas = this.canvas; if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 320;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#7A8A82';
    ctx.font = '13px Inter, system-ui, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(message, w/2, h/2);
  }

  _renderCanvasMatrix(chartData, { animate = true } = {}) {
    if (this.chart) { this.chart.destroy(); this.chart = null; } // no Chart.js instance needed
    const canvas = this.canvas; if (!canvas) return;
    const t = this.getTheme(); const c = t.colors;
    const { matrixData, labelsX, labelsY, min, max, normalized, valueLabel } = chartData;
    const seq = normalized ? t.palette.diverging : t.palette.sequential;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 320;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);

    const pad = { top: 10, right: 16, bottom: 30, left: 128 };
    const gw = Math.max(10, w - pad.left - pad.right);
    const gh = Math.max(10, h - pad.top - pad.bottom);
    const cellW = gw / labelsX.length;
    const cellH = gh / labelsY.length;
    const colorFor = (v) => {
      if (v == null || !isFinite(v)) return c.grid;
      const tnorm = normalized
        ? Math.min(1, Math.max(0, v / 200))
        : (max === min ? 0.5 : (v - min) / (max - min));
      const idx = Math.min(Math.max(Math.floor(tnorm * (seq.length - 1)), 0), seq.length - 1);
      return seq[idx];
    };

    // Y labels
    ctx.fillStyle = c.textMuted; ctx.font = '11px Inter, system-ui, sans-serif'; ctx.textAlign='right'; ctx.textBaseline='middle';
    labelsY.forEach((lab, i) => {
      const name = lab.length > 16 ? lab.slice(0, 15) + '…' : lab;
      ctx.fillText(name, pad.left - 10, pad.top + i * cellH + cellH/2);
    });
    // X labels (abbreviated)
    ctx.textAlign='center'; ctx.textBaseline='top';
    labelsX.forEach((lab, i) => ctx.fillText(lab, pad.left + i * cellW + cellW/2, pad.top + gh + 6));

    // Cells
    const prev = this._lastHeatmapValues || {};
    const next = {};
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = (!animate || reduceMotion) ? 0 : 800;
    const start = performance.now();
    const draw = (progress) => {
      const p = duration === 0 ? 1 : Math.min(1, Math.max(0, progress));
      const ease = p < 0.5 ? 2*p*p : 1 - Math.pow(-2*p+2,2)/2;
      // redraw cell area
      ctx.clearRect(pad.left - 1, pad.top - 1, gw + 2, gh + 2);
      matrixData.forEach(d => {
        const col = labelsX.indexOf(d.x); const row = labelsY.indexOf(d.y);
        if (col < 0 || row < 0) return;
        const key = `${d.y}|${d.x}`;
        const from = Number.isFinite(prev[key]) ? prev[key] : (d.v ?? 0);
        const to = d.v == null ? null : d.v;
        const val = to == null ? null : (from + (to - from) * ease);
        next[key] = to == null ? NaN : to;
        const x = pad.left + col * cellW + 1.5;
        const y = pad.top + row * cellH + 1.5;
        const cw = Math.max(2, cellW - 3);
        const ch = Math.max(2, cellH - 3);
        ctx.fillStyle = colorFor(val);
        const r = 2;
        ctx.beginPath();
        ctx.moveTo(x+r,y); ctx.arcTo(x+cw,y,x+cw,y+ch,r); ctx.arcTo(x+cw,y+ch,x,y+ch,r); ctx.arcTo(x,y+ch,x,y,r); ctx.arcTo(x,y,x+cw,y,r);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = t.dark ? 'rgba(34,34,32,0.9)' : 'rgba(247,247,242,0.95)';
        ctx.lineWidth = 1; ctx.stroke();
      });
      if (p < 1) requestAnimationFrame((ts)=>draw((ts-start)/duration));
      else this._lastHeatmapValues = { ...prev, ...next };
    };
    draw(0);

    // Store meta for tooltip handling
    this._heatmapMeta = { pad, gw, gh, cellW, cellH, labelsX, labelsY, matrixData };
    this._bindCanvasTooltip(canvas, (evt) => {
      const rect = canvas.getBoundingClientRect();
      const mx = evt.clientX - rect.left; const my = evt.clientY - rect.top;
      const m = this._heatmapMeta; if (!m) return null;
      if (mx < m.pad.left || mx > m.pad.left+m.gw || my < m.pad.top || my > m.pad.top+m.gh) return null;
      const col = Math.floor((mx - m.pad.left) / m.cellW);
      const row = Math.floor((my - m.pad.top) / m.cellH);
      const d = m.matrixData.find(x => x.x === m.labelsX[col] && x.y === m.labelsY[row]);
      if (!d) return null;
      const rawLabel = d.raw == null ? 'n/a' : Math.round(d.raw).toLocaleString('en-RO');
      const valueHtml = normalized
        ? `Seasonal index: ${d.v == null ? 'n/a' : d.v.toFixed(1)} (100 = region average)<br>${valueLabel || 'Value'}: ${rawLabel}`
        : `${valueLabel || 'Value'}: ${rawLabel}`;
      return { x: evt.clientX, y: evt.clientY, html: `<strong>${d.region} — ${d.monthFull || d.month}</strong><br>${valueHtml}<br>Year: ${d.year}` };
    });
  }

  _bindCanvasTooltip(canvas, resolver) {
    if (canvas._ecoTipBound) return;
    canvas._ecoTipBound = true;
    let tip = canvas.parentElement.querySelector('.eco-canvas-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'eco-canvas-tip'; tip.style.cssText='position:fixed;pointer-events:none;background:rgba(15,40,32,0.94);color:#F7F7F2;padding:8px 10px;border-radius:8px;font-size:12px;line-height:1.5;border:1px solid rgba(168,185,154,0.35);box-shadow:0 6px 18px rgba(0,0,0,0.2);z-index:1000;display:none;max-width:240px;'; document.body.appendChild(tip); }
    canvas.addEventListener('mousemove', (e)=>{ const t = resolver(e); if(!t){ tip.style.display='none'; return; } tip.style.display='block'; tip.style.left=(t.x+12)+'px'; tip.style.top=(t.y+12)+'px'; tip.innerHTML=t.html; });
    canvas.addEventListener('mouseleave', ()=>{ tip.style.display='none'; });
  }

  setLevel(level) { this.currentLevel = level; }
  setRegion(level, regionCode, { silent = false } = {}) { this.currentLevel = level; this.currentRegion = regionCode; if (!silent && this.data) this.render(this.data, { animate: true }); }
  setNormalized(normalized) { this.normalized = !!normalized; if (this.data) this.render(this.data, { animate: true }); }
  setBirdData(data) { this.birdData = data || null; if (this.data) this.render(this.data, { animate: true }); }
  setBirdMetric(metric) { this.birdMetric = metric === 'richness' ? 'richness' : 'observations'; if (this.data) this.render(this.data, { animate: true }); }
  setBirdNormalized(normalized) { this.birdNormalized = !!normalized; if (this.data) this.render(this.data, { animate: true }); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}
