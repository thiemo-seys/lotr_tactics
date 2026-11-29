// The page's size and shape (docs/game-spec.md section 12, Phones and tablets; docs/viewer-spec.md section 7).

import { describe, expect, it } from 'vitest';
import { COMPACT_HEIGHT, SMALLEST_SCREEN, isTouchDevice, screenShape } from '../src/screen.js';

describe('screenShape', () => {
  it('is in portrait whenever the page is taller than wide, and not when it is square or wider', () => {
    expect(screenShape(402, 681).portrait).toBe(true);
    expect(screenShape(320, 568).portrait).toBe(true);
    expect(screenShape(834, 1194).portrait).toBe(true);
    expect(screenShape(501, 502).portrait).toBe(true);
    expect(screenShape(500, 500).portrait).toBe(false);
    expect(screenShape(756, 352).portrait).toBe(false);
    expect(screenShape(1920, 1080).portrait).toBe(false);
  });

  it('takes the compact layout at 500 CSS pixels tall and below, and not above', () => {
    expect(COMPACT_HEIGHT).toBe(500);
    expect(screenShape(1040, 500).compact).toBe(true);
    expect(screenShape(1040, 501).compact).toBe(false);
    // Phones in landscape, under the browser's bars and full screen.
    for (const [width, height] of [
      [SMALLEST_SCREEN.width, SMALLEST_SCREEN.height],
      [568, 320],
      [756, 308],
      [756, 352],
      [838, 390],
      [945, 396],
      [956, 440],
    ] as const) {
      expect(screenShape(width, height)).toEqual({ portrait: false, compact: true });
    }
    // Tablets and foldables in landscape keep the desktop layout, as do desktops.
    for (const [width, height] of [
      [944, 656],
      [1024, 640],
      [1194, 834],
      [1040, 932],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      expect(screenShape(width, height)).toEqual({ portrait: false, compact: false });
    }
  });
});

describe('isTouchDevice', () => {
  it('is a device whose main pointer is a finger: coarse and unable to hover', () => {
    expect(isTouchDevice({ hover: false, coarse: true })).toBe(true);
    expect(isTouchDevice({ hover: true, coarse: false })).toBe(false);
    // A laptop with a touch screen has a mouse as its main pointer.
    expect(isTouchDevice({ hover: true, coarse: true })).toBe(false);
    expect(isTouchDevice({ hover: false, coarse: false })).toBe(false);
  });
});
