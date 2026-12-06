// Base Chart Class for Chart.js components
import { getChartTheme, makeChartDefaults, applyThemeToChart, colorWithAlpha as alpha } from './chartTheme.js';

export class ChartBase {
  constructor(canvasId, options = {}) {
    this.canvasId = canvasId;
    this.chart = null;
    this.extraOptions = options;
    this.options = { ...makeChartDefaults(), ...options };
    this.data = null;
    this.isDestroyed = false;
  }

  get canvas() {
    return document.getElementById(this.canvasId);
  }

  get ctx() {
    const canvas = this.canvas;
    return canvas ? canvas.getContext('2d') : null;
  }

  // Override in subclasses
  buildData(data) {
    throw new Error('buildData() must be implemented');
  }

  // Override in subclasses
  getChartConfig(data) {
    throw new Error('getChartConfig() must be implemented');
  }

  getTheme() { return getChartTheme(); }

  render(data, { animate = true } = {}) {
    if (this.isDestroyed) return;
    if (!this.ctx) {
      console.warn(`Canvas #${this.canvasId} not found`);
      this.hideLoader();
      return;
    }

    this.data = data;
    try {
      this.options = { ...makeChartDefaults(), ...(this.extraOptions || {}) };
      const chartData = this.buildData(data);
      if (chartData && chartData.emptyMessage) {
        if (this.chart) { this.chart.destroy(); this.chart = null; }
        this.showEmptyState(chartData.emptyMessage);
        this.hideLoader();
        return;
      }
      this.clearEmptyState();
      const config = this.getChartConfig(chartData);
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const duration = (!animate || reduceMotion) ? 0 : 800;
      config.options = config.options || {};
      config.options.animation = { ...(config.options.animation || {}), duration, easing: 'easeInOutCubic' };
      config.options.transitions = {
        active: { animation: { duration } },
        resize: { animation: { duration: reduceMotion ? 0 : 300 } }
      };

      if (this.chart) {
        // Mutate in place to preserve Chart.js animation state.
        const chart = this.chart;
        const next = config.data || { labels: [], datasets: [] };
        chart.data.labels = next.labels;
        const nextDs = next.datasets || [];
        nextDs.forEach((ds, i) => {
          if (chart.data.datasets[i]) {
            Object.assign(chart.data.datasets[i], ds);
            // ensure arrays replaced by reference for Chart.js to detect changes
            chart.data.datasets[i].data = ds.data;
            if (ds.backgroundColor !== undefined) chart.data.datasets[i].backgroundColor = ds.backgroundColor;
            if (ds.borderColor !== undefined) chart.data.datasets[i].borderColor = ds.borderColor;
          } else {
            chart.data.datasets[i] = ds;
          }
        });
        if (chart.data.datasets.length > nextDs.length) {
          chart.data.datasets.splice(nextDs.length);
        }
        // Update options (titles/axes) but keep animation stable.
        if (config.options) {
          chart.options.plugins = { ...(chart.options.plugins || {}), ...(config.options.plugins || {}) };
          if (config.options.scales) chart.options.scales = { ...(chart.options.scales || {}), ...(config.options.scales || {}) };
          chart.options.animation = config.options.animation;
          chart.options.transitions = config.options.transitions;
        }
        chart.update(duration === 0 ? 'none' : undefined);
      } else {
        this.chart = new Chart(this.ctx, config);
      }
    } catch (e) {
      console.error(`Chart render failed for #${this.canvasId}:`, e);
    }
    this.hideLoader();
  }

  showLoader() {
    const loader = document.getElementById(`${this.canvasId}-loader`);
    if (loader) loader.classList.remove('hidden');
  }

  hideLoader() {
    const loader = document.getElementById(`${this.canvasId}-loader`);
    if (loader) loader.classList.add('hidden');
  }

  showEmptyState(message) {
    const canvas = this.canvas;
    const container = canvas?.parentElement;
    if (!container) return;
    let el = container.querySelector('.chart-empty-state');
    if (!el) {
      el = document.createElement('div');
      el.className = 'chart-empty-state';
      el.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:var(--text-muted);font-size:13px;line-height:1.5;';
      container.appendChild(el);
    }
    el.textContent = message;
    el.style.display = 'flex';
  }

  clearEmptyState() {
    const canvas = this.canvas;
    const container = canvas?.parentElement;
    const el = container?.querySelector('.chart-empty-state');
    if (el) el.style.display = 'none';
  }

  update(data) {
    this.render(data);
  }

  destroy() {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
    this.isDestroyed = true;
  }

  resize() {
    if (this.chart) this.chart.resize();
  }

  // Utility: get color with alpha
  static colorWithAlpha(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Utility: generate gradient
  static createGradient(ctx, colorStops) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    colorStops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
    return gradient;
  }
}

// Chart registry for global management
export const chartRegistry = new Map();

export function registerChart(id, chart) {
  chartRegistry.set(id, chart);
}

export function getChart(id) {
  return chartRegistry.get(id);
}

export function destroyAllCharts() {
  chartRegistry.forEach(chart => chart.destroy());
  chartRegistry.clear();
}

export function resizeAllCharts() {
  chartRegistry.forEach(chart => chart.resize());
}