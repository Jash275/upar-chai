import { FaceLandmarker } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { LEFT_EYE, RIGHT_EYE, type Point } from './head';

export type ToWorker = { type: 'load'; model: string } | { type: 'frame'; image: ImageBitmap; time: number } | { type: 'close' };
export type FromWorker =
  | { type: 'progress'; part: number }
  | { type: 'ready' }
  | { type: 'failed'; why: string }
  | { type: 'closed' }
  | { type: 'face'; eyes: [Point, Point] | null; brow: number; took: number };

/** Unpacked bytes of the engine and the face model. Servers that compress hide the real length. */
const TOTAL = 13_793_942 + 3_758_596;

const say = (message: FromWorker) => postMessage(message);
let landmarker: FaceLandmarker | undefined;
let received = 0;

async function download(url: string): Promise<Uint8Array<ArrayBuffer>[]> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) return chunks;
    chunks.push(value);
    received += value.length;
    say({ type: 'progress', part: Math.min(1, received / TOTAL) });
  }
}

async function load(model: string): Promise<void> {
  const [wasm, task] = await Promise.all([download(wasmUrl), download(model)]);
  const wasmBinaryPath = URL.createObjectURL(new Blob(wasm, { type: 'application/wasm' }));
  landmarker = await FaceLandmarker.createFromOptions(
    { wasmLoaderPath: new URL(loaderUrl, self.location.href).href, wasmBinaryPath },
    {
      baseOptions: { modelAssetBuffer: new Uint8Array(await new Blob(task).arrayBuffer()), delegate: 'CPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    },
  );
  URL.revokeObjectURL(wasmBinaryPath);
  // The library posts usage numbers to Google every minute and has no switch for it. We promise the
  // player that nothing leaves the device, so once it is loaded this worker loses its network.
  self.fetch = () => Promise.reject(new Error('offline by design'));
  say({ type: 'ready' });
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'load') return void load(data.model).catch((e: unknown) => say({ type: 'failed', why: String(e) }));
  if (data.type === 'close') {
    landmarker?.close();
    return say({ type: 'closed' });
  }
  const start = performance.now();
  try {
    const { faceLandmarks, faceBlendshapes } = landmarker!.detectForVideo(data.image, data.time);
    const face = faceLandmarks[0];
    const brows = faceBlendshapes[0]?.categories.filter((c) => c.categoryName.startsWith('browOuterUp') || c.categoryName === 'browInnerUp') ?? [];
    const pick = ({ x, y }: Point): Point => ({ x, y });
    say({
      type: 'face',
      eyes: face ? [pick(face[RIGHT_EYE]), pick(face[LEFT_EYE])] : null,
      brow: brows.reduce((sum, c) => sum + c.score, 0) / (brows.length || 1),
      took: performance.now() - start,
    });
  } catch (e) {
    say({ type: 'failed', why: String(e) });
  } finally {
    data.image.close();
  }
};
