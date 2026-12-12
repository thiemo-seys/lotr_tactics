export interface FloatStyle {
  opacity: string;
  translate: string;
  scale: string;
}

export interface FloatElement {
  readonly style: FloatStyle;
}

export class FloatView<E extends FloatElement = FloatElement> {
  private shown = { opacity: -1, lift: 0, scale: 1 };

  constructor(
    readonly outer: E,
    readonly inner: E,
  ) {}

  static create(className: string, text: string): FloatView<HTMLElement> {
    const outer = document.createElement('div');
    outer.className = className;
    const inner = document.createElement('span');
    inner.className = 'float-pop';
    inner.textContent = text;
    outer.append(inner);
    return new FloatView(outer, inner);
  }

  opacity(value: number): void {
    if (value === this.shown.opacity) return;
    this.shown.opacity = value;
    this.outer.style.opacity = String(value);
  }

  lift(pixels: number): void {
    if (pixels === this.shown.lift) return;
    this.shown.lift = pixels;
    this.outer.style.translate = `0 ${-pixels}px`;
  }

  scale(value: number): void {
    if (value === this.shown.scale) return;
    this.shown.scale = value;
    this.inner.style.scale = String(value);
  }
}
