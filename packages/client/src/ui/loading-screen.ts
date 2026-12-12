import { loadingCaption, shareOf, type Progress } from '../loading.js';
import { setText, toggle } from './dom.js';

export class LoadingScreen {
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly caption: HTMLElement;
  private percent = -1;
  private up = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly behind: readonly HTMLElement[],
  ) {
    this.bar = root.querySelector<HTMLElement>('.loading-bar')!;
    this.fill = this.bar.querySelector<HTMLElement>('i')!;
    this.caption = root.querySelector<HTMLElement>('.loading-caption')!;
  }

  render(progress: Progress | null): void {
    const up = progress !== null;
    if (up !== this.up) {
      this.up = up;
      toggle(this.root, 'up', up);
      this.root.setAttribute('aria-hidden', String(!up));
      for (const element of this.behind) element.inert = up;
      if (up && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
    if (progress === null) return;
    const percent = Math.floor(100 * shareOf(progress));
    if (percent === this.percent) return;
    this.percent = percent;
    this.fill.style.width = `${percent}%`;
    this.bar.setAttribute('aria-valuenow', String(percent));
    setText(this.caption, loadingCaption(progress));
  }
}
