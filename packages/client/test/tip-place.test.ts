import { describe, expect, it } from 'vitest';
import { TIP_GAP, placeTip, type Box } from '../src/tip-place.js';

const view = { width: 1600, height: 900 };
const card = { width: 300, height: 400 };
const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });

describe('placeTip', () => {
  it('puts the card above the element, centred on it, or below it where above has no room', () => {
    expect(placeTip(box(700, 500, 800, 540), card, view)).toEqual({ left: 600, top: 500 - 400 - TIP_GAP });
    expect(placeTip(box(700, 100, 800, 140), card, view)).toEqual({ left: 600, top: 140 + TIP_GAP });
  });

  it('keeps the card inside the window', () => {
    expect(placeTip(box(0, 500, 40, 540), card, view).left).toBe(TIP_GAP);
    expect(placeTip(box(1580, 500, 1600, 540), card, view).left).toBe(1600 - 300 - TIP_GAP);
    // Neither above nor below fits: as low as fits.
    expect(placeTip(box(700, 200, 800, 700), card, { width: 1600, height: 600 }).top).toBe(600 - 400 - TIP_GAP);
  });

  it('keeps clear of what the element lights, such as a Captain’s file, beside them both on the element’s side', () => {
    // A Captain left of the middle, whose file runs up the board from its label: the card goes to their left.
    const label = box(500, 420, 596, 450);
    const file = box(470, 120, 700, 520);
    const left = placeTip(label, card, view, file);
    expect(left.left + card.width).toBeLessThanOrEqual(470 - TIP_GAP);
    expect(left.top).toBe(435 - 200);
    // One right of the middle: to their right.
    const right = placeTip(box(1004, 420, 1100, 450), card, view, box(900, 120, 1130, 520));
    expect(right.left).toBe(1130 + TIP_GAP);
  });

  it('takes the other side when the element’s own has no room, and stays put if neither has', () => {
    expect(placeTip(box(150, 420, 246, 450), card, view, box(120, 120, 350, 520)).left).toBe(350 + TIP_GAP);
    const narrow = { width: 700, height: 900 };
    expect(placeTip(box(300, 420, 396, 450), card, narrow, box(200, 120, 500, 520))).toEqual(placeTip(box(300, 420, 396, 450), card, narrow));
  });

  it('stays where it would go when that already keeps clear', () => {
    const label = box(700, 500, 800, 540);
    expect(placeTip(label, card, view, box(650, 560, 850, 700))).toEqual(placeTip(label, card, view));
  });
});
