export type Rng = () => number;

/** Seeded generator (mulberry32). The name gives each system its own stream. */
export function makeRng(seed: number, stream: string): Rng {
  let a = seed >>> 0;
  for (let i = 0; i < stream.length; i++) a = Math.imul(a ^ stream.charCodeAt(i), 0x01000193) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r();
