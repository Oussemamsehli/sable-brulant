// Serveur de développement uniquement : reçoit les prises de l'enregistreur et
// les range dans recordings/ (ignoré par Git). Refuse toute autre origine.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../recordings/', import.meta.url));
const MAX_BYTES = 20 * 1024 * 1024;
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;

export function recordingsPlugin() {
  return {
    name: 'sable-recordings',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__recordings', (req, res) => {
        const end = (status, text) => {
          res.statusCode = status;
          res.end(text);
        };
        const origin = req.headers.origin ?? '';
        const sameOrigin = LOCAL.test(origin) && new URL(origin).host === req.headers.host;
        if (req.method !== 'POST' || !sameOrigin || req.headers['content-type'] !== 'application/json') return end(403, 'refusé');
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BYTES) return req.destroy();
          chunks.push(chunk);
        });
        req.on('end', () => {
          try {
            const text = Buffer.concat(chunks).toString();
            const { label, split } = JSON.parse(text);
            if (![label, split].every((v) => /^[a-z-]{1,40}$/.test(v))) return end(400, 'nom invalide');
            mkdirSync(DIR, { recursive: true });
            const name = `${label}-${split}-${Date.now()}.json`;
            writeFileSync(DIR + name, text);
            end(200, name);
          } catch {
            end(400, 'prise illisible');
          }
        });
      });
    },
  };
}
