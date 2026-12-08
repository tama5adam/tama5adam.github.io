// SVG Choropleth Map (Romania-focused)
import { registerChart } from './ChartBase.js';
import { CONFIG } from '../config.js';

const COUNTY_TO_NUTS3 = {
  'BN':'RO112','BH':'RO111','CJ':'RO113','MM':'RO114','SM':'RO115','SJ':'RO116',
  'AB':'RO121','BV':'RO122','CV':'RO123','HR':'RO124','MS':'RO125','SB':'RO126',
  'BC':'RO211','BT':'RO213','IS':'RO213','NT':'RO214','SV':'RO215','VS':'RO216', // BT/IS share? fix below
  'BR':'RO221','BZ':'RO222','CT':'RO223','GL':'RO224','TL':'RO225','VN':'RO226',
  'AG':'RO311','CL':'RO312','DB':'RO313','GR':'RO314','IL':'RO315','PH':'RO316','TR':'RO317',
  'B':'RO321','IF':'RO322',
  'DJ':'RO411','GJ':'RO412','MH':'RO413','OT':'RO414','VL':'RO415',
  'AR':'RO421','CS':'RO422','HD':'RO423','TM':'RO424'
};
// Correct NUTS3 mapping (Eurostat 2021): RO211=Bacau, RO212=Botosani, RO213=Iasi, RO214=Neamt, RO215=Suceava, RO216=Vaslui
const NUTS3_BY_COUNTY = {
  'BH':'RO111','BN':'RO112','CJ':'RO113','MM':'RO114','SM':'RO115','SJ':'RO116',
  'AB':'RO121','BV':'RO122','CV':'RO123','HR':'RO124','MS':'RO125','SB':'RO126',
  'BC':'RO211','BT':'RO212','IS':'RO213','NT':'RO214','SV':'RO215','VS':'RO216',
  'BR':'RO221','BZ':'RO222','CT':'RO223','GL':'RO224','TL':'RO225','VN':'RO226',
  'AG':'RO311','CL':'RO312','DB':'RO313','GR':'RO314','IL':'RO315','PH':'RO316','TR':'RO317',
  'B':'RO321','IF':'RO322',
  'DJ':'RO411','GJ':'RO412','MH':'RO413','OT':'RO414','VL':'RO415',
  'AR':'RO421','CS':'RO422','HD':'RO423','TM':'RO424'
};
const COUNTY_BY_NUTS3 = Object.fromEntries(Object.entries(NUTS3_BY_COUNTY).map(([k,v])=>[v,k]));

function project([lon, lat], b, w, h, pad) {
  const minX=b.minLon, maxX=b.maxLon, minY=b.minLat, maxY=b.maxLat;
  const midLat = (minY+maxY)/2 * Math.PI/180;
  const bw=(maxX-minX)*Math.cos(midLat), bh=(maxY-minY);
  const scale = Math.min((w-pad*2)/bw, (h-pad*2)/bh);
  const cx = (minX+maxX)/2, cy=(minY+maxY)/2;
  const x = (lon-cx)*Math.cos(midLat)*scale + w/2;
  const y = (cy-lat)*scale + h/2;
  return [x,y];
}
function geomToPath(geom, b, w, h, pad){
  const polys = geom.type==='Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.map(poly => poly.map(ring => {
    return ring.map((pt,i)=> (i?'L':'M') + project(pt,b,w,h,pad).map(n=>n.toFixed(1)).join(',')).join(' ') + ' Z';
  }).join(' ')).join(' ');
}
function boundsOf(geojson){
  let minLon=Infinity,minLat=Infinity,maxLon=-Infinity,maxLat=-Infinity;
  const walk=c=>{ if(typeof c[0]==='number'){ if(c[0]<minLon)minLon=c[0]; if(c[0]>maxLon)maxLon=c[0]; if(c[1]<minLat)minLat=c[1]; if(c[1]>maxLat)maxLat=c[1]; } else c.forEach(walk); };
  geojson.features.forEach(f=>walk(f.geometry.coordinates));
  return {minLon,minLat,maxLon,maxLat};
}
function centroidOfGeom(geom, b, w, h, pad){
  // rough centroid of first ring
  const poly = geom.type==='Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  let sx=0, sy=0, n=0;
  for (const pt of poly){ const [x,y]=project(pt,b,w,h,pad); sx+=x; sy+=y; n++; }
  return n?[sx/n,sy/n]:[w/2,h/2];
}

