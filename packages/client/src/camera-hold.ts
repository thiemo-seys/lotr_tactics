// Whether the mouse moves the camera (docs/viewer-spec.md section 3, Camera). The play page locks it
// unless the person frees it in the top bar's menu (docs/game-spec.md section 12); the viewer leaves
// it free. Dragging a unit holds it still either way. No Three.js, no DOM, so it can be tested.

export class CameraHold {
  private isFree = true;
  private isDragging = false;

  /**
   * `apply` turns the mouse controls on or off as `enabled` changes; `lock` puts the camera back where
   * it starts, as it is locked.
   */
  constructor(
    private readonly apply: (enabled: boolean) => void,
    private readonly lock: () => void,
  ) {}

  /** Whether the person lets the mouse turn, pan and zoom the camera. Locking it puts it back. */
  get free(): boolean {
    return this.isFree;
  }
  set free(free: boolean) {
    if (free === this.isFree) return;
    this.isFree = free;
    if (!free) this.lock();
    this.apply(this.enabled);
  }

  /** Whether a unit or item is being dragged, which holds the camera still. */
  get dragging(): boolean {
    return this.isDragging;
  }
  set dragging(dragging: boolean) {
    this.isDragging = dragging;
    this.apply(this.enabled);
  }

  /** Whether the mouse controls are on now. */
  get enabled(): boolean {
    return this.isFree && !this.isDragging;
  }
}
