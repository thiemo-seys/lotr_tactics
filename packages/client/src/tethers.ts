// Roster slice B's marks in a fight (docs/viewer-spec.md section 5, Pulls, drains, Despair and
// feeding): which are live at a display time and how far through they are. Effects (effects.ts)
// keeps one and updates it as it reads the fight's events; fx-tethers.ts draws it, and the labels
// show its chunks of mana. Each mark is a function of display time, and on frames between ticks
// this allocates nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { abilityLook, abilityOf, damageTypeOf } from './ability-looks.js';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { TETHER_LOOKS } from './tether-looks.js';
import { TRAIT_COLOURS } from './traits.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** The Sage trait's colour, which its thread of light is drawn in. */
export const SAGE_COLOUR = Number.parseInt(TRAIT_COLOURS.sage.slice(1), 16);

/**
 * A pull's chain from the caster's hand to the unit (section 5, Pull): from the release to the
 * unit's arrival for a `displace` of kind `pull`; or, with no such event, reaching it and snapping
 * back (`snap`).
 */
export interface PullLine extends Timed {
  readonly source: number;
  readonly target: number;
  readonly colour: number;
  readonly snap: boolean;
}

/** A drain's wisp, from the unit that lost the mana to the caster (section 5, Mana drain). */
export interface Wisp extends Timed {
  readonly from: number;
  readonly to: number;
  readonly colour: number;
}

/** The pale chunk after a unit's mana bar for the mana a drain took, which holds and drains. */
export interface ManaChunk extends Timed {
  readonly unit: number;
  readonly lost: number;
}

/** The broken circlet over a unit in Despair, while it lasts (section 5, Despair). */
export interface DespairMark extends Timed {
  readonly unit: number;
}

/** A Sage's thread of light to the unit it fed (section 5, Feeding the carry); faint when `amount` is 0. */
export interface FeedThread extends Timed {
  /** The Sage. */
  readonly unit: number;
  readonly target: number;
  readonly amount: number;
  /** Scatters each thread's motes its own way. */
  readonly seed: number;
}

/** A thread at a moment (`feedInto`). */
export interface FeedState {
  /** How far its head has run from the Sage to the fed unit, from 0 to 1. */
  head: number;
  /** How bright it is, from 0 to 1: lower for a feed of nothing, fading once it has arrived. */
  strength: number;
  /** How far the burst at the fed unit's mana bar is, from 0 as it arrives to 1; −1 when there is none. */
  burst: number;
}

/** The mana a unit's bar glows for after a feed (`fedInto`), and how strongly. */
export interface FedGlow {
  amount: number;
  strength: number;
}

/** A pull still to come: its cast's aim, until its release shows whether the unit was moved. */
interface PendingPull {
  readonly caster: number;
  readonly castTick: number;
  readonly release: number;
  readonly target: number;
  readonly colour: number;
}

export class Tethers {
  /** Reduced motion: no wisp, motes or bobbing; the chain, the chunk, the circlet and the thread stay. */
  still = false;
  readonly pulls: PullLine[] = [];
  readonly wisps: Wisp[] = [];
  readonly chunks: ManaChunk[] = [];
  readonly despairs: DespairMark[] = [];
  readonly feeds: FeedThread[] = [];
  private readonly lists: readonly Timed[][] = [this.pulls, this.wisps, this.chunks, this.despairs, this.feeds];
  private readonly pending: PendingPull[] = [];
  private read = 0;
  private seeds = 0;

  constructor(readonly playback: Playback) {}

  /** Reads the events of the ticks processed since the last call, and drops the marks that have ended. */
  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    this.settle(this.playback.combat.tick);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /**
   * How far a pull's chain reaches from the caster's hand towards the unit at `time`, from 0 to 1: all
   * the way while it drags the unit; for one that moved nothing, out and back.
   */
  pullReach(line: PullLine, time = this.playback.time): number {
    if (!line.snap) return 1;
    const age = time - line.start;
    const reach = ticks(TETHER_LOOKS.pull.reach);
    return age < reach ? easeOut(age / reach) : 1 - smooth((age - reach) / ticks(TETHER_LOOKS.pull.snap));
  }

  /** How far a drain's wisp has flown at `time`, from 0 to 1; −1 when it doesn't show, as under reduced motion. */
  wispShare(wisp: Wisp, time = this.playback.time): number {
    if (this.still || time < wisp.start || time >= wisp.end) return -1;
    return clamp01((time - wisp.start) / (wisp.end - wisp.start));
  }

