// Inférence MediaPipe hors du fil principal.
// Script CLASSIQUE, sans import : il est lancé depuis un blob (voir
// worker-camera.js), ce qui lui fait garder la politique de sécurité de la page.
/* global importScripts */
self.exports = {};
let landmarker = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      importScripts(`${data.base}vision_bundle.js`);
      const { FilesetResolver, PoseLandmarker } = self.exports;
      const files = await FilesetResolver.forVisionTasks(data.base.replace(/\/$/, ''));
      const options = (delegate) => ({
        baseOptions: { modelAssetBuffer: data.model.slice(), delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      let delegate = data.delegate;
      try {
        landmarker = await PoseLandmarker.createFromOptions(files, options(delegate));
      } catch {
        delegate = 'CPU';
        landmarker = await PoseLandmarker.createFromOptions(files, options(delegate));
      }
      self.postMessage({ type: 'ready', delegate });
    } else if (data.type === 'frame') {
      const start = performance.now();
      const result = landmarker.detectForVideo(data.bitmap, data.time);
      data.bitmap.close();
      self.postMessage({
        type: 'pose',
        time: data.time,
        ms: performance.now() - start,
        landmarks: result.landmarks[0] ?? null,
        world: result.worldLandmarks[0] ?? null,
      });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message ?? error) });
  }
};