export class ChoroplethMap {
  constructor(containerId, options = {}) {
    this.canvasId = containerId;
    this.options = options;
    this.data = null;
    this.birdData = null;
    this.currentIndicator = 'biodiversityIndex';
    this.currentYear = CONFIG.YEARS[CONFIG.YEARS.length - 1];
    this.level = 'nuts2';
    this.geojson = null;
    this.zoom = 1;
    this.pan = {x:0,y:0};
    this.selectedRegion = null;
  }

  async init(geojsonUrl, level = 'nuts2') {
    this.showLoader();
    this.level = level;
    const url = geojsonUrl || ({ national: '/data/boundaries/romania-national.geojson', nuts2: '/data/boundaries/romania-nuts2.geojson', county: '/data/boundaries/romania-counties.geojson' }[level] || '/data/boundaries/romania-nuts2.geojson');
    try { await this.loadGeojson(url); } catch(e) { console.warn(e.message); }
    this.hideLoader();
    registerChart(this.canvasId, this);
    window.addEventListener('resize', () => this.render(this.data));
    if (this.data) this.render(this.data);
  }

  async loadGeojson(url) {
    const res = await fetch(url);
    if(!res.ok) throw new Error('GeoJSON not found: '+url);
    this.geojson = await res.json();
  }

  async setGeographicLevel(level) {
    const urls = {
      national: '/data/boundaries/romania-national.geojson',
      nuts2: '/data/boundaries/romania-nuts2.geojson',
      county: '/data/boundaries/romania-counties.geojson'
    };
    this.level = level;
    this.zoom = 1; this.pan={x:0,y:0};
    try {
      await this.loadGeojson(urls[level] || urls.nuts2);
      this.render(this.data);
    } catch(e) {
      console.warn(e.message);
    }
  }

  setBirdData(birdData) { this.birdData = birdData; }
  birdRegionStats(regionCode) {
    const yearRec = this.birdData?.records?.[this.currentYear]?.[regionCode];
    if (!yearRec) return null;
    const entries = Object.entries(yearRec);
    const records = entries.reduce((s, [, months]) => s + (months || []).reduce((a, b) => a + (Number(b) || 0), 0), 0);
    const species = entries.filter(([, months]) => (months || []).some(v => Number(v) > 0)).length;
    const datasetRow = (this.birdData?.datasetsAnnual || []).find(r => r.region_code === regionCode && String(r.year) === String(this.currentYear));
    const dashboardRow = this.data?.nuts2?.[regionCode]?.years?.[this.currentYear];
    return {
      species,
      records,
      datasets: datasetRow ? Number(datasetRow.unique_datasets) : null,
      bbi: dashboardRow?.biodiversityIndex ?? null,
      richness: dashboardRow?.speciesRichness ?? species,
      shannon: dashboardRow?.shannonIndex ?? null,
      rNorm: dashboardRow?.bbiComponents?.R_norm ?? null,
      hNorm: dashboardRow?.bbiComponents?.H_norm ?? null
    };
  }
  setYear(year){ this.currentYear = year; this.updateYearStyles(); }
  setIndicator(ind){ this.currentIndicator = ind; this.render(this.data); }
  setSelectedRegion(code){ this.selectedRegion = code; this.render(this.data); }

  getRegionIdForFeature(feature) {
    const p = feature.properties;
    if (this.level === 'national') return 'RO';
    if (this.level === 'nuts2') return p.NUTS_ID;
    return COUNTY_BY_NUTS3[p.NUTS_ID] || p.CNTR_CODE || p.NUTS_ID;
  }

