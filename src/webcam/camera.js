// Webcam + MediaPipe Pose. Tout est chargé depuis ce serveur et traité sur cette
// machine : aucune image ni aucune statistique n'est envoyée ailleurs (la page
// interdit d'ailleurs toute connexion externe, voir index.html).

const base = import.meta.env.BASE_URL;
const WASM_PATH = `${base}mediapipe`;
const MODEL_PATH = `${base}models/pose_landmarker_lite.task`;

// userMessage : le texte peut être montré tel quel au joueur.
export class CameraError extends Error {
  userMessage = true;
}

export async function loadModel() {
  const response = await fetch(MODEL_PATH);
  // Le serveur de développement répond index.html pour un fichier absent.
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new CameraError('Modèle de pose absent : public/models/pose_landmarker_lite.task (voir README).');
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function openCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    return video;
  } catch (error) {
    if (error.name === 'NotAllowedError') throw new CameraError('Accès à la webcam refusé. Autorise-le puis réessaie.');
    if (error.name === 'NotFoundError') throw new CameraError('Aucune webcam trouvée.');
    throw new CameraError('Impossible d’ouvrir la webcam (déjà utilisée par une autre application ?).');
  }
}

export async function createCamera() {
  const model = await loadModel();
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  const options = (delegate) => ({
    baseOptions: { modelAssetBuffer: model.slice(), delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  let landmarker;
  try {
    landmarker = await PoseLandmarker.createFromOptions(files, options('GPU'));
  } catch {
    landmarker = await PoseLandmarker.createFromOptions(files, options('CPU'));
  }
  let video;
  try {
    video = await openCamera();
  } catch (error) {
    landmarker.close();
    throw error;
  }

  let lastFrame = -1;
  return {
    video,
    /** Analyse l'image courante si elle est nouvelle, sinon renvoie undefined. */
    detect(now) {
      if (video.readyState < 2 || video.currentTime === lastFrame) return undefined;
      lastFrame = video.currentTime;
      return landmarker.detectForVideo(video, now).landmarks[0] ?? null;
    },
    close() {
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      landmarker.close();
    },
  };
}
