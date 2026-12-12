// How long the GPU takes to draw a frame, for the performance stats (docs/viewer-spec.md section 6,
// Performance stats), with WebGL2's timer queries where the browser offers them: Chromium does on
// most desktops, and Firefox and Safari don't. Each frame's answer comes a few frames later.

/** The extension's constants, which TypeScript's DOM types don't name. */
interface TimerQueryExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** Queries waiting for their answer at most; past it, frames aren't timed until one comes back. */
const WAITING = 8;
/** How much of each new frame's time goes into the running average. */
const SMOOTHING = 0.1;

/** Times the GPU's work between `begin` and `end`, as a running average over the frames drawn. */
export class GpuTimer {
  private readonly ext: TimerQueryExt | null;
  private readonly waiting: WebGLQuery[] = [];
  private running: WebGLQuery | null = null;
  private average: number | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueryExt | null;
  }

  /** Whether the browser can time the GPU. */
  get available(): boolean {
    return this.ext !== null;
  }

  /** The GPU's average time for a drawn frame, in milliseconds, or null before the first answer. */
  get ms(): number | null {
    return this.average;
  }

  begin(): void {
    if (this.ext === null || this.running !== null || this.waiting.length >= WAITING) return;
    const query = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.running = query;
  }

  /** The frame's work is done; only a frame the scene drew is counted, since one it skipped costs the GPU nothing. */
  end(drawn: boolean): void {
    if (this.ext === null || this.running === null) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    if (drawn) this.waiting.push(this.running);
    else this.gl.deleteQuery(this.running);
    this.running = null;
    this.collect();
  }

  /** Takes in the answers that have come, oldest first, discarding them all if the GPU's clock was disturbed. */
  private collect(): void {
    const { gl } = this;
    const disjoint = gl.getParameter(this.ext!.GPU_DISJOINT_EXT) as boolean;
    while (this.waiting.length > 0) {
      const query = this.waiting[0]!;
      if (!disjoint && !(gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) as boolean)) return;
      this.waiting.shift();
      if (!disjoint) {
        const ms = (gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6;
        this.average = this.average === null ? ms : this.average + (ms - this.average) * SMOOTHING;
      }
      gl.deleteQuery(query);
    }
  }

  /** Forgets the average and every query, as when the stats are switched off. */
  reset(): void {
    if (this.running !== null && this.ext !== null) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    for (const query of [...this.waiting, ...(this.running === null ? [] : [this.running])]) this.gl.deleteQuery(query);
    this.waiting.length = 0;
    this.running = null;
    this.average = null;
  }
}
