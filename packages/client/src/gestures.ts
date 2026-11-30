// What a touch is, from its pointer events (docs/game-spec.md section 12, Phones and tablets): a
// tap, a long press that shows a tooltip and doesn't tap, a drag of a unit or an item, or two
// fingers for the camera. Times are in seconds and distances in CSS pixels. No DOM. A touch is timed
// by when its events happened (the events' time stamps), not by when the page got round to them, so
// a slow frame that hands the page a lift late doesn't make a tap a long press.

/** How long a press is held still before it is a long press, in seconds. */
export const LONG_PRESS = 0.4;

/** How far a finger moves from where it pressed before the press is a drag, in CSS pixels. */
export const DRAG_DISTANCE = 8;

/**
 * How far one finger off the units moves from where it pressed before it turns the camera, in CSS
 * pixels: further than a drag needs, so a drag that misses its unit by a little doesn't tip the board.
 */
export const CAMERA_TURN_DISTANCE = 24;

/** Two taps this close in time (seconds) and place (CSS pixels) are a double tap. */
export const DOUBLE_TAP = { gap: 0.3, distance: 24 } as const;

/** How far above the finger a dragged unit or chip, and what it says, are drawn, in CSS pixels, so the finger hides neither. */
export const TOUCH_LIFT = 56;

/** How far from a small unit's middle a finger still hits it, in CSS pixels: half of a 44-pixel hit area. */
export const TOUCH_REACH = 22;

/** What a touch under way is: a press not yet decided, a long press, a drag, or the camera's. */
export type GestureKind = 'press' | 'long' | 'drag' | 'camera';

/**
 * What a pointer event makes of the touch: it became a long press, a drag or the camera's; it ended
 * as a tap, as a drag's drop, or otherwise with nothing to do (`end`); or it was cancelled.
 */
export type GestureEvent = 'long' | 'drag' | 'camera' | 'tap' | 'drop' | 'end' | 'cancel';

/** A finger on the screen at a moment. */
export interface Touch {
  readonly x: number;
  readonly y: number;
  readonly t: number;
}

/**
 * One touch on the page, from its first finger down until every finger is up: fed the touch's
 * pointer events by id, it says what each makes of it. A second finger during a press makes it the
 * camera's, never a tap or a drag; a drag goes on whatever other fingers do.
 */
export class Gesture {
  kind: GestureKind | null = null;
  private start: Touch & { readonly id: number } = { id: -1, x: 0, y: 0, t: 0 };
  private readonly fingers = new Set<number>();

  /** A finger goes down. */
  down(id: number, x: number, y: number, t: number): GestureEvent | null {
    if (this.kind === null) {
      this.kind = 'press';
      this.start = { id, x, y, t };
      this.fingers.clear();
      this.fingers.add(id);
      return null;
    }
    this.fingers.add(id);
    if (this.kind === 'press' || this.kind === 'long') {
      this.kind = 'camera';
      return 'camera';
    }
    return null;
  }

  /** A finger moves. The first finger moving far enough from where it pressed starts a drag. */
  move(id: number, x: number, y: number, t: number): GestureEvent | null {
    if ((this.kind === 'press' || this.kind === 'long') && id === this.start.id && Math.hypot(x - this.start.x, y - this.start.y) >= DRAG_DISTANCE) {
      this.kind = 'drag';
      return 'drag';
    }
    return this.time(t);
  }

  /** The time is now `t`: a press held still long enough becomes a long press. */
  time(t: number): GestureEvent | null {
    if (this.kind !== 'press' || t - this.start.t < LONG_PRESS) return null;
    this.kind = 'long';
    return 'long';
  }

  /**
   * How long from `t` until the press under way becomes a long press if held still, in seconds, at
   * least 0; null if no press is waiting to be one. The page checks again (`time`) when it is due.
   */
  longPressDue(t: number): number | null {
    return this.kind === 'press' ? Math.max(0, this.start.t + LONG_PRESS - t) : null;
  }

  /** A finger lifts. */
  up(id: number, t: number): GestureEvent | null {
    if (this.kind === null || !this.fingers.has(id)) return null;
    this.fingers.delete(id);
    const kind = this.time(t) === 'long' ? 'long' : this.kind;
    if (kind === 'camera') {
      if (this.fingers.size > 0) return null;
      this.reset();
      return 'end';
    }
    // A press, a long press or a drag ends with its first finger.
    if (id !== this.start.id) return null;
    this.reset();
    return kind === 'press' ? 'tap' : kind === 'drag' ? 'drop' : 'end';
  }

  /**
   * A finger lifts at `t`: what that makes of the touch, in order. A press held long enough that only
   * its lift shows it is a long press all the same, then its end, never a tap.
   */
  lift(id: number, t: number): GestureEvent[] {
    const events: GestureEvent[] = [];
    if (this.fingers.has(id) && this.time(t) === 'long') events.push('long');
    const ended = this.up(id, t);
    if (ended !== null) events.push(ended);
    return events;
  }

  /** The browser cancels a finger, such as to scroll: the touch ends with nothing done. */
  cancel(id: number): GestureEvent | null {
    if (this.kind === null || !this.fingers.has(id)) return null;
    this.reset();
    return 'cancel';
  }

  /** Where the touch started. */
  get origin(): Touch {
    return this.start;
  }

  private reset(): void {
    this.kind = null;
    this.fingers.clear();
  }
}

/** Whether a tap at `second` makes a double tap with the one at `first`. */
export function isDoubleTap(first: Touch | null, second: Touch): boolean {
  return first !== null && second.t - first.t <= DOUBLE_TAP.gap && Math.hypot(second.x - first.x, second.y - first.y) <= DOUBLE_TAP.distance;
}

/**
 * Holds back a lone finger's moves from the camera until it has gone `CAMERA_TURN_DISTANCE` from
 * where it pressed; two fingers, which pinch and pan, pass at once. Fed the camera's touch pointer
 * events, `move` says whether the camera may see each move.
 */
export class TurnHold {
  private readonly starts = new Map<number, { x: number; y: number; free: boolean }>();

  down(id: number, x: number, y: number): void {
    this.starts.set(id, { x, y, free: false });
  }

  move(id: number, x: number, y: number): boolean {
    const start = this.starts.get(id);
    if (start === undefined || this.starts.size > 1 || start.free) return true;
    if (Math.hypot(x - start.x, y - start.y) < CAMERA_TURN_DISTANCE) return false;
    start.free = true;
    return true;
  }

  up(id: number): void {
    this.starts.delete(id);
  }
}
