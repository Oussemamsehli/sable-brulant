// Mémoire de Firefox sur 20 activations de la webcam, puis après repos.
// Usage : node e2e/webcam-memory.mjs [?pose=main]
import puppeteer from 'puppeteer-core';
import { execSync } from 'node:child_process';

const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: process.env.FIREFOX ?? '/usr/lib/firefox/firefox',
  headless: true,
  protocolTimeout: 150000,
  extraPrefsFirefox: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true },
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = browser.process().pid;
const rss = () => Math.round(execSync(`ps -o rss= --ppid ${pid} -p ${pid}`).toString().trim().split('\n').reduce((a, v) => a + Number(v), 0) / 1024);
const page = await browser.newPage();
await page.goto('http://localhost:5183/' + (process.argv[2] ?? ''));
await sleep(2500);
const cycle = async () => {
  await page.click('#cam-toggle');
  await page.waitForFunction(() => document.getElementById('cam').hidden === false, { timeout: 60000 });
  await sleep(1200);
  await page.click('#cam-toggle');
  await sleep(500);
};
await cycle();
console.log('après 1 cycle', rss(), 'Mo');
for (let i = 0; i < 20; i++) await cycle();
console.log('après 21 cycles', rss(), 'Mo');
await sleep(75000);
console.log('après 75 s de repos', rss(), 'Mo');
await browser.close();
