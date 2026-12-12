// Eruption (docs/viewer-spec.md section 5, Summons, Eruption): a summon an ability or a trait makes
// comes up out of the ground on its hex inside a roaring column of fire that bursts up and falls back,
// the hex's seams white-hot and cooling, embers and rocks thrown up, and it glowing from the fire and
// cooling. Effects (effects.ts) keeps one and passes it each event as it reads it; fx-eruption.ts
// draws the fire, and the scene hides the summon until it shows, raises it and makes it glow as
// `bodyInto` says. Each eruption is a function of display time, and on frames between ticks this
// allocates nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { ERUPTION_LOOKS } from './eruption-looks.js';
import { hexToWorld } from './layout.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** A summon's eruption, from when its column bursts up (`start`) to when its smoke has gone. */
export interface Eruption extends Timed {
  /** The summon, and the unit that made it. */
  readonly unit: number;
  readonly owner: number;
  /** The tick of its `spawn` event. */
  readonly spawned: number;
  /** Where it comes up. */
  readonly x: number;
  readonly z: number;
  readonly seed: number;
}

/** What the scene does to a summon's body as it erupts (`bodyInto`). */
export interface EruptionBody {
  /** Whether it shows yet: not until it is just inside the column. */
  shown: boolean;
  /** Whether its label shows: once it has risen. */
  label: boolean;
  /** How far below the ground it is, as a negative height; 0 once it has risen. */
  depth: number;
  /** How hot it glows, from 1 as it comes to 0 as it has cooled. */
  heat: number;
}

/** How long an eruption lasts from its start: until its smoke has gone. */
const LASTS = ticks(Math.max(ERUPTION_LOOKS.smoke.after + ERUPTION_LOOKS.smoke.seconds, ERUPTION_LOOKS.seams.cool, ERUPTION_LOOKS.firelight.fade));

export class Eruptions {
  /** Each eruption, live or still to come. */
  readonly list: Eruption[] = [];
  /** Whether reduced motion is on, as Effects last pruned. */
  still = false;

  /** Reads an event: a `spawn` of a summon an ability or a trait made erupts, each of its maker's summons that tick a moment after the one before. */
  event(e: CombatEvent): void {
    if (e.type !== 'spawn' || !e.summon || e.owner === null) return;
    let before = 0;
    for (const other of this.list) if (other.owner === e.owner && other.spawned === e.tick) before++;
    const start = e.tick + ticks(before * ERUPTION_LOOKS.stagger);
    const { x, z } = hexToWorld(e.hex);
    this.list.push({ start, end: start + LASTS, unit: e.unit, owner: e.owner, spawned: e.tick, x, z, seed: e.unit * 31 + e.tick });
  }

  /** The eruption of `unit` live at `time`, or null. A summon has one at most, from its spawn. */
  at(unit: number, time: number): Eruption | null {
    for (let i = 0; i < this.list.length; i++) {
      const eruption = this.list[i]!;
      if (eruption.unit === unit && time < eruption.end) return eruption;
    }
    return null;
  }

  /** What `unit`'s eruption does to its body at `time`, into `out`; false if it has none, so the body is as it would be. */
  bodyInto(out: EruptionBody, unit: number, time: number): boolean {
    const eruption = this.at(unit, time);
    if (eruption === null) return false;
    const { rise, heat } = ERUPTION_LOOKS;
    const age = (time - eruption.start) / T;
    out.shown = age >= (this.still ? 0 : rise.shows);
    out.label = age >= (this.still ? 0 : rise.seconds);
    out.depth = this.still || age >= rise.seconds ? 0 : -rise.depth * (1 - easeOut(Math.max(0, age) / rise.seconds));
    out.heat = age < 0 ? 0 : heat.strength * (1 - smooth((age - rise.seconds - heat.hold) / heat.cool));
    return true;
  }

  /** Drops the eruptions that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    prune(this.list, time);
  }
}
