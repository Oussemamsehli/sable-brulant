// Compare la détection dans le worker et sur le fil principal, dans Firefox
// sans écran avec une caméra factice. Usage : node e2e/pose-worker.mjs [url]
import puppeteer from 'puppeteer-core';

const URL_ = process.argv[2] ?? 'http://localhost:5183/';
const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: process.env.FIREFOX ?? '/usr/lib/firefox/firefox',
  headless: true,
  protocolTimeout: 120000,
  extraPrefsFirefox: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true },
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
for (const query of (process.env.QUERIES ?? ',?pose=main').split(',')) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const logs = [];
  const hosts = new Set();
  page.on('console', (m) => ['error', 'warn', 'warning'].includes(m.type()) && logs.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => logs.push(e.message));
  page.on('request', (r) => /^https?:/.test(r.url()) && hosts.add(new URL(r.url()).host));
  await page.goto(URL_ + query);
  await sleep(2500);
  await page.click('#cam-toggle');
  await page.waitForFunction(() => document.getElementById('cam').hidden === false, { timeout: 60000 });
  await page.click('[data-mode="chrono"]');
  await page.keyboard.press('v');
  await sleep(8000);
  let stats = await page.$eval('#cam-stats', (el) => el.textContent);
  await page.keyboard.press('g');
  await sleep(7000);
  stats += '\n    après G : ' + (await page.$eval('#cam-stats', (el) => el.textContent));
  const bitmap = await page.evaluate(async () => {
    const v = document.createElement('video');
    v.muted = true;
    v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    await v.play();
    await new Promise((r) => setTimeout(r, 500));
    const t = [];
    for (let i = 0; i < 20; i++) {
      const s = performance.now();
      (await createImageBitmap(v)).close();
      t.push(performance.now() - s);
    }
    v.srcObject.getTracks().forEach((track) => track.stop());
    return t.sort((a, b) => a - b)[10];
  });
  stats += `\n    createImageBitmap médiane ${bitmap.toFixed(1)} ms`;
  console.log(query || '(worker)', '→', stats, '| hôtes', [...hosts].join(','));
  if (logs.length) console.log('  journal :', [...new Set(logs)].slice(0, 6));
  if (!query && !stats.startsWith('worker')) failed = true;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
