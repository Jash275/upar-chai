import { clamp, lerp } from './geometry';
import { introduce, LESSONS, PATTERNS, REST, type Pattern } from './patterns';
import type { Rng } from './rng';
import { DIRECTOR, GEN, ZONES, zoneIndexAt, type Thing } from './tuning';

/** Decides what comes next: meet new things first, then waves of patterns with rests between them. */
export class Director {
  readonly met = new Set<Thing>();
  private heat = 0;
  private last = '';
  private lessonsLeft: boolean;

  constructor(private readonly rng: Rng, startMetres: number, lessons: boolean) {
    this.lessonsLeft = lessons;
    // A run that starts high up (tools and tests) has already met what came before.
    for (const zone of ZONES.slice(0, zoneIndexAt(startMetres))) zone.adds.forEach((t) => this.met.add(t));
  }

  next(metres: number): Pattern {
    if (this.lessonsLeft) {
      this.lessonsLeft = false;
      for (const t of ['cooker', 'makkhi'] as const) this.met.add(t);
      return LESSONS;
    }
    const zone = zoneIndexAt(metres);
    const pattern = this.pick(zone, metres);
    this.heat = pattern === REST ? 0 : this.heat + pattern.heat;
    this.last = pattern.name;
    return pattern;
  }

  private pick(zone: number, metres: number): Pattern {
    const hard = clamp(metres / GEN.hardAt, 0, 1);
    if (this.heat >= lerp(DIRECTOR.waveEasy, DIRECTOR.waveHard, hard)) return REST;
    // One introduction, then something familiar, then the next one.
    if (!this.last.startsWith('meet')) {
      const fresh = ZONES.slice(0, zone + 1).flatMap((z) => z.adds).find((t) => !this.met.has(t));
      if (fresh) {
        this.met.add(fresh);
        return introduce(fresh);
      }
    }
    const open = PATTERNS.filter((p) => p.name !== this.last && p.needs.every((t) => this.met.has(t)));
    const weight = (p: Pattern) => (p.needs.some((t) => ZONES[zone].adds.includes(t)) ? DIRECTOR.freshWeight : 1);
    let roll = this.rng() * open.reduce((sum, p) => sum + weight(p), 0);
    return open.find((p) => (roll -= weight(p)) < 0) ?? open[0];
  }
}
