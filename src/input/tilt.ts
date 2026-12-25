import { clamp } from '../sim/geometry';

const DEAD = 3;
const FULL = 20;
type Asking = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Degrees of lean to a steering value, with a still zone in the middle. */
export function leanToMove(degrees: number, dead = DEAD, full = FULL): number {
  const past = Math.max(0, Math.abs(degrees) - dead);
  return Math.sign(degrees) * clamp(past / (full - dead), 0, 1);
}

/** Steering by tilting the phone. */
export class Tilt {
  move = 0;
  private lean = 0;
  private zero = 0;
  private on = false;

  static get supported(): boolean {
    return typeof DeviceOrientationEvent !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  }

  /** iPhones ask first, and only when called from a tap. False when refused. */
  async start(): Promise<boolean> {
    try {
      const ask = (DeviceOrientationEvent as Asking).requestPermission;
      if (ask && (await ask.call(DeviceOrientationEvent)) !== 'granted') return false;
    } catch {
      return false;
    }
    if (!this.on) window.addEventListener('deviceorientation', this.read);
    this.on = true;
    return true;
  }

  stop(): void {
    window.removeEventListener('deviceorientation', this.read);
    this.on = false;
    this.move = 0;
  }

  /** However the phone is held now becomes straight. */
  calibrate(): void {
    this.zero = this.lean;
  }

  private readonly read = (e: DeviceOrientationEvent): void => {
    const angle = screen.orientation?.angle ?? 0;
    // Held sideways, the lean shows up on the other axis.
    this.lean = angle === 90 ? (e.beta ?? 0) : angle === 270 ? -(e.beta ?? 0) : (e.gamma ?? 0);
    this.move = leanToMove(this.lean - this.zero);
  };
}
