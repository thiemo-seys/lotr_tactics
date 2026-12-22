import { dropdown, type Dropdown } from '../ui/dropdown.js';
import '../styles/menu-popups.css';

export interface MenuPanel {
  readonly opener: string;
  readonly panel: string;
  readonly opened?: () => void;
  readonly closed?: () => void;
}

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class MenuPanels {
  private readonly dropdowns = new Map<string, Dropdown>();

  constructor(panels: readonly MenuPanel[]) {
    for (const { opener, panel, opened, closed } of panels) {
      const changed = (shown: boolean) => {
        if (!shown) return closed?.();
        this.closeAll(panel);
        opened?.();
      };
      this.dropdowns.set(panel, dropdown(element(opener), element(panel), { changed }));
    }
  }

  shows(panel: string): boolean {
    return this.dropdowns.get(panel)!.shown();
  }

  open(panel: string): void {
    this.dropdowns.get(panel)!.set(true);
  }

  closeAll(except?: string): void {
    for (const [panel, { set }] of this.dropdowns) if (panel !== except) set(false);
  }
}
