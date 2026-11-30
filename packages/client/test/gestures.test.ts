// What a touch is from its pointer events (docs/game-spec.md section 12, Phones and tablets; docs/viewer-spec.md section 7).

import { describe, expect, it } from 'vitest';
import { CAMERA_TURN_DISTANCE, DOUBLE_TAP, DRAG_DISTANCE, Gesture, LONG_PRESS, TurnHold, isDoubleTap, type GestureEvent } from '../src/gestures.js';

/** Every event a gesture gives, in order, leaving out the nulls. */
function run(steps: ((g: Gesture) => GestureEvent | null)[]): GestureEvent[] {
  const gesture = new Gesture();
  return steps.map((step) => step(gesture)).filter((event): event is GestureEvent => event !== null);
}

describe('Gesture', () => {
  it('reads a quick press and lift as a tap', () => {
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.up(1, 0.1)])).toEqual(['tap']);
  });

  it('reads a move of less than 8 CSS pixels as a tap, and of 8 or more as a drag that ends in a drop', () => {
    expect(DRAG_DISTANCE).toBe(8);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 105, 105, 0.05), (g) => g.up(1, 0.1)])).toEqual(['tap']);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 107.9, 100, 0.05), (g) => g.up(1, 0.1)])).toEqual(['tap']);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 108, 100, 0.05), (g) => g.move(1, 200, 40, 0.2), (g) => g.up(1, 0.3)])).toEqual(['drag', 'drop']);
    // Back where it started, it is still a drag.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 100, 120, 0.05), (g) => g.move(1, 100, 100, 0.1), (g) => g.up(1, 0.15)])).toEqual(['drag', 'drop']);
  });

  it('reads a press held still for 0.4 seconds as a long press, whose lift is no tap', () => {
    expect(LONG_PRESS).toBe(0.4);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.time(0.39), (g) => g.time(0.4), (g) => g.up(1, 0.6)])).toEqual(['long', 'end']);
    // A lift just after the time is up is no tap, even if no tick came between.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.up(1, 0.45)])).toEqual(['end']);
    // A small move doesn't start the time again.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 103, 100, 0.2), (g) => g.move(1, 102, 101, 0.41), (g) => g.up(1, 0.5)])).toEqual(['long', 'end']);
  });

  it('times a press by when its events happened, so a lift handled late is still a tap', () => {
    const gesture = new Gesture();
    gesture.down(1, 100, 100, 10);
    // Handled 0.3 s after it happened, the press is due to be a long press 0.1 s later.
    expect(gesture.longPressDue(10.3)).toBeCloseTo(0.1);
    // A slow frame: the long press's check comes 0.6 s after the press, but the lift, which happened
    // 0.1 s after it, is handled first, by its own time.
    expect(gesture.up(1, 10.1)).toBe('tap');
    expect(gesture.time(10.6)).toBeNull();
    expect(gesture.longPressDue(10.6)).toBeNull();
    // Overdue is due at once.
    gesture.down(2, 100, 100, 20);
    expect(gesture.longPressDue(21)).toBe(0);
    expect(gesture.time(21)).toBe('long');
    expect(gesture.longPressDue(21)).toBeNull();
  });

  it('reads a press that only its lift shows to be long as a long press and then its end, never a tap', () => {
    const gesture = new Gesture();
    gesture.down(1, 100, 100, 0);
    // The long press's check hasn't come round yet when the finger lifts at 0.41 s.
    expect(gesture.lift(1, 0.41)).toEqual(['long', 'end']);
    // A quick lift is a tap, a drag's lift its drop, a long press's only its end, and a finger the touch doesn't know nothing.
    gesture.down(1, 100, 100, 1);
    expect(gesture.lift(1, 1.1)).toEqual(['tap']);
    gesture.down(1, 100, 100, 2);
    gesture.move(1, 120, 100, 2.1);
    expect(gesture.lift(1, 2.6)).toEqual(['drop']);
    gesture.down(1, 100, 100, 3);
    expect(gesture.time(3.45)).toBe('long');
    expect(gesture.lift(1, 3.6)).toEqual(['end']);
    expect(gesture.lift(1, 3.7)).toEqual([]);
    // Two fingers: the camera's, which ends with its last finger and is never long.
    gesture.down(1, 100, 100, 4);
    gesture.down(2, 200, 100, 4.1);
    expect(gesture.lift(1, 4.6)).toEqual([]);
    expect(gesture.lift(2, 4.7)).toEqual(['end']);
  });

  it('lets a long press still become a drag', () => {
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.time(0.5), (g) => g.move(1, 130, 100, 0.6), (g) => g.up(1, 0.7)])).toEqual(['long', 'drag', 'drop']);
  });

  it("turns a press into the camera's with a second finger, never a tap or a drag", () => {
    expect(
      run([(g) => g.down(1, 100, 100, 0), (g) => g.down(2, 200, 100, 0.05), (g) => g.move(1, 160, 100, 0.1), (g) => g.time(1), (g) => g.up(1, 1.1), (g) => g.up(2, 1.2)]),
    ).toEqual(['camera', 'end']);
    // Lifting the second finger first, and then the first, which hasn't moved.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.down(2, 200, 100, 0.05), (g) => g.up(2, 0.1), (g) => g.up(1, 0.15)])).toEqual(['camera', 'end']);
    // After a long press too.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.time(0.5), (g) => g.down(2, 200, 100, 0.6), (g) => g.up(1, 0.7), (g) => g.up(2, 0.8)])).toEqual([
      'long',
      'camera',
      'end',
    ]);
  });

  it('keeps a drag going whatever another finger does', () => {
    expect(
      run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 120, 100, 0.05), (g) => g.down(2, 300, 100, 0.1), (g) => g.up(2, 0.2), (g) => g.move(1, 150, 100, 0.3), (g) => g.up(1, 0.4)]),
    ).toEqual(['drag', 'drop']);
  });

  it('ends a cancelled touch with nothing done', () => {
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.cancel(1), (g) => g.up(1, 0.1)])).toEqual(['cancel']);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.move(1, 140, 100, 0.1), (g) => g.cancel(1), (g) => g.up(1, 0.2)])).toEqual(['drag', 'cancel']);
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.time(0.5), (g) => g.cancel(1)])).toEqual(['long', 'cancel']);
    // The next touch starts afresh.
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.cancel(1), (g) => g.down(2, 50, 50, 1), (g) => g.up(2, 1.1)])).toEqual(['cancel', 'tap']);
  });

  it('starts each touch afresh once every finger is up', () => {
    expect(run([(g) => g.down(1, 100, 100, 0), (g) => g.up(1, 0.1), (g) => g.down(2, 100, 100, 1), (g) => g.up(2, 1.1)])).toEqual(['tap', 'tap']);
    expect(run([(g) => g.down(1, 0, 0, 0), (g) => g.down(2, 50, 0, 0.1), (g) => g.up(1, 0.2), (g) => g.up(2, 0.3), (g) => g.down(3, 0, 0, 1), (g) => g.up(3, 1.1)])).toEqual([
      'camera',
      'end',
      'tap',
    ]);
  });
});

