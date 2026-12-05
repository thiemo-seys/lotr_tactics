// Rich tooltips (docs/game-spec.md section 12, docs/viewer-spec.md section 4): one card that shows
// what an element's `Tip` says while the mouse is over it or it has keyboard focus. It sits above
// or below the element and stays on screen, follows elements that move, such as chips on unit
// labels in a fight, never takes the mouse, and stays hidden while something is dragged. By touch
// (docs/game-spec.md section 12, Phones and tablets), a long press shows the tip of what is under
// the finger, and a tap does on something without a tap of its own, such as a trait or an item, or
// a unit in the 3D view; the card then stays until the next tap, which only closes it. In the
// compact layout the card goes beside what it describes, at most half the page wide. A card keeps
// clear of what the page lights for its element, such as a Captain's file (tip-place.ts).

import { placeTip, type Box } from '../tip-place.js';
import type { Tip } from '../tips.js';
import { onTouch, type Press } from './touch.js';

type Source = Tip | (() => Tip | null);

const sources = new WeakMap<Element, Source>();

let card: HTMLElement | null = null;
let render: (tip: Tip) => Node[] = () => [];
let current: Element | null = null;
let suppressed = false;
/** An element whose tip stays closed until the pointer goes onto something outside it. */
let dismissed: Element | null = null;
/** The element the page says the pointer is on, outside the DOM's own hover: a unit in the 3D view. */
let pointed: Element | null = null;
/** Elements whose tip is asked for again while it shows, such as a fighting unit's. */
const live = new WeakSet<Element>();
/** What the card shows now, to redraw a live tip only when it changes. */
let shownKey = '';
let frame = 0;
/** Where the element was when the card was last placed, so a still element costs no layout. */
const last = { left: NaN, top: NaN, width: NaN, height: NaN, avoiding: false };
/** What the page lights for an element whose card shows, which the card keeps clear of, such as a Captain's file. */
let keepClear: ((element: Element, out: Box) => boolean) | null = null;
const clear: Box = { left: 0, top: 0, right: 0, bottom: 0 };
const lastClear: Box = { left: 0, top: 0, right: 0, bottom: 0 };
/** Whether the card was opened by touch, and stays until the next tap. */
let pinned = false;
/** Whether the touch under way started while a pinned card showed, so its tap only closes it. */
let closing = false;
/** What a touch in the 3D view shows: the tip of the unit under the finger. */
let pickTouch: ((x: number, y: number, target: EventTarget | null) => TouchTip | null) | null = null;

/** A tip shown by touch for something the DOM doesn't hold, such as a unit in the 3D view, on its label. */
export interface TouchTip {
  readonly element: Element;
  readonly tip: Source;
  readonly live: boolean;
}

/** Elements with a tap of their own, which a tap clicks rather than showing their tip. */
const TAPPABLE = 'button, a[href], input, select, textarea, label, [role="button"], [role="link"], .unit-card, .council-card, .gift-card';

/** Gives an element a tooltip, or takes it away. A function is asked for the tip each time it shows. */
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
  // A tip changed under the mouse shows its new content.
  if (current === element) open(element);
}

/** Starts showing tooltips, drawn by `draw`. Call once per page. */
export function initTooltips(draw: (tip: Tip) => Node[]): void {
  render = draw;
  card = document.createElement('div');
  card.id = 'tooltip';
  card.className = 'tip-card';
  card.setAttribute('role', 'tooltip');
  card.hidden = true;
  document.body.append(card);

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch' || pinned) return;
    if (dismissed !== null && !(event.target instanceof Node && dismissed.contains(event.target))) dismissed = null;
    const target = tipTarget(event.target);
    if (target === current) return;
    if (target === null) hideTip();
    else open(target);
  });
  document.addEventListener('pointerout', (event) => {
    if (current === null || pinned) return;
    const to = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (to === null || !current.contains(to)) hideTip();
  });
  document.addEventListener('focusin', (event) => {
    if (dismissed !== null && !(event.target instanceof Node && dismissed.contains(event.target))) dismissed = null;
    const target = tipTarget(event.target);
    if (target !== null && (target as HTMLElement).matches(':focus-visible')) open(target);
  });
  document.addEventListener('focusout', () => {
    if (!pinned) hideTip();
  });
  document.addEventListener(
    'pointerdown',
    (event) => {
      // A finger's press is read by what it becomes, below.
      if (event.pointerType === 'touch') {
        if (event.isPrimary) closing = pinned && current !== null;
        return;
      }
      hideTip();
    },
    { capture: true },
  );
  onTouch(touched, -10);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideTip();
  });
  window.addEventListener(
    'scroll',
    (event) => {
      // A pinned card scrolling inside itself stays.
      if (!(pinned && card !== null && event.target instanceof Node && card.contains(event.target))) hideTip();
    },
    { capture: true, passive: true },
  );
}

