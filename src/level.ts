import { CONFIG, EnemyType } from './config';

export interface SpawnEvent {
  t: number; // seconds since level start
  type: EnemyType;
  x: number; // lane x position
}

// Small seeded PRNG so the level is identical every run.
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Placeholder timeline (replaced by hand-designed rows once gates exist).
export function buildLevel(): SpawnEvent[] {
  const rnd = mulberry32(1234);
  const half = CONFIG.lane.width / 2 - 0.8;
  const events: SpawnEvent[] = [];
  const x = () => (rnd() * 2 - 1) * half;
  for (let t = 2; t < 55; t += 1.8) {
    const roll = rnd();
    if (roll < 0.5) {
      const n = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) events.push({ t: t + i * 0.15, type: 'grunt', x: x() });
    } else if (roll < 0.8) {
      const n = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) events.push({ t: t + i * 0.25, type: 'runner', x: x() });
    } else {
      events.push({ t, type: 'tank', x: x() });
    }
  }
  return events.sort((a, b) => a.t - b.t);
}
