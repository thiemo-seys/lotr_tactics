import { TICKS_PER_SECOND, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { abilityLook, abilityOf, damageTypeOf } from './ability-looks.js';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { TETHER_LOOKS } from './tether-looks.js';
import { TRAIT_COLOURS } from './traits.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export const SAGE_COLOUR = Number.parseInt(TRAIT_COLOURS.sage.slice(1), 16);

export interface PullLine extends Timed {
  readonly source: number;
  readonly target: number;
  readonly colour: number;
  readonly snap: boolean;
}

export interface Wisp extends Timed {
  readonly from: number;
  readonly to: number;
  readonly colour: number;
}

export interface ManaChunk extends Timed {
  readonly unit: number;
  readonly lost: number;
}

export interface DespairMark extends Timed {
  readonly unit: number;
}

export interface FeedThread extends Timed {
  readonly unit: number;
  readonly target: number;
  readonly amount: number;
  readonly seed: number;
}

export interface FeedState {
  head: number;
  strength: number;
  burst: number;
}

export interface FedGlow {
  amount: number;
  strength: number;
}

interface PendingPull {
  readonly caster: number;
  readonly castTick: number;
  readonly release: number;
  readonly target: number;
  readonly colour: number;
}

export class Tethers {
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

  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    this.settle(this.playback.combat.tick);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  pullReach(line: PullLine, time = this.playback.time): number {
    if (!line.snap) return 1;
    const age = time - line.start;
    const reach = ticks(TETHER_LOOKS.pull.reach);
    return age < reach ? easeOut(age / reach) : 1 - smooth((age - reach) / ticks(TETHER_LOOKS.pull.snap));
  }

  wispShare(wisp: Wisp, time = this.playback.time): number {
    if (this.still || time < wisp.start || time >= wisp.end) return -1;
    return clamp01((time - wisp.start) / (wisp.end - wisp.start));
  }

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

  despairInto(out: { grow: number; bob: number }, mark: DespairMark, time = this.playback.time): { grow: number; bob: number } {
    const span = ticks(TETHER_LOOKS.despair.grow);
    out.grow = easeOut((time - mark.start) / span) * (1 - smooth((time - (mark.end - span)) / span));
    out.bob = this.still ? 0 : Math.sin(((time - mark.start) / T) * TETHER_LOOKS.despair.rate * 2 * Math.PI);
    return out;
  }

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

  fedInto(out: FedGlow, unit: number, time = this.playback.time): FedGlow {
    out.amount = 0;
    out.strength = 0;
    const { seconds, glow } = TETHER_LOOKS.feed;
    for (let i = 0; i < this.feeds.length; i++) {
      const f = this.feeds[i]!;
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
        const end = e.expiresTick ?? Infinity;
        const mark = this.despairs.find((d) => d.unit === e.target && d.end > e.tick);
        if (mark === undefined) this.despairs.push({ start: e.tick, end, unit: e.target });
        else mark.end = Math.max(mark.end, end);
        break;
      }
      case 'feed': {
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

  private cast(e: CastEvent): void {
    for (const aim of e.aims) {
      if (aim.delivery !== 'pull') continue;
      const colour = this.colourOf(e.unit);
      for (const u of aim.units) this.pending.push({ caster: e.unit, castTick: e.tick, release: e.releaseTick, target: u.unit, colour });
    }
  }

  private death(unit: number, tick: number): void {
    for (let i = 0; i < this.pending.length; i++) if (this.pending[i]!.caster === unit && this.pending[i]!.release >= tick) this.pending.splice(i--, 1);
    for (const line of this.pulls) if (line.source === unit || line.target === unit) line.end = Math.max(line.start, Math.min(line.end, tick));
    const fade = ticks(TETHER_LOOKS.despair.grow);
    for (const mark of this.despairs) if (mark.unit === unit) mark.end = Math.max(mark.start, Math.min(mark.end, tick + fade));
  }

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

  private colourOf(unit: number): number {
    const unitId = this.playback.combat.state.units[unit]?.unitId;
    return unitId === undefined ? SAGE_COLOUR : abilityLook(unitId, damageTypeOf(abilityOf(unitId))).colour;
  }
}

function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const mark = list[i]!;
    if (mark.end > time && mark.end > mark.start) list[kept++] = mark;
  }
  list.length = kept;
}
