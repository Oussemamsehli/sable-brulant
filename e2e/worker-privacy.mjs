// Vérifie qu'un worker lancé depuis un blob hérite bien de la politique de
// sécurité de la page (aucune connexion hors de l'origine).
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX ?? '/usr/lib/firefox/firefox', headless: true });
const page = await browser.newPage();
await page.goto(process.argv[2] ?? 'http://localhost:5183/');
const result = await page.evaluate(
  () =>
    new Promise((resolve) => {
      // 127.0.0.1 est une autre origine que localhost, sans quitter la machine.
      const source = `
        self.addEventListener('securitypolicyviolation', (e) => postMessage('bloqué par la politique : ' + e.violatedDirective));
        fetch('http://127.0.0.1:5183/').then(() => postMessage('PASSÉ'), () => setTimeout(() => postMessage('échec sans violation'), 1000));`;
      const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
      worker.onmessage = (e) => resolve(e.data);
      setTimeout(() => resolve('pas de réponse'), 8000);
    }),
);
console.log(result);
await browser.close();
process.exit(result.startsWith('bloqué') ? 0 : 1);