describe('isDoubleTap', () => {
  it('pairs two taps close in time and place', () => {
    expect(isDoubleTap(null, { x: 0, y: 0, t: 0 })).toBe(false);
    expect(isDoubleTap({ x: 100, y: 100, t: 1 }, { x: 110, y: 105, t: 1.2 })).toBe(true);
    expect(isDoubleTap({ x: 100, y: 100, t: 1 }, { x: 100, y: 100, t: 1 + DOUBLE_TAP.gap + 0.01 })).toBe(false);
    expect(isDoubleTap({ x: 100, y: 100, t: 1 }, { x: 100 + DOUBLE_TAP.distance + 1, y: 100, t: 1.1 })).toBe(false);
  });
});

describe('TurnHold', () => {
  it("holds a lone finger's moves back from the camera until it has gone further than a drag needs", () => {
    expect(CAMERA_TURN_DISTANCE).toBeGreaterThan(DRAG_DISTANCE);
    const hold = new TurnHold();
    hold.down(1, 100, 100);
    expect(hold.move(1, 100 + DRAG_DISTANCE, 100)).toBe(false);
    expect(hold.move(1, 100 + CAMERA_TURN_DISTANCE - 1, 100)).toBe(false);
    expect(hold.move(1, 100 + CAMERA_TURN_DISTANCE, 100)).toBe(true);
    // Once it turns the camera, it goes on doing so, even back near where it pressed.
    expect(hold.move(1, 101, 100)).toBe(true);
    hold.up(1);
    hold.down(1, 100, 100);
    expect(hold.move(1, 105, 100)).toBe(false);
  });

  it('lets two fingers, which pinch and pan, through at once', () => {
    const hold = new TurnHold();
    hold.down(1, 100, 100);
    hold.down(2, 200, 100);
    expect(hold.move(1, 102, 100)).toBe(true);
    expect(hold.move(2, 198, 100)).toBe(true);
  });

  it('passes moves of a finger it never saw go down', () => {
    expect(new TurnHold().move(7, 0, 0)).toBe(true);
  });
});
