// Rejoue les enregistrements dans le validateur et compare au nombre réel de
// répétitions. Usage : npm run replay [-- dossier]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES } from '../src/fitness/exercises.js';
import { RepValidator } from '../src/fitness/validator.js';

const dir = process.argv[2] ?? fileURLToPath(new URL('../recordings/', import.meta.url));
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
if (!files.length) {
  console.log(`Aucun enregistrement dans ${dir}. Ouvre http://localhost:5183/record.html`);
  process.exit(0);
}

const points = (list) => list?.map(([x, y, z, visibility]) => ({ x, y, z, visibility })) ?? null;

for (const file of files) {
  const take = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const validators = Object.keys(EXERCISES).map((id) => new RepValidator(id));
  let seen = 0;
  for (const f of take.frames) {
    if (f.points) seen++;
    for (const v of validators) v.update({ time: f.t, aspect: f.aspect, landmarks: points(f.points), world: points(f.world) });
  }
  const own = validators.find((v) => v.id === take.label);
  const others = validators.filter((v) => v !== own && v.count).map((v) => `${v.id} ${v.count}`);
  const seconds = take.frames.at(-1)?.t || 1;
  console.log(
    `${take.split.padEnd(8)} ${take.label.padEnd(16)} réel ${String(take.reps).padStart(2)} · compté ${own ? String(own.count).padStart(2) : ' -'}` +
      ` · corps visible ${Math.round((100 * seen) / (take.frames.length || 1))} % · ${(take.frames.length / seconds).toFixed(0)} analyses/s` +
      (others.length ? ` · aussi compté : ${others.join(', ')}` : ''),
  );
}
