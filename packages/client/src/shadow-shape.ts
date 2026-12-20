import { UNIT_SHADOWS } from './look.js';

export interface ShadowShape {
  radius: number;
  strength: number;
}

export function shadowShapeInto(out: ShadowShape, height: number, large: boolean, shrunkPawn: boolean, opacity: number): ShadowShape {
  const { radius, large: largeScale, minor: minorScale, fadeHeight, sinkDepth } = UNIT_SHADOWS;
  const above = height >= 0 ? 1 - height / fadeHeight : 1 + height / sinkDepth;
  out.radius = radius * (large ? largeScale : shrunkPawn ? minorScale : 1);
  out.strength = Math.min(1, Math.max(0, above)) * Math.min(1, Math.max(0, opacity));
  return out;
}
