// Les personnages 3D se chargent sans erreur, `?perso=capsules` ne les demande
// pas, et le jeu continue avec les capsules si le modèle est introuvable.
import puppeteer from 'puppeteer-core';

const base = process.argv[2] ?? 'http://localhost:5183/';
const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: process.env.FIREFOX ?? '/usr/lib/firefox/firefox',
  headless: true,
  protocolTimeout: 120000,
});

async function run(query, { block = false } = {}) {
  const page = await browser.newPage();
  const result = { errors: [], warnings: [], loaded: 0, blocked: 0 };
  page.on('pageerror', (e) => result.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') result.errors.push(m.text());
    if (m.type() === 'warn') result.warnings.push(m.text());
  });
  page.on('response', (r) => r.url().includes('/characters/') && r.ok() && result.loaded++);
  if (block) {
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      if (!r.url().includes('/characters/')) return r.continue();
      result.blocked++;
      return r.abort();
    });
  }
  await page.goto(base + query);
  await page.click('button[data-mode="duel"]');
  await new Promise((r) => setTimeout(r, 4000));
  result.running = await page.$eval('#hud', (hud) => !hud.hidden);
  await page.close();
  return result;
}

const normal = await run('');
const capsules = await run('?perso=capsules');
const missing = await run('', { block: true });
await browser.close();

const checks = {
  'modèle chargé sans erreur': normal.loaded > 0 && !normal.errors.length && normal.running,
  'capsules : aucun modèle demandé': capsules.loaded === 0 && !capsules.errors.length && capsules.running,
  'modèle absent : capsules gardées': missing.blocked > 0 && missing.running && missing.warnings.some((w) => w.includes('indisponible')),
};
console.log(checks);
if (Object.values(checks).includes(false)) {
  console.log({ normal, capsules, missing });
  process.exit(1);
}
