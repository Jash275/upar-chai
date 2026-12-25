import type Phaser from 'phaser';
import scales from '../../art/atlases.json';

export type Atlas = keyof typeof scales;
export const ATLASES = Object.keys(scales) as Atlas[];

/** An atlas frame at its drawn size, whatever resolution the atlas was built at. */
export function image(scene: Phaser.Scene, atlas: Atlas, frame: string, depth: number): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, atlas, frame).setScale(1 / scales[atlas]).setDepth(depth);
}

interface Drawable {
  setVisible(visible: boolean): unknown;
}

/** Keeps one pooled object on screen for each item, matched by id. */
export class Pool<T extends Drawable> {
  private readonly shown = new Map<number, T>();
  private readonly free: T[] = [];
  private readonly seen = new Set<number>();

  constructor(private readonly make: () => T) {}

  /** Call once per item, every frame. */
  get(id: number): T {
    this.seen.add(id);
    let o = this.shown.get(id);
    if (!o) {
      o = this.free.pop() ?? this.make();
      o.setVisible(true);
      this.shown.set(id, o);
    }
    return o;
  }

  /** Call after the last get(): hides whatever was not asked for. */
  sweep(): void {
    for (const [id, o] of this.shown) {
      if (this.seen.has(id)) continue;
      o.setVisible(false);
      this.free.push(o);
      this.shown.delete(id);
    }
    this.seen.clear();
  }
}

/** Pooled sprites from the game atlas. put() resets everything a former user may have changed. */
export class Parts {
  private readonly pool: Pool<Phaser.GameObjects.Image>;

  constructor(make: () => Phaser.GameObjects.Image) {
    this.pool = new Pool(make);
  }

  /** part tells the pieces of one object apart, 0 to 99. */
  put(id: number, frame: string, depth: number, x: number, y: number, part = 0): Phaser.GameObjects.Image {
    return this.pool.get(id * 100 + part).setFrame(frame).setDepth(depth).setPosition(x, y)
      .setScale(1 / scales.game).setOrigin(0.5).setRotation(0).setFlip(false, false).setAlpha(1);
  }

  sweep(): void {
    this.pool.sweep();
  }
}
