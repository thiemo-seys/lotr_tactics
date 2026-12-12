import type { Star } from '@lotr-tactics/sim';
import { STAR_BADGE_DEFS, iconSvg, starBadgeSvg, type IconName } from '../icons.js';

type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className !== '') element.className = className;
  for (const child of children) if (child !== null && child !== undefined && child !== false) element.append(child);
  return element;
}

const parsed = new Map<IconName, SVGSVGElement>();

export function icon(name: IconName, className = ''): SVGSVGElement {
  let svg = parsed.get(name);
  if (svg === undefined) {
    const template = document.createElement('template');
    template.innerHTML = iconSvg(name);
    svg = template.content.firstElementChild as SVGSVGElement;
    parsed.set(name, svg);
  }
  const copy = svg.cloneNode(true) as SVGSVGElement;
  if (className !== '') copy.classList.add(...className.split(' '));
  return copy;
}

const badges = new Map<Star, SVGSVGElement>();

export function starBadge(star: Star, className = ''): SVGSVGElement {
  let svg = badges.get(star);
  if (svg === undefined) {
    if (badges.size === 0) document.body.insertAdjacentHTML('beforeend', STAR_BADGE_DEFS);
    const template = document.createElement('template');
    template.innerHTML = starBadgeSvg(star);
    svg = template.content.firstElementChild as SVGSVGElement;
    badges.set(star, svg);
  }
  const copy = svg.cloneNode(true) as SVGSVGElement;
  if (className !== '') copy.classList.add(...className.split(' '));
  return copy;
}

export function fillIcons(root: ParentNode): void {
  for (const slot of root.querySelectorAll<HTMLElement>('[data-icon]')) {
    slot.replaceWith(icon(slot.dataset.icon as IconName, slot.className));
  }
}

export function rebuild(target: HTMLElement, key: string, build: () => Node[]): void {
  if (target.dataset.key === key) return;
  target.dataset.key = key;
  target.replaceChildren(...build());
}

export function setText(element: Element, value: string): void {
  if (element.textContent !== value) element.textContent = value;
}

export function show(element: HTMLElement, visible: boolean): void {
  if (element.hidden === visible) element.hidden = !visible;
}

export function toggle(element: Element, name: string, on: boolean): void {
  if (element.classList.contains(name) !== on) element.classList.toggle(name, on);
}

export function setEnabled(button: HTMLElement, enabled: boolean): void {
  const value = enabled ? 'false' : 'true';
  if (button.getAttribute('aria-disabled') !== value) button.setAttribute('aria-disabled', value);
}

export function isEnabled(button: Element): boolean {
  return button.getAttribute('aria-disabled') !== 'true';
}

export function blockDisabledClicks(): void {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('[aria-disabled="true"]') : null;
      if (target === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
}

export function kbd(key: string): HTMLElement {
  return el('kbd', '', key);
}