  getValueForFeature(feature){
    const meta = this.getIndicatorMeta();
    const row = this.getRowForFeature(feature);
    const ctx = { year: this.currentYear, level: this.level, regionCode: this.getRegionIdForFeature(feature), birdData: this.birdData, dashboardData: this.data };
    if (meta && typeof meta.dataAccessor === 'function') {
      const v = meta.dataAccessor(row, ctx);
      if (v != null && Number.isFinite(Number(v))) return { value: Number(v), fallback: false };
    }
    if (row) {
      const v = row[this.currentIndicator];
      if (v != null && Number.isFinite(Number(v))) return { value: Number(v), fallback: false };
    }
    // Fallback: county -> parent NUTS2 value when indicator not available at county
    if (this.level === 'county') {
      const p = feature.properties;
      const countyCode = COUNTY_BY_NUTS3[p.NUTS_ID] || p.CNTR_CODE;
      const parent = (CONFIG.COUNTIES || []).find(c => c.code === countyCode)?.nuts2 || (p.NUTS_ID || '').slice(0,4);
      const parentRow = this.data?.nuts2?.[parent]?.years?.[this.currentYear] || null;
      if (meta && typeof meta.dataAccessor === 'function') {
        const v = meta.dataAccessor(parentRow, { ...ctx, level:'nuts2', regionCode: parent });
        if (v != null && Number.isFinite(Number(v))) return { value: Number(v), fallback: true, fallbackLevel: 'NUTS2 regional value' };
      }
      const v = parentRow?.[this.currentIndicator];
      if (v != null && Number.isFinite(Number(v))) return { value: Number(v), fallback: true, fallbackLevel: 'NUTS2 regional value' };
    }
    return { value: null, fallback: false };
  }

  getRowForFeature(feature) {
    const p = feature.properties;
    if(this.level==='national'){
      return this.data?.national?.[this.currentYear] || null;
    }
    if(this.level==='nuts2'){
      return this.data?.nuts2?.[p.NUTS_ID]?.years?.[this.currentYear] || null;
    }
    const nuts3 = p.NUTS_ID;
    const countyCode = COUNTY_BY_NUTS3[nuts3] || p.CNTR_CODE;
    return this.data?.counties?.[countyCode]?.[this.currentYear] || null;
  }

  getNameForFeature(feature){
    const p=feature.properties;
    if(this.level==='county'){
      const countyCode = COUNTY_BY_NUTS3[p.NUTS_ID];
      const meta = CONFIG.COUNTIES.find(c=>c.code===countyCode);
      return meta?.name || p.NAME_LATN || p.NUTS_ID;
    }
    return p.NAME_LATN || p.NUTS_ID || 'Romania';
  }

