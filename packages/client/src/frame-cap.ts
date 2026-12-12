export const CAPPED_FPS = 30;

const INTERVAL = 1000 / CAPPED_FPS;
const SLACK = 2;

export class FrameCap {
  private next = -Infinity;

  constructor(public on = false) {}

  due(now: number): boolean {
    if (!this.on) return true;
    if (now + SLACK < this.next) return false;
    this.next = now - this.next > INTERVAL ? now + INTERVAL : this.next + INTERVAL;
    return true;
  }
}
