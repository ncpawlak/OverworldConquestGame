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
  },
  units: {
    rifleman: {
      color: 0x4fc3f7,
      fireRate: 6, // shots per second
      damage: 1,
      bulletSpeed: 32,
      bulletRange: 45,
      pierce: 1,
    },
  },
  projectiles: { poolSize: 400, radius: 0.12 },
} as const;

export type UnitType = keyof typeof CONFIG.units;
