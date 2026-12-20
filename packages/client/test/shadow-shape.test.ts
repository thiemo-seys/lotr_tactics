import { describe, expect, it } from 'vitest';
import { UNIT_SHADOWS } from '../src/look.js';
import { shadowShapeInto, type ShadowShape } from '../src/shadow-shape.js';

const shape = (height: number, large = false, shrunkPawn = false, opacity = 1): ShadowShape => shadowShapeInto({ radius: 0, strength: 0 }, height, large, shrunkPawn, opacity);

describe('unit shadows (viewer-spec section 3, Arena, Shadows)', () => {
  it('lie at full strength under a unit standing on the ground', () => {
    expect(shape(0)).toEqual({ radius: UNIT_SHADOWS.radius, strength: 1 });
  });

  it("are wider under a Large unit and narrower under a summon's shrunk pawn (section 4, Models), but not under its model", () => {
    expect(shape(0, true).radius).toBeGreaterThan(shape(0).radius);
    expect(shape(0, false, true).radius).toBeLessThan(shape(0).radius);
    expect(shape(0, true).radius).toBe(UNIT_SHADOWS.radius * UNIT_SHADOWS.large);
    expect(shape(0, false, true).radius).toBe(UNIT_SHADOWS.radius * UNIT_SHADOWS.minor);
  });

  it('fade as a unit is thrown up, gone at the fading height', () => {
    expect(shape(UNIT_SHADOWS.fadeHeight / 2).strength).toBeCloseTo(1 - 1 / 2);
    expect(shape(UNIT_SHADOWS.fadeHeight).strength).toBe(0);
    expect(shape(UNIT_SHADOWS.fadeHeight * 2).strength).toBe(0);
  });

  it('fade as a unit sinks below the ground, gone at the sinking depth', () => {
    expect(shape(-UNIT_SHADOWS.sinkDepth / 4).strength).toBeCloseTo(1 - 1 / 4);
    expect(shape(-UNIT_SHADOWS.sinkDepth).strength).toBe(0);
  });

  it('fade with the unit itself', () => {
    expect(shape(0, false, false, 0.3).strength).toBeCloseTo(0.3);
    expect(shape(UNIT_SHADOWS.fadeHeight / 2, false, false, 0.5).strength).toBeCloseTo((1 - 1 / 2) * 0.5);
  });
});
