// Correlation Matrix Heatmap (Pearson correlations computed from mock observations)
import { ChartBase, registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';
import { colorWithAlpha } from './chartTheme.js';

function pearson(xs, ys) {
  const pairs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], y = ys[i];
    if (Number.isFinite(x) && Number.isFinite(y)) pairs.push([x, y]);
  }
  const n = pairs.length;
  if (n < 3) return { v: null, n };
  const mx = pairs.reduce((s,p)=>s+p[0],0)/n;
  const my = pairs.reduce((s,p)=>s+p[1],0)/n;
  let num = 0, dx = 0, dy = 0;
  for (const [x,y] of pairs) { const a=x-mx,b=y-my; num+=a*b; dx+=a*a; dy+=b*b; }
  if (dx === 0 || dy === 0) return { v: null, n };
  return { v: Math.max(-1, Math.min(1, num / Math.sqrt(dx*dy))), n };
}

export class CorrelationMatrix extends ChartBase {
  constructor(canvasId, options = {}) {
    super(canvasId, options);
    this.currentLevel = 'nuts2';
    this.currentRegion = 'RO32';
    this._onResize = () => { if (this.data && this.canvas && this.canvas.offsetParent !== null) this.render(this.data, { animate: false }); };
    window.addEventListener('resize', this._onResize);
  }

  _indicatorDefs() {
    // Requested indicators. Values computed from underlying mock observations (NUTS2-year rows).
    return [
      {
        key: 'totalBirdSpecies',
        label: 'Total bird species',
        get: ({ birdByRegionYear }) => birdByRegionYear.totalSpecies
      },
      {
        key: 'birdObservations',
        label: 'Bird observations',
        get: ({ birdByRegionYear }) => birdByRegionYear.totalObservations
      },
      {
        key: 'protectedAreaShare',
        label: 'Protected-area share',
        get: ({ regionYear }) => regionYear?.protectedAreaPct
      },
      {
        key: 'touristArrivals',
        label: 'Tourist arrivals',
        get: ({ regionYear }) => regionYear?.totalArrivals
      },
      {
        key: 'overnightStays',
        label: 'Overnight stays',
        get: ({ regionYear }) => regionYear?.totalOvernightStays
      },
      {
        key: 'accommodationCapacity',
        label: 'Accommodation capacity',
        get: ({ regionYear, regionCode, year, data }) => {
          // Derived from monthly mock accommodationCapacity (average monthly capacity across 12 months).
          // No annual field exists; monthly simulated values are used transparently.
          const months = regionYear?.months;
          if (Array.isArray(months) && months.length) {
            const vals = months.map(m => m?.accommodationCapacity).filter(Number.isFinite);
            if (vals.length) return vals.reduce((a,b)=>a+b,0) / vals.length;
          }
          // fallback: aggregate from county monthly data
          const nuts = (data?.nuts2Metadata || CONFIG.NUTS2_REGIONS).find(r => r.code === regionCode);
          if (!nuts) return null;
          let sum = 0, count = 0;
          nuts.counties.forEach(code => {
            const cy = data?.counties?.[code]?.[year];
            const m = cy?.months ? Object.values(cy.months) : [];
            m.forEach(mm => { if (Number.isFinite(mm?.accommodationCapacity)) { sum += mm.accommodationCapacity; count++; } });
          });
          return count ? (sum / (count / 12)) : null; // average monthly capacity across region
        }
      },
      {
        key: 'tourismIntensity',
        label: 'Tourism intensity',
        get: ({ regionYear }) => (Number.isFinite(regionYear?.totalArrivals) && Number.isFinite(regionYear?.population) && regionYear.population > 0)
          ? (regionYear.totalArrivals / regionYear.population) * 1000
          : null
      }
    ];
  }

