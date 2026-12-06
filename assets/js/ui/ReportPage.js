import { REPORT_CONTENT } from '../content/report.js';

export class ReportPage {
  constructor() {
    this.root = document.getElementById('reportPage');
    this.body = document.getElementById('reportBody');
    this.toc = document.getElementById('reportToc');
    this.progressBar = document.getElementById('reportProgressBar');
    this.readTimeEl = document.getElementById('reportReadTime');
    this._built = false;
    this._spyBound = false;
  }

  build() {
    if (this._built || !this.root || !this.body || !this.toc) return;
    const { sections, pullQuotes, readTime } = REPORT_CONTENT;
    if (this.readTimeEl) this.readTimeEl.textContent = readTime || '≈ 5 min read';

    const quoteBySection = new Map((pullQuotes || []).map(q => [q.afterSection, q.text]));
    const parts = [];

    sections.forEach((section, idx) => {
      const sectionHtml = [`<section class="report-section" id="section-${section.id}" data-report-section="${section.id}">`];
      sectionHtml.push(`<h3>${section.title}</h3>`);
      (section.paragraphs || []).forEach((p, pIdx) => {
        const cls = (idx === 0 && pIdx === 0) ? ' class="report-dropcap"' : '';
        sectionHtml.push(`<p${cls}>${p}</p>`);
      });
      sectionHtml.push(`</section>`);
      parts.push(sectionHtml.join(''));

      const quote = quoteBySection.get(section.id);
      if (quote) {
        parts.push(`<aside class="report-pullquote" aria-label="Pull quote"><p>“${quote}”</p></aside>`);
      }

      // Embed two existing charts inline between sections (reused components).
      if (section.id === 'natural-assets') {
        parts.push(this._chartEmbed('reportCardMultiLine', 'reportMultiLineChart', 'Tourism trend (embedded)', 'Yearly arrivals trend reused from dashboard charts. Selected year/filters follow dashboard state.', 'reportMultiLineSubtitle'));
      }
      if (section.id === 'investment-intelligence') {
        parts.push(this._chartEmbed('reportCardHorizontalBar', 'reportHorizontalBar', 'Investment ranking (embedded)', 'Composite ecotourism potential score reused from dashboard charts.', 'reportHorizontalBarSubtitle'));
      }
    });

    this.body.innerHTML = parts.join('');

    // TOC
    this.toc.innerHTML = sections.map(s => `<a href="#section-${s.id}" data-toc-id="${s.id}">${s.title}</a>`).join('');
    this.toc.querySelectorAll('a[data-toc-id]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const id = a.getAttribute('data-toc-id');
        const target = this.body.querySelector(`[data-report-section="${id}"]`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        this._setTocOpen(false);
      });
    });
    this._setupTocToggle();

    this._built = true;
    this._bindScrollSpy();
  }

  _chartEmbed(cardId, canvasId, title, subtitle, subtitleId) {
    return `
      <figure class="report-chart-embed">
        <article class="chart-card" id="${cardId}">
          <div class="chart-header">
            <div>
              <h4 class="chart-title">${title}</h4>
              <p class="chart-subtitle" id="${subtitleId}">${subtitle}</p>
            </div>
          </div>
          <div class="chart-canvas">
            <canvas id="${canvasId}"></canvas>
            <div class="chart-loader hidden" id="${canvasId}-loader"><div class="spinner"></div></div>
          </div>
        </article>
        <figcaption>Live chart embed (simulated/mock data). Values follow current dashboard filters.</figcaption>
      </figure>`;
  }

  _setupTocToggle() {
    const tocWrap = this.root?.querySelector('.report-toc');
    const inner = this.root?.querySelector('.report-toc-inner');
    if (!tocWrap || !inner || inner.querySelector('.report-toc-toggle')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'report-toc-toggle';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'reportToc');
    btn.innerHTML = '<span>Contents</span><span aria-hidden="true">▾</span>';
    btn.addEventListener('click', () => {
      const open = !tocWrap.classList.contains('open');
      this._setTocOpen(open);
    });
    const label = inner.querySelector('.report-toc-label');
    if (label) label.insertAdjacentElement('afterend', btn);
    else inner.prepend(btn);
  }

  _setTocOpen(open) {
    const tocWrap = this.root?.querySelector('.report-toc');
    const btn = this.root?.querySelector('.report-toc-toggle');
    if (!tocWrap) return;
    tocWrap.classList.toggle('open', !!open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  _bindScrollSpy() {
    if (this._spyBound || !this.root) return;
    this._spyBound = true;

    const onScroll = () => {
      if (!this.root || this.root.style.display === 'none') return;
      this._updateProgress();
      this._updateActiveToc();
    };
    // page scroll happens on window/body in this layout
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    this._onScroll = onScroll;
  }

  _updateProgress() {
    if (!this.progressBar || !this.root) return;
    const rect = this.root.getBoundingClientRect();
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const start = scrollTop + rect.top;
    const total = Math.max(1, this.root.offsetHeight - window.innerHeight * 0.6);
    const progressed = Math.min(1, Math.max(0, (scrollTop - start) / total));
    this.progressBar.style.width = `${(progressed * 100).toFixed(1)}%`;
  }

  _updateActiveToc() {
    if (!this.body || !this.toc) return;
    const sections = [...this.body.querySelectorAll('[data-report-section]')];
    let active = sections[0]?.getAttribute('data-report-section');
    const offset = 140;
    sections.forEach(sec => {
      const r = sec.getBoundingClientRect();
      if (r.top <= offset) active = sec.getAttribute('data-report-section');
    });
    this.toc.querySelectorAll('a[data-toc-id]').forEach(a => {
      a.classList.toggle('active', a.getAttribute('data-toc-id') === active);
    });
  }

  refresh() {
    this._updateProgress();
    this._updateActiveToc();
  }

  show() {
    if (this.root) this.root.style.display = '';
    this.build();
    // allow layout to settle then update spy
    requestAnimationFrame(() => this.refresh());
  }

  hide() {
    if (this.root) this.root.style.display = 'none';
  }
}
