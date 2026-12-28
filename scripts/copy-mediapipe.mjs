// Copie le moteur WebAssembly de MediaPipe dans public/ pour le servir en local.
import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
cpSync(path('../node_modules/@mediapipe/tasks-vision/wasm'), path('../public/mediapipe'), { recursive: true });
// Le worker de détection charge la bibliothèque comme un script classique.
cpSync(path('../node_modules/@mediapipe/tasks-vision/vision_bundle.cjs'), path('../public/mediapipe/vision_bundle.js'));
