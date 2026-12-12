import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { abilityLook, abilityOf, damageTypeOf } from './ability-looks.js';
import { clamp01, easeOut, smooth } from './easing.js';
import type { HitStop, Timed } from './effect-types.js';
import { GRACE_LOOKS } from './grace-looks.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface Gem extends Timed {
  readonly unit: number;
  out: number;
}

export interface GraceFall extends Timed {
  readonly unit: number;
  readonly colour: number;
}

export interface Save extends Timed {
  readonly unit: number;
  readonly source: number;
  heal: number;
  readonly seed: number;
}

export interface GemState {
  grow: number;
  glint: number;
}

export class Graces {
  still = false;
  readonly gems: Gem[] = [];
  readonly falls: GraceFall[] = [];
  readonly saves: Save[] = [];
  private readonly lists: readonly Timed[][] = [this.gems, this.falls, this.saves];
  private awaiting: Save | null = null;
  private read = 0;
  private seeds = 0;

  constructor(
    readonly playback: Playback,
    private readonly hitStops: HitStop[],
    private readonly hitStopTicks: number,
  ) {}

  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  gemInto(out: GemState, gem: Gem, time = this.playback.time): GemState {
    const { grow, glint, rate } = GRACE_LOOKS.gem;
    const going = gem.out <= 0 ? (time < gem.end ? 1 : 0) : 1 - smooth((time - (gem.end - gem.out)) / gem.out);
    out.grow = easeOut((time - gem.start) / ticks(grow)) * going;
    const wave = this.still ? 0 : 0.5 - 0.5 * Math.cos(((time - gem.start) / T) * rate * 2 * Math.PI);
    out.glint = glint[0] + (glint[1] - glint[0]) * wave;
    return out;
  }

  fallShare(fall: GraceFall, time = this.playback.time): number {
    if (this.still || time < fall.start || time >= fall.end) return -1;
    return clamp01((time - fall.start) / (fall.end - fall.start));
  }

  burstShare(save: Save, time = this.playback.time): number {
    const age = time - save.start;
    const span = ticks(GRACE_LOOKS.save.seconds);
    return age < 0 || age >= span ? -1 : age / span;
  }

  healHeld(unit: number, time = this.playback.time): number {
    const { hold, fill } = GRACE_LOOKS.save;
    let held = 0;
    for (let i = 0; i < this.saves.length; i++) {
      const save = this.saves[i]!;
      const age = time - save.start;
      if (save.unit !== unit || save.heal <= 0 || age < 0) continue;
      held += save.heal * (1 - smooth((age - ticks(hold)) / ticks(fill)));
    }
    return held;
  }

  private record(e: CombatEvent): void {
    const save = this.awaiting;
    this.awaiting = null;
    switch (e.type) {
      case 'status': {
        if (e.status !== 'grace') break;
        const end = e.expiresTick ?? Infinity;
        const gem = this.gems.find((g) => g.unit === e.target && g.end > e.tick && g.out > 0);
        if (gem === undefined) this.gems.push({ start: e.tick, end, unit: e.target, out: ticks(GRACE_LOOKS.gem.fade) });
        else gem.end = Math.max(gem.end, end);
        this.falls.push({ start: e.tick, end: e.tick + ticks(GRACE_LOOKS.fall.seconds), unit: e.target, colour: this.colourOf(e.source) });
        break;
      }
      case 'damage': {
        if (e.savedBy === null) break;
        for (const gem of this.gems) {
          if (gem.unit !== e.target || gem.end <= e.tick) continue;
          gem.end = e.tick;
          gem.out = 0;
        }
        const { seconds, hold, fill } = GRACE_LOOKS.save;
        const next: Save = { start: e.tick, end: e.tick + ticks(Math.max(seconds, hold + fill)), unit: e.target, source: e.savedBy, heal: 0, seed: this.seeds++ };
        this.saves.push(next);
        this.awaiting = next;
        this.hitStops.push({ start: e.tick, end: e.tick + 2 * this.hitStopTicks, units: [e.target] });
        break;
      }
      case 'heal':
        if (save !== null && e.tick === save.start && e.target === save.unit && e.source === save.source) save.heal = e.amount;
        break;
      case 'death': {
        const shrink = ticks(GRACE_LOOKS.gem.grow);
        for (const gem of this.gems) {
          if (gem.unit !== e.unit || gem.end <= e.tick) continue;
          gem.end = Math.max(gem.start, Math.min(gem.end, e.tick + shrink));
          gem.out = shrink;
        }
        break;
      }
      default:
        break;
    }
  }

  private colourOf(unit: number): number {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    return abilityLook(unitId ?? '', damageTypeOf(unitId === undefined ? null : abilityOf(unitId))).colour;
  }
}
