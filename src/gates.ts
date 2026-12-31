import * as THREE from 'three';
import { CONFIG } from './config';
import { GateDef } from './level';
import { ProjectilePool } from './projectiles';
import { Squad } from './squad';

interface Gate {
  def: GateDef;
  value: number;
  hitAccum: number;
  x: number; // lane centre of this gate
  width: number;
  body: THREE.Mesh;
  label: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

interface GateRow {
  z: number;
  gates: Gate[];
}

const COLORS = {
  positive: 0x3b82f6,
  negative: 0xef4444,
  multiply: 0x22c55e,
  unit: 0xf59e0b,
};

function fmt(v: number) {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function mainText(g: Gate) {
  if (g.def.op === 'mul') return `x${fmt(g.value)}`;
  return `${g.value >= 0 ? '+' : ''}${fmt(g.value)}`;
}

function subText(g: Gate) {
  const parts: string[] = [];
  if (g.def.op === 'add' && g.def.unitType && g.def.unitType !== 'rifleman') {
    parts.push((CONFIG.units as Record<string, { label: string }>)[g.def.unitType].label);
  } else if (g.def.op === 'add' && g.value >= 0) {
    parts.push('UNITS');
  }
  if (g.def.shootable) parts.push('SHOOT');
  return parts.join(' · ');
}

function colorFor(g: Gate) {
  if (g.def.op === 'mul') return COLORS.multiply;
  if (g.value < 0) return COLORS.negative;
  if (g.def.unitType && g.def.unitType !== 'rifleman') return COLORS.unit;
  return COLORS.positive;
}

export class GateManager {
  readonly rows: GateRow[] = [];

  constructor(private scene: THREE.Scene) {}

  spawnRow(defs: GateDef[]) {
    const laneW = CONFIG.lane.width;
    const n = defs.length;
    const slotW = laneW / n;
    const z = CONFIG.level.spawnZ;
    const row: GateRow = { z, gates: [] };
    defs.forEach((def, i) => {
      const width = slotW - 0.15;
      const x = -laneW / 2 + (i + 0.5) * slotW;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(width, CONFIG.gates.height, CONFIG.gates.depth),
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, emissiveIntensity: 0.6 }),
      );
      body.position.set(x, CONFIG.gates.height / 2, z);

      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 128;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const lw = Math.min(width * 0.85, 3.4);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(lw, lw / 2),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
      );
      label.position.set(x, CONFIG.gates.height / 2, z + CONFIG.gates.depth / 2 + 0.02);

      this.scene.add(body, label);
      const gate: Gate = { def, value: def.value, hitAccum: 0, x, width, body, label, canvas, texture };
      this.redraw(gate);
      row.gates.push(gate);
    });
    this.rows.push(row);
  }

  private redraw(g: Gate) {
    const ctx = g.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);
    const sub = subText(g);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const y = sub ? 52 : 64;
    ctx.strokeText(mainText(g), 128, y);
    ctx.fillText(mainText(g), 128, y);
    if (sub) {
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(sub, 128, 108);
      ctx.fillText(sub, 128, 108);
    }
    g.texture.needsUpdate = true;
    const mat = g.body.material as THREE.MeshStandardMaterial;
    mat.color.setHex(colorFor(g));
    mat.emissive.setHex(colorFor(g));
  }

  private disposeRow(row: GateRow) {
    for (const g of row.gates) {
      this.scene.remove(g.body, g.label);
      g.body.geometry.dispose();
      (g.body.material as THREE.Material).dispose();
      g.label.geometry.dispose();
      (g.label.material as THREE.Material).dispose();
      g.texture.dispose();
    }
  }

  clear() {
    for (const r of this.rows) this.disposeRow(r);
    this.rows.length = 0;
  }

  private applyToSquad(g: Gate, squad: Squad) {
    if (g.def.op === 'mul') {
      squad.multiply(g.value);
    } else if (g.value >= 0) {
      squad.add(g.def.unitType ?? 'rifleman', Math.round(g.value));
    } else {
      squad.remove(Math.round(-g.value));
    }
  }

  update(dt: number, pool: ProjectilePool, squad: Squad) {
    const half = CONFIG.gates.depth / 2;

    // Bullets raise the value of shootable gates and are absorbed by them.
    for (const row of this.rows) {
      for (const g of row.gates) {
        if (!g.def.shootable) continue;
        const rule = CONFIG.gates.shoot[g.def.op];
        for (const p of pool.all) {
          if (!p.active) continue;
          const px = p.mesh.position.x, pz = p.mesh.position.z;
          if (Math.abs(px - g.x) > g.width / 2 || Math.abs(pz - row.z) > half + CONFIG.projectiles.radius) continue;
          pool.kill(p);
          g.hitAccum += 1;
          if (g.hitAccum >= rule.hitsPerStep) {
            g.hitAccum -= rule.hitsPerStep;
            g.value = Math.min(CONFIG.gates.maxValue, g.value + rule.step);
            this.redraw(g);
          }
        }
      }
    }

    for (let i = this.rows.length - 1; i >= 0; i--) {
      const row = this.rows[i];
      row.z += CONFIG.gates.speed * dt;
      for (const g of row.gates) {
        g.body.position.z = row.z;
        g.label.position.z = row.z + half + 0.02;
      }

      // The squad passes through when the gate's near face reaches the front
      // line. Only one gate per row applies: the one most of the squad's units
      // are passing through (ties go to the gate nearest the squad's centre).
      if (row.z + half >= squad.origin.z - CONFIG.squad.unitRadius) {
        const counts = row.gates.map(() => 0);
        for (const u of squad.units) {
          let nearest = 0;
          for (let k = 1; k < row.gates.length; k++) {
            if (Math.abs(row.gates[k].x - u.mesh.position.x) < Math.abs(row.gates[nearest].x - u.mesh.position.x)) nearest = k;
          }
          counts[nearest]++;
        }
        let best = row.gates[0], bestCount = -1;
        row.gates.forEach((g, k) => {
          const closer = Math.abs(g.x - squad.origin.x) < Math.abs(best.x - squad.origin.x);
          if (counts[k] > bestCount || (counts[k] === bestCount && closer)) { best = g; bestCount = counts[k]; }
        });
        this.applyToSquad(best, squad);
        this.disposeRow(row);
        this.rows.splice(i, 1);
        continue;
      }
      if (row.z > CONFIG.level.despawnZ) {
        this.disposeRow(row);
        this.rows.splice(i, 1);
      }
    }
  }
}
