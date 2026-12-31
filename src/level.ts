import { CONFIG, EnemyType, UnitType } from './config';

// One gate in a row. add: +value units of unitType (negative removes units).
// mul: multiplies the current squad size by value.
export interface GateDef {
  op: 'add' | 'mul';
  value: number;
  unitType?: UnitType; // add only; defaults to rifleman
  shootable?: boolean; // bullets raise the value
}

// z is an optional spawn depth (default: the far end of the lane). Used to bring
// the first things closer so a run does not open with dead time.
export type LevelEvent = { t: number; z?: number } & (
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

const HALF_LANE = CONFIG.lane.width / 2;

// A block of enemies: rows across the lane, each row a beat behind the last.
function horde(
  events: LevelEvent[], t: number, type: EnemyType, count: number, cx: number, width: number, z?: number,
) {
  const spacing = CONFIG.enemies[type].radius * 2 + 0.08;
  const cols = Math.max(1, Math.floor(width / spacing));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const col = i % cols;
    const x = cx + (col - (inRow - 1) / 2) * spacing;
    const lim = HALF_LANE - CONFIG.enemies[type].radius;
    events.push({
      t: t + row * (spacing / CONFIG.enemies[type].speed), // rows are one body apart
      z, kind: 'enemy', type, x: Math.max(-lim, Math.min(lim, x)),
    });
  }
}

// The level: relentless hordes with gates, walls and a boss between them.
// Hordes are the point: the squad should be mowing down masses of enemies.
export function buildLevel(): LevelEvent[] {
  const rnd = mulberry32(1234);
  const events: LevelEvent[] = [];
  const cx = () => (rnd() * 2 - 1) * 2.5;

  // Opening: things are already close so the run starts with action.
  events.push({ t: 0, z: -20, kind: 'gates', gates: [{ op: 'add', value: 6 }, { op: 'add', value: 3, shootable: true }] });
  horde(events, 0, 'grunt', 6, 0, 3, -34);
  horde(events, 3, 'grunt', 10, -1.5, 4);
  horde(events, 6, 'grunt', 14, 1.5, 6);

  // Escalating waves.
  const kinds: Array<'block' | 'swarm' | 'line' | 'escort'> = ['block', 'swarm', 'line', 'escort', 'block', 'swarm'];
  let n = 0;
  for (let t = 9; t < 58; t += 2.0) {
    const intensity = (t - 9) / 49; // 0 -> 1 across the level
    const base = Math.round(18 + intensity * 50);
    switch (kinds[n % kinds.length]) {
      case 'block': horde(events, t, 'grunt', base, cx(), 5); break;
      case 'swarm': horde(events, t, 'runner', Math.round(base * 0.8), cx(), 7); break;
      case 'line': horde(events, t, 'grunt', Math.round(base * 1.2), 0, CONFIG.lane.width - 0.4); break;
      case 'escort':
        horde(events, t, 'tank', 1 + Math.floor(intensity * 3), cx(), 3);
        horde(events, t + 0.4, 'grunt', Math.round(base * 0.7), cx(), 6);
        break;
    }
    n++;
  }

  // Gate rows: grow the squad, offer unit choices.
  events.push({ t: 6, kind: 'gates', gates: [{ op: 'mul', value: 2 }, { op: 'add', value: 8, shootable: true }] });
  events.push({ t: 17, kind: 'gates', gates: [{ op: 'add', value: 3, unitType: 'breacher' }, { op: 'add', value: -4, shootable: true }, { op: 'add', value: 2, unitType: 'sniper', shootable: true }] });
  events.push({ t: 29, kind: 'gates', gates: [{ op: 'mul', value: 1.5, shootable: true }, { op: 'add', value: 5 }] });
  events.push({ t: 41, kind: 'gates', gates: [{ op: 'add', value: 3, unitType: 'sniper' }, { op: 'add', value: 3, unitType: 'breacher' }] });

  // Walls: partial ones can be sidestepped, full-lane ones must be shot down.
  events.push({ t: 12, kind: 'wall', x: 1.5, width: 3.5, hp: 60 });
  events.push({ t: 25, kind: 'wall', x: 0, width: CONFIG.lane.width, hp: 140 });
  events.push({ t: 37, kind: 'wall', x: -1.5, width: 5, hp: 220 });

  events.push({ t: 62, kind: 'boss', hp: CONFIG.boss.hp });
  return events.sort((a, b) => a.t - b.t);
}
