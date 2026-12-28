// Protocole d'enregistrement. « reglage » sert à régler les seuils,
// « controle » à vérifier : ces prises-là ne doivent jamais servir au réglage.

export const PREPARE = 8; // secondes pour se placer
export const BEAT = 2.5; // un bip par répétition

const moves = [
  ['overhead-raises', 'Levées au-dessus de la tête', 'Bras le long du corps, lève les deux mains au-dessus de la tête devant toi, puis redescends.'],
  ['arm-jacks', 'Arm Jacks', 'Ouvre les bras par les côtés jusqu’au-dessus de la tête, puis referme.'],
  ['punches', 'Coups de poing alternés', 'En garde, un coup droit vers la caméra à chaque bip, en alternant. Un coup = une répétition.'],
  ['torso-twists', 'Rotations du torse', 'Hanches de face, tourne les épaules d’un côté puis reviens ; un côté à chaque bip.'],
];

export const TAKES = [
  ...['reglage', 'controle'].flatMap((split) =>
    moves.map(([label, name, hint]) => ({ label, split, name, hint, beats: 10 })),
  ),
  { label: 'rien', split: 'reglage', name: 'Sans exercice', hint: 'Marche un peu, bois, recoiffe-toi, gratte-toi la tête. Aucun exercice.', beats: 12 },
  { label: 'rien', split: 'controle', name: 'Sans exercice', hint: 'Étire-toi, regarde ton téléphone, penche-toi, fais un pas de côté. Aucun exercice.', beats: 12 },
];
