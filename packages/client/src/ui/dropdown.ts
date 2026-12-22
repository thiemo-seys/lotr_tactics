import { show } from './dom.js';

export interface Dropdown {
  readonly shown: () => boolean;
  readonly set: (shown: boolean) => void;
}

export interface DropdownOptions {
  readonly home?: () => HTMLElement;
  readonly changed?: (shown: boolean) => void;
}

export function dropdown(button: HTMLElement, list: HTMLElement, { home = () => button, changed }: DropdownOptions = {}): Dropdown {
  const shown = () => !list.hasAttribute('hidden');
  const set = (open: boolean) => {
    if (open === shown()) return;
    show(list, open);
    button.setAttribute('aria-expanded', String(open));
    changed?.(open);
  };
  button.addEventListener('click', (event) => {
    set(!shown());
    if (event.detail > 0) button.blur();
  });
  list.addEventListener('click', (event) => {
    const item = (event.target as Element).closest('a, button');
    if (item === null || item.hasAttribute('aria-pressed') || item.hasAttribute('data-stay')) return;
    set(false);
    if (item.hasAttribute('data-close')) home().focus();
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (shown() && !list.contains(target) && !button.contains(target)) set(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !shown()) return;
    event.stopPropagation();
    set(false);
    home().focus();
  });
  return { shown, set };
}
