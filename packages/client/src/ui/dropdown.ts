import { show } from './dom.js';

export function dropdown(button: HTMLElement, list: HTMLElement): void {
  const open = () => !list.hasAttribute('hidden');
  const set = (shown: boolean) => {
    show(list, shown);
    button.setAttribute('aria-expanded', String(shown));
  };
  button.addEventListener('click', (event) => {
    set(!open());
    if (event.detail > 0) button.blur();
  });
  list.addEventListener('click', (event) => {
    const item = (event.target as Element).closest('a, button');
    if (item !== null && !item.hasAttribute('aria-pressed') && !item.hasAttribute('data-stay')) set(false);
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (open() && !list.contains(target) && !button.contains(target)) set(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open()) return;
    event.stopPropagation();
    set(false);
    button.focus();
  });
}
