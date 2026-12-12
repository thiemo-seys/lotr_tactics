import type { BuffStat } from '../data/units.js';
import type { StatModifiers } from './stats.js';

export type TimedStatus = 'stun' | 'stunImmune' | 'untargetable' | 'silence';

export type ReducibleStat = 'armor' | 'magicResist';

export type StatusKind = TimedStatus | 'taunt' | 'slow' | 'reduce' | 'buff' | 'despair' | 'grace' | 'poison' | 'wounded';

export interface Grace {
  readonly source: number;
  readonly heal: number;
  readonly expiresTick: number;
}

export interface Poison {
  readonly source: number;
  readonly value: number;
  readonly expiresTick: number;
}

export interface Wounded {
  readonly source: number;
  readonly pct: number;
  readonly expiresTick: number;
}

export interface StatusState {
  has(status: TimedStatus): boolean;
  readonly shield: number;
  despairPct(): number;
  grace(): Grace | null;
  poisons(): readonly Poison[];
  wounded(): Wounded | null;
}

interface Expiring {
  readonly expiresTick: number;
}

interface Slow extends Expiring {
  readonly pct: number;
}

interface Reduction extends Expiring {
  readonly stat: ReducibleStat;
  readonly pct: number;
}

interface Buff extends Expiring {
  readonly stat: BuffStat;
  readonly amount: number;
}

interface Shield extends Expiring {
  amount: number;
}

const TIMED_STATUSES: readonly TimedStatus[] = ['stun', 'stunImmune', 'untargetable', 'silence'];

export class Statuses implements StatusState {
  private readonly timers: Record<TimedStatus, number> = { stun: 0, stunImmune: 0, untargetable: 0, silence: 0 };
  private readonly slows: Slow[] = [];
  private readonly reductions: Reduction[] = [];
  private readonly buffs: Buff[] = [];
  private readonly despairs: Slow[] = [];
  private current: Grace | null = null;
  private readonly poisoned: Poison[] = [];
  private wound: Wounded | null = null;
  private readonly shields: Shield[] = [];
  private nextExpiry = Infinity;

  has(status: TimedStatus): boolean {
    return this.timers[status] !== 0;
  }

  get shield(): number {
    return this.shields.reduce((total, s) => total + s.amount, 0);
  }

  extend(status: TimedStatus, expiresTick: number): boolean {
    if (status === 'stun' && this.has('stunImmune')) return false;
    if (expiresTick <= this.timers[status]) return false;
    this.timers[status] = expiresTick;
    this.expiresAt(expiresTick);
    return true;
  }

  addSlow(pct: number, expiresTick: number): void {
    this.slows.push({ pct, expiresTick });
    this.expiresAt(expiresTick);
  }

  addReduction(stat: ReducibleStat, pct: number, expiresTick: number): void {
    this.reductions.push({ stat, pct, expiresTick });
    this.expiresAt(expiresTick);
  }

  addBuff(stat: BuffStat, amount: number, expiresTick: number): void {
    this.buffs.push({ stat, amount, expiresTick });
    this.expiresAt(expiresTick);
  }

  addDespair(pct: number, expiresTick: number): void {
    this.despairs.push({ pct, expiresTick });
    this.expiresAt(expiresTick);
  }

  despairPct(): number {
    return strongest(this.despairs);
  }

  grace(): Grace | null {
    return this.current;
  }

  setGrace(grace: Grace): void {
    this.current = grace;
    this.expiresAt(grace.expiresTick);
  }

  spendGrace(): void {
    this.current = null;
  }

  poisons(): readonly Poison[] {
    return this.poisoned;
  }

  addPoison(poison: Poison): void {
    this.poisoned.push(poison);
    this.expiresAt(poison.expiresTick);
  }

  wounded(): Wounded | null {
    return this.wound;
  }

  woundedPct(): number {
    return this.wound?.pct ?? 0;
  }

  woundBy(source: number, pct: number, expiresTick: number): Wounded {
    const old = this.wound;
    this.wound = { source, pct: Math.max(pct, old?.pct ?? 0), expiresTick: Math.max(expiresTick, old?.expiresTick ?? 0) };
    this.expiresAt(this.wound.expiresTick);
    return this.wound;
  }

  addShield(amount: number, expiresTick: number): void {
    const later = this.shields.findIndex((s) => s.expiresTick > expiresTick);
    this.shields.splice(later === -1 ? this.shields.length : later, 0, { amount, expiresTick });
    this.expiresAt(expiresTick);
  }

  absorb(damage: number): number {
    let absorbed = 0;
    while (absorbed < damage && this.shields.length > 0) {
      const shield = this.shields[0]!;
      const taken = Math.min(shield.amount, damage - absorbed);
      shield.amount -= taken;
      absorbed += taken;
      if (shield.amount === 0) this.shields.shift();
    }
    return absorbed;
  }

  expire(tick: number): boolean {
    if (tick < this.nextExpiry) return false;
    for (const status of TIMED_STATUSES) {
      if (this.timers[status] !== 0 && this.timers[status] <= tick) this.timers[status] = 0;
    }
    removeExpired(this.shields, tick);
    const slows = removeExpired(this.slows, tick);
    const reductions = removeExpired(this.reductions, tick);
    const buffs = removeExpired(this.buffs, tick);
    removeExpired(this.despairs, tick);
    removeExpired(this.poisoned, tick);
    if (this.current !== null && this.current.expiresTick <= tick) this.current = null;
    if (this.wound !== null && this.wound.expiresTick <= tick) this.wound = null;
    this.nextExpiry = Infinity;
    for (const status of TIMED_STATUSES) if (this.timers[status] !== 0) this.expiresAt(this.timers[status]);
    if (this.current !== null) this.expiresAt(this.current.expiresTick);
    if (this.wound !== null) this.expiresAt(this.wound.expiresTick);
    for (const list of [this.shields, this.slows, this.reductions, this.buffs, this.despairs, this.poisoned]) {
      for (const entry of list) this.expiresAt(entry.expiresTick);
    }
    return slows || reductions || buffs;
  }

  private expiresAt(tick: number): void {
    this.nextExpiry = Math.min(this.nextExpiry, tick);
  }

  modifiers(): Partial<StatModifiers> {
    const bonuses: Record<BuffStat, number> = { attackDamagePct: 0, attackSpeedPct: 0, armor: 0, magicResist: 0, abilityPower: 0 };
    for (const buff of this.buffs) bonuses[buff.stat] += buff.amount;
    return {
      ...bonuses,
      slowPct: strongest(this.slows),
      armorReductionPct: strongest(this.reductions.filter((r) => r.stat === 'armor')),
      magicResistReductionPct: strongest(this.reductions.filter((r) => r.stat === 'magicResist')),
    };
  }
}

function removeExpired(list: Expiring[], tick: number): boolean {
  const before = list.length;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]!.expiresTick <= tick) list.splice(i, 1);
  }
  return list.length !== before;
}

function strongest(list: readonly { readonly pct: number }[]): number {
  return list.reduce((max, s) => Math.max(max, s.pct), 0);
}
