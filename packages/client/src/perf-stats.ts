export type StatRow = readonly [label: string, value: string];

export const RECENT_MS = 1000;
export const LOW_MS = 5000;
export const GRAPH_FRAMES = 96;
const SMOOTHING = 0.1;

interface Frame {
  readonly at: number;
  readonly ms: number;
  readonly drawn: boolean;
}

export interface FrameSummary {
  readonly fps: number;
  readonly drawn: number;
  readonly averageMs: number;
  readonly worstMs: number;
  readonly low: number | null;
}

export class FrameStats {
  private readonly frames: Frame[] = [];

  add(at: number, ms: number, drawn: boolean): void {
    this.frames.push({ at, ms, drawn });
    while (this.frames.length > 0 && this.frames[0]!.at <= at - LOW_MS) this.frames.shift();
  }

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

  graph(): number[] {
    return this.frames.slice(-GRAPH_FRAMES).map((f) => f.ms);
  }
}

export function lowFps(times: readonly number[]): number | null {
  if (times.length === 0) return null;
  const slowest = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(times.length / 100)));
  const average = slowest.reduce((a, b) => a + b, 0) / slowest.length;
  return average <= 0 ? null : 1000 / average;
}

export class PartTimes {
  private readonly averages = new Map<string, number>();

  add(name: string, ms: number): void {
    const before = this.averages.get(name);
    this.averages.set(name, before === undefined ? ms : before + (ms - before) * SMOOTHING);
  }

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

export type Pace = 'smooth' | 'uneven' | 'slow';

export function targetFps(capFps: number | null): number {
  return capFps ?? 60;
}

export function pace(fps: number, target: number): Pace {
  if (fps >= target * 0.9) return 'smooth';
  return fps >= target * 0.6 ? 'uneven' : 'slow';
}

export function formatMs(ms: number): string {
  return ms < 100 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}

export function formatCount(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 2 : 1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export class FrameProbe {
  on = false;
  readonly frames = new FrameStats();
  readonly parts = new PartTimes();
  private last: number | null = null;
  private mark = 0;
  private started = 0;
  private drewThisFrame = false;

  constructor(private readonly clock: () => number) {}

  begin(now: number): void {
    if (!this.on) return;
    this.started = now;
    this.mark = this.clock();
    this.drewThisFrame = false;
  }

  lap(name: string): void {
    if (!this.on) return;
    const now = this.clock();
    this.parts.add(name, now - this.mark);
    this.mark = now;
  }

  drew(): void {
    this.drewThisFrame = true;
  }

  end(): void {
    if (!this.on) return;
    if (this.last !== null) this.frames.add(this.started, this.started - this.last, this.drewThisFrame);
    this.last = this.started;
  }

  skipGap(): void {
    this.last = null;
  }

  reset(): void {
    this.last = null;
    this.frames.clear();
    this.parts.clear();
  }
}