  getColorScale(){
    const vals=[];
    const meta = this.getIndicatorMeta();
    const read = (row, level, regionCode, year) => {
      const ctx = { year, level, regionCode, birdData: this.birdData, dashboardData: this.data };
      if (meta && typeof meta.dataAccessor === 'function') {
        const v = meta.dataAccessor(row, ctx);
        return (v == null || !Number.isFinite(Number(v))) ? null : Number(v);
      }
      if (!row) return null;
      const v = row[this.currentIndicator];
      return (v == null || !Number.isFinite(Number(v))) ? null : Number(v);
    };
    if(this.level==='national'){
      CONFIG.YEARS.forEach(y=>{ const v=read(this.data?.national?.[y], 'national', 'RO', y); if(v!=null) vals.push(v); });
    } else if(this.level==='nuts2'){
      Object.entries(this.data?.nuts2||{}).forEach(([code,r])=>CONFIG.YEARS.forEach(y=>{ const v=read(r.years?.[y], 'nuts2', code, y); if(v!=null) vals.push(v); }));
    } else {
      Object.entries(this.data?.counties||{}).forEach(([code,c])=>CONFIG.YEARS.forEach(y=>{ const v=read(c[y], 'county', code, y); if(v!=null) vals.push(v); }));
    }
    if(!vals.length) return {min:0,max:1, hasData:false, values:[]};
    return {min:Math.min(...vals), max:Math.max(...vals), hasData:true, values:vals};
  }
  colorFor(v){
    const {min,max,hasData,values}=this.getColorScale();
    if (!hasData || v == null || !Number.isFinite(v)) return 'url(#nodata-hatch)';
    // Quantile classes (5)
    const vals = (values || []).slice().sort((a,b)=>a-b);
    if (vals.length < 5) {
      const t = max===min?0.5:(v-min)/(max-min);
      const seq = ['#EDF3EC','#D8E6D6','#BDD3B8','#98BC9A','#72A282','#4E876C','#2F6A56','#173D32'];
      return seq[Math.min(Math.max(Math.floor(t*(seq.length-1)),0),seq.length-1)];
    }
    const q = (p) => vals[Math.min(vals.length-1, Math.floor(p*(vals.length-1)))];
    const breaks = [q(0.2), q(0.4), q(0.6), q(0.8)];
    const seq = ['#EDF3EC','#BDD3B8','#72A282','#2F6A56','#173D32'];
    let idx = 0;
    while (idx < breaks.length && v > breaks[idx]) idx++;
    return seq[idx];
  }

  updateYearStyles() {
    const container = document.getElementById(this.canvasId);
    if (!container || !this.geojson) { if (this.data) this.render(this.data); return; }
    const paths = container.querySelectorAll('path[data-id]');
    if (!paths.length) { this.render(this.data); return; }
    paths.forEach(p => {
      const id = p.getAttribute('data-id');
      const f = this.geojson.features.find(ff => (ff.properties.NUTS_ID || ff.properties.NAME_LATN) === id);
      if (!f) return;
      const info = this.getValueForFeature(f);
      const val = info?.value ?? null;
      p.setAttribute('fill', this.colorFor(val));
      p.setAttribute('data-val', val == null ? '' : String(val));
      p.setAttribute('data-fallback', info?.fallback ? '1' : '');
    });
    this.renderLegend();
  }

