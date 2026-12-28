// Caméra dont l'analyse tourne dans un worker : même contrat que createCamera
// ({ video, detect, close }), mais detect() ne bloque jamais l'affichage.
// Une seule image est analysée à la fois ; les autres sont ignorées.
import workerSource from './pose.worker.js?raw';
import { CameraError, loadModel, openCamera } from './camera.js';

const READY_TIMEOUT = 20000;

function startWorker(model, preferred) {
  const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return new Promise((resolve, reject) => {
    const fail = (message) => {
      clearTimeout(timer);
      worker.terminate();
      reject(new CameraError(message));
    };
    const timer = setTimeout(() => fail('Le worker de détection ne répond pas.'), READY_TIMEOUT);
    worker.onerror = (e) => fail(e.message);
    worker.onmessage = ({ data }) => {
      if (data.type !== 'ready') return fail(data.message);
      clearTimeout(timer);
      resolve({ worker, delegate: data.delegate });
    };
    const base = new URL(`${import.meta.env.BASE_URL}mediapipe/`, location.href).href;
    worker.postMessage({ type: 'init', base, model, delegate: preferred }, [model.buffer]);
  });
}

export async function createWorkerCamera({ fps = 30, delegate: preferred = 'CPU' } = {}) {
  const { worker, delegate } = await startWorker(await loadModel(), preferred);
  let video;
  try {
    video = await openCamera();
  } catch (error) {
    worker.terminate();
    throw error;
  }

  let busy = false;
  let result = null; // dernier résultat non lu
  let failure = null;
  let posted = -Infinity;
  let lastFrame = -1;
  worker.onerror = (e) => (failure = new Error(e.message));
  worker.onmessage = ({ data }) => {
    if (data.type === 'error') failure = new Error(data.message);
    else result = data;
    busy = false;
  };

  const camera = {
    video,
    async: true, // detect() cadence lui-même les analyses
    delegate,
    frameTime: 0, // instant de capture du dernier résultat rendu
    world: null,
    inferenceMs: 0,
    detect(now) {
      if (failure) throw failure;
      if (!busy && video.readyState >= 2 && video.currentTime !== lastFrame && now - posted >= 1000 / fps - 2) {
        busy = true;
        posted = now;
        lastFrame = video.currentTime;
        createImageBitmap(video).then(
          (bitmap) => worker.postMessage({ type: 'frame', bitmap, time: now }, [bitmap]),
          (error) => (failure = error),
        );
      }
      if (!result) return undefined;
      const { landmarks, world, time, ms } = result;
      result = null;
      Object.assign(camera, { frameTime: time, world, inferenceMs: ms });
      return landmarks;
    },
    close() {
      worker.terminate();
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    },
  };
  return camera;
}
