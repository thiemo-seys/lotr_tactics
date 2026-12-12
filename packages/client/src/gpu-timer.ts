interface TimerQueryExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

const WAITING = 8;
const SMOOTHING = 0.1;

export class GpuTimer {
  private readonly ext: TimerQueryExt | null;
  private readonly waiting: WebGLQuery[] = [];
  private running: WebGLQuery | null = null;
  private average: number | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueryExt | null;
  }

  get available(): boolean {
    return this.ext !== null;
  }

  get ms(): number | null {
    return this.average;
  }

  begin(): void {
    if (this.ext === null || this.running !== null || this.waiting.length >= WAITING) return;
    const query = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.running = query;
  }

  end(drawn: boolean): void {
    if (this.ext === null || this.running === null) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    if (drawn) this.waiting.push(this.running);
    else this.gl.deleteQuery(this.running);
    this.running = null;
    this.collect();
  }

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

  reset(): void {
    if (this.running !== null && this.ext !== null) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    for (const query of [...this.waiting, ...(this.running === null ? [] : [this.running])]) this.gl.deleteQuery(query);
    this.waiting.length = 0;
    this.running = null;
    this.average = null;
  }
}
