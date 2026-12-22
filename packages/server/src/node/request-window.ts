import { performance } from 'node:perf_hooks';

export class RequestWindow {
  private start = performance.now();
  private taken = 0;

  constructor(
    private readonly limit: number,
    private readonly seconds: number,
  ) {}

  take(): boolean {
    const now = performance.now();
    if (now - this.start >= this.seconds * 1000) {
      this.start = now;
      this.taken = 0;
    }
    return ++this.taken <= this.limit;
  }
}
