export interface Progress {
  readonly done: number;
  readonly total: number;
}

export const LOAD_STALL_SECONDS = 15;

export function addProgress(...parts: readonly Progress[]): Progress {
  let done = 0;
  let total = 0;
  for (const part of parts) {
    done += Math.min(part.done, part.total);
    total += part.total;
  }
  return { done, total };
}

export function shareOf(progress: Progress): number {
  return progress.total === 0 ? 1 : Math.min(progress.done / progress.total, 1);
}

export function loadingCaption(progress: Progress): string {
  return `Gathering the armies of Middle-earth… ${Math.floor(100 * shareOf(progress))}%`;
}

export class LoadingGate {
  private open = false;
  private seen = -1;
  private stalled = 0;

  passes(progress: Progress, seconds: number): boolean {
    if (this.open) return true;
    if (progress.done >= progress.total) return (this.open = true);
    if (progress.done !== this.seen) {
      this.seen = progress.done;
      this.stalled = 0;
    } else this.stalled += seconds;
    if (this.stalled >= LOAD_STALL_SECONDS) {
      console.warn(`Loading stalled at ${progress.done} of ${progress.total}, so the game is shown without the rest.`);
      this.open = true;
    }
    return this.open;
  }
}