/**
 * Gives what a card keeps clear of: for the element whose card shows, the box on screen the page
 * lights for it, written into `out`, or false if none, such as a Captain's file (tip-place.ts).
 */
export function setTipKeepClear(find: (element: Element, out: Box) => boolean): void {
  keepClear = find;
}

/** Gives the tips that a touch in the 3D view shows, from where it is and the element under it. */
export function setTouchPicker(pick: (x: number, y: number, target: EventTarget | null) => TouchTip | null): void {
  pickTouch = pick;
}

/** What a touch does to the tooltips: a long press shows one, and so does a tap on something without a tap of its own. */
function touched(kind: string, press: Press): boolean {
  if (kind === 'tap' && closing) {
    closing = false;
    hideTip();
    return true;
  }
  if (kind !== 'tap' && kind !== 'long') {
    // Turning the camera or scrolling leaves a pinned card where it is.
    if (kind !== 'drag') closing = false;
    return false;
  }
  closing = false;
  if (suppressed) return false;
  const target = tipTarget(press.target);
  if (target !== null && (kind === 'long' || !target.closest(TAPPABLE))) {
    if (current !== null) hideTip();
    dismissed = null;
    open(target, true);
    return current === target;
  }
  if (target === null && pickTouch !== null) {
    const pick = pickTouch(press.x, press.y, press.target);
    if (pick !== null) {
      sources.set(pick.element, pick.tip);
      if (pick.live) live.add(pick.element);
      if (current !== null) hideTip();
      open(pick.element, true);
      // A unit's card doesn't stop the tap's other work, such as closing the shop's drawer.
      return kind === 'long' && current === pick.element;
    }
  }
  return false;
}

/**
 * Shows an element's tip because the page says the pointer is on it, such as a unit's label for the
 * unit under the pointer in the 3D view, or with null, hides that tip again. A tip the DOM's own
 * hover shows, such as an item chip's, isn't replaced. A `live` tip is asked for again while it shows.
 */
export function pointTip(element: Element | null, tip: Source | null = null, isLive = false): void {
  if (pinned) return;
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

/**
 * Hides an element's tip and keeps it closed until the pointer leaves the element, so it doesn't
 * cover something a click on the element shows, such as the note that the bench is full.
 */
export function dismissTip(element: Element): void {
  dismissed = element;
  if (current === element) hideTip();
}

/** No tooltips while `on`, such as during a drag. */
export function suppressTips(on: boolean): void {
  suppressed = on;
  if (on) hideTip();
}

/** The element whose tip shows now, if any: a unit's label for its card, by pointer or by touch. */
export function tipShown(): Element | null {
  return current;
}

export function hideTip(): void {
  if (current !== null) current.removeAttribute('aria-describedby');
  current = null;
  pinned = false;
  last.left = NaN;
  if (card !== null && !card.hidden) card.hidden = true;
  card?.classList.remove('pinned');
}

/** Once a frame: follows an element that moved, and hides the card if the element is gone. */
export function updateTip(): void {
  if (current === null || card === null) return;
  if (!current.isConnected || current.getClientRects().length === 0) {
    hideTip();
    return;
  }
  // A live tip, such as a fighting unit's Health, is asked for again a few times a second.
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

function open(element: Element, byTouch = false): void {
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
  card.className = `tip-card${tip.tone === undefined ? '' : ` tone-${tip.tone}`}${tip.unit === undefined ? '' : ' unit'}${byTouch ? ' pinned' : ''}`;
  if (tip.accent === undefined) card.style.removeProperty('--accent');
  else card.style.setProperty('--accent', tip.accent);
  pinned = byTouch;
  card.replaceChildren(...render(tip));
  card.scrollTop = 0;
  shownKey = live.has(element) ? JSON.stringify(tip) : '';
  card.hidden = false;
  last.left = NaN;
  place(element, card);
}

/** Where the card goes: tip-place.ts, keeping clear of what the page lights for the element, if anything. */
function place(element: Element, tip: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  const avoiding = keepClear !== null && keepClear(element, clear);
  const same = avoiding ? last.avoiding && sameBox(clear, lastClear) : !last.avoiding;
  if (same && rect.left === last.left && rect.top === last.top && rect.width === last.width && rect.height === last.height) return;
  last.left = rect.left;
  last.top = rect.top;
  last.width = rect.width;
  last.height = rect.height;
  last.avoiding = avoiding;
  Object.assign(lastClear, clear);
  const { width, height } = tip.getBoundingClientRect();
  const at = placeTip(rect, { width, height }, { width: window.innerWidth, height: window.innerHeight }, document.body.classList.contains('compact'), avoiding ? clear : null);
  tip.style.transform = `translate(${Math.round(at.left)}px, ${Math.round(at.top)}px)`;
}

function sameBox(a: Box, b: Box): boolean {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}
