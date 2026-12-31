// All balance / layout numbers live here.
export const CONFIG = {
  lane: { width: 8, length: 120 },
  camera: { fov: 60, height: 7, back: 9, lookAhead: 10 },
  squad: {
    edgePadding: 0.3,
    followSpeed: 14,
    unitSpacing: 0.75,
    maxUnits: 30,
    startUnits: 3,
    maxPerRow: 7,
    slotEase: 10,
    unitRadius: 0.3,
    // Shots from every unit aim at one point this far ahead of the squad,
    // so the stream tightens toward the end of its range.
    convergeDistance: 42,
  },
  units: {
    // pellets/spread: shots per volley and their fan half-angle (radians).
    // order: formation role, lower = nearer the front of the blob.
    rifleman: {
      label: 'RIFLE', color: 0x4fc3f7, order: 1,
      fireRate: 6, damage: 1, pierce: 1, pellets: 1, spread: 0,
      bulletSpeed: 32, bulletRange: 45,
      bulletColor: 0xfff3a0, bulletSize: 1, bulletLength: 1,
      shape: 'cylinder', height: 0.9, width: 0.56,
    },
    breacher: {
      label: 'BREACH', color: 0xff8a50, order: 0,
      fireRate: 1.5, damage: 1, pierce: 1, pellets: 7, spread: 0.24,
      bulletSpeed: 26, bulletRange: 13,
      bulletColor: 0xffb074, bulletSize: 0.8, bulletLength: 1,
      shape: 'box', height: 0.7, width: 0.58,
    },
    sniper: {
      label: 'SNIPER', color: 0x9ccc65, order: 2,
      fireRate: 1.4, damage: 3, pierce: 3, pellets: 1, spread: 0,
      bulletSpeed: 55, bulletRange: 60,
      bulletColor: 0xb6ff7a, bulletSize: 0.9, bulletLength: 5,
      shape: 'cylinder', height: 1.3, width: 0.4,
    },
  },
  enemies: {
    grunt: { color: 0xe05252, hp: 6, speed: 3.0, radius: 0.4, height: 0.8, xp: 1, contactKills: 1 },
    runner: { color: 0xf2a33a, hp: 3, speed: 5.5, radius: 0.3, height: 0.6, xp: 1, contactKills: 1 },
    tank: { color: 0x8e44ad, hp: 60, speed: 1.8, radius: 0.65, height: 1.2, xp: 5, contactKills: 2 },
  },
  level: { spawnZ: -50, despawnZ: 12 },
  // Enemies drift toward the squad's front as they close in.
  // Sideways speed = factor * forward speed * closeness^2 (0 at range, 1 at the squad),
  // so the turn is late and sharpens near the squad. Max sideways shift over the
  // approach is factor * range / 3 (about 6.5 lane units here, enough to cross the lane).
  steer: { range: 14, factor: 1.4 },
  gates: {
    speed: 3, // scroll speed toward the squad (units/s)
    height: 2.2,
    depth: 0.5,
    // Shooting a shootable gate raises its value: +step every hitsPerStep bullet hits.
    shoot: {
      add: { hitsPerStep: 24, step: 1 },
      mul: { hitsPerStep: 150, step: 0.5 },
    },
    maxValue: 99,
  },
  walls: {
    height: 1.6,
    depth: 1,
    color: 0x8d6e63,
    xpPerHp: 0.1, // XP for breaking a wall = hp * xpPerHp (rounded)
  },
  boss: {
    hp: 3000,
    xp: 150,
    color: 0x8e1b1b,
    width: 3.6, height: 2.2, depth: 2,
    spawnZ: -45, stopZ: -17, approachSpeed: 4,
    // Slam: a red strip is shown for telegraphTime, then every unit inside it dies.
    idleTime: 1.6, telegraphTime: 1.3,
    slamWidth: 2.4,
    flankX: 2.7, flankWidth: 2.2, // second pattern: two side strips, centre is safe
    // Minions pour out of the boss on a timer.
    minionInterval: 4, minionCount: 6,
  },
  projectiles: { poolSize: 400, radius: 0.12 },
} as const;

export type UnitType = keyof typeof CONFIG.units;
export type EnemyType = keyof typeof CONFIG.enemies;
