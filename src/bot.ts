import { CONFIG } from './config';
import { BossManager } from './boss';
import { EnemyManager } from './enemies';
import { GateManager } from './gates';
import { Squad } from './squad';

// A simple autoplayer used by the balance simulator (not part of the game).
// It picks the best gate, otherwise leans toward the thickest enemy cluster,
// and steps out of boss slam strips. It is deliberately modest: it should play
// roughly like an average player, so balance numbers mean something.

const UNIT_VALUE: Record<string, number> = { rifleman: 1, breacher: 1.4, sniper: 1.2 };

export function botTargetX(squad: Squad, enemies: EnemyManager, gates: GateManager, boss: BossManager, maxX: number): number {
  const clamp = (x: number) => Math.max(-maxX, Math.min(maxX, x));

  // 1) Dodge a telegraphed boss slam.
  if (boss.active && boss.bands.length > 0) {
    const half = squad.halfWidth;
    let best = squad.origin.x, bestScore = -Infinity;
    for (let x = -maxX; x <= maxX + 1e-6; x += 0.25) {
      let clearance = Infinity;
      for (const b of boss.bands) {
        // Gap between the squad's span and the strip (negative = overlapping).
        clearance = Math.min(clearance, Math.abs(x - b.x) - (half + b.width / 2));
      }
      const score = Math.min(clearance, 0.4) * 10 - Math.abs(x - squad.origin.x) * 0.1;
      if (score > bestScore) { bestScore = score; best = x; }
    }
    return clamp(best);
  }

  // 2) Take the best gate of the nearest incoming row.
  let row = null as null | (typeof gates.rows)[number];
  for (const r of gates.rows) {
    if (r.z < -22 || r.z > 0) continue;
    if (!row || r.z > row.z) row = r;
  }
  if (row) {
    let best = row.gates[0], bestScore = -Infinity;
    for (const g of row.gates) {
      let score: number;
      if (g.def.op === 'mul') {
        score = Math.min(CONFIG.squad.maxUnits - squad.count, squad.count * (g.value - 1));
      } else if (g.value >= 0) {
        score = Math.min(CONFIG.squad.maxUnits - squad.count, g.value) * (UNIT_VALUE[g.def.unitType ?? 'rifleman'] ?? 1);
      } else {
        score = g.value;
      }
      if (score > bestScore) { bestScore = score; best = g; }
    }
    return clamp(best.x);
  }

  // 3) Lean toward the thickest cluster of nearby enemies.
  const bins = new Map<number, number>();
  for (const e of enemies.list) {
    const z = e.mesh.position.z;
    if (z < -34 || z > -1) continue;
    const bin = Math.round(e.mesh.position.x);
    bins.set(bin, (bins.get(bin) ?? 0) + 1 / (1 + (-z) / 5));
  }
  if (boss.active) return clamp(0);
  let bestBin = 0, bestW = 0;
  for (const [bin, w] of bins) if (w > bestW) { bestW = w; bestBin = bin; }
  return bestW > 0 ? clamp(bestBin) : clamp(0);
}
