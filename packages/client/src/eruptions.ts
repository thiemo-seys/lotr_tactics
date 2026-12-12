import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { ERUPTION_LOOKS } from './eruption-looks.js';
import { hexToWorld } from './layout.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface Eruption extends Timed {
  readonly unit: number;
  readonly owner: number;
  readonly spawned: number;
  readonly x: number;
  readonly z: number;
  readonly seed: number;
}

export interface EruptionBody {
  shown: boolean;
  label: boolean;
  depth: number;
  heat: number;
}

const LASTS = ticks(Math.max(ERUPTION_LOOKS.smoke.after + ERUPTION_LOOKS.smoke.seconds, ERUPTION_LOOKS.seams.cool, ERUPTION_LOOKS.firelight.fade));

export class Eruptions {
  readonly list: Eruption[] = [];
  still = false;

  event(e: CombatEvent): void {
    if (e.type !== 'spawn' || !e.summon || e.owner === null) return;
    let before = 0;
    for (const other of this.list) if (other.owner === e.owner && other.spawned === e.tick) before++;
    const start = e.tick + ticks(before * ERUPTION_LOOKS.stagger);
    const { x, z } = hexToWorld(e.hex);
    this.list.push({ start, end: start + LASTS, unit: e.unit, owner: e.owner, spawned: e.tick, x, z, seed: e.unit * 31 + e.tick });
  }

  at(unit: number, time: number): Eruption | null {
    for (let i = 0; i < this.list.length; i++) {
      const eruption = this.list[i]!;
      if (eruption.unit === unit && time < eruption.end) return eruption;
    }
    return null;
  }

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

  prune(time: number, still: boolean): void {
    this.still = still;
    prune(this.list, time);
  }
}
