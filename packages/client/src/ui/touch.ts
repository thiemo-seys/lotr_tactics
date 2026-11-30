// Touch on the play page (docs/game-spec.md section 12, Phones and tablets): the fingers' pointer
// events, read by gestures.ts as one touch at a time, handed to the parts of the page that act on
// them: tooltips on a long press or a tap, dragging units and items, the camera, and the shop's
// drawer. A tap is otherwise a click, which the browser sends itself; a long press, or a tap that
// only closes a tooltip, keeps its click from happening. Mouse and pen events pass by untouched.

import { Gesture, type GestureEvent, type Touch } from '../gestures.js';

/** A touch under way: what its first finger pressed, and where and when. */
export interface Press extends Touch {
  readonly target: Element;
  readonly pointerId: number;
}

/**
 * Told what a touch becomes. For a long press or a tap, a listener that acts on it returns true,
 * and the listeners after it aren't told. `event` is the pointer event behind it, if any.
 */
export type TouchListener = (kind: GestureEvent, press: Press, event: PointerEvent | null) => boolean | void;

const gesture = new Gesture();
const listeners: { readonly listener: TouchListener; readonly order: number }[] = [];
let press: Press | null = null;
let timer = 0;
/** Until when, in the page's milliseconds, a click is stopped: one that a long press or a closing tap would bring. */
let swallowUntil = 0;
/** Whether the touch under way has been a long press, whose lift brings no click. */
let wasLong = false;
let started = false;

/** Tells `listener` what each touch becomes. Lower `order` is told first. */
export function onTouch(listener: TouchListener, order = 0): void {
  listeners.push({ listener, order });
  listeners.sort((a, b) => a.order - b.order);
}

/** The touch under way, if any. */
export function currentPress(): Press | null {
  return gesture.kind === null ? null : press;
}

/** Starts reading touches. Call once per page. */
export function initTouch(): void {
  if (started) return;
  started = true;
  // While the last press was a finger's, nothing takes its hover look: a press shows it instead (style.css).
  document.addEventListener('pointerdown', (event) => document.body.classList.toggle('touch-input', event.pointerType === 'touch'), { capture: true });
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') document.body.classList.remove('touch-input');
  });
  // Capturing on the document comes before anything else on the page sees the event.
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType !== 'touch' || !event.isTrusted) return;
      const first = gesture.kind === null;
      const t = seconds(event);
      const result = gesture.down(event.pointerId, event.clientX, event.clientY, t);
      if (first) {
        press = { target: event.target as Element, x: event.clientX, y: event.clientY, t, pointerId: event.pointerId };
        wasLong = false;
        window.clearTimeout(timer);
        timer = window.setTimeout(checkLong, (gesture.longPressDue(now()) ?? 0) * 1000 + 10);
      }
      if (result !== null) emit(result, event);
    },
    { capture: true },
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'touch' || !event.isTrusted || gesture.kind === null) return;
      const result = gesture.move(event.pointerId, event.clientX, event.clientY, seconds(event));
      if (result !== null) emit(result, event);
    },
    { capture: true },
  );
  document.addEventListener(
    'pointerup',
    (event) => {
      if (event.pointerType !== 'touch' || !event.isTrusted) return;
      for (const result of gesture.lift(event.pointerId, seconds(event))) {
        if (result === 'long') emit(result, event);
        else end(result, event);
      }
    },
    { capture: true },
  );
  document.addEventListener(
    'pointercancel',
    (event) => {
      if (event.pointerType !== 'touch' || !event.isTrusted) return;
      const result = gesture.cancel(event.pointerId);
      if (result !== null) end(result, event);
    },
    { capture: true },
  );
  // The click a long press or a closing tap brings, stopped before anything on the page hears it.
  window.addEventListener(
    'click',
    (event) => {
      if (performance.now() > swallowUntil) return;
      swallowUntil = 0;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
  // A long press shows a tooltip, not the browser's menu or callout.
  document.addEventListener('contextmenu', (event) => {
    if (gesture.kind !== null || (event as PointerEvent).pointerType === 'touch') event.preventDefault();
  });
  // Safari shows `:active` for touches only on pages that listen for them.
  document.addEventListener('touchstart', () => {}, { passive: true });
  // No pinch zooms the page in Safari, which leaves `touch-action` to the page's scrolling.
  document.addEventListener('gesturestart', (event) => event.preventDefault());
}

/** The page's clock, in seconds. */
const now = () => performance.now() / 1000;

/** When a pointer event happened, in seconds on the page's clock. */
const seconds = (event: Event) => event.timeStamp / 1000;

/**
 * The time is up for a long press, unless the finger lifted in time: the check waits for the next
 * frame, before which the browser hands the page any lift it holds, timed when it happened.
 */
function checkLong(): void {
  requestAnimationFrame(() => {
    if (gesture.time(now()) === 'long') emit('long', null);
    else if (gesture.kind === 'press') timer = window.setTimeout(checkLong, (gesture.longPressDue(now()) ?? 0) * 1000 + 10);
  });
}

function end(result: GestureEvent, event: PointerEvent): void {
  window.clearTimeout(timer);
  const acted = emit(result, event);
  // A long press's lift is never a click, and a tap that something acted on has done its job. The
  // click comes straight after the lift, if it comes at all.
  if ((result === 'end' && wasLong) || (result === 'tap' && acted)) swallowUntil = performance.now() + 350;
  wasLong = false;
}

/** Tells the listeners, and whether one acted on a long press or a tap. */
function emit(kind: GestureEvent, event: PointerEvent | null): boolean {
  if (press === null) return false;
  if (kind === 'long') wasLong = true;
  for (const { listener } of listeners) if (listener(kind, press, event) === true && (kind === 'tap' || kind === 'long')) return true;
  return false;
}
