import { isShootable, type Enemy } from '../sim/enemies';
import { clamp, wrapDelta } from '../sim/geometry';
import type { Platform } from '../sim/platforms';
import { makeRng } from '../sim/rng';
import { FIELD_W, BAT, WISP, PLAYER, STEP, RAINCLOUD, PIPE } from '../sim/tuning';
import type { InputState, World } from '../sim/world';

/** How a kind of player behaves. Numbers describe the bot, not the game. */
interface Skill {
  /** Seconds between decisions. */
  delay: number;
  /** How far off the aim may be, px. */
  slip: number;
  /** Chance of noticing a given enemy at all. */
  care: number;
  /** Chance per decision to just drift the wrong way for a moment. */
  lapse: number;
}

export const SKILLS = {
  careless: { delay: 0.3, slip: 62, care: 0.3, lapse: 0.045 },
  average: { delay: 0.16, slip: 34, care: 0.75, lapse: 0.012 },
  strong: { delay: 0.04, slip: 6, care: 1, lapse: 0 },
} satisfies Record<string, Skill>;
export type SkillName = keyof typeof SKILLS;

/** Seconds until the player comes down through height y, or -1 if it never gets there. */
function timeTo(vy: number, rise: number): number {
  const d = vy * vy - 2 * PLAYER.gravity * rise;
  return d < 0 ? -1 : (vy + Math.sqrt(d)) / PLAYER.gravity;
}

/** How close a point comes to hurting, 0 (clear) to 1 (certain). t is seconds from now. */
function danger(e: Enemy, x: number, y: number, t: number): number {
  const ex = e.kind === 'bat' && e.state !== 'wait' ? e.x + e.dir * BAT.speed * Math.max(0, t - (e.state === 'warn' ? e.left : 0)) : e.x;
  const dx = Math.abs(wrapDelta(x, ex));
  if (e.kind === 'raincloud') {
    const soon = e.state === 'act' || (e.state === 'warn' && t > e.left - 0.15) || (e.state === 'wait' && e.left < 0.2);
    return soon && dx < RAINCLOUD.width / 2 + PLAYER.hitW / 2 + 6 && y < e.y && y > e.y - RAINCLOUD.length ? 1 : 0;
  }
  if (e.kind === 'pipe') {
    if (dx > PIPE.width / 2 + 26 || y > e.y + 14 || y + PLAYER.hitH < e.y - 14) return 0;
    const cycle = PIPE.off + PIPE.warn + PIPE.on;
    const later = ((e.phase + t / cycle) % 1) * cycle;
    return later > PIPE.off + PIPE.warn - 0.1 ? 1 : 0.05;
  }
  if (e.kind === 'wisp' && dx < 30 && y < e.y && y + PLAYER.hitH > e.y - WISP.tail) return 1;
  return dx < 48 && y < e.y + 14 && y + PLAYER.hitH > e.y - 24 ? 0.9 : 0;
}

/** A headless player. Same skill, seed and world give the same inputs. */
export function makeBot(name: SkillName, seed: number): (w: World) => InputState {
  const skill: Skill = SKILLS[name];
  const rng = makeRng(seed, `bot ${name}`);
  /** How far off centre it dares to land, as a share of the platform width. */
  const side = 0.6 - skill.slip / 200;
  const noticed = new Map<number, boolean>();
  let wait = 0;
  let aim = 0;
  let lapse = 0;
  let input: InputState = { move: 0, shoot: false };

  const sees = (e: Enemy) => {
    let seen = noticed.get(e.id);
    if (seen === undefined) noticed.set(e.id, (seen = rng() < skill.care));
    return seen;
  };

  return (w) => {
    const p = w.player;
    wait -= STEP;
    if (wait <= 0) {
      wait = skill.delay * (0.7 + 0.6 * rng());
      lapse = rng() < skill.lapse ? 0.35 : Math.max(0, lapse - skill.delay);
      const foes = w.enemies.filter((e) => Math.abs(e.y - p.y) < 700 && sees(e));
      let best = -Infinity;
      aim = p.x;
      const consider = (q: Platform | null, edge = 0) => {
        const rise = q ? q.y - p.y : -60;
        const t = timeTo(p.vy, rise);
        if (t < 0) return;
        const shift = q && q.reach > 0 ? clamp(((q.x - q.prevX) / STEP) * t * 0.7, -q.reach, q.reach) : 0;
        const dx = q ? wrapDelta(p.x, q.x + shift) + edge * q.w : 0;
        const spare = q ? q.w / 2 : 0;
        if (Math.abs(dx) - spare > PLAYER.maxVx * t * 0.82) return;
        let score = q ? rise - Math.abs(edge) * 20 : -900;
        if (q?.bellows) score += 160;
        if (q && (q.kind === 'cracked' || q.kind === 'smoke')) score -= 25;
        for (const e of foes) {
          let worst = 0;
          // Walk the arc to the platform, and a little way up the next bounce.
          for (let i = 1; i <= 7; i++) {
            const s = (t * i) / 6;
            const x = p.x + clamp(dx, -PLAYER.maxVx * s, PLAYER.maxVx * s);
            const over = s - t;
            const y = over <= 0 ? p.y + p.vy * s - (PLAYER.gravity * s * s) / 2 : p.y + rise + PLAYER.bounce * over;
            worst = Math.max(worst, danger(e, x, y, s));
          }
          score -= worst * 420;
        }
        if (score > best) {
          best = score;
          aim = p.x + dx + (rng() * 2 - 1) * skill.slip;
        }
      };
      consider(null);
      for (const q of w.platforms) {
        if (q.broken || q.y < w.camY + 5) continue;
        // Landing on either end is how a player steps around something.
        for (const edge of [0, -side, side]) consider(q, edge);
      }
      input.shoot = foes.some((e) => isShootable(e.kind) && e.y > p.y + 40 && e.y < w.camY + 960 && Math.abs(wrapDelta(p.x, e.x)) < (p.triple > 0 ? 80 : 24));
    }
    const dx = wrapDelta(p.x, ((aim % FIELD_W) + FIELD_W) % FIELD_W);
    const brake = (p.vx * Math.abs(p.vx)) / (2 * PLAYER.drag);
    const steer = Math.abs(dx - brake) < 9 ? 0 : Math.sign(dx - brake);
    input = { move: lapse > 0 ? -steer : steer, shoot: input.shoot };
    return input;
  };
}
