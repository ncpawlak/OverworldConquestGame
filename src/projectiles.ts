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
  prevX: number; // position last frame, for swept hit tests (fast shots would tunnel otherwise)
  prevZ: number;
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
      this.all.push({ mesh, active: false, vx: 0, vz: 0, damage: 0, pierce: 1, travelled: 0, range: 0, prevX: 0, prevZ: 0, hit: [] });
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
    p.prevX = x; p.prevZ = z;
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
      p.prevX = p.mesh.position.x; p.prevZ = p.mesh.position.z;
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

// Swept hit tests: compare this frame's whole movement segment, not just the end point.
export function sweepHitsRect(p: Projectile, cx: number, cz: number, halfW: number, halfD: number): boolean {
  const r = CONFIG.projectiles.radius;
  const x = p.mesh.position.x, z = p.mesh.position.z;
  return (
    Math.max(x, p.prevX) >= cx - halfW - r && Math.min(x, p.prevX) <= cx + halfW + r &&
    Math.max(z, p.prevZ) >= cz - halfD - r && Math.min(z, p.prevZ) <= cz + halfD + r
  );
}

export function sweepHitsCircle(p: Projectile, cx: number, cz: number, radius: number): boolean {
  const r = radius + CONFIG.projectiles.radius;
  const ax = p.prevX, az = p.prevZ;
  const bx = p.mesh.position.x, bz = p.mesh.position.z;
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * abx + (cz - az) * abz) / len2)) : 0;
  const dx = ax + abx * t - cx, dz = az + abz * t - cz;
  return dx * dx + dz * dz <= r * r;
}
