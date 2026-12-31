import * as THREE from 'three';
import { CONFIG } from './config';
import { ProjectilePool } from './projectiles';
import { Squad } from './squad';

interface Wall {
  x: number;
  z: number;
  width: number;
  hp: number;
  maxHp: number;
  dirty: boolean; // label needs redrawing
  flash: number;
  body: THREE.Mesh;
  label: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

export class WallManager {
  readonly list: Wall[] = [];

  constructor(private scene: THREE.Scene) {}

  spawn(x: number, width: number, hp: number) {
    const { height, depth, color } = CONFIG.walls;
    const z = CONFIG.level.spawnZ;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, emissive: 0x000000 }),
    );
    body.position.set(x, height / 2, z);

    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const lw = Math.min(width * 0.8, 2.6);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(lw, lw / 2),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    label.position.set(x, height / 2, z + depth / 2 + 0.02);

    this.scene.add(body, label);
    const wall: Wall = { x, z, width, hp, maxHp: hp, dirty: true, flash: 0, body, label, canvas, texture };
    this.redraw(wall);
    this.list.push(wall);
  }

  private redraw(w: Wall) {
    const ctx = w.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 96px system-ui, sans-serif';
    const text = String(Math.max(0, Math.ceil(w.hp)));
    ctx.strokeText(text, 128, 66);
    ctx.fillText(text, 128, 66);
    w.texture.needsUpdate = true;
    w.dirty = false;
  }

  private dispose(i: number) {
    const w = this.list[i];
    this.scene.remove(w.body, w.label);
    w.body.geometry.dispose();
    (w.body.material as THREE.Material).dispose();
    w.label.geometry.dispose();
    (w.label.material as THREE.Material).dispose();
    w.texture.dispose();
    this.list.splice(i, 1);
  }

  clear() {
    while (this.list.length) this.dispose(this.list.length - 1);
  }

  // Returns XP earned this frame.
  update(dt: number, pool: ProjectilePool, squad: Squad): number {
    let xp = 0;
    const half = CONFIG.walls.depth / 2;
    const r = CONFIG.projectiles.radius;

    // Bullets are absorbed by walls and chip their HP.
    for (const w of this.list) {
      if (w.hp <= 0) continue;
      for (const p of pool.all) {
        if (!p.active) continue;
        if (Math.abs(p.mesh.position.x - w.x) > w.width / 2 + r) continue;
        if (Math.abs(p.mesh.position.z - w.z) > half + r) continue;
        pool.kill(p);
        w.hp -= p.damage;
        w.dirty = true;
        w.flash = 0.06;
        if (w.hp <= 0) break;
      }
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i];

      if (w.hp <= 0) {
        xp += Math.round(w.maxHp * CONFIG.walls.xpPerHp);
        this.dispose(i);
        continue;
      }

      w.z += CONFIG.gates.speed * dt;
      w.body.position.z = w.z;
      w.label.position.z = w.z + half + 0.02;

      if (w.dirty) this.redraw(w);
      if (w.flash > 0) {
        w.flash -= dt;
        (w.body.material as THREE.MeshStandardMaterial).emissive.setHex(w.flash > 0 ? 0x666666 : 0x000000);
      }

      // Unbroken wall reaches the squad: every unit under it is crushed and
      // the wall is spent. Partial walls can be dodged by moving aside.
      if (w.z + half >= squad.origin.z - CONFIG.squad.unitRadius) {
        const reach = w.width / 2 + CONFIG.squad.unitRadius;
        squad.removeWhere((u) => Math.abs(u.mesh.position.x - w.x) < reach);
        this.dispose(i);
        continue;
      }
      if (w.z > CONFIG.level.despawnZ) this.dispose(i);
    }
    return xp;
  }
}
