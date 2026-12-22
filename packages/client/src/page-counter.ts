import { gameKind, type GameKind } from '@lotr-tactics/server';
import { FPS_STEPS, LOAD_SECONDS, bucketOf, type PageCount, type PageCountName, type PageCounts, type PageKind } from '@lotr-tactics/server/stats';

export const FPS_WINDOW_MS = 60_000;
const LONGEST_GAP_MS = 1000;
const MOST_OF_ONE = 200;

export interface PageMoment {
  readonly loading: boolean;
  readonly capped: boolean;
  readonly game: GameKind | 'practice' | null;
}

export interface Visit {
  readonly seen: boolean;
  readonly played: boolean;
}

export function kindOfGame(seats: readonly { readonly kind: string }[], firstGame: boolean, practice: boolean): GameKind | 'practice' {
  return practice ? 'practice' : gameKind(seats.filter((seat) => seat.kind === 'person').length, firstGame);
}

export class PageCounter {
  private counts = new Map<string, PageCount>();
  private game: PageMoment['game'] = null;
  private played: boolean;
  private loaded = false;
  private waited = 0;
  private lastFrame: number | null = null;
  private window: { from: number; frames: number } | null = null;

  constructor(
    private readonly version: string,
    visit: Visit,
  ) {
    this.played = visit.played;
    if (!visit.seen) this.add('visit');
  }

  add(name: PageCountName): void {
    if (this.game === 'practice') return;
    const kind: PageKind = this.game ?? 'menu';
    const key = `${kind}/${name}`;
    const count = Math.min((this.counts.get(key)?.count ?? 0) + 1, MOST_OF_ONE);
    this.counts.set(key, { kind, name, count });
  }

  frame(now: number, { loading, capped, game }: PageMoment): boolean {
    const gap = this.lastFrame === null ? 0 : now - this.lastFrame;
    this.lastFrame = now;
    this.game = game;
    if (loading) this.waited += Math.min(gap, LONGEST_GAP_MS);
    const playing = !loading && game !== null;
    this.countFps(now, playing && !capped && gap <= LONGEST_GAP_MS);
    if (!playing || game === 'practice') return false;
    if (!this.loaded) {
      this.loaded = true;
      this.add(`load:${bucketOf(this.waited / 1000, LOAD_SECONDS)}`);
    }
    if (this.played) return false;
    this.played = true;
    this.add('visit-played');
    return true;
  }

  take(): PageCounts | null {
    if (this.counts.size === 0) return null;
    const counts = [...this.counts.values()];
    this.counts = new Map();
    return { version: this.version, counts };
  }

  private countFps(now: number, steady: boolean): void {
    if (!steady) {
      this.window = null;
      return;
    }
    this.window ??= { from: now, frames: -1 };
    this.window.frames++;
    const elapsed = now - this.window.from;
    if (elapsed < FPS_WINDOW_MS) return;
    this.add(`fps:${bucketOf((1000 * this.window.frames) / elapsed, FPS_STEPS)}`);
    this.window = { from: now, frames: 0 };
  }
}
