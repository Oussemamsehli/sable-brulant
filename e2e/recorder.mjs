// Fait une prise complète avec la caméra factice, vérifie le fichier écrit,
// puis supprime ce fichier. Vérifie aussi le refus d'une autre origine.
import puppeteer from 'puppeteer-core';
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../recordings/', import.meta.url));
const files = () => (existsSync(dir) ? readdirSync(dir) : []);
const before = new Set(files());

const foreign = await fetch('http://localhost:5183/__recordings', {
  method: 'POST',
  headers: { origin: 'http://exemple.invalid', 'content-type': 'application/json' },
  body: '{}',
});

const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: process.env.FIREFOX ?? '/usr/lib/firefox/firefox',
  headless: true,
  protocolTimeout: 120000,
  extraPrefsFirefox: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5183/record.html');
await page.click('#start');
await page.waitForSelector('#save', { visible: true, timeout: 90000 });
await page.click('#save');
await page.waitForFunction(() => document.getElementById('title').textContent.startsWith('2/'), { timeout: 20000 });
await browser.close();

const added = files().filter((f) => !before.has(f));
const take = added.length === 1 ? JSON.parse(readFileSync(dir + added[0], 'utf8')) : null;
added.forEach((f) => unlinkSync(dir + f));
const ok = foreign.status === 403 && take?.label === 'overhead-raises' && take.reps === 10 && take.frames.length > 50 && !errors.length;
console.log({ origineEtrangere: foreign.status, fichiers: added.length, images: take?.frames.length, erreurs: errors, ok });
process.exit(ok ? 0 : 1);
