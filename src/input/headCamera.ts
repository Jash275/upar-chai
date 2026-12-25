import { HeadSteer, rollOf } from './head';
import type { FromWorker, ToWorker } from './headWorker';

export type HeadProblem = 'denied' | 'no-camera' | 'slow' | 'broken';
/** Slower than this per frame and steering lags too much to play. */
const TOO_SLOW = 120;

/** Camera, worker and preview. Nothing here is loaded or opened until start(). */
export class HeadCamera {
  readonly steer = new HeadSteer();
  /** The tracking stopped working after it had started. */
  onProblem: (why: HeadProblem) => void = () => {};
  /** The face has been out of the picture for a second. Called once each time. */
  onLost: () => void = () => {};

  private worker: Worker | undefined;
  private readonly video = document.createElement('video');
  private stream: MediaStream | undefined;
  private busy = false;
  private last = 0;
  private wasLost = false;
  private times: number[] = [];

  constructor(private readonly previews: HTMLCanvasElement[]) {
    this.video.muted = true;
    this.video.playsInline = true;
  }

  /** False inside frames that may not use the camera, and on plain http. */
  static get supported(): boolean {
    const policy = (document as Document & { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy;
    return !!navigator.mediaDevices && typeof OffscreenCanvas !== 'undefined' && (policy?.allowsFeature('camera') ?? window.top === window);
  }

  get running(): boolean {
    return this.stream !== undefined;
  }

  /** Asks for the camera first: no point downloading if the answer is no. */
  async start(onProgress: (part: number) => void): Promise<HeadProblem | null> {
    const refused = await this.openCamera();
    if (refused) return refused;
    try {
      await this.load(onProgress);
    } catch (e) {
      console.warn('Head control could not load:', e);
      this.stop();
      return 'broken';
    }
    if (!this.stream) return 'broken'; // closed while loading
    this.steer.calibrate();
    this.times = [];
    this.loop();
    return null;
  }

  stop(): void {
    this.closeCamera();
    const { worker } = this;
    this.worker = undefined;
    this.busy = false;
    worker?.terminate();
  }

  /** While the tab is hidden the camera light goes off. */
  async setHidden(hidden: boolean): Promise<void> {
    if (!this.worker) return;
    if (hidden) this.closeCamera();
    else if (!this.stream) {
      const why = await this.openCamera();
      if (why) this.onProblem(why);
      else this.loop();
    }
  }

  private async openCamera(): Promise<HeadProblem | null> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    } catch (e) {
      const { name } = e as Error;
      return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'no-camera';
    }
    this.stream.getVideoTracks()[0].addEventListener('ended', () => {
      this.stop();
      this.onProblem('no-camera'); // unplugged, or the permission was taken back
    });
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
    return null;
  }

  private closeCamera(): void {
    for (const track of this.stream?.getTracks() ?? []) track.stop(); // stop() fires no 'ended' event
    this.stream = undefined;
    this.video.srcObject = null;
    this.steer.add(null, 0);
  }

  private load(onProgress: (part: number) => void): Promise<void> {
    if (this.worker) return Promise.resolve();
    const worker = new Worker(new URL('./headWorker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    return new Promise((done, fail) => {
      worker.onerror = (e) => fail(new Error(e.message));
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'progress') onProgress(data.part);
        else if (data.type === 'ready') done();
        else if (data.type === 'face') this.onFace(data);
        else if (data.type === 'failed') {
          fail(new Error(data.why));
          this.stop();
          this.onProblem('broken');
        }
      };
      this.tell({ type: 'load', model: new URL('head/face_landmarker.task', document.baseURI).href });
    });
  }

  private tell(message: ToWorker, move: Transferable[] = []): void {
    this.worker?.postMessage(message, move);
  }

  /** Sends the newest picture whenever the worker is free, so frames never queue up. */
  private readonly loop = async (): Promise<void> => {
    if (!this.stream) return;
    requestAnimationFrame(this.loop);
    const time = performance.now();
    if (this.busy || this.video.readyState < 2 || time - this.last < 30) return;
    this.busy = true;
    try {
      const image = await createImageBitmap(this.video, { resizeWidth: 320, resizeHeight: Math.round((320 * this.video.videoHeight) / this.video.videoWidth) });
      this.tell({ type: 'frame', image, time }, [image]);
    } catch {
      this.busy = false; // no picture yet
    }
  };

  private onFace({ eyes, brow, took }: Extract<FromWorker, { type: 'face' }>): void {
    this.busy = false;
    if (!this.stream) return;
    const now = performance.now();
    const dt = Math.min(this.last ? (now - this.last) / 1000 : 0, 0.25);
    this.last = now;
    const aspect = this.video.videoWidth / this.video.videoHeight;
    this.steer.add(eyes && { roll: rollOf(eyes[0], eyes[1], aspect), brow }, dt);
    this.draw(eyes);
    if (this.steer.lost && !this.wasLost) this.onLost();
    this.wasLost = this.steer.lost;

    this.times.push(took);
    if (this.times.length === 40 && [...this.times].sort((a, b) => a - b)[20] > TOO_SLOW) {
      this.stop();
      this.onProblem('slow');
    }
  }

  /** Mirrored, like looking in a mirror, with the tracked line between the eyes. */
  private draw(eyes: Extract<FromWorker, { type: 'face' }>['eyes']): void {
    for (const canvas of this.previews) {
      if (!canvas.offsetParent) continue;
      const g = canvas.getContext('2d')!;
      const { width: w, height: h } = canvas;
      g.save();
      g.translate(w, 0);
      g.scale(-1, 1);
      g.drawImage(this.video, 0, 0, w, h);
      if (eyes) {
        const [a, b] = eyes;
        const [dx, dy] = [(b.x - a.x) * 0.5, (b.y - a.y) * 0.5];
        for (const [color, line] of [['#1E1A2B', 0.05], [this.steer.shoot ? '#1F7A74' : '#EFA72B', 0.024]] as const) {
          g.strokeStyle = color;
          g.lineWidth = w * line;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo((a.x - dx) * w, (a.y - dy) * h);
          g.lineTo((b.x + dx) * w, (b.y + dy) * h);
          g.stroke();
        }
      }
      g.restore();
    }
  }
}
