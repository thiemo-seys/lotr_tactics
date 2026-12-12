// What the performance stats count (docs/viewer-spec.md section 6, Performance stats): the frames a
// page runs and draws, how long each part of a frame takes, and what is shown for them. No Three.js
// and no DOM, so it can be tested; ui/perf-panel.ts reads the renderer and draws the panel.

/** A row of the stats panel: its label and value. */
export type StatRow = readonly [label: string, value: string];

/** How far back, in milliseconds, the frame rate and the worst frame look. */
export const RECENT_MS = 1000;
/** How far back, in milliseconds, the 1% low looks: long enough to hold a hundred frames at 30 fps. */
export const LOW_MS = 5000;
/** Frames kept for the graph of frame times. */
export const GRAPH_FRAMES = 96;
/** How much of each new frame's time goes into a part's running average. */
const SMOOTHING = 0.1;

/** One frame the page ran: when, how long since the frame before, and whether the scene drew it. */
interface Frame {
  readonly at: number;
  readonly ms: number;
  readonly drawn: boolean;
}

export interface FrameSummary {
  /** Frames run in the last second. */
  readonly fps: number;
  /** Of those, the frames the scene drew: it skips a frame where nothing on screen moves. */
  readonly drawn: number;
  /** The average and the longest time between frames in the last second, in milliseconds. */
  readonly averageMs: number;
  readonly worstMs: number;
  /** The 1% low of the last 5 seconds' frames (`lowFps`), or null before there are any. */
  readonly low: number | null;
}

/** The frames a page has run lately. */
export class FrameStats {
  private readonly frames: Frame[] = [];

  /** A frame run at `at`, `ms` after the one before, which the scene drew or not. */
  add(at: number, ms: number, drawn: boolean): void {
    this.frames.push({ at, ms, drawn });
    while (this.frames.length > 0 && this.frames[0]!.at <= at - LOW_MS) this.frames.shift();
  }

  /** Forgets every frame, as when the stats are switched on again. */
  clear(): void {
    this.frames.length = 0;
  }

  summary(now: number): FrameSummary {
    let fps = 0;
    let drawn = 0;
    let total = 0;
    let worstMs = 0;
    for (const frame of this.frames) {
      if (frame.at <= now - RECENT_MS) continue;
      fps++;
      if (frame.drawn) drawn++;
      total += frame.ms;
      worstMs = Math.max(worstMs, frame.ms);
    }
    return { fps, drawn, averageMs: fps === 0 ? 0 : total / fps, worstMs, low: lowFps(this.frames.map((f) => f.ms)) };
  }

  /** The times of the last frames, oldest first, for the graph. */
  graph(): number[] {
    return this.frames.slice(-GRAPH_FRAMES).map((f) => f.ms);
  }
}

/**
 * The 1% low: the frame rate of the slowest 1% of frames, at least one, from their average time.
 * Null for none.
 */
export function lowFps(times: readonly number[]): number | null {
  if (times.length === 0) return null;
  const slowest = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(times.length / 100)));
  const average = slowest.reduce((a, b) => a + b, 0) / slowest.length;
  return average <= 0 ? null : 1000 / average;
}

/** How each named part of a frame's work takes, as a running average in milliseconds. */
export class PartTimes {
  private readonly averages = new Map<string, number>();

  add(name: string, ms: number): void {
    const before = this.averages.get(name);
    this.averages.set(name, before === undefined ? ms : before + (ms - before) * SMOOTHING);
  }

  /** Each part's average, in the order the parts were first timed. */
  list(): { readonly name: string; readonly ms: number }[] {
    return [...this.averages].map(([name, ms]) => ({ name, ms }));
  }

  get(name: string): number | null {
    return this.averages.get(name) ?? null;
  }

  clear(): void {
    this.averages.clear();
  }
}

/** How a frame rate compares with what the screen could show: shown as a word as well as a colour. */
export type Pace = 'smooth' | 'uneven' | 'slow';

/** The frame rate the page aims for: the cap's when it is on, else 60. */
export function targetFps(capFps: number | null): number {
  return capFps ?? 60;
}

/** Smooth at 90% of the target or more, uneven from 60%, slow below. */
export function pace(fps: number, target: number): Pace {
  if (fps >= target * 0.9) return 'smooth';
  return fps >= target * 0.6 ? 'uneven' : 'slow';
}

/** A number of milliseconds as the panel shows it: one decimal below 100. */
export function formatMs(ms: number): string {
  return ms < 100 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}

/** A count as the panel shows it: 12 300 as "12.3k", 4 500 000 as "4.5M". */
export function formatCount(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 2 : 1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** Bytes as the panel shows them. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Times the parts of each frame a page runs. The page's frame loop calls `begin` when it runs a
 * frame, `lap` after each part, and `end`; while the stats are off, each is a check and nothing more.
 */
export class FrameProbe {
  on = false;
  readonly frames = new FrameStats();
  readonly parts = new PartTimes();
  private last: number | null = null;
  private mark = 0;
  private started = 0;
  private drewThisFrame = false;

  constructor(private readonly clock: () => number) {}

  /** The page runs a frame at `now`, the time the browser gave it. */
  begin(now: number): void {
    if (!this.on) return;
    this.started = now;
    this.mark = this.clock();
    this.drewThisFrame = false;
  }

  /** The part of the frame's work since the last mark is done. */
  lap(name: string): void {
    if (!this.on) return;
    const now = this.clock();
    this.parts.add(name, now - this.mark);
    this.mark = now;
  }

  /** The scene drew this frame. */
  drew(): void {
    this.drewThisFrame = true;
  }

  /** The frame is done. */
  end(): void {
    if (!this.on) return;
    if (this.last !== null) this.frames.add(this.started, this.started - this.last, this.drewThisFrame);
    this.last = this.started;
  }

  /** The next frame starts the count again, so a gap with no frames, such as a hidden tab's, isn't counted as one long frame. */
  skipGap(): void {
    this.last = null;
  }

  /** Starts counting afresh, so a gap while the stats were off isn't counted as one long frame. */
  reset(): void {
    this.last = null;
    this.frames.clear();
    this.parts.clear();
  }
}
