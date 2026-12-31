# Overworld Conquest — Plan

Mobile auto-shooter / gate-runner. Drag the squad left and right; units auto-fire at enemies descending the lane. Pick gates to grow and shape your squad.

## Game spec (v1)
- **Camera:** behind the squad, 3D, looking down the lane. Primitives only at first.
- **Run:** one level with a boss at the end. Run ends at 0 units, or when the boss dies.
- **Controls:** drag left/right. All units auto-fire.
- **Squad:** one blob that moves together; formation grows outward as units are added. Cap ~30 units for v1.
- **Gates:**
  - **Static:** walking through applies the value (+5 riflemen, x2, ...).
  - **Shootable:** each hit raises the value (e.g. +1 per shot).
  - **Unit gates:** add a specific unit type (e.g. "+2 snipers").
  - Gate values are shared across the squad; shots from any unit count.
- **Units:**
  - **Rifleman:** straight shots, full auto.
  - **Breacher:** shotgun spread, short range, high damage up close.
  - **Sniper:** slower fire, each shot pierces up to 3 enemies.
- **Obstacles:** walls with an HP number; shoot to break.
- **Meta:** kills give XP. After win/loss, spend XP on upgrades (unit damage, fire rate, starting squad size, ...). Saved in localStorage.

## Tech
Three.js + TypeScript + Vite. Tested in the browser pane at a phone viewport; Capacitor later for iOS/Android.
Modules: input, squad/formation, weapons/projectiles, entities (enemies, gates, walls, boss), level data, meta/saving. All balance numbers in one config file. Levels are data-driven lists of rows.

## Milestones
1. Scaffold: Vite + Three.js, lane, behind-the-squad camera, drag-to-move.
2. Squad and shooting: blob of riflemen, auto-fire, projectile pooling.
3. Enemies: descend, take damage, die, drop XP; squad units die on contact; 0 units = game over.
4. Gates: static, then shootable, then unit gates.
5. Walls with HP.
6. Breacher and sniper behaviors.
7. Boss: big HP bar and an attack pattern.
8. Results screen, XP, upgrade screen, saving.
9. Balance pass.

## Balance notes (milestone 9)
Design pillar: **mass hordes you mow down**, hard enough that you lose and come back stronger.
Targets (measured with the bot simulator, 3 runs per row):
- Level 0 upgrades: dies around 54s of ~67s, before the boss, earning ~420 XP.
- About 5 runs of banking and upgrading beats the boss; fully upgraded wins cleanly.
- ~350 enemies can be on screen at the peak; the game stays well above 60 fps on desktop.

Run the simulator from the browser console: `__game.simulate({ levels: { fireRate: 4, rifleDamage: 4 } })`.
It plays a whole run with a simple bot (best gate, thickest cluster, dodge boss slams), with no rendering or saving.
All tuning numbers live in `src/config.ts`, `src/level.ts` (hordes, gates, walls) and `src/meta.ts` (upgrade costs).
