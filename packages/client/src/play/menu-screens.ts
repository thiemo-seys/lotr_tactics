import { show } from '../ui/dom.js';

export interface MenuScreen {
  readonly screen: string;
  readonly opener: string;
  readonly closer: string;
  readonly home?: string;
  readonly opened?: () => void;
}

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class MenuScreens {
  private open: MenuScreen | null = null;

  constructor(private readonly screens: readonly MenuScreen[]) {
    for (const screen of screens) {
      element(screen.opener).addEventListener('click', () => this.enter(screen));
      element(screen.closer).addEventListener('click', () => this.back());
    }
  }

  back(): boolean {
    const { open } = this;
    if (open === null) return false;
    this.open = null;
    this.render(true);
    element(open.home ?? open.opener).focus();
    return true;
  }

  render(onMenu: boolean): void {
    if (!onMenu) this.open = null;
    show(element('menu'), onMenu && this.open === null);
    for (const screen of this.screens) show(element(screen.screen), screen === this.open);
  }

  private enter(screen: MenuScreen): void {
    this.open = screen;
    this.render(true);
    screen.opened?.();
    element(screen.closer).focus();
  }
}
