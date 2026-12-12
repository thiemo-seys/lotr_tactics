import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { abilityOf } from './ability-looks.js';
import { kick, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { IRON_LOOKS } from './iron-looks.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface IronSkin extends Timed {
  readonly unit: number;
  until: number;
  readonly seed: number;
}

export interface Bounce extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly seed: number;
}

export interface IronState {
  strength: number;
  sweep: number;
  flash: number;
  age: number;
  left: number;
}

interface StunCast {
  readonly source: number;
  readonly lands: number[];
  readonly last: number;
}

export class Irons {
  readonly skins: IronSkin[] = [];
  readonly bounces: Bounce[] = [];
  still = false;
  private readonly stuns: StunCast[] = [];

  constructor(private readonly playback: Playback) {}

  event(e: CombatEvent): void {
    if (e.type === 'status' && e.status === 'stunImmune') this.immune(e.target, e.tick, e.expiresTick ?? Infinity);
    else if (e.type === 'cast') this.cast(e.unit, e.aims, e.ability);
    else if (e.type === 'damage' && e.kind === 'ability') this.hit(e.source, e.target, e.tick);
    else if (e.type === 'status' && e.status === 'poison') this.hit(e.source, e.target, e.tick);
    else if (e.type === 'interrupt') this.drop(e.unit);
  }

  at(unit: number, time: number): IronSkin | null {
    for (let i = this.skins.length - 1; i >= 0; i--) {
      const skin = this.skins[i]!;
      if (skin.unit === unit && time >= skin.start && time < skin.end) return skin;
    }
    return null;
  }

  ironInto(out: IronState, skin: IronSkin, time: number): IronState {
    const { grow, shrink, close, peel, bounce } = IRON_LOOKS;
    const age = (time - skin.start) / T;
    const left = (skin.until - time) / T;
    out.age = age;
    out.left = left;
    out.strength = Math.max(0, Math.min(smooth(age / grow), smooth(left / shrink)));
    out.flash = 0;
    out.sweep = -9;
    for (let i = 0; i < this.bounces.length; i++) {
      const b = this.bounces[i]!;
      if (b.unit !== skin.unit || time < b.start) continue;
      const since = (time - b.start) / T;
      out.flash = Math.max(out.flash, kick(since, bounce.seconds, 0.08));
      if (since < 0.35 && !this.still) out.sweep = since * 5;
    }
    if (this.still) return out;
    if (age >= 0 && age < close) out.sweep = -0.1 + (age / close) * 1.8;
    else if (left > 0 && left < peel) out.sweep = 1.6 - (1 - left / peel) * 1.8;
    return out;
  }

  prune(time: number, still: boolean): void {
    this.still = still;
    const ended = this.playback.ended?.tick ?? Infinity;
    for (let i = 0; i < this.skins.length; i++) {
      const skin = this.skins[i]!;
      const until = Math.max(skin.start, Math.min(skin.until, ended, this.playback.history(skin.unit).death ?? Infinity));
      if (until === skin.until) continue;
      skin.until = until;
      skin.end = until + ticks(IRON_LOOKS.fall.seconds);
    }
    prune(this.skins, time);
    prune(this.bounces, time);
    const read = this.playback.combat.tick;
    let kept = 0;
    for (let i = 0; i < this.stuns.length; i++) if (this.stuns[i]!.last >= read) this.stuns[kept++] = this.stuns[i]!;
    this.stuns.length = kept;
  }

  private immune(unit: number, tick: number, until: number): void {
    const death = this.playback.history(unit).death;
    if (death !== null && death <= tick) return;
    const lasting = this.at(unit, tick);
    const end = until + ticks(IRON_LOOKS.fall.seconds);
    if (lasting !== null && lasting.until > tick) {
      lasting.until = Math.max(lasting.until, until);
      lasting.end = Math.max(lasting.end, end);
    } else {
      this.skins.push({ start: tick, end, unit, until, seed: tick * 31 + unit });
    }
  }

  private cast(unit: number, aims: Extract<CombatEvent, { type: 'cast' }>['aims'], name: string): void {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    const ability = unitId === undefined ? null : abilityOf(unitId);
    if (ability === null || ability.name !== name) return;
    const lands: number[] = [];
    for (const aim of aims) {
      const step = ability.steps[aim.step];
      if (aim.side !== 'enemy' || step === undefined || !('effects' in step) || !step.effects.some((effect) => effect.kind === 'stun')) continue;
      for (const at of [...aim.units, ...aim.hexes]) for (let hit = 0; hit < aim.hits; hit++) lands.push(at.landTick + hit * aim.hitGap);
    }
    if (lands.length > 0) this.stuns.push({ source: unit, lands, last: Math.max(...lands) });
  }

  private hit(source: number, target: number, tick: number): void {
    if (!this.stuns.some((c) => c.source === source && c.lands.includes(tick))) return;
    const skin = this.at(target, tick);
    if (skin === null || skin.until <= tick) return;
    if (this.bounces.some((b) => b.unit === target && b.source === source && b.start === tick)) return;
    this.bounces.push({ start: tick, end: tick + ticks(Math.max(IRON_LOOKS.bounce.ringSeconds, 0.6)), unit: target, source, seed: tick * 17 + target });
  }

  private drop(unit: number): void {
    for (let i = this.stuns.length - 1; i >= 0; i--) if (this.stuns[i]!.source === unit) this.stuns.splice(i, 1);
  }
}
