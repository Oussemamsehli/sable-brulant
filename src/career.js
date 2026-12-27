// Mode Carrière : 8 défis à débloquer, 1 à 3 étoiles chacun.
// Tous se jouent sans avancer ni reculer, donc aussi à la webcam.

export const LEVELS = [
  { id: 'echauffement', name: 'Échauffement', text: 'Marque des points en 45 s.', kind: 'points', seconds: 45, stars: [8, 14, 20] },
  {
    id: 'tour', name: 'Tour de plage', text: 'Marque depuis les cercles verts, un à un.', kind: 'spots', seconds: 60, stars: [3, 5, 7],
    spots: [{ x: 0, z: 3 }, { x: -2.6, z: 2.8 }, { x: 2.6, z: 2.8 }, { x: -3.6, z: 4.2 }, { x: 3.6, z: 4.2 }, { x: 0, z: 5.6 }, { x: 0, z: 7 }],
  },
  { id: 'serie', name: 'Série chaude', text: 'Enchaîne les paniers sans rater.', kind: 'streak', seconds: 60, stars: [3, 5, 7] },
  { id: 'survie', name: 'Marée montante', text: 'Tu pars avec 20 s ; chaque panier en ajoute 3.', kind: 'points', seconds: 20, bonus: 3, stars: [10, 20, 32] },
  { id: 'eclair', name: 'Main éclair', text: 'La jauge file bien plus vite.', kind: 'points', seconds: 60, gauge: 0.6, stars: [8, 14, 22] },
  { id: 'rookie', name: 'Duel : le Mousse', text: 'Bats un défenseur encore un peu lent.', kind: 'duel', seconds: 60, duel: true, skill: 0.75, stars: [1, 12, 24] },
  { id: 'murene', name: 'Duel : la Murène', text: 'Elle lit tes appuis : sprinte pour te démarquer.', kind: 'duel', seconds: 60, duel: true, skill: 1, stars: [1, 8, 14] },
  { id: 'phare', name: 'Finale : le Phare', text: 'De nuit, contre le meilleur. Sprinte !', kind: 'duel', seconds: 75, duel: true, skill: 1.2, night: true, stars: [1, 5, 10] },
];

export const UNITS = { points: 'pts', spots: 'positions', streak: 'à la suite', duel: 'pts d’avance' };

export const starsFor = (level, value) => level.stars.filter((target) => value >= target).length;

// --- Progression : { idNiveau: meilleures étoiles } ---

const KEY = 'sable-brulant.carriere';

export function loadProgress(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    const clean = {};
    for (const { id } of LEVELS) if ([1, 2, 3].includes(data?.[id])) clean[id] = data[id];
    return clean;
  } catch {
    return {};
  }
}

export function saveStars(progress, level, stars, storage) {
  if (stars <= (progress[level.id] ?? 0)) return progress;
  const next = { ...progress, [level.id]: stars };
  try {
    storage.setItem(KEY, JSON.stringify(next));
  } catch {
    // stockage indisponible : la progression reste en mémoire
  }
  return next;
}

export const isUnlocked = (progress, index) => index === 0 || Boolean(progress[LEVELS[index - 1].id]);
export const nextLevel = (level) => LEVELS[LEVELS.indexOf(level) + 1] ?? null;