  render(data){
    this.data=data;
    const container=document.getElementById(this.canvasId);
    if(!container || !this.geojson) return;
    const w = container.clientWidth || 800;
    const h = Math.max(420, Math.min(600, container.clientHeight || 520));
    container.style.height = h+'px';
    const b = boundsOf(this.geojson);
    const pad = 30;
    const paths = this.geojson.features.map(f=>{
      const info=this.getValueForFeature(f);
      const val=info?.value ?? null;
      const fallback=info?.fallback ? '1' : '';
      const name=this.getNameForFeature(f);
      const id = f.properties.NUTS_ID || name;
      const d = geomToPath(f.geometry,b,w,h,pad);
      const fill=this.colorFor(val);
      const selId = (this.selectedRegion === 'ALL' || this.selectedRegion === 'RO') ? null : this.selectedRegion;
      const sel = selId && (id===selId || (this.level==='county' && COUNTY_BY_NUTS3[id]===selId) || (this.level==='national' && selId==='RO'));
      const stroke = sel ? 'var(--forest-dark)' : 'var(--white)';
      const sw = sel ? 2.2 : 1;
      const op = (this.selectedRegion && !sel && this.level!=='national') ? '0.72' : '1';
      const row = this.getRowForFeature(f);
      const lowConf = (row?.bodiLowConfidence === true) ? '1' : '';
      const insufficient = (row?.bodiInsufficient === true) ? '1' : '';
      const marker = lowConf ? (() => { const c = centroidOfGeom(f.geometry,b,w,h,pad); return `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3" fill="#F0D58C" stroke="#8A6A1A" stroke-width="0.6" opacity="0.9"></circle>`; })() : '';
      return `<g><path d="${d}" data-id="${id}" data-name="${name}" data-val="${val==null?'':val}" data-fallback="${fallback}" data-lowconf="${lowConf}" data-insufficient="${insufficient}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" opacity="${op}" style="cursor:pointer;transition:fill .8s ease, opacity .2s ease, stroke-width .2s ease"></path>${marker}</g>`;
    }).join('');
    container.innerHTML = `
      <div style="position:relative;width:100%;height:100%;background:linear-gradient(180deg,var(--offwhite),var(--beige));border-radius:8px;overflow:hidden;">
        <div style="position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:6px;z-index:5;">
          <button id="${this.canvasId}-zin" style="width:28px;height:28px;border:1px solid var(--border-light);background:var(--white);color:var(--text-primary);border-radius:4px;cursor:pointer">+</button>
          <button id="${this.canvasId}-zout" style="width:28px;height:28px;border:1px solid var(--border-light);background:var(--white);color:var(--text-primary);border-radius:4px;cursor:pointer">−</button>
          <button id="${this.canvasId}-zreset" style="width:28px;height:28px;border:1px solid var(--border-light);background:var(--white);color:var(--text-primary);border-radius:4px;cursor:pointer;font-size:10px">⟲</button>
        </div>
        <svg id="${this.canvasId}-svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;">
          <defs>
            <pattern id="nodata-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="#ECEAE4"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="#CFCFC8" stroke-width="1.5" />
            </pattern>
          </defs>
          <g id="${this.canvasId}-g" transform="translate(${this.pan.x},${this.pan.y}) scale(${this.zoom})">${paths}</g>
        </svg>
        <div id="${this.canvasId}-tip" style="position:absolute;pointer-events:none;background:#173D32;color:#F7F7F2;padding:8px 10px;border-radius:6px;font-size:12px;line-height:1.45;display:none;z-index:10;max-width:240px;box-shadow:0 4px 12px rgba(0,0,0,.2)"></div>
        <div id="${this.canvasId}-legend" class="map-legend" style="position:absolute;left:12px;bottom:12px;background:color-mix(in srgb, var(--white) 92%, transparent);padding:8px 10px;border-radius:6px;font-size:11px;color:var(--text-primary);border:1px solid var(--border-light);z-index:10;max-width:calc(100% - 24px)"></div>
      </div>`;
    const svg=container.querySelector('svg');
    const tip=container.querySelector(`#${this.canvasId}-tip`);
    const g=container.querySelector(`#${this.canvasId}-g`);
    container.querySelectorAll('path[data-id]').forEach(p=>{
      p.addEventListener('mouseenter',(e)=>{
        p.dataset.prevOpacity = p.style.opacity || p.getAttribute('opacity') || '1';
        p.dataset.prevStroke = p.getAttribute('stroke') || 'var(--white)';
        p.dataset.prevStrokeWidth = p.getAttribute('stroke-width') || '1';
        p.style.opacity='1';
        p.setAttribute('stroke','var(--forest-dark)');
        p.setAttribute('stroke-width','2.2');
      });
      p.addEventListener('mousemove',(e)=>{
        if (p.dataset.prevOpacity === undefined) {
          p.dataset.prevOpacity = p.style.opacity || p.getAttribute('opacity') || '1';
          p.dataset.prevStroke = p.getAttribute('stroke') || 'var(--white)';
          p.dataset.prevStrokeWidth = p.getAttribute('stroke-width') || '1';
        }
        p.style.opacity='1';
        p.setAttribute('stroke','var(--forest-dark)');
        p.setAttribute('stroke-width','2.2');
        const r=container.getBoundingClientRect();
        tip.style.display='block';
        tip.style.left=(e.clientX-r.left+12)+'px';
        tip.style.top=(e.clientY-r.top-10)+'px';
        const meta = this.getIndicatorMeta();
        const raw = p.dataset.val;
        const value = raw === '' ? null : Number(raw);
        const formatted = this.formatValue(value);
        const name = p.dataset.name || 'Unknown';
        const unit = meta.unit ? ` ${meta.unit}` : '';
        const line = (value == null || formatted === 'n/a')
          ? 'No data'
          : `${formatted}${unit}`;
        tip.innerHTML = `<div style="font-weight:700;margin-bottom:4px;color:#F7F7F2;">${name}</div><div style="color:#F7F7F2;">${line}</div><div style="margin-top:4px;color:#C4D4B8;font-size:11px;">${this.currentYear}</div>`;
      });
      const clearHover = () => {
        if (p.dataset.prevOpacity !== undefined) {
          p.style.opacity = p.dataset.prevOpacity;
          delete p.dataset.prevOpacity;
        } else {
          p.style.opacity = '';
        }
        if (p.dataset.prevStroke !== undefined) { p.setAttribute('stroke', p.dataset.prevStroke); delete p.dataset.prevStroke; } else { p.setAttribute('stroke','var(--white)'); }
        if (p.dataset.prevStrokeWidth !== undefined) { p.setAttribute('stroke-width', p.dataset.prevStrokeWidth); delete p.dataset.prevStrokeWidth; } else { p.setAttribute('stroke-width','1'); }
        tip.style.display='none';
      };
      p.addEventListener('mouseleave', clearHover);
      p.addEventListener('pointerleave', clearHover);
      p.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = p.dataset.id;
        if (!id) return;
        // Map feature id: county NUTS3 id; map to county code when in county level
        let code = id;
        if (this.level === 'county') {
          code = COUNTY_BY_NUTS3[id] || id;
        }
        if (typeof this.onRegionSelect === 'function') this.onRegionSelect(code);
      });
    });
    container.addEventListener('mouseleave', () => {
      container.querySelectorAll('path[data-id]').forEach(p => {
        if (p.dataset.prevOpacity !== undefined) {
          p.style.opacity = p.dataset.prevOpacity;
          delete p.dataset.prevOpacity;
        } else {
          p.style.opacity = '';
        }
        if (p.dataset.prevStroke !== undefined) { p.setAttribute('stroke', p.dataset.prevStroke); delete p.dataset.prevStroke; } else { p.setAttribute('stroke','var(--white)'); }
        if (p.dataset.prevStrokeWidth !== undefined) { p.setAttribute('stroke-width', p.dataset.prevStrokeWidth); delete p.dataset.prevStrokeWidth; } else { p.setAttribute('stroke-width','1'); }
      });
      tip.style.display='none';
    });
    container.querySelector(`#${this.canvasId}-zin`).onclick=()=>{ this.zoom=Math.min(4,this.zoom*1.25); g.setAttribute('transform',`translate(${this.pan.x},${this.pan.y}) scale(${this.zoom})`); };
    container.querySelector(`#${this.canvasId}-zout`).onclick=()=>{ this.zoom=Math.max(1,this.zoom/1.25); g.setAttribute('transform',`translate(${this.pan.x},${this.pan.y}) scale(${this.zoom})`); };
    container.querySelector(`#${this.canvasId}-zreset`).onclick=()=>{ this.zoom=1;this.pan={x:0,y:0}; this.render(this.data); };
    this.renderLegend();
    this.hideLoader();
  }

  getIndicatorMeta(){
    return CONFIG.INDICATORS.find(i=>i.key===this.currentIndicator) || { key:this.currentIndicator, label:this.currentIndicator, unit:'', legendTitle:this.currentIndicator, format:v=>v };
  }

  formatValue(v){
    const meta = this.getIndicatorMeta();
    if (v == null || !Number.isFinite(v)) return 'n/a';
    if (meta.format) return meta.format(v);
    if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString();
    return Number(v).toFixed(1);
  }

  renderLegend(){
    const el=document.getElementById(`${this.canvasId}-legend`);
    if(!el) return;
    const {min,max,hasData,values}=this.getColorScale();
    const meta = this.getIndicatorMeta();
    const label = meta.legendTitle || meta.label || this.currentIndicator;
    const unit = meta.unit ? ` <span style="font-weight:400;color:var(--text-muted)">(${meta.unit})</span>` : '';
    if (!hasData) {
      const reason = meta.mapAvailable === false ? (meta.unavailableReason || 'No validated data available.') : 'No data available for this selection.';
      el.innerHTML = `<div style="margin-bottom:4px;font-weight:600">${label}${unit}</div><div style="line-height:1.6;color:#6A7A72">${reason}</div><div style="margin-top:6px"><span style="display:inline-flex;align-items:center;gap:4px"><span style="width:12px;height:12px;background:repeating-linear-gradient(45deg,#ECEAE4,#ECEAE4 2px,#D8D8D2 2px,#D8D8D2 4px);display:inline-block;border-radius:2px;border:1px solid #CFCFC8"></span>No data</span></div>`;
      return;
    }
    const vals=(values||[]).slice().sort((a,b)=>a-b);
    const q=(p)=>vals[Math.min(vals.length-1, Math.floor(p*(vals.length-1)))];
    const breaks = vals.length>=5 ? [q(0.2),q(0.4),q(0.6),q(0.8)] : [min,max];
    const seq = vals.length>=5 ? ['#EDF3EC','#BDD3B8','#72A282','#2F6A56','#173D32'] : ['#EDF3EC','#D8E6D6','#BDD3B8','#98BC9A','#72A282','#4E876C','#2F6A56','#173D32'];
    const items = vals.length>=5
      ? seq.map((c,i)=>{
          const lo = i===0 ? min : breaks[i-1];
          const hi = i===seq.length-1 ? max : breaks[i];
          return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:8px"><span style="width:12px;height:12px;background:${c};display:inline-block;border-radius:2px"></span>${this.formatValue(lo)}–${this.formatValue(hi)}</span>`;
        })
      : (()=>{ const out=[]; for(let i=0;i<5;i++){ const v=min+(max-min)*i/4; out.push(`<span style="display:inline-flex;align-items:center;gap:4px;margin-right:8px"><span style="width:12px;height:12px;background:${this.colorFor(v)};display:inline-block;border-radius:2px"></span>${this.formatValue(v)}</span>`);} return out; })();
    const note = (meta.supportedLevels && !meta.supportedLevels.includes(this.level)) ? '<div style="margin-top:6px;color:#6A7A72">County level not supported for this indicator.</div>' : '';
    const lowConfLegend = this.currentIndicator === 'biodiversityIndex' ? `<span style="display:inline-flex;align-items:center;gap:4px;margin-left:8px"><span style="width:10px;height:10px;background:#F0D58C;border:1px solid #8A6A1A;border-radius:50%;display:inline-block"></span>Low confidence (few records)</span>` : '';
    const bodiNote = this.currentIndicator === 'biodiversityIndex' ? '<div style="margin-top:6px;color:#6A7A72">Relative index (best county = 100)</div>' : '';
    el.innerHTML = `<div style="margin-bottom:4px;font-weight:600">${label}${unit}</div><div style="font-size:10px;color:var(--text-muted);margin-bottom:4px">Quantile classes</div><div style="line-height:1.7">${items.join('')}<span style="display:inline-flex;align-items:center;gap:4px;margin-left:4px"><span style="width:12px;height:12px;background:repeating-linear-gradient(45deg,#ECEAE4,#ECEAE4 2px,#D8D8D2 2px,#D8D8D2 4px);display:inline-block;border-radius:2px;border:1px solid #CFCFC8"></span>No data / insufficient</span>${lowConfLegend}</div>${bodiNote}${note}`;
  }

  showLoader(){ const l=document.getElementById(`${this.canvasId}-loader`); if(l) l.classList.remove('hidden'); }
  hideLoader(){ const l=document.getElementById(`${this.canvasId}-loader`); if(l) l.classList.add('hidden'); }
  resize(){ this.render(this.data); }
}
