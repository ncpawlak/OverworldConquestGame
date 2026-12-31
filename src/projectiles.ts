import * as THREE from 'three';
import { CONFIG } from './config';

export interface Projectile {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vz: number;
  damage: number;
  pierce: number; // how many enemies it can still pass through
  travelled: number;
  range: number;
  hit: number[]; // enemy ids already hit, so a piercing shot never double-hits
}

// Fixed-size pool: no allocations while the game runs.
export class ProjectilePool {
  readonly all: Projectile[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(CONFIG.projectiles.radius, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff3a0 });
    for (let i = 0; i < CONFIG.projectiles.poolSize; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.all.push({ mesh, active: false, vx: 0, vz: 0, damage: 0, pierce: 1, travelled: 0, range: 0, hit: [] });
    }
  }

  private materials = new Map<number, THREE.MeshBasicMaterial>();
  private materialFor(color: number) {
    let m = this.materials.get(color);
    if (!m) { m = new THREE.MeshBasicMaterial({ color }); this.materials.set(color, m); }
    return m;
  }

  spawn(
    x: number, y: number, z: number, vx: number, vz: number,
    damage: number, pierce: number, range: number,
    color = 0xfff3a0, size = 1, length = 1,
  ) {
    // Find a free slot; if full, recycle the oldest via the rotating cursor.
    let p: Projectile | undefined;
    for (let i = 0; i < this.all.length; i++) {
      const c = this.all[(this.cursor + i) % this.all.length];
      if (!c.active) { p = c; this.cursor = (this.cursor + i + 1) % this.all.length; break; }
    }
    if (!p) { p = this.all[this.cursor]; this.cursor = (this.cursor + 1) % this.all.length; }
    p.active = true;
    p.vx = vx; p.vz = vz;
    p.damage = damage; p.pierce = pierce;
    p.travelled = 0; p.range = range;
    p.hit.length = 0;
    p.mesh.position.set(x, y, z);
    // Look: colour, size, and stretch along the direction of travel (tracer).
    p.mesh.material = this.materialFor(color);
    p.mesh.scale.set(size, size, size * length);
    p.mesh.rotation.y = Math.atan2(vx, vz);
    p.mesh.visible = true;
  }

  kill(p: Projectile) {
    p.active = false;
    p.mesh.visible = false;
  }

  update(dt: number) {
    for (const p of this.all) {
      if (!p.active) continue;
      const dx = p.vx * dt, dz = p.vz * dt;
      p.mesh.position.x += dx;
      p.mesh.position.z += dz;
      p.travelled += Math.hypot(dx, dz);
      if (p.travelled >= p.range) this.kill(p);
    }
  }

  get activeCount() {
    let n = 0;
    for (const p of this.all) if (p.active) n++;
    return n;
  }
}
