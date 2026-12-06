// Toolbar Component
import { CONFIG } from '../config.js';

export class Toolbar {
  constructor() {
    this.element = document.getElementById('toolbar');
    this.init();
  }

  init() {
    if (!this.element) return;
    this.years = [];
    this.currentYear = null;
    this._playTimer = null;

    this.bindRegionSelector();
    this.bindLevelSelector();
    this.bindExport();
    this.bindThemeToggle();
    this.bindSidebarToggle();
    this.bindYearSlider();
    this.bindFiltersToggle();
  }

  bindRegionSelector() {
    const select = this.element.querySelector('#regionSelect');
    if (select) {
      select.addEventListener('change', (e) => {
        this.emit('regionChange', e.target.value);
      });
    }
  }

  bindLevelSelector() {
    const select = this.element.querySelector('#levelSelect');
    if (select) {
      select.addEventListener('change', (e) => {
        this.emit('levelChange', e.target.value);
      });
    }
  }

  bindExport() {
    const btn = this.element.querySelector('#exportBtn');
    if (btn) {
      btn.addEventListener('click', () => this.emit('export'));
    }
  }

  bindThemeToggle() {
    const btn = this.element.querySelector('#themeToggle');
    if (!btn) return;
    const apply = (isDark) => {
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.classList.toggle('light', !isDark);
      btn.textContent = isDark ? '☀️' : '🌙';
      btn.setAttribute('aria-pressed', String(isDark));
    };
    btn.addEventListener('click', () => {
      const isDark = !document.documentElement.classList.contains('dark');
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
      apply(isDark);
      this.emit('themeChange', isDark);
    });
    // Initialize: explicit choice wins, else system preference.
    const stored = localStorage.getItem('theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = stored ? stored === 'dark' : prefersDark;
    apply(isDark);
  }

  bindSidebarToggle() {
    const btn = this.element.querySelector('#sidebarToggle');
    if (btn) {
      btn.addEventListener('click', (e) => { e.preventDefault(); this.emit('sidebarToggle'); });
    }
  }

  bindFiltersToggle() {
    const btn = this.element.querySelector('#filtersToggle');
    const panel = this.element.querySelector('#toolbarFilters');
    if (!btn || !panel) return;
    const setOpen = (open) => {
      panel.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? 'Hide filters' : 'Filters';
    };
    btn.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
    // Default: collapsed on small screens, visible on larger.
    const sync = () => {
      if (window.innerWidth > 1023) {
        panel.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        btn.textContent = 'Filters';
      }
    };
    window.addEventListener('resize', sync);
    sync();
  }

  bindYearSlider() {
    const slider = this.element.querySelector('#yearSlider');
    const playBtn = this.element.querySelector('#yearPlayBtn');
    if (slider) {
      slider.addEventListener('input', (e) => {
        this.stopPlayback();
        this.setYear(Number(e.target.value), { emit: true });
      });
    }
    if (playBtn) {
      playBtn.addEventListener('click', () => this.togglePlayback());
    }
  }

  setYears(years, selectedYear) {
    this.years = Array.isArray(years) && years.length ? [...years] : [2022,2023,2024,2025];
    const min = Math.min(...this.years);
    const max = Math.max(...this.years);
    const slider = this.element.querySelector('#yearSlider');
    const ticks = this.element.querySelector('#yearTicks');
    if (slider) {
      slider.min = String(min);
      slider.max = String(max);
      slider.step = '1';
    }
    if (ticks) {
      ticks.innerHTML = this.years.map(y => `<span data-year="${y}">${y}</span>`).join('');
    }
    this.setYear(selectedYear ?? max, { emit: false });
  }

  setYear(year, { emit = false } = {}) {
    if (!this.years.length) this.years = [2022,2023,2024,2025];
    const min = Math.min(...this.years);
    const max = Math.max(...this.years);
    const y = Math.min(max, Math.max(min, Number(year)));
    this.currentYear = y;
    const slider = this.element.querySelector('#yearSlider');
    const label = this.element.querySelector('#yearValueLabel');
    const side = document.getElementById('sidebarYearValue');
    if (slider) slider.value = String(y);
    if (label) label.textContent = String(y);
    if (side) side.textContent = String(y);
    this.element.querySelectorAll('#yearTicks span').forEach(s => {
      s.classList.toggle('active', Number(s.dataset.year) === y);
    });
    if (emit) this.emit('yearChange', y);
  }

  togglePlayback() {
    if (this._playTimer) { this.stopPlayback(); return; }
    const max = Math.max(...this.years);
    if (this.currentYear >= max) this.setYear(Math.min(...this.years), { emit: true });
    const btn = this.element.querySelector('#yearPlayBtn');
    if (btn) { btn.textContent = '❚❚'; btn.setAttribute('aria-label', 'Pause year timeline'); btn.title = 'Pause'; }
    this._playTimer = setInterval(() => {
      const maxY = Math.max(...this.years);
      if (this.currentYear >= maxY) { this.stopPlayback(); return; }
      const idx = this.years.indexOf(this.currentYear);
      const next = idx >= 0 && idx < this.years.length - 1 ? this.years[idx + 1] : maxY;
      this.setYear(next, { emit: true });
      if (next >= maxY) this.stopPlayback();
    }, 1400);
  }

  stopPlayback() {
    if (this._playTimer) { clearInterval(this._playTimer); this._playTimer = null; }
    const btn = this.element.querySelector('#yearPlayBtn');
    if (btn) { btn.textContent = '▶'; btn.setAttribute('aria-label', 'Play year timeline'); btn.title = 'Play'; }
  }

  updateRegionOptions(regions) {
    const select = this.element.querySelector('#regionSelect');
    if (select) {
      select.innerHTML = regions.map(r => `<option value="${r.code}">${r.name}</option>`).join('');
    }
  }

  updateLevelOptions() {
    const select = this.element.querySelector('#levelSelect');
    if (select) {
      select.innerHTML = `
        <option value="national">National</option>
        <option value="nuts2">NUTS 2 Regions</option>
        <option value="county">Counties</option>
      `;
    }
  }

  emit(event, data) {
    const callbacks = this._callbacks?.[event] || [];
    callbacks.forEach(cb => cb(data));
  }

  on(event, callback) {
    this._callbacks = this._callbacks || {};
    this._callbacks[event] = this._callbacks[event] || [];
    this._callbacks[event].push(callback);
  }
}