  /** The mana a unit's chunk after its mana bar shows at `time`: what drains took, held, then draining. */
  manaLost(unit: number, time = this.playback.time): number {
    const hold = ticks(TETHER_LOOKS.drain.hold);
    const drain = ticks(TETHER_LOOKS.drain.seconds);
    let total = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i]!;
      const age = time - c.start;
      if (c.unit !== unit || age < 0) continue;
      total += c.lost * (age < hold ? 1 : 1 - clamp01((age - hold) / drain));
    }
    return total;
  }

  /**
   * How big a Despair circlet is at `time`, from 0 as it comes to 1 and back to 0 as it ends, and
   * how far it has sunk or risen, from −1 to 1 (0 under reduced motion).
   */
  despairInto(out: { grow: number; bob: number }, mark: DespairMark, time = this.playback.time): { grow: number; bob: number } {
    const span = ticks(TETHER_LOOKS.despair.grow);
    out.grow = easeOut((time - mark.start) / span) * (1 - smooth((time - (mark.end - span)) / span));
    out.bob = this.still ? 0 : Math.sin(((time - mark.start) / T) * TETHER_LOOKS.despair.rate * 2 * Math.PI);
    return out;
  }

  /** Where a Sage's thread is at `time`: how far its head has run, how bright it is, and its burst. */
  feedInto(out: FeedState, thread: FeedThread, time = this.playback.time): FeedState {
    const { seconds, fade, faint } = TETHER_LOOKS.feed;
    const age = time - thread.start;
    const run = ticks(seconds);
    out.head = clamp01(age / run);
    const fading = clamp01((age - run) / ticks(fade));
    out.strength = age < 0 ? 0 : (thread.amount > 0 ? 1 : faint) * (1 - fading);
    out.burst = thread.amount > 0 && age >= run ? fading : -1;
    return out;
  }

  /** The mana a unit was just fed, which glows on its bar, and how strongly, at `time`; none gives 0. */
  fedInto(out: FedGlow, unit: number, time = this.playback.time): FedGlow {
    out.amount = 0;
    out.strength = 0;
    const { seconds, glow } = TETHER_LOOKS.feed;
    for (let i = 0; i < this.feeds.length; i++) {
      const f = this.feeds[i]!;
      // It glows as the thread arrives, when the bar has the mana.
      const age = time - f.start - ticks(seconds);
      if (f.target !== unit || f.amount <= 0 || age < 0 || age >= ticks(glow)) continue;
      const strength = 1 - age / ticks(glow);
      if (strength > out.strength) {
        out.amount = f.amount;
        out.strength = strength;
      }
    }
    return out;
  }

  private record(e: CombatEvent): void {
    switch (e.type) {
      case 'cast':
        this.cast(e);
        break;
      case 'displace': {
        if (e.kind !== 'pull') break;
        const i = this.pending.findIndex((p) => p.caster === e.source && p.target === e.unit && p.release === e.tick);
        const colour = i < 0 ? this.colourOf(e.source) : this.pending[i]!.colour;
        if (i >= 0) this.pending.splice(i, 1);
        this.pulls.push({ start: e.tick, end: Math.max(e.arriveTick, e.tick + 1), source: e.source, target: e.unit, colour, snap: false });
        break;
      }
      case 'drain': {
        const { hold, seconds, wisp } = TETHER_LOOKS.drain;
        this.chunks.push({ start: e.tick, end: e.tick + ticks(hold + seconds), unit: e.target, lost: e.amount });
        this.wisps.push({ start: e.tick, end: e.tick + ticks(wisp), from: e.target, to: e.source, colour: this.colourOf(e.source) });
        break;
      }
      case 'status': {
        if (e.status !== 'despair') break;
        // Despair that comes while one lasts carries it on.
        const end = e.expiresTick ?? Infinity;
        const mark = this.despairs.find((d) => d.unit === e.target && d.end > e.tick);
        if (mark === undefined) this.despairs.push({ start: e.tick, end, unit: e.target });
        else mark.end = Math.max(mark.end, end);
        break;
      }
      case 'feed': {
        // Kept until the thread has faded and the bar's glow has gone.
        const { seconds, fade, glow } = TETHER_LOOKS.feed;
        this.feeds.push({ start: e.tick, end: e.tick + ticks(seconds + Math.max(fade, glow)), unit: e.unit, target: e.target, amount: e.amount, seed: this.seeds++ });
        break;
      }
      case 'interrupt':
        for (let i = 0; i < this.pending.length; i++) if (this.pending[i]!.caster === e.unit && this.pending[i]!.castTick === e.castTick) this.pending.splice(i--, 1);
        break;
      case 'death':
        this.death(e.unit, e.tick);
        break;
      case 'end':
        for (let i = 0; i < this.pending.length; i++) if (this.pending[i]!.release > e.tick) this.pending.splice(i--, 1);
        break;
      default:
        break;
    }
  }

  /** A cast with a pull: each unit it aims to pull waits for its release (`settle`). */
  private cast(e: CastEvent): void {
    for (const aim of e.aims) {
      if (aim.delivery !== 'pull') continue;
      const colour = this.colourOf(e.unit);
      for (const u of aim.units) this.pending.push({ caster: e.unit, castTick: e.tick, release: e.releaseTick, target: u.unit, colour });
    }
  }

  /**
   * A unit died on `tick`: a pull it was to make never comes, its chains end, and its circlet goes
   * over the circlet's `grow`, as a silence's seal does.
   */
  private death(unit: number, tick: number): void {
    for (let i = 0; i < this.pending.length; i++) if (this.pending[i]!.caster === unit && this.pending[i]!.release >= tick) this.pending.splice(i--, 1);
    for (const line of this.pulls) if (line.source === unit || line.target === unit) line.end = Math.max(line.start, Math.min(line.end, tick));
    const fade = ticks(TETHER_LOOKS.despair.grow);
    for (const mark of this.despairs) if (mark.unit === unit) mark.end = Math.max(mark.start, Math.min(mark.end, tick + fade));
  }

  /**
   * Pulls whose release has come with no `displace` event for their unit, which was next to the
   * caster already, Large, missed or shrugged it off: the chain reaches it and snaps back. Not for a
   * unit dead by then.
   */
  private settle(tick: number): void {
    for (let i = 0; i < this.pending.length; i++) {
      const p = this.pending[i]!;
      if (p.release > tick) continue;
      this.pending.splice(i--, 1);
      const { death } = this.playback.history(p.target);
      if (death !== null && death <= p.release) continue;
      const { reach, snap } = TETHER_LOOKS.pull;
      this.pulls.push({ start: p.release, end: p.release + ticks(reach + snap), source: p.caster, target: p.target, colour: p.colour, snap: true });
    }
  }

  /** The colour of a unit's ability. */
  private colourOf(unit: number): number {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    return unitId === undefined ? SAGE_COLOUR : abilityLook(unitId, damageTypeOf(abilityOf(unitId))).colour;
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
