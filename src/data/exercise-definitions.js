// Fiches des exercices : textes et objectifs. Les critères de validation sont
// dans fitness/exercises.js et les seuils dans fitness.config.js.

const COMMON_SAFETY = 'Échauffe-toi, dégage l’espace autour de toi et arrête-toi en cas de douleur, de vertige ou d’essoufflement anormal.';

export const DEFINITIONS = [
  {
    id: 'overhead-raises',
    name: 'Levées au-dessus de la tête',
    description: 'Les deux mains montent devant toi au-dessus de la tête, puis redescendent.',
    difficulty: 1,
    goal: { reps: 10 },
    instructions: ['Pars les bras le long du corps.', 'Monte les deux mains au-dessus de la tête.', 'Redescends jusqu’en bas.'],
    safety: ['Ne cambre pas le dos.', COMMON_SAFETY],
  },
  {
    id: 'arm-jacks',
    name: 'Arm Jacks',
    description: 'Les bras s’ouvrent par les côtés jusqu’au-dessus de la tête, puis se referment.',
    difficulty: 1,
    goal: { reps: 10 },
    instructions: ['Pars les bras le long du corps.', 'Ouvre par les côtés jusqu’en haut.', 'Referme jusqu’en bas.'],
    safety: ['Arrête la montée si l’épaule gêne.', COMMON_SAFETY],
  },
  {
    id: 'punches',
    name: 'Coups de poing alternés',
    description: 'Depuis la garde, un bras puis l’autre se tend vers la caméra.',
    difficulty: 2,
    goal: { reps: 20 },
    instructions: ['Garde les mains près du menton.', 'Tends un bras à hauteur d’épaule.', 'Reviens en garde avant de changer.'],
    safety: ['Ne verrouille pas le coude d’un coup sec.', COMMON_SAFETY],
  },
  {
    id: 'torso-twists',
    name: 'Rotations du torse',
    description: 'Les épaules tournent d’un côté puis de l’autre, hanches de face.',
    difficulty: 2,
    goal: { reps: 16 },
    instructions: ['Pieds largeur d’épaules, hanches de face.', 'Tourne les épaules sans à-coup.', 'Reviens au centre.'],
    safety: ['Tourne sans forcer l’amplitude.', COMMON_SAFETY],
  },
];
