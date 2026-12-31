import { UnitType } from './config';

// Meta progression: XP earned in runs is banked and spent on permanent upgrades.
// Saved in localStorage.

export interface UpgradeDef {
  id: string;
  name: string;
  maxLevel: number;
  baseCost: number;
  growth: number; // cost multiplier per level
  describe: (level: number) => string; // what the current level gives
}

const pct = (v: number) => `+${Math.round(v * 100)}%`;

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'startUnits', name: 'Starting Squad', maxLevel: 5, baseCost: 15, growth: 1.8,
    describe: (l) => `+${l} rifleman${l === 1 ? '' : 's'} at the start`,
  },
  {
    id: 'fireRate', name: 'Fire Rate', maxLevel: 10, baseCost: 10, growth: 1.35,
    describe: (l) => `${pct(l * 0.06)} fire rate, all units`,
  },
  {
    id: 'rifleDamage', name: 'Rifleman Damage', maxLevel: 10, baseCost: 10, growth: 1.35,
    describe: (l) => `${pct(l * 0.12)} rifleman damage`,
  },
  {
    id: 'breacherDamage', name: 'Breacher Damage', maxLevel: 10, baseCost: 12, growth: 1.35,
    describe: (l) => `${pct(l * 0.12)} breacher damage`,
  },
  {
    id: 'sniperDamage', name: 'Sniper Damage', maxLevel: 10, baseCost: 12, growth: 1.35,
    describe: (l) => `${pct(l * 0.12)} sniper damage`,
  },
];

const DAMAGE_UPGRADE: Record<UnitType, string> = {
  rifleman: 'rifleDamage',
  breacher: 'breacherDamage',
  sniper: 'sniperDamage',
};

const SAVE_KEY = 'overworld-conquest-save-v1';

class Meta {
  bank = 0;
  levels: Record<string, number> = {};

  constructor() { this.load(); }

  private load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      this.bank = Number(data.bank) || 0;
      for (const u of UPGRADES) {
        const l = Number(data.levels?.[u.id]) || 0;
        this.levels[u.id] = Math.max(0, Math.min(u.maxLevel, Math.floor(l)));
      }
    } catch {
      // Corrupt or unavailable storage: start fresh.
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ bank: this.bank, levels: this.levels }));
    } catch {
      // Storage full or blocked: the session still works, it just will not persist.
    }
  }

  reset() {
    this.bank = 0;
    this.levels = {};
    this.save();
  }

  level(id: string) { return this.levels[id] ?? 0; }

  def(id: string) { return UPGRADES.find((u) => u.id === id)!; }

  // Cost of the next level, or null when maxed.
  cost(id: string): number | null {
    const d = this.def(id);
    const l = this.level(id);
    return l >= d.maxLevel ? null : Math.round(d.baseCost * Math.pow(d.growth, l));
  }

  canBuy(id: string) {
    const c = this.cost(id);
    return c !== null && this.bank >= c;
  }

  buy(id: string): boolean {
    const c = this.cost(id);
    if (c === null || this.bank < c) return false;
    this.bank -= c;
    this.levels[id] = this.level(id) + 1;
    this.save();
    return true;
  }

  addXp(n: number) {
    this.bank += Math.max(0, Math.round(n));
    this.save();
  }

  // Effects used by the game.
  startUnitsBonus() { return this.level('startUnits'); }
  fireRateMult() { return 1 + 0.06 * this.level('fireRate'); }
  damageMult(type: UnitType) { return 1 + 0.12 * this.level(DAMAGE_UPGRADE[type]); }
}

export const meta = new Meta();
