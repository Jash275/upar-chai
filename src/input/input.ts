import type { InputState } from '../sim/world';

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

/** Keyboard and touch, merged into one InputState. */
export class Input {
  private readonly keys = new Set<string>();
  /** pointerId -> -1 or 1, newest last. */
  private readonly touches = new Map<number, number>();
  private shootHeld = false;
  /** Remembers a tap shorter than one frame. */
  private shootTapped = false;

  /** Another way to steer, such as tilt. Keys and touch win over it. */
  extra: () => InputState | null = () => null;

  constructor(surface: HTMLElement, shootButton: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.shootTapped = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());

    const side = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect();
      return e.clientX < box.left + box.width / 2 ? -1 : 1;
    };
    surface.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') this.shootHeld = this.shootTapped = true;
      else this.touches.set(e.pointerId, side(e));
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, side(e));
    });
    shootButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.shootHeld = this.shootTapped = true;
      shootButton.setPointerCapture(e.pointerId);
    });
    const release = (e: PointerEvent) => {
      if (!this.touches.delete(e.pointerId)) this.shootHeld = false;
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }

  read(): InputState {
    const has = (set: Set<string>) => [...set].some((k) => this.keys.has(k));
    let move = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
    if (move === 0) move = [...this.touches.values()].at(-1) ?? 0;
    const extra = this.extra();
    if (move === 0 && extra) move = extra.move;
    const shoot = this.keys.has('Space') || this.shootHeld || this.shootTapped || (extra?.shoot ?? false);
    this.shootTapped = false;
    return { move, shoot };
  }

  /** The press that started a run should not also fire a shot. */
  ignoreShot(): void {
    this.keys.delete('Space');
    this.shootHeld = this.shootTapped = false;
  }

  clear(): void {
    this.keys.clear();
    this.touches.clear();
    this.shootHeld = this.shootTapped = false;
  }
}
