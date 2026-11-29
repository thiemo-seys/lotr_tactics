// The play page's loading screen (docs/game-spec.md section 12, Loading): what it waits for before a
// game is shown, so the board doesn't open on pawns, a bare background and empty cards while the
// models, the arena and the art arrive. No Three.js or DOM, so it can be tested.

/** How much of something has loaded, or failed for good: `done` of `total` parts. */
export interface Progress {
  readonly done: number;
  readonly total: number;
}

/**
 * How long the screen waits without anything new settling before it gives up and shows the game, in
 * seconds, in case a request never ends. What hasn't loaded then is drawn as it would be anyway: a
 * pawn for a unit, the background for the arena.
 */
export const LOAD_STALL_SECONDS = 15;

/** Parts added together. */
export function addProgress(...parts: readonly Progress[]): Progress {
  let done = 0;
  let total = 0;
  for (const part of parts) {
    done += Math.min(part.done, part.total);
    total += part.total;
  }
  return { done, total };
}

/** How far along it is, from 0 to 1; 1 when there is nothing to load. */
export function shareOf(progress: Progress): number {
  return progress.total === 0 ? 1 : Math.min(progress.done / progress.total, 1);
}

/** What the screen says under its bar, with the share loaded as a whole percent. */
export function loadingCaption(progress: Progress): string {
  return `Gathering the armies of Middle-earth… ${Math.floor(100 * shareOf(progress))}%`;
}

/**
 * Whether a game can be shown yet. It can once everything has settled, or once nothing new has for
 * LOAD_STALL_SECONDS of the time the screen was up; from then on it always can, so the screen never
 * comes back, as when a unit's 2★ model loads in a game.
 */
export class LoadingGate {
  private open = false;
  /** How much had settled when the gate was last asked, and for how long since it changed the screen has been up. */
  private seen = -1;
  private stalled = 0;

  /**
   * Whether a game can be shown, with this much loaded, asked each frame a game is waiting to be
   * shown, with the seconds since the last frame.
   */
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
