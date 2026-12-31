import { CONFIG, EnemyType, UnitType } from './config';

// One gate in a row. add: +value units of unitType (negative removes units).
// mul: multiplies the current squad size by value.
export interface GateDef {
  op: 'add' | 'mul';
  value: number;
  unitType?: UnitType; // add only; defaults to rifleman
  shootable?: boolean; // bullets raise the value
}

export type LevelEvent = { t: number } & (
  | { kind: 'enemy'; type: EnemyType; x: number }
  | { kind: 'gates'; gates: GateDef[] } // gates share the lane left to right
  | { kind: 'boss'; hp: number } // ends the level when defeated
  | { kind: 'wall'; x: number; width: number; hp: number } // x = lane centre
);

// Small seeded PRNG so the level is identical every run.
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Placeholder timeline: random enemies plus hand-placed gate rows.
export function buildLevel(): LevelEvent[] {
  const rnd = mulberry32(1234);
  const half = CONFIG.lane.width / 2 - 0.8;
  const events: LevelEvent[] = [];
  const x = () => (rnd() * 2 - 1) * half;
  for (let t = 2; t < 55; t += 1.8) {
    const roll = rnd();
    if (roll < 0.5) {
      const n = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) events.push({ t: t + i * 0.15, kind: 'enemy', type: 'grunt', x: x() });
    } else if (roll < 0.8) {
      const n = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) events.push({ t: t + i * 0.25, kind: 'enemy', type: 'runner', x: x() });
    } else {
      events.push({ t, kind: 'enemy', type: 'tank', x: x() });
    }
  }

  // Gate rows (spawn at the far end; they take ~17s to reach the squad).
  events.push({ t: 1, kind: 'gates', gates: [{ op: 'add', value: 6 }, { op: 'add', value: 2, shootable: true }] });
  events.push({ t: 14, kind: 'gates', gates: [{ op: 'mul', value: 2 }, { op: 'add', value: 6, shootable: true }] });
  events.push({ t: 26, kind: 'gates', gates: [{ op: 'add', value: 3, unitType: 'breacher' }, { op: 'add', value: -4, shootable: true }, { op: 'add', value: 2, unitType: 'sniper', shootable: true }] });
  events.push({ t: 38, kind: 'gates', gates: [{ op: 'mul', value: 1.5, shootable: true }] });
  // Walls: partial ones can be sidestepped, full-lane ones must be shot down.
  events.push({ t: 8, kind: 'wall', x: 1.5, width: 3.5, hp: 40 });
  events.push({ t: 21, kind: 'wall', x: 0, width: CONFIG.lane.width, hp: 120 });
  events.push({ t: 33, kind: 'wall', x: -1.5, width: 5, hp: 150 });
  events.push({ t: 58, kind: 'boss', hp: CONFIG.boss.hp });
  return events.sort((a, b) => a.t - b.t);
}
