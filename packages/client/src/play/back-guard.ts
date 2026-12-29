import { touchDevice } from '../ui/device.js';

export class BackGuard {
  private guarded = (history.state as { guard?: boolean } | null)?.guard === true;
  private leaving = false;
  private inGame = false;

  constructor() {
    if (touchDevice) window.addEventListener('popstate', () => this.back());
  }

  see(inGame: boolean): void {
    this.inGame = inGame;
    if (!touchDevice || this.leaving || inGame === this.guarded) return;
    if (inGame) this.guard();
    else {
      this.leaving = true;
      history.back();
    }
  }

  private guard(): void {
    this.guarded = true;
    history.pushState({ guard: true }, '');
  }

  private back(): void {
    this.guarded = false;
    if (this.leaving) {
      this.leaving = false;
      history.replaceState(null, '', location.pathname);
    } else if (this.inGame) {
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      this.guard();
    }
  }
}
