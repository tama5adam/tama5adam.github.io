// Sidebar Component
import { CONFIG } from '../config.js';

export class Sidebar {
  constructor() {
    this.element = document.getElementById('sidebar');
    this.collapsed = false;
    this.mobileOpen = false;
    this.currentView = 'overview';
    this.init();
  }

  init() {
    if (!this.element) return;

    // Mobile overlay (toggle is wired by Toolbar -> app -> sidebar.toggleCollapse())
    this.createMobileOverlay();

    // Navigation items
    this.bindNavigation();

    // Year selector moved to toolbar slider; keep no-op for compatibility.
    this.bindDataSourceSelector();
    this.bindIndicatorSelector();
  }

  bindDataSourceSelector() {
    const select = this.element.querySelector('#dataSourceSelect');
    if (select) {
      select.addEventListener('change', (e) => {
        this.emit('dataSourceChange', e.target.value);
      });
    }
  }

  setDataSource(source) {
    const select = this.element.querySelector('#dataSourceSelect');
    if (select) select.value = source === 'real' ? 'real' : 'mock';
  }

  createMobileOverlay() {
    if (document.getElementById('sidebarOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'sidebarOverlay';
    overlay.style.cssText = `
      position: fixed; top: var(--toolbar-height, 56px); left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.32); z-index: 40; display: none;
    `;
    overlay.addEventListener('click', () => this.closeMobile());
    document.body.appendChild(overlay);
  }

  bindNavigation() {
    const navItems = this.element.querySelectorAll('.nav-item[data-view]');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const view = item.dataset.view;
        this.setView(view);
        this.emit('viewChange', view);
        if (window.innerWidth < 1024) this.closeMobile();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.mobileOpen) this.closeMobile();
    });
  }

  bindYearSelector() { /* year control moved to toolbar */ }

  bindIndicatorSelector() {
    const select = this.element.querySelector('#indicatorSelect');
    if (select) {
      select.addEventListener('change', (e) => {
        this.emit('indicatorChange', e.target.value);
      });
    }
  }

  setView(view) {
    this.currentView = view;
    this.element.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.view === view);
    });
  }

  toggleCollapse() {
    if (window.innerWidth < 1024) {
      this.toggleMobile();
    } else {
      this.collapsed = !this.collapsed;
      this.element.classList.toggle('collapsed', this.collapsed);
      const toggleBtn = document.getElementById('sidebarToggle');
      if (toggleBtn) {
        toggleBtn.innerHTML = this.collapsed ? '▶' : '◀';
        toggleBtn.setAttribute('aria-label', this.collapsed ? 'Expand sidebar' : 'Collapse sidebar');
      }
      this.emit('collapseChange', this.collapsed);
    }
  }

  toggleMobile() {
    this.mobileOpen = !this.mobileOpen;
    this.element.classList.toggle('open', this.mobileOpen);
    const overlay = document.getElementById('sidebarOverlay');
    if (overlay) overlay.style.display = this.mobileOpen ? 'block' : 'none';
    document.body.style.overflow = this.mobileOpen ? 'hidden' : '';
    this._notifyLayoutChange();
  }

  closeMobile() {
    if (!this.mobileOpen) return;
    this.mobileOpen = false;
    this.element.classList.remove('open');
    const overlay = document.getElementById('sidebarOverlay');
    if (overlay) overlay.style.display = 'none';
    document.body.style.overflow = '';
    this._notifyLayoutChange();
  }

  _notifyLayoutChange() {
    // Leaflet needs a size invalidation after drawer/overlay layout changes.
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  }

  updateYearOptions(years) {
    // Year slider is rendered by Toolbar; keep sidebar label in sync only if unset.
    const side = document.getElementById('sidebarYearValue');
    if (side && years && years.length && !side.textContent) side.textContent = String(years[years.length - 1]);
  }

  updateIndicatorOptions(indicators, selectedKey) {
    const select = this.element.querySelector('#indicatorSelect');
    if (!select) return;
    select.innerHTML = indicators.map(i => {
      const unavailable = i.mapAvailable === false;
      const suffix = unavailable ? ' (unavailable)' : '';
      const reason = unavailable && i.unavailableReason ? ` title="${i.unavailableReason.replace(/"/g, '&quot;')}"` : '';
      return `<option value="${i.key}" ${unavailable ? 'disabled' : ''}${reason}>${i.label}${suffix}</option>`;
    }).join('');
    // Keep selection if present; if selected is unavailable/disabled, still show it but prefer first enabled.
    if (selectedKey) {
      select.value = selectedKey;
      if (select.value !== selectedKey) {
        // fallback: first enabled option
        const first = indicators.find(i => i.mapAvailable !== false);
        if (first) select.value = first.key;
      }
    }
  }

  // Simple event emitter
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