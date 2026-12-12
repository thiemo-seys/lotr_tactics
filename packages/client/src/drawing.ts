import type { Playback } from './playback.js';

const SWAPS_PER_FRAME = 3;

export class Redraws {
  private changed = true;
  private fight: Playback | null = null;
  private time = -1;

  change(): void {
    this.changed = true;
  }

  due(fight: Playback | null, idlers: number, still: boolean, starUps = false, ambient = false): boolean {
    const moving = fight !== this.fight || (fight !== null && fight.poseTime !== this.time) || (idlers > 0 && !still) || starUps || (ambient && !still);
    if (!moving && !this.changed) return false;
    this.changed = false;
    this.fight = fight;
    this.time = fight === null ? -1 : fight.poseTime;
    return true;
  }
}

export class ModelSwaps {
  private seen = -1;

  due(ready: boolean, loaded: number): boolean {
    return ready && loaded !== this.seen;
  }

  swapIn<V>(loaded: number, views: Iterable<V>, swap: (view: V) => boolean): number {
    let swaps = 0;
    for (const view of views) {
      if (swap(view) && ++swaps === SWAPS_PER_FRAME) return swaps;
    }
    this.seen = loaded;
    return swaps;
  }
}
