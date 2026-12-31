import * as THREE from 'three';
import { CONFIG } from './config';
import { ProjectilePool } from './projectiles';
import { Squad } from './squad';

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
squad.add('rifleman', CONFIG.squad.startUnits);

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
let targetX = 0;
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

// Keyboard fallback for desktop testing (+/- add or remove a unit for debugging).
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.key);
  if (e.key === '+' || e.key === '=') squad.add('rifleman', 1);
  if (e.key === '-') squad.remove(1);
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const k = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
  if (k) targetX += k * 8 * dt;
  targetX = THREE.MathUtils.clamp(targetX, -maxXNow(), maxXNow());
  squad.origin.x += (targetX - squad.origin.x) * Math.min(1, CONFIG.squad.followSpeed * dt);
  squad.update(dt);
  pool.update(dt);
  hud.textContent = `units ${squad.count}  bullets ${pool.activeCount}`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// Exposed for debugging in the browser pane.
(window as any).__game = { squad, pool, get targetX() { return targetX; } };
