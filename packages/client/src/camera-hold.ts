export class CameraHold {
  private isFree = true;
  private isDragging = false;

  constructor(
    private readonly apply: (enabled: boolean) => void,
    private readonly lock: () => void,
  ) {}

  get free(): boolean {
    return this.isFree;
  }
  set free(free: boolean) {
    if (free === this.isFree) return;
    this.isFree = free;
    if (!free) this.lock();
    this.apply(this.enabled);
  }

  get dragging(): boolean {
    return this.isDragging;
  }
  set dragging(dragging: boolean) {
    this.isDragging = dragging;
    this.apply(this.enabled);
  }

  get enabled(): boolean {
    return this.isFree && !this.isDragging;
  }
}
