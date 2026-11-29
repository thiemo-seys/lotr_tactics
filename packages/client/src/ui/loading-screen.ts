// The play page's loading screen (docs/game-spec.md section 12, Loading): a cover over the whole page,
// with a bar and a caption, while a game waits for its models and art. What it waits for is decided
// in loading.ts.

import { loadingCaption, shareOf, type Progress } from '../loading.js';
import { setText, toggle } from './dom.js';

export class LoadingScreen {
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly caption: HTMLElement;
  private percent = -1;
  private up = false;

  /** `behind` is the rest of the page, made inert while the screen is up. */
  constructor(
    private readonly root: HTMLElement,
    private readonly behind: readonly HTMLElement[],
  ) {
    this.bar = root.querySelector<HTMLElement>('.loading-bar')!;
    this.fill = this.bar.querySelector<HTMLElement>('i')!;
    this.caption = root.querySelector<HTMLElement>('.loading-caption')!;
  }

  /** Shows the screen with this much loaded, or, with null, fades it out. */
  render(progress: Progress | null): void {
    const up = progress !== null;
    if (up !== this.up) {
      this.up = up;
      toggle(this.root, 'up', up);
      this.root.setAttribute('aria-hidden', String(!up));
      // Nothing under the screen can be focused or pressed, from the keyboard either, while it is up.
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
