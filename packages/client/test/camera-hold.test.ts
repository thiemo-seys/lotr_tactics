import { describe, expect, it } from 'vitest';
import { CameraHold } from '../src/camera-hold.js';

/** A hold that records what it turns the controls to, and how often it puts the camera back. */
function watched() {
  const seen = { enabled: true, locks: 0 };
  const hold = new CameraHold(
    (enabled) => {
      seen.enabled = enabled;
    },
    () => seen.locks++,
  );
  return { hold, seen };
}

describe('camera hold', () => {
  it('starts free, as the viewer leaves it', () => {
    const { hold } = watched();
    expect(hold.free).toBe(true);
    expect(hold.enabled).toBe(true);
  });

  it('turns the controls off as it is locked, and puts the camera back', () => {
    const { hold, seen } = watched();
    hold.free = false;
    expect(seen).toEqual({ enabled: false, locks: 1 });
    hold.free = true;
    expect(seen).toEqual({ enabled: true, locks: 1 });
  });

  it("puts the camera back only when it is locked, not when it's set locked again", () => {
    const { hold, seen } = watched();
    hold.free = false;
    hold.free = false;
    expect(seen.locks).toBe(1);
  });

  it('holds a free camera still while a unit is dragged', () => {
    const { hold, seen } = watched();
    hold.dragging = true;
    expect(seen.enabled).toBe(false);
    hold.dragging = false;
    expect(seen.enabled).toBe(true);
  });

  it('keeps a locked camera locked when a drag ends', () => {
    const { hold, seen } = watched();
    hold.free = false;
    hold.dragging = true;
    hold.dragging = false;
    expect(seen.enabled).toBe(false);
    expect(hold.enabled).toBe(false);
  });

  it('frees the camera after a drag only once the drag ends', () => {
    const { hold, seen } = watched();
    hold.free = false;
    hold.dragging = true;
    hold.free = true;
    expect(seen.enabled).toBe(false);
    hold.dragging = false;
    expect(seen.enabled).toBe(true);
  });
});
