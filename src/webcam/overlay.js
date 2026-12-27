// Aperçu de la webcam (en miroir), squelette, et seuils en mode debug.
import { BONES, measure, mirror } from './pose.js';

export function drawOverlay(canvas, { video, landmarks, detector, debug, config }) {
  const g = canvas.getContext('2d');
  const width = canvas.width;
  const aspect = video.videoWidth / video.videoHeight || 4 / 3;
  const height = Math.round(width / aspect);
  if (canvas.height !== height) canvas.height = height;

  g.save();
  g.scale(-1, 1);
  g.drawImage(video, -width, 0, width, height);
  g.restore();
  if (!landmarks) return;

  const scale = height; // les coordonnées miroir sont en « hauteurs d'image »
  const points = landmarks.map((p) => mirror(p, aspect));
  g.lineWidth = 3;
  g.strokeStyle = '#9dffd8';
  g.fillStyle = '#ff6b4a';
  for (const [a, b] of BONES) {
    if (points[a].visibility < config.tracking.minVisibility || points[b].visibility < config.tracking.minVisibility) continue;
    g.beginPath();
    g.moveTo(points[a].x * scale, points[a].y * scale);
    g.lineTo(points[b].x * scale, points[b].y * scale);
    g.stroke();
  }
  for (const p of points.slice(11)) {
    if (p.visibility < config.tracking.minVisibility) continue;
    g.fillRect(p.x * scale - 3, p.y * scale - 3, 6, 6);
  }

  if (!debug || !detector?.body) return;
  const { calibration } = detector;
  const unit = calibration.torso;
  const { shoulderY, hipX, hipY } = measure(detector.body);
  g.font = '12px monospace';
  const line = (x1, y1, x2, y2, color, label) => {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x1 * scale, y1 * scale);
    g.lineTo(x2 * scale, y2 * scale);
    g.stroke();
    g.fillText(label, x1 * scale + 3, y1 * scale - 3);
  };
  const { move, shot, dribble } = config;
  for (const side of [-1, 1]) {
    for (const [ratio, color, label, top] of [[move.exit, '#888', 'stop', 0.05], [move.enter, '#ffd166', 'pas', 0.11], [move.sprint, '#ff6b4a', 'sprint', 0.17]]) {
      const x = calibration.x + side * ratio * unit;
      line(x, top, x, 0.98, color, side > 0 ? label : '');
    }
  }
  for (const [ratio, color, label, column] of [
    [shot.raiseAbove, '#9dffd8', 'armer', 0],
    [dribble.below, '#66c7ff', 'dribble sous', 0.72],
    [shot.cancelBelow, '#c792ff', 'annuler', 0.02],
  ]) {
    const y = shoulderY - ratio * unit;
    line(0, y, aspect, y, color, '');
    g.fillText(label, column * width + 3, y * scale + (ratio < 0 ? 12 : -3));
  }
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(hipX * scale, hipY * scale, 6, 0, Math.PI * 2);
  g.fill();

  const v = detector.values;
  const fixed = (n) => n.toFixed(2);
  const rows = [
    `décalage ${fixed(v.offset)} (pas > ${move.enter})`,
    `mains ${v.heights.map(fixed).join(' ')}`,
    `vitesses ${v.speeds.map(fixed).join(' ')} (dribble < -${dribble.speed})`,
    `tir ${detector.shot} · poussée ${fixed(v.rise)}/${shot.pushRise}`,
    `saut ${fixed(v.jump)}/${config.jump.rise} · dribble ${v.hand > 0 ? 'droite' : v.hand < 0 ? 'gauche' : '-'}`,
  ];
  g.fillStyle = 'rgba(0,0,0,0.65)';
  g.fillRect(0, height - rows.length * 15 - 6, width, rows.length * 15 + 6);
  g.fillStyle = '#fff';
  rows.forEach((row, i) => g.fillText(row, 6, height - (rows.length - 1 - i) * 15 - 7));
}
