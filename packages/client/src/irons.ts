// Iron skin (docs/viewer-spec.md section 5, Statuses, Iron skin): a unit immune to stuns has riveted
// iron plates close up its body from the feet, over a hex of iron and a pool of cold light; a stun that
// bounces off flares across the plates, with sparks, its stars breaking and a steel ring; as it ends,
// the plates peel away down it in flakes. Effects (effects.ts) keeps one and passes it each event as
// it reads it; iron-skins.ts draws the plates and fx-iron.ts the rest. The sim emits nothing for a
// stun the immunity blocks, so a bounce is read off its cast: a hit of an ability whose step has a
// stun, its damage or its poison, on a unit whose iron skin is on. Each mark is a function of display
// time, and on frames between ticks this allocates nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { abilityOf } from './ability-looks.js';
import { kick, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { IRON_LOOKS } from './iron-looks.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** A unit's iron skin, from its stun immunity to a little after it ends, as it peels away. */
export interface IronSkin extends Timed {
  readonly unit: number;
  /** When its immunity ends: its status's expiry, or its death or the fight's end if sooner. */
  until: number;
  readonly seed: number;
}

/** A stun bouncing off a unit's iron skin. */
export interface Bounce extends Timed {
  readonly unit: number;
  /** The unit whose stun it was. */
  readonly source: number;
  readonly seed: number;
}

/** An iron skin at a moment (`ironInto`). */
export interface IronState {
  /** How strong it is, from 0 to 1, growing in as it comes and fading as it ends. */
  strength: number;
  /** Where the band of light running up or down it is, in its model's own height; -9 for none. */
  sweep: number;
  /** How much the latest bounce flares it, from 0 to 1. */
  flash: number;
  /** Seconds since it came, and until it ends (below 0 after). */
  age: number;
  left: number;
}

/** A stun's landings to watch for, from its cast: its caster and the ticks its stun steps land on. */
interface StunCast {
  readonly source: number;
  readonly lands: number[];
  readonly last: number;
}

export class Irons {
  /** Each skin, live or still to come, and each bounce. */
  readonly skins: IronSkin[] = [];
  readonly bounces: Bounce[] = [];
  /** Whether reduced motion is on, as Effects last pruned. */
  still = false;
  /** Casts with a stun, while their landings may still come. */
  private readonly stuns: StunCast[] = [];

  constructor(private readonly playback: Playback) {}

  /** Reads an event: stun immunity starts or extends a skin; a cast with a stun is watched, and its hits on a skin bounce. */
  event(e: CombatEvent): void {
    if (e.type === 'status' && e.status === 'stunImmune') this.immune(e.target, e.tick, e.expiresTick ?? Infinity);
    else if (e.type === 'cast') this.cast(e.unit, e.aims, e.ability);
    else if (e.type === 'damage' && e.kind === 'ability') this.hit(e.source, e.target, e.tick);
    else if (e.type === 'status' && e.status === 'poison') this.hit(e.source, e.target, e.tick);
    else if (e.type === 'interrupt') this.drop(e.unit);
  }

  /** The skin of `unit` live at `time`, or null: the newest, so one that comes as the last peels away wins. */
  at(unit: number, time: number): IronSkin | null {
    for (let i = this.skins.length - 1; i >= 0; i--) {
      const skin = this.skins[i]!;
      if (skin.unit === unit && time >= skin.start && time < skin.end) return skin;
    }
    return null;
  }

  /** The skin of `skin.unit` at `time`, into `out`. */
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
    // Plates close up it from the feet as it comes, and peel away down it as it ends.
    if (age >= 0 && age < close) out.sweep = -0.1 + (age / close) * 1.8;
    else if (left > 0 && left < peel) out.sweep = 1.6 - (1 - left / peel) * 1.8;
    return out;
  }

  /** Brings each skin's end forward to its unit's death or the fight's end, then drops the skins and bounces that have ended by `time`. */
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
    // A cast is watched until its last landing has been read.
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

  /** A cast: if a step of its ability stuns, the ticks that step lands on. */
  private cast(unit: number, aims: Extract<CombatEvent, { type: 'cast' }>['aims'], name: string): void {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    const ability = unitId === undefined ? null : abilityOf(unitId);
    if (ability === null || ability.name !== name) return;
    const lands: number[] = [];
    for (const aim of aims) {
      const step = ability.steps[aim.step];
      if (aim.side !== 'enemy' || step === undefined || !('effects' in step) || !step.effects.some((effect) => effect.kind === 'stun')) continue;
      // A hex selector's units are those its damage or poison reaches as it lands on their hexes.
      for (const at of [...aim.units, ...aim.hexes]) for (let hit = 0; hit < aim.hits; hit++) lands.push(at.landTick + hit * aim.hitGap);
    }
    if (lands.length > 0) this.stuns.push({ source: unit, lands, last: Math.max(...lands) });
  }

  /** A hit from `source` on `target`: a stun of its watched cast landing on an iron skin bounces off, once. */
  private hit(source: number, target: number, tick: number): void {
    if (!this.stuns.some((c) => c.source === source && c.lands.includes(tick))) return;
    const skin = this.at(target, tick);
    if (skin === null || skin.until <= tick) return;
    if (this.bounces.some((b) => b.unit === target && b.source === source && b.start === tick)) return;
    this.bounces.push({ start: tick, end: tick + ticks(Math.max(IRON_LOOKS.bounce.ringSeconds, 0.6)), unit: target, source, seed: tick * 17 + target });
  }

  /** A cast interrupted in its wind-up lands nothing. */
  private drop(unit: number): void {
    for (let i = this.stuns.length - 1; i >= 0; i--) if (this.stuns[i]!.source === unit) this.stuns.splice(i, 1);
  }
}
