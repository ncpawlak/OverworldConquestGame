import * as THREE from 'three';
import { CONFIG, UnitType } from './config';
import { ProjectilePool } from './projectiles';
import { meta } from './meta';

export interface Unit {
  type: UnitType;
  mesh: THREE.Mesh;
  cooldown: number;
  slot: THREE.Vector2; // offset from squad origin (x sideways, y = rows behind)
}

const geometryCache = new Map<UnitType, THREE.BufferGeometry>();
function geometryFor(type: UnitType) {
  let g = geometryCache.get(type);
  if (!g) {
    const d = CONFIG.units[type];
    g = d.shape === 'box'
      ? new THREE.BoxGeometry(d.width, d.height, d.width)
      : new THREE.CylinderGeometry(d.width / 2, d.width / 2, d.height, 12);
    geometryCache.set(type, g);
  }
  return g;
}

export class Squad {
  readonly units: Unit[] = [];
  readonly origin = new THREE.Vector3(0, 0, 0); // x moves with input; z fixed
  halfWidth = 0; // blob half-width including unit radius (for lane limits)
  slotHalf = 0; // half-width between outermost unit centres (for enemy aiming)

  constructor(private scene: THREE.Scene, private pool: ProjectilePool) {}

  get count() { return this.units.length; }

  add(type: UnitType, n = 1) {
    for (let i = 0; i < n && this.units.length < CONFIG.squad.maxUnits; i++) {
      const def = CONFIG.units[type];
      const mesh = new THREE.Mesh(geometryFor(type), new THREE.MeshStandardMaterial({ color: def.color }));
      mesh.position.set(this.origin.x, def.height / 2, this.origin.z);
      this.scene.add(mesh);
      this.units.push({ type, mesh, cooldown: Math.random() / def.fireRate, slot: new THREE.Vector2() });
    }
    this.layout();
  }

  remove(n = 1) {
    for (let i = 0; i < n && this.units.length > 0; i++) {
      const u = this.units.pop()!;
      this.scene.remove(u.mesh);
      (u.mesh.material as THREE.Material).dispose();
    }
    this.layout();
  }

  // Remove every unit matching the predicate (e.g. crushed by a wall).
  removeWhere(pred: (u: Unit) => boolean) {
    for (let i = this.units.length - 1; i >= 0; i--) {
      if (!pred(this.units[i])) continue;
      const [u] = this.units.splice(i, 1);
      this.scene.remove(u.mesh);
      (u.mesh.material as THREE.Material).dispose();
    }
    this.layout();
  }

  // Grow the squad to round(count * factor), cloning existing unit types in turn.
  multiply(factor: number) {
    const snapshot = this.units.map((u) => u.type);
    if (snapshot.length === 0) return;
    const target = Math.min(CONFIG.squad.maxUnits, Math.round(snapshot.length * factor));
    for (let i = 0; this.units.length < target; i++) this.add(snapshot[i % snapshot.length], 1);
  }

  // Remove the n units closest to a contact point (front rows first).
  removeFront(n: number, contactX: number) {
    for (let k = 0; k < n && this.units.length > 0; k++) {
      let best = 0, bestScore = Infinity;
      this.units.forEach((u, i) => {
        const score = u.slot.y * 4 + Math.abs(u.mesh.position.x - contactX);
        if (score < bestScore) { bestScore = score; best = i; }
      });
      const [u] = this.units.splice(best, 1);
      this.scene.remove(u.mesh);
      (u.mesh.material as THREE.Material).dispose();
    }
    this.layout();
  }

  // Pack units into rows: row 0 is the front, later rows sit behind.
  // Short-range breachers lead, riflemen fill the middle, snipers sit at the back.
  private layout() {
    this.units.sort((a, b) => CONFIG.units[a.type].order - CONFIG.units[b.type].order);
    const n = this.units.length;
    const perRow = Math.max(1, Math.min(CONFIG.squad.maxPerRow, Math.ceil(Math.sqrt(n * 1.5))));
    const sp = CONFIG.squad.unitSpacing;
    let maxHalf = 0;
    this.units.forEach((u, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, n - row * perRow);
      const col = i - row * perRow;
      u.slot.set((col - (inRow - 1) / 2) * sp, row * sp);
      maxHalf = Math.max(maxHalf, Math.abs(u.slot.x));
    });
    this.slotHalf = maxHalf;
    this.halfWidth = maxHalf + 0.3;
  }

  update(dt: number) {
    const ease = Math.min(1, CONFIG.squad.slotEase * dt);
    for (const u of this.units) {
      const m = u.mesh.position;
      m.x += (this.origin.x + u.slot.x - m.x) * ease;
      m.z += (this.origin.z + u.slot.y - m.z) * ease;

      const def = CONFIG.units[u.type];
      u.cooldown -= dt;
      if (u.cooldown <= 0) {
        u.cooldown += 1 / (def.fireRate * meta.fireRateMult());
        // Aim at a shared point ahead of the squad centre so shots converge.
        const sx = m.x, sz = m.z - 0.4;
        const dx = this.origin.x - sx;
        const dz = this.origin.z - CONFIG.squad.convergeDistance - sz;
        const baseAngle = Math.atan2(dx, -dz); // 0 = straight ahead (-z)
        // Pellets fan evenly across +-spread, with a little jitter for a shotgun feel.
        for (let k = 0; k < def.pellets; k++) {
          const t = def.pellets > 1 ? (k / (def.pellets - 1)) * 2 - 1 : 0;
          const a = baseAngle + t * def.spread + (def.pellets > 1 ? (Math.random() - 0.5) * 0.05 : 0);
          this.pool.spawn(
            sx, 0.7, sz,
            Math.sin(a) * def.bulletSpeed, -Math.cos(a) * def.bulletSpeed,
            def.damage * meta.damageMult(u.type), def.pierce, def.bulletRange,
            def.bulletColor, def.bulletSize, def.bulletLength,
          );
        }
      }
    }
  }
}
