import * as THREE from 'three';
import { CONFIG } from './config';
import { ProjectilePool } from './projectiles';
import { Squad } from './squad';
import { EnemyManager } from './enemies';
import { buildLevel } from './level';
import { GateManager } from './gates';
import { WallManager } from './walls';
import { BossManager } from './boss';
import { meta } from './meta';
import { ui } from './ui';
import { botTargetX } from './bot';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2430);
scene.fog = new THREE.Fog(0x1b2430, 25, 70);

scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(4, 10, 6);
scene.add(sun);

const { width: laneW, length: laneL } = CONFIG.lane;

// Lane floor (extends forward along -Z) with lane edges.
const floor = new THREE.Mesh(
  new THREE.BoxGeometry(laneW, 0.2, laneL),
  new THREE.MeshStandardMaterial({ color: 0x3b4a5c }),
);
floor.position.set(0, -0.1, -laneL / 2 + 10);
scene.add(floor);
for (const side of [-1, 1]) {
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.5, laneL),
    new THREE.MeshStandardMaterial({ color: 0xc9a227 }),
  );
  edge.position.set((side * laneW) / 2, 0.15, -laneL / 2 + 10);
  scene.add(edge);
}

const pool = new ProjectilePool(scene);
const squad = new Squad(scene, pool);
const enemies = new EnemyManager(scene);
const gates = new GateManager(scene);
const walls = new WallManager(scene);
const boss = new BossManager(scene);

// Run state.
type State = 'menu' | 'playing' | 'over' | 'won';
let state: State = 'menu';
let levelTime = 0;
let spawnIdx = 0;
let xp = 0;
let level = buildLevel();
let targetX = 0;
let simulating = false;

// Build a fresh run (squad, level timeline) without starting it.
function prepareRun() {
  enemies.clear();
  gates.clear();
  walls.clear();
  boss.clear();
  boss.defeated = false;
  for (const p of pool.all) pool.kill(p);
  squad.remove(squad.count);
  squad.add('rifleman', CONFIG.squad.startUnits + meta.startUnitsBonus());
  squad.origin.x = 0;
  targetX = 0;
  level = buildLevel();
  spawnIdx = 0;
  levelTime = 0;
  xp = 0;
}

function startRun() {
  prepareRun();
  state = 'playing';
  ui.hide();
}
const resetRun = startRun; // alias used by debugging scripts

// Bank the run's XP once and show the results screen.
function endRun(next: State, title: string) {
  state = next;
  if (simulating) return;
  meta.addXp(xp);
  ui.results(title, xp, startRun);
}

prepareRun();
ui.menu(startRun);

// Tiny HUD for debugging.
const hud = document.createElement('div');
hud.style.cssText =
  'position:fixed;top:8px;left:8px;color:#fff;font:14px monospace;pointer-events:none;text-shadow:0 1px 2px #000';
document.body.appendChild(hud);

const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 200);
camera.position.set(0, CONFIG.camera.height, CONFIG.camera.back);
camera.lookAt(0, 0, -CONFIG.camera.lookAhead);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Drag-to-move: finger delta maps to world delta at the squad's depth.
// The allowed range shrinks as the blob grows so it stays inside the lane.
const maxXNow = () => Math.max(0, laneW / 2 - CONFIG.squad.edgePadding - squad.halfWidth);
let dragging = false;
let lastPX = 0;

function pxToWorld(dxPx: number): number {
  const dist = camera.position.distanceTo(squad.origin);
  const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
  const viewW = viewH * camera.aspect;
  return (dxPx / window.innerWidth) * viewW;
}

const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastPX = e.clientX;
  el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  targetX = THREE.MathUtils.clamp(targetX + pxToWorld(e.clientX - lastPX), -maxXNow(), maxXNow());
  lastPX = e.clientX;
});
const endDrag = () => { dragging = false; };
el.addEventListener('pointerup', endDrag);
el.addEventListener('pointercancel', endDrag);

// Keyboard fallback for desktop testing (arrow keys or A/D).
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.key);
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

// One fixed step of the game: movement easing, spawns, updates, end checks.
function step(dt: number) {
  targetX = THREE.MathUtils.clamp(targetX, -maxXNow(), maxXNow());
  squad.origin.x += (targetX - squad.origin.x) * Math.min(1, CONFIG.squad.followSpeed * dt);
  squad.update(dt);
  pool.update(dt);
  levelTime += dt;
  while (spawnIdx < level.length && level[spawnIdx].t <= levelTime) {
    const ev = level[spawnIdx];
    if (ev.kind === 'enemy') enemies.spawn(ev.type, ev.x, ev.z);
    else if (ev.kind === 'gates') gates.spawnRow(ev.gates, ev.z);
    else if (ev.kind === 'wall') walls.spawn(ev.x, ev.width, ev.hp, ev.z);
    else boss.spawn(ev.hp);
    spawnIdx++;
  }
  gates.update(dt, pool, squad);
  xp += walls.update(dt, pool, squad);
  xp += boss.update(dt, pool, squad, enemies);
  xp += enemies.update(dt, pool, squad);
  if (squad.count === 0) endRun('over', 'Squad lost');
  else if (boss.defeated) endRun('won', 'Victory!');
}

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'playing') {
    const k = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
    if (k) targetX += k * 8 * dt;
    step(dt);
  }
  hud.textContent = `units ${squad.count}   XP ${xp}   enemies ${enemies.list.length}`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// Balance simulator: plays a whole run with the bot at a fixed timestep, no
// rendering and no saving. Debug only (window.__game.simulate).
interface SimOptions { levels?: Record<string, number>; maxSeconds?: number }
function simulate(opts: SimOptions = {}) {
  simulating = true;
  const saved = { bank: meta.bank, levels: { ...meta.levels } };
  meta.levels = { ...(opts.levels ?? {}) };
  prepareRun();
  state = 'playing';
  const dt = 1 / 60;
  let t = 0, minUnits = squad.count, peakUnits = squad.count, peakEnemies = 0, bossSeenAt = -1;
  while (state === 'playing' && t < (opts.maxSeconds ?? 170)) {
    targetX = botTargetX(squad, enemies, gates, boss, maxXNow());
    step(dt);
    t += dt;
    minUnits = Math.min(minUnits, squad.count);
    peakUnits = Math.max(peakUnits, squad.count);
    peakEnemies = Math.max(peakEnemies, enemies.list.length);
    if (boss.active && bossSeenAt < 0) bossSeenAt = t;
  }
  const finalState = state as State; // narrowed to 'playing' by the loop condition
  const result = finalState === 'won' ? 'won' : finalState === 'over' ? 'lost' : 'timeout';
  const out = {
    result,
    seconds: +t.toFixed(1),
    xp,
    peakUnits,
    peakEnemies,
    unitsLeft: squad.count,
    bossReachedAt: bossSeenAt < 0 ? null : +bossSeenAt.toFixed(1),
    bossHpLeft: boss.active ? +(boss.hp / boss.maxHp).toFixed(2) : result === 'won' ? 0 : null,
  };
  meta.bank = saved.bank;
  meta.levels = saved.levels;
  simulating = false;
  prepareRun();
  state = 'menu';
  ui.menu(startRun);
  return out;
}

// Exposed for debugging in the browser pane.
(window as any).__game = {
  squad, pool, enemies, gates, walls, boss, meta, resetRun, simulate, step,
  get state() { return state; },
  get xp() { return xp; },
  get targetX() { return targetX; },
};