  _buildObservations(data) {
    // Underlying mock observations: one row per NUTS2 region per year (8 x 4 = 32).
    // Bird indicators come from the simulated bird dataset (NUTS2-year).
    const bird = window.__ECO_BIRD_DATA__ || this.birdData || null;
    const rows = [];
    const regions = data?.nuts2Metadata || CONFIG.NUTS2_REGIONS;
    const years = (data?.metadata?.coverage?.yearsList || CONFIG.YEARS);
    if (!data?.nuts2 || !years.length) return rows;
    for (const year of years) {
      for (const r of regions) {
        const regionYear = data?.nuts2?.[r.code]?.years?.[year];
        if (!regionYear) continue;
        const birdYearRegion = bird?.records?.[year]?.[r.code] || null;
        let totalSpecies = null, totalObservations = null;
        if (birdYearRegion && typeof birdYearRegion === 'object') {
          totalObservations = 0; totalSpecies = 0;
          Object.values(birdYearRegion).forEach(months => {
            const sum = Array.isArray(months) ? months.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0) : 0;
            totalObservations += sum;
            if (sum > 0) totalSpecies += 1;
          });
        } else {
          // Bird dataset unavailable for this slice -> leave null (shown as n/a), do not fabricate.
          totalSpecies = null; totalObservations = null;
        }
        rows.push({
          year, regionCode: r.code, regionYear,
          birdByRegionYear: { totalSpecies, totalObservations }
        });
      }
    }
    return rows;
  }

  buildData(data) {
    const year = this.currentYear || CONFIG.YEARS[CONFIG.YEARS.length - 1];
    const defs = this._indicatorDefs().map(d => ({
      ...d,
      short: ({totalBirdSpecies:'Species',birdObservations:'Observations',protectedAreaShare:'Protected area',touristArrivals:'Arrivals',overnightStays:'Overnight stays',accommodationCapacity:'Capacity',tourismIntensity:'Tourism intensity'})[d.key] || d.label
    }));
    const observations = this._buildObservations(data);
    // compute per-indicator vectors
    const vectors = defs.map(def => observations.map(obs => {
      try { const v = def.get({ ...obs, data }); return Number.isFinite(v) ? v : null; } catch { return null; }
    }));
    const available = defs.map((d, i) => vectors[i].some(v => Number.isFinite(v)));
    const labels = defs.map((d, i) => d.short + (available[i] ? '' : ' (n/a)'));
    const matrix = [];
    for (let i = 0; i < defs.length; i++) {
      for (let j = 0; j < defs.length; j++) {
        let r = null, n = 0;
        if (i === j) { r = available[i] ? 1 : null; n = vectors[i].filter(Number.isFinite).length; }
        else {
          const res = pearson(vectors[i], vectors[j]);
          r = res.v; n = res.n;
        }
        matrix.push({ x: labels[i], y: labels[j], v: r, n, label1: defs[i].label, label2: defs[j].label, short1: defs[i].short, short2: defs[j].short, available1: available[i], available2: available[j] });
      }
    }
    const hasData = matrix.some(m => m.v != null);
    return { matrix, labels, year, hasData, observationCount: observations.length, insufficient: observations.length < 3 };
  }

  getChartConfig(chartData) {
    const { matrix, labels } = chartData;
    const t = this.getTheme(); const c = t.colors;
    const diverging = t.palette.diverging;
    const colorFor = (value) => {
      if (value == null || !isFinite(value)) return c.grid;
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
          backgroundColor: (ctx) => colorFor(ctx.raw?.v),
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
                if (d.v == null) return [`Correlation: n/a`, `Insufficient paired observations (n=${d.n || 0})`];
                const strength = Math.abs(d.v) > 0.66 ? 'strong' : Math.abs(d.v) > 0.33 ? 'moderate' : 'weak';
                const dir = d.v > 0.05 ? 'positive' : d.v < -0.05 ? 'negative' : 'neutral';
                return [`Pearson r: ${d.v.toFixed(2)} (${strength} ${dir})`, `Based on ${d.n} region-year observations (simulated)`];
              }
            }
          }
        },
        layout: { padding: { top: 6, right: 10, bottom: 8, left: 8 } },
        scales: {
          x: { type: 'category', labels, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 }, maxRotation: 45, minRotation: 45, autoSkip: false, padding: 6 } },
          y: { type: 'category', labels: [...labels].reverse(), offset: true, grid: { display: false }, border: { display: false }, ticks: { color: c.textMuted, font: { ...t.typography.tick, size: 10 }, autoSkip: false, padding: 8 } }
        }
      }
    };
  }

  _hasMatrixController() { try { return !!(Chart?.registry?.getController?.('matrix')); } catch { return false; } }

  render(data, { animate = true } = {}) {
    if (this.isDestroyed) return;
    if (!this.canvas) { this.hideLoader(); return; }
    this.data = data;
    try {
      this.options = { ...this.options };
      const chartData = this.buildData(data);
      if (!chartData.hasData) { this.showEmptyState('No sufficient data to compute correlations.'); this.hideLoader(); return; }
      this.clearEmptyState();
      if (this._hasMatrixController()) return super.render(data, { animate });
      this._renderCanvasMatrix(chartData, { animate });
    } catch (e) {
      console.error(`Chart render failed for #${this.canvasId}:`, e);
      this._renderEmpty('Unable to render correlation matrix.');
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

  _renderCanvasMatrix(chartData) {
    if (this.chart) { this.chart.destroy(); this.chart = null; }
    const canvas = this.canvas; if (!canvas) return;
    const t = this.getTheme(); const c = t.colors; const diverging = t.palette.diverging;
    const { matrix, labels } = chartData;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 320;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
    const pad = { top: 10, right: 18, bottom: 84, left: 148 };
    const gw = Math.max(10, w - pad.left - pad.right);
    const gh = Math.max(10, h - pad.top - pad.bottom);
    const cellW = gw / labels.length;
    const cellH = gh / labels.length;
    const colorFor = (v) => {
      if (v == null || !isFinite(v)) return c.grid;
      const idx = Math.min(Math.max(Math.floor(((v + 1) / 2) * (diverging.length - 1)), 0), diverging.length - 1);
      return diverging[idx];
    };
    // y labels (reversed to match chart config)
    const yLabels = [...labels].reverse();
    ctx.fillStyle = c.textMuted; ctx.font = '10px Inter, system-ui, sans-serif'; ctx.textAlign='right'; ctx.textBaseline='middle';
    yLabels.forEach((lab, i) => ctx.fillText(lab.length > 22 ? lab.slice(0,20)+'…' : lab, pad.left - 10, pad.top + i * cellH + cellH/2));
    // x labels
    ctx.save();
    labels.forEach((lab, i) => {
      const x = pad.left + i * cellW + cellW/2;
      const y = pad.top + gh + 10;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI/4);
      ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.fillStyle = c.textMuted; ctx.font = '10px Inter, system-ui, sans-serif';
      ctx.fillText(lab.length > 22 ? lab.slice(0,20)+'…' : lab, 0, 0);
      ctx.restore();
    });
    ctx.restore();
    // cells
    matrix.forEach(d => {
      const col = labels.indexOf(d.x);
      const row = yLabels.indexOf(d.y);
      if (col < 0 || row < 0) return;
      const x = pad.left + col * cellW + 1;
      const y = pad.top + row * cellH + 1;
      const cw = Math.max(2, cellW - 2); const ch = Math.max(2, cellH - 2);
      ctx.fillStyle = colorFor(d.v);
      const rr=2; ctx.beginPath(); ctx.moveTo(x+rr,y); ctx.arcTo(x+cw,y,x+cw,y+ch,rr); ctx.arcTo(x+cw,y+ch,x,y+ch,rr); ctx.arcTo(x,y+ch,x,y,rr); ctx.arcTo(x,y,x+cw,y,rr); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = t.dark ? 'rgba(34,34,32,0.9)' : 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();
      // coefficient
      const small = cellW < 46 || cellH < 28;
      ctx.fillStyle = d.v == null ? c.textMuted : (Math.abs(d.v) > 0.55 ? '#F7F7F2' : c.textPrimary);
      ctx.font = `${small ? 9 : 10}px "JetBrains Mono", monospace`; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(d.v == null ? 'n/a' : d.v.toFixed(2), x + cw/2, y + ch/2 + 0.5);
    });
    this._corrMeta = { pad, gw, gh, cellW, cellH, labels, yLabels, matrix };
    this._bindCanvasTooltip(canvas, (evt) => {
      const rect = canvas.getBoundingClientRect();
      const mx = evt.clientX - rect.left; const my = evt.clientY - rect.top;
      const m = this._corrMeta; if (!m) return null;
      if (mx < m.pad.left || mx > m.pad.left+m.gw || my < m.pad.top || my > m.pad.top+m.gh) return null;
      const col = Math.floor((mx - m.pad.left) / m.cellW);
      const row = Math.floor((my - m.pad.top) / m.cellH);
      const d = m.matrix.find(x => x.x === m.labels[col] && x.y === m.yLabels[row]);
      if (!d) return null;
      const val = d.v == null ? 'n/a' : d.v.toFixed(2);
      const extra = d.v == null ? `Insufficient paired observations (n=${d.n||0})` : `Pearson r (n=${d.n})`;
      return { x: evt.clientX, y: evt.clientY, html: `<strong>${d.label1} × ${d.label2}</strong><br>Correlation: ${val}<br>${extra}<br><span style="opacity:.8">Simulated mock observations</span>` };
    });
  }

  _bindCanvasTooltip(canvas, resolver) {
    if (canvas._ecoTipBound) return;
    canvas._ecoTipBound = true;
    let tip = document.body.querySelector('.eco-canvas-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'eco-canvas-tip'; tip.style.cssText='position:fixed;pointer-events:none;background:rgba(15,40,32,0.94);color:#F7F7F2;padding:8px 10px;border-radius:8px;font-size:12px;line-height:1.5;border:1px solid rgba(168,185,154,0.35);box-shadow:0 6px 18px rgba(0,0,0,0.2);z-index:1000;display:none;max-width:260px;'; document.body.appendChild(tip); }
    canvas.addEventListener('mousemove', (e)=>{ const t = resolver(e); if(!t){ tip.style.display='none'; return; } tip.style.display='block'; tip.style.left=(t.x+12)+'px'; tip.style.top=(t.y+12)+'px'; tip.innerHTML=t.html; });
    canvas.addEventListener('mouseleave', ()=>{ tip.style.display='none'; });
  }

  setBirdData(birdData) { this.birdData = birdData; }
  setRegion(level, regionCode, { silent = false } = {}) { this.currentLevel = level; this.currentRegion = regionCode; if (!silent && this.data) this.render(this.data, { animate: true }); }
  setYear(year) { this.currentYear = year; if (this.data) this.render(this.data, { animate: true }); }
}
