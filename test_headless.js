// Headless browser smoke test for ECOINTELLIGENCE dashboard.
// Covers: mock mode and real mode, page load, console errors.
// Run: node test_headless.js (requires local HTTP server on :8765)
const puppeteer = require('./node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  for (const mode of ['mock', 'real']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));
    const url = `http://localhost:8765/index.html?data=${mode}`;
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    await new Promise(r => setTimeout(r, 3000));
    console.log(`Mode: ${mode} | Console errors: ${errors.length}`);
    if (errors.length) errors.forEach(e => console.log('  ERROR:', e.substring(0, 200)));
    await page.close();
  }
  await browser.close();
  console.log('Done');
})();
