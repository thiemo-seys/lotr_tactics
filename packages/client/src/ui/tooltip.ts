import { besideCard, placeTip, type Box } from '../tip-place.js';
import type { Tip } from '../tips.js';

type Source = Tip | (() => Tip | null);

const sources = new WeakMap<Element, Source>();

let card: HTMLElement | null = null;
let render: (tip: Tip) => Node[] = () => [];
let current: Element | null = null;
let suppressed = false;
let dismissed: Element | null = null;
let pointed: Element | null = null;
const live = new WeakSet<Element>();
let shownKey = '';
let frame = 0;
const last = { left: NaN, top: NaN, width: NaN, height: NaN, avoiding: false };
let keepClear: ((element: Element, out: Box) => boolean) | null = null;
const clear: Box = { left: 0, top: 0, right: 0, bottom: 0 };
const lastClear: Box = { left: 0, top: 0, right: 0, bottom: 0 };
let cardBox: ((out: Box) => boolean) | null = null;
const beside: Box = { left: 0, top: 0, right: 0, bottom: 0 };
const lastBeside: Box = { left: 0, top: 0, right: 0, bottom: 0 };

export function setTip(element: Element, tip: Source | null): void {
  if (tip === null) {
    if (!sources.has(element)) return;
    sources.delete(element);
    element.removeAttribute('data-tip');
    if (current === element) hideTip();
    return;
  }
  sources.set(element, tip);
  if (!element.hasAttribute('data-tip')) element.setAttribute('data-tip', '');
  if (current === element) open(element);
}

export function initTooltips(draw: (tip: Tip) => Node[]): void {
  render = draw;
  card = document.createElement('div');
  card.id = 'tooltip';
  card.className = 'tip-card';
  card.setAttribute('role', 'tooltip');
  card.hidden = true;
  document.body.append(card);

  document.addEventListener('pointerover', (event) => {
    if (dismissed !== null && !(event.target instanceof Node && dismissed.contains(event.target))) dismissed = null;
    const target = tipTarget(event.target);
    if (target === current) return;
    if (target === null) hideTip();
    else open(target);
  });
  document.addEventListener('pointerout', (event) => {
    if (current === null) return;
    const to = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (to === null || !current.contains(to)) hideTip();
  });
  document.addEventListener('focusin', (event) => {
    if (dismissed !== null && !(event.target instanceof Node && dismissed.contains(event.target))) dismissed = null;
    const target = tipTarget(event.target);
    if (target !== null && (target as HTMLElement).matches(':focus-visible')) open(target);
  });
  document.addEventListener('focusout', () => hideTip());
  document.addEventListener('pointerdown', () => hideTip(), { capture: true });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideTip();
  });
  window.addEventListener('scroll', () => hideTip(), { capture: true, passive: true });
}

export function setTipKeepClear(find: (element: Element, out: Box) => boolean): void {
  keepClear = find;
}

export function setTipBeside(find: (out: Box) => boolean): void {
  cardBox = find;
}

export function pointTip(element: Element | null, tip: Source | null = null, isLive = false): void {
  if (element === null) {
    if (pointed !== null && current === pointed) hideTip();
    pointed = null;
    return;
  }
  if (tip !== null) sources.set(element, tip);
  if (isLive) live.add(element);
  const before = pointed;
  pointed = element;
  if (current !== element && (current === null || current === before)) open(element);
}

export function dismissTip(element: Element): void {
  dismissed = element;
  if (current === element) hideTip();
}

export function suppressTips(on: boolean): void {
  suppressed = on;
  if (on) hideTip();
}

export function tipShown(): Element | null {
  return current;
}

export function hideTip(): void {
  if (current !== null) current.removeAttribute('aria-describedby');
  current = null;
  last.left = NaN;
  if (card !== null && !card.hidden) card.hidden = true;
}

export function updateTip(): void {
  if (current === null || card === null) return;
  if (!current.isConnected || current.getClientRects().length === 0) {
    hideTip();
    return;
  }
  if (live.has(current) && ++frame % 6 === 0) {
    const source = sources.get(current);
    const tip = typeof source === 'function' ? source() : (source ?? null);
    if (tip === null) {
      hideTip();
      return;
    }
    const key = JSON.stringify(tip);
    if (key !== shownKey) {
      shownKey = key;
      card.replaceChildren(...render(tip));
      last.left = NaN;
    }
  }
  place(current, card);
}

function tipTarget(target: EventTarget | null): Element | null {
  if (suppressed || !(target instanceof Element)) return null;
  const element = target.closest('[data-tip]');
  return element !== null && element !== dismissed && sources.has(element) ? element : null;
}

function open(element: Element): void {
  if (card === null || suppressed) return;
  const source = sources.get(element);
  const tip = typeof source === 'function' ? source() : (source ?? null);
  if (tip === null) {
    hideTip();
    return;
  }
  if (current !== null && current !== element) current.removeAttribute('aria-describedby');
  current = element;
  element.setAttribute('aria-describedby', 'tooltip');
  card.className = `tip-card${tip.tone === undefined ? '' : ` tone-${tip.tone}`}${tip.unit === undefined ? '' : ' unit'}`;
  if (tip.accent === undefined) card.style.removeProperty('--accent');
  else card.style.setProperty('--accent', tip.accent);
  card.replaceChildren(...render(tip));
  card.scrollTop = 0;
  shownKey = live.has(element) ? JSON.stringify(tip) : '';
  card.hidden = false;
  last.left = NaN;
  place(element, card);
}

function place(element: Element, tip: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  const avoiding = keepClear !== null && keepClear(element, clear);
  if (cardBox === null || !cardBox(beside)) beside.left = beside.top = beside.right = beside.bottom = 0;
  const same = (avoiding ? last.avoiding && sameBox(clear, lastClear) : !last.avoiding) && sameBox(beside, lastBeside);
  if (same && rect.left === last.left && rect.top === last.top && rect.width === last.width && rect.height === last.height) return;
  last.left = rect.left;
  last.top = rect.top;
  last.width = rect.width;
  last.height = rect.height;
  last.avoiding = avoiding;
  Object.assign(lastClear, clear);
  Object.assign(lastBeside, beside);
  const { width, height } = tip.getBoundingClientRect();
  const view = { width: window.innerWidth, height: window.innerHeight };
  const at = besideCard(placeTip(rect, { width, height }, view, avoiding ? clear : null), { width, height }, view, beside.right > beside.left ? beside : null);
  tip.style.transform = `translate(${Math.round(at.left)}px, ${Math.round(at.top)}px)`;
}

function sameBox(a: Box, b: Box): boolean {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}
