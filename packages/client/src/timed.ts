import type { Timed } from './effect-types.js';

export function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const effect = list[i]!;
    if (effect.end > time && effect.end > effect.start) list[kept++] = effect;
  }
  list.length = kept;
}
