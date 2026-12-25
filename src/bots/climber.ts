import { wrapDelta } from '../sim/geometry';
import { reachAt } from '../sim/reach';
import { PLAYER } from '../sim/tuning';
import type { InputState, World } from '../sim/world';

/** Aims for the highest platform it can still land on. Used by tests and screenshots. */
export function climber(world: World): InputState {
  const { player: p, platforms, enemies } = world;
  let target = null;
  for (const q of platforms) {
    if (q.broken || q.y < world.camY + 20) continue;
    const gap = q.y - p.y;
    const canRise = p.vy > 0 ? (p.vy * p.vy) / (2 * PLAYER.gravity) : 0;
    if (gap > canRise - 6) continue;
    if (Math.abs(wrapDelta(p.x, q.x)) > 0.75 * reachAt(Math.max(0, gap)) + q.w / 2) continue;
    if (!target || q.y > target.y) target = q;
  }
  const dx = target ? wrapDelta(p.x, target.x) : 0;
  const brake = (p.vx * Math.abs(p.vx)) / (2 * PLAYER.drag);
  const move = Math.abs(dx - brake) < 10 ? 0 : Math.sign(dx - brake);
  const shoot = enemies.some((e) => e.y > p.y && e.y < p.y + 500 && Math.abs(wrapDelta(p.x, e.x)) < 22);
  return { move, shoot };
}
