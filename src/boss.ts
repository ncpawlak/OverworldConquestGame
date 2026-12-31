import * as THREE from 'three';
import { CONFIG } from './config';
import { EnemyManager } from './enemies';
import { ProjectilePool, sweepHitsRect } from './projectiles';
import { Squad } from './squad';

type Phase = 'approach' | 'idle' | 'telegraph' | 'slam';

interface Band { x: number; width: number; mesh: THREE.Mesh }

export class BossManager {
  hp = 0;
  maxHp = 0;
  active = false;
  defeated = false;

  private group = new THREE.Group();
  private body!: THREE.Mesh;
  private phase: Phase = 'approach';
  private phaseTime = 0;
  private slamCount = 0;
  private minionTimer = 0;
  private flash = 0;
  private bands: Band[] = [];

  // HP bar (DOM).
  private bar: HTMLDivElement;
  private fill: HTMLDivElement;

  constructor(private scene: THREE.Scene) {
    this.bar = document.createElement('div');
    this.bar.style.cssText =
      'position:fixed;top:34px;left:50%;transform:translateX(-50%);width:70%;max-width:420px;height:16px;border:2px solid #fff;border-radius:8px;background:rgba(0,0,0,0.55);overflow:hidden;display:none;pointer-events:none';
    this.fill = document.createElement('div');
    this.fill.style.cssText = 'height:100%;width:100%;background:linear-gradient(#ff6b6b,#c0392b)';
    this.bar.appendChild(this.fill);
    document.body.appendChild(this.bar);
  }

  get z() { return this.group.position.z; }

  spawn(hp: number) {
    this.clear();
    const c = CONFIG.boss;
    this.hp = this.maxHp = hp;
    this.active = true;
    this.defeated = false;
    this.phase = 'approach';
    this.phaseTime = 0;
    this.slamCount = 0;
    this.minionTimer = c.minionInterval;

    this.body = new THREE.Mesh(
      new THREE.BoxGeometry(c.width, c.height, c.depth),
      new THREE.MeshStandardMaterial({ color: c.color, emissive: 0x000000 }),
    );
    this.body.position.y = c.height / 2;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(c.width * 0.5, c.height * 0.4, c.depth * 0.8),
      new THREE.MeshStandardMaterial({ color: 0x5b1a1a }),
    );
    head.position.set(0, c.height + c.height * 0.2, 0);
    this.group.add(this.body, head);
    this.group.position.set(0, 0, c.spawnZ);
    this.scene.add(this.group);
    this.bar.style.display = 'block';
    this.updateBar();
  }

  private updateBar() {
    this.fill.style.width = `${Math.max(0, (this.hp / this.maxHp) * 100)}%`;
  }

  private clearBands() {
    for (const b of this.bands) {
      this.scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
    }
    this.bands.length = 0;
  }

  clear() {
    this.clearBands();
    this.scene.remove(this.group);
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      const m = child as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.active = false;
    this.bar.style.display = 'none';
  }

  // Floor strips from the boss down to the squad that show where the slam lands.
  private makeBands(xs: number[], width: number) {
    this.clearBands();
    const len = 2 - this.z;
    for (const x of xs) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, len),
        new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.3, depthWrite: false }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.03, this.z + len / 2);
      this.scene.add(mesh);
      this.bands.push({ x, width, mesh });
    }
  }

  // Returns XP gained this frame (non-zero when the boss dies).
  update(dt: number, pool: ProjectilePool, squad: Squad, enemies: EnemyManager): number {
    if (!this.active) return 0;
    const c = CONFIG.boss;
    const enraged = this.hp < this.maxHp * 0.5;

    // Bullets are absorbed by the boss.
    for (const p of pool.all) {
      if (!p.active) continue;
      if (!sweepHitsRect(p, 0, this.z, c.width / 2, c.depth / 2)) continue;
      pool.kill(p);
      this.hp -= p.damage;
      this.flash = 0.05;
      if (this.hp <= 0) break;
    }
    this.updateBar();

    if (this.hp <= 0) {
      this.active = false;
      this.defeated = true;
      this.clear();
      return c.xp;
    }

    if (this.flash > 0) {
      this.flash -= dt;
      (this.body.material as THREE.MeshStandardMaterial).emissive.setHex(this.flash > 0 ? 0x884444 : 0x000000);
    }

    this.phaseTime += dt;
    switch (this.phase) {
      case 'approach':
        this.group.position.z += c.approachSpeed * dt;
        if (this.z >= c.stopZ) { this.group.position.z = c.stopZ; this.phase = 'idle'; this.phaseTime = 0; }
        break;

      case 'idle':
        if (this.phaseTime >= (enraged ? c.idleTime * 0.6 : c.idleTime)) {
          // Alternate: a strip on the squad's position, then two flank strips
          // that leave the centre of the lane safe.
          const flank = this.slamCount % 2 === 1;
          const xs = flank ? [-c.flankX, c.flankX] : [squad.origin.x];
          this.makeBands(xs, flank ? c.flankWidth : c.slamWidth);
          this.phase = 'telegraph';
          this.phaseTime = 0;
        }
        break;

      case 'telegraph': {
        const t = this.phaseTime / (enraged ? c.telegraphTime * 0.75 : c.telegraphTime);
        for (const b of this.bands) (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.3 * Math.abs(Math.sin(t * 9));
        if (t >= 1) {
          for (const b of this.bands) {
            const reach = b.width / 2 + CONFIG.squad.unitRadius;
            squad.removeWhere((u) => Math.abs(u.mesh.position.x - b.x) < reach);
            (b.mesh.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
            (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
          }
          this.slamCount++;
          this.phase = 'slam';
          this.phaseTime = 0;
        }
        break;
      }

      case 'slam':
        if (this.phaseTime >= 0.2) { this.clearBands(); this.phase = 'idle'; this.phaseTime = 0; }
        break;
    }

    // Minions spill out of the boss on a timer once it has arrived.
    if (this.phase !== 'approach') {
      this.minionTimer -= dt;
      if (this.minionTimer <= 0) {
        this.minionTimer = enraged ? c.minionInterval * 0.7 : c.minionInterval;
        const spread = c.width / 2 - 0.4;
        for (let i = 0; i < c.minionCount; i++) {
          const x = (Math.random() * 2 - 1) * spread;
          enemies.spawn(i % 3 === 2 ? 'runner' : 'grunt', x, this.z + c.depth / 2 + 0.6);
        }
      }
    }
    return 0;
  }
}
