// Ce que chaque exercice mesure. measure() renvoie, par canal, une progression
// (0 = repos, 1 = sommet) et une amplitude (1 = pleine), ou null si les points
// utiles manquent. `spread` est l'écartement des mains, vérifié sur la répétition.
import { FITNESS } from '../fitness.config.js';
import { elevation, extension, pick, spread, twist, wristHeight } from './signals.js';

const ARMS = ['shoulderA', 'shoulderB', 'wristA', 'wristB'];
const ELBOWS = [...ARMS, 'elbowA', 'elbowB'];

const channel = (value, { rest, top, full }) => ({
  progress: (value - rest) / (top - rest),
  amplitude: Math.min(1, Math.max(0, (value - rest) / (full - rest))),
});

export const EXERCISES = {
  'overhead-raises': {
    points: ARMS,
    measure(body, _world, c = FITNESS.overheadRaises) {
      // Les deux bras : c'est le moins avancé qui compte.
      const height = Math.min(wristHeight(body, 'A'), wristHeight(body, 'B'));
      return { both: channel(height, c), spread: Math.max(spread(body, 'A'), spread(body, 'B')) };
    },
    // Mains trop écartées en chemin : c'est un arm jack, pas une levée.
    accept: (maxSpread, c = FITNESS.overheadRaises) => maxSpread <= c.maxSpread,
  },

  'arm-jacks': {
    points: ARMS,
    measure(body, _world, c = FITNESS.armJacks) {
      const angle = Math.min(elevation(body, 'A'), elevation(body, 'B'));
      return { both: channel(angle, c), spread: Math.min(spread(body, 'A'), spread(body, 'B')) };
    },
    accept: (maxSpread, c = FITNESS.armJacks) => maxSpread >= c.minSpread,
  },

  // Provisoire : repose sur la profondeur, à valider sur des enregistrements.
  punches: {
    points: ELBOWS,
    needsWorld: true,
    measure(body, world, c = FITNESS.punches) {
      const out = {};
      for (const [name, side] of [['left', 'A'], ['right', 'B']]) {
        const level = Math.abs(wristHeight(body, side)) <= c.maxHeight;
        const measured = channel(extension(world, side), c);
        // Un coup part d'une garde (coude plié) et se tend à hauteur d'épaule.
        // Un bras tendu plus bas ou plus haut n'est ni un coup ni une garde.
        out[name] = level || measured.progress <= 0 ? measured : { progress: 0.5, amplitude: 0 };
      }
      return out;
    },
  },

  // Provisoire : repose sur la profondeur, et demande les hanches.
  'torso-twists': {
    points: ['shoulderA', 'shoulderB', 'hipA', 'hipB'],
    needsWorld: true,
    measure(_body, world, c = FITNESS.torsoTwists) {
      const angle = twist(world);
      return { left: channel(angle, c), right: channel(-angle, c) };
    },
  },
};

export function measureExercise(id, frame, minVisibility = FITNESS.minVisibility) {
  const exercise = EXERCISES[id];
  const body = pick(frame.landmarks, exercise.points, frame.aspect, minVisibility);
  if (!body || (exercise.needsWorld && !frame.world)) return null;
  return exercise.measure(body, frame.world);
}
