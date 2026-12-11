// Lists of effects that last a while (effect-types.ts, Timed), as effects.ts and its parts keep
// them. No Three.js and no DOM.

import type { Timed } from './effect-types.js';

/** Drops the effects that have ended by `time`, or never start (cut short before they did), in place, so the list stays the same array. */
export function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const effect = list[i]!;
    if (effect.end > time && effect.end > effect.start) list[kept++] = effect;
  }
  list.length = kept;
}
