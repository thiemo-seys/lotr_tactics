// Roster slice C's Grace and the save in a fight (docs/viewer-spec.md section 5, Grace and the save):
// which marks are live at a display time and how far through they are. Effects (effects.ts) keeps
// one and updates it as it reads the fight's events; fx-graces.ts draws it, and the labels hold back
// the Grace's heal as it fills the health bar from its sliver. Each mark is a function of display
// time, and on frames between ticks this allocates nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { abilityLook, abilityOf, damageTypeOf } from './ability-looks.js';
import { clamp01, easeOut, smooth } from './easing.js';
import type { HitStop, Timed } from './effect-types.js';
import { GRACE_LOOKS } from './grace-looks.js';
import type { Playback } from './playback.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/**
 * The Evenstar's gem at a unit's chest, from its Grace's `status` event until its expiry, a save or
 * the unit's death; a newer Grace keeps it, to the newer one's expiry.
 */
export interface Gem extends Timed {
  readonly unit: number;
  /** How long it takes to go, in ticks, ending at `end`: a fade as it expires, a shrink as its unit dies, none as a save breaks it. */
  out: number;
}

/** The fall of light onto a unit as Grace lands on it, in the ability's colour. */
export interface GraceFall extends Timed {
  readonly unit: number;
  readonly colour: number;
}

/** A save: the burst of rays from the unit's chest, and the Grace's heal, which fills its bar from the sliver. */
export interface Save extends Timed {
  readonly unit: number;
  /** The unit whose Grace saved it. */
  readonly source: number;
  /** The Grace's heal, from the `heal` event after the save; 0 with none, as at Grip. */
  heal: number;
  /** Scatters each burst's sparks its own way. */
  readonly seed: number;
}

/** A gem at a moment (`gemInto`). */
export interface GemState {
  /** How big it is, from 0 as it comes or goes to 1. */
  grow: number;
  /** How strongly its glow glints, from GRACE_LOOKS.gem.glint[0] to [1]; steady under reduced motion. */
  glint: number;
}

export class Graces {
  /** Reduced motion: no glint, no fall of light and no hit-stop; the gem and the save's rays and sparks stay. */
  still = false;
  readonly gems: Gem[] = [];
  readonly falls: GraceFall[] = [];
  readonly saves: Save[] = [];
  private readonly lists: readonly Timed[][] = [this.gems, this.falls, this.saves];
  /** A save just read, waiting for the Grace's heal, which is the event right after it. */
  private awaiting: Save | null = null;
  private read = 0;
  private seeds = 0;

  /** `hitStops` is Effects' list, which the save's hit-stop joins (effects.ts, poseTime). */
  constructor(
    readonly playback: Playback,
    private readonly hitStops: HitStop[],
    private readonly hitStopTicks: number,
  ) {}

  /** Reads the events of the ticks processed since the last call, and drops the marks that have ended. */
  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** A gem's size and glint at `time`. */
  gemInto(out: GemState, gem: Gem, time = this.playback.time): GemState {
    const { grow, glint, rate } = GRACE_LOOKS.gem;
    const going = gem.out <= 0 ? (time < gem.end ? 1 : 0) : 1 - smooth((time - (gem.end - gem.out)) / gem.out);
    out.grow = easeOut((time - gem.start) / ticks(grow)) * going;
    const wave = this.still ? 0 : 0.5 - 0.5 * Math.cos(((time - gem.start) / T) * rate * 2 * Math.PI);
    out.glint = glint[0] + (glint[1] - glint[0]) * wave;
    return out;
  }

  /** How far the fall of light has come at `time`, from 0 above the unit to 1 at its chest; −1 when it doesn't show, as under reduced motion. */
  fallShare(fall: GraceFall, time = this.playback.time): number {
    if (this.still || time < fall.start || time >= fall.end) return -1;
    return clamp01((time - fall.start) / (fall.end - fall.start));
  }

  /** How far a save's burst of rays is at `time`, from 0 as it breaks to 1; −1 once it is over. */
  burstShare(save: Save, time = this.playback.time): number {
    const age = time - save.start;
    const span = ticks(GRACE_LOOKS.save.seconds);
    return age < 0 || age >= span ? -1 : age / span;
  }

  /**
   * The part of a unit's Grace heal its health bar doesn't show yet at `time` (section 5, The save):
   * all of it as the save comes, so the bar stops at its sliver, held while the hit's chunk holds,
   * then less and less as the bar fills.
   */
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
    // The Grace's heal comes right after its save, unless Grip stops it (sim-spec section 14).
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
        // The gem breaks into the burst at once.
        for (const gem of this.gems) {
          if (gem.unit !== e.target || gem.end <= e.tick) continue;
          gem.end = e.tick;
          gem.out = 0;
        }
        const { seconds, hold, fill } = GRACE_LOOKS.save;
        const next: Save = { start: e.tick, end: e.tick + ticks(Math.max(seconds, hold + fill)), unit: e.target, source: e.savedBy, heal: 0, seed: this.seeds++ };
        this.saves.push(next);
        this.awaiting = next;
        // A big moment's hit-stop on the unit, without the shake, as an execute's.
        this.hitStops.push({ start: e.tick, end: e.tick + 2 * this.hitStopTicks, units: [e.target] });
        break;
      }
      case 'heal':
        if (save !== null && e.tick === save.start && e.target === save.unit && e.source === save.source) save.heal = e.amount;
        break;
      case 'death': {
        // The gem goes with its unit, executed or not, shrinking away as a status mark does.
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

  /** The colour of a unit's ability. */
  private colourOf(unit: number): number {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    return abilityLook(unitId ?? '', damageTypeOf(unitId === undefined ? null : abilityOf(unitId))).colour;
  }
}

/** Drops the marks that have ended by `time`, in place, so the list stays the same array. */
function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const mark = list[i]!;
    if (mark.end > time && mark.end > mark.start) list[kept++] = mark;
  }
  list.length = kept;
}
