import * as THREE from 'three';
import { CONFIG, EnemyType } from './config';
import { ProjectilePool, sweepHitsCircle } from './projectiles';
import { Squad } from './squad';

export interface Enemy {
  id: number;
  type: EnemyType;
  mesh: THREE.Mesh;
  hp: number;
  flash: number;
}

const geoCache = new Map<EnemyType, THREE.BufferGeometry>();
function geometryFor(type: EnemyType) {
  let g = geoCache.get(type);
  if (!g) {
    const d = CONFIG.enemies[type];
    g = new THREE.BoxGeometry(d.radius * 2, d.height, d.radius * 2);
    geoCache.set(type, g);
  }
  return g;
}

// Materials are shared per type (hundreds of enemies on screen), with a second
// brighter one swapped in for the hit flash.
const matCache = new Map<EnemyType, { normal: THREE.Material; flash: THREE.Material }>();
function materialsFor(type: EnemyType) {
  let m = matCache.get(type);
  if (!m) {
    const color = CONFIG.enemies[type].color;
    m = {
      normal: new THREE.MeshStandardMaterial({ color }),
      flash: new THREE.MeshStandardMaterial({ color, emissive: 0x888888 }),
    };
    matCache.set(type, m);
  }
  return m;
}

export class EnemyManager {
  readonly list: Enemy[] = [];
  private nextId = 1;

  constructor(private scene: THREE.Scene) {}

  spawn(type: EnemyType, x: number, z: number = CONFIG.level.spawnZ) {
    const d = CONFIG.enemies[type];
    const mesh = new THREE.Mesh(geometryFor(type), materialsFor(type).normal);
    mesh.position.set(x, d.height / 2, z);
    this.scene.add(mesh);
    this.list.push({ id: this.nextId++, type, mesh, hp: d.hp, flash: 0 });
  }

  private despawn(i: number) {
    const e = this.list[i];
    this.scene.remove(e.mesh);
    this.list.splice(i, 1);
  }

  clear() {
    while (this.list.length) this.despawn(this.list.length - 1);
  }

  // Advances enemies, resolves bullet hits and squad contact.
  // Returns XP earned this frame.
  update(dt: number, pool: ProjectilePool, squad: Squad): number {
    let xp = 0;

    // Bullets vs enemies.
    for (const p of pool.all) {
      if (!p.active) continue;
      for (const e of this.list) {
        if (e.hp <= 0 || Math.abs(e.mesh.position.z - p.mesh.position.z) > 2.5 || p.hit.includes(e.id)) continue;
        if (!sweepHitsCircle(p, e.mesh.position.x, e.mesh.position.z, CONFIG.enemies[e.type].radius)) continue;
        e.hp -= p.damage;
        e.flash = 0.08;
        p.hit.push(e.id);
        p.pierce -= 1;
        if (p.pierce <= 0) { pool.kill(p); break; }
      }
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      const d = CONFIG.enemies[e.type];

      if (e.hp <= 0) {
        xp += d.xp;
        this.despawn(i);
        continue;
      }

      e.mesh.position.z += d.speed * dt;

      // Steer toward the nearest point on the squad's front line, ramping up
      // as the enemy closes in. An enemy already inside the squad's width goes
      // straight; one outside it bends in so it meets the front, not the flank.
      const frontZ = squad.origin.z;
      const ahead = frontZ - e.mesh.position.z;
      if (ahead > 0 && squad.count > 0) {
        const closeness = 1 - Math.min(1, ahead / CONFIG.steer.range);
        const aimX = THREE.MathUtils.clamp(
          e.mesh.position.x,
          squad.origin.x - squad.slotHalf,
          squad.origin.x + squad.slotHalf,
        );
        const dx = aimX - e.mesh.position.x;
        const maxStep = CONFIG.steer.factor * d.speed * closeness * closeness * dt;
        e.mesh.position.x += Math.sign(dx) * Math.min(Math.abs(dx), maxStep);
      }

      // Hit flash.
      if (e.flash > 0) {
        e.flash -= dt;
        e.mesh.material = e.flash > 0 ? materialsFor(e.type).flash : materialsFor(e.type).normal;
      }

      // Contact with a squad unit: it dies, the enemy is spent.
      // Only counts while the enemy is still in front of the front row, where
      // the squad can shoot it. One that slips alongside is harmless and is
      // removed once clear of the squad (no side or rear attacks).
      if (e.mesh.position.z > frontZ - 0.2) {
        if (e.mesh.position.z > frontZ + 1.5) this.despawn(i);
        continue;
      }
      const reach = d.radius + CONFIG.squad.unitRadius;
      let contacted = false;
      for (const u of squad.units) {
        const dx = u.mesh.position.x - e.mesh.position.x;
        const dz = u.mesh.position.z - e.mesh.position.z;
        if (dx * dx + dz * dz < reach * reach) { contacted = true; break; }
      }
      if (contacted) {
        squad.removeFront(d.contactKills, e.mesh.position.x);
        this.despawn(i);
        continue;
      }

      if (e.mesh.position.z > CONFIG.level.despawnZ) this.despawn(i);
    }
    return xp;
  }
}
