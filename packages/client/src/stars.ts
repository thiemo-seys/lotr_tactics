import type { Star } from '@lotr-tactics/sim';
import type { PoseHeights } from './animation.js';
import { HEX_RADIUS } from './layout.js';

export const STAR_GROW = 1.1;

export const LARGE_PAWN_SCALE = 1.35;

export const MINOR_PAWN_SCALE = 0.75;

export const LABEL = { height: 1.8, aboveLarge: 0.3, clear: 0.15 } as const;

export const STAR_COLOURS = {
  trim: [0x6b6f74, 0xc9ced4, 0xc4a04a],
} as const satisfies Record<string, readonly [number, number, number]>;

export function starColour(part: keyof typeof STAR_COLOURS, star: Star): number {
  return STAR_COLOURS[part][star - 1]!;
}

export function modelCandidates(unitId: string, star: Star): string[] {
  const names: string[] = [];
  for (let s = star; s > 1; s--) names.push(`${unitId}-${s}`);
  names.push(unitId);
  return names;
}

export function pickModel(unitId: string, star: Star, available: ReadonlySet<string>): string | null {
  return modelCandidates(unitId, star).find((name) => available.has(name)) ?? null;
}

export function starScale(star: Star, reach: number): number {
  if (star === 1) return 1;
  const fit = reach > 0 ? HEX_RADIUS / reach : STAR_GROW;
  return Math.max(1, Math.min(STAR_GROW, fit));
}

export function modelLabelHeight(scale: number, top: number, large: boolean): number {
  const height = LABEL.height * scale;
  return large ? Math.max(height, top * scale + LABEL.aboveLarge) : height;
}

export function labelHeight(scale: number, top: number, large: boolean, strike: number): number {
  return Math.max(modelLabelHeight(scale, top, large), clearOf(scale, strike));
}

export function poseRises(scale: number, top: number, large: boolean, strike: number, raised: PoseHeights): PoseHeights {
  const height = labelHeight(scale, top, large, strike);
  const riseTo = (reached: number) => Math.max(0, clearOf(scale, reached) - height);
  return { victory: riseTo(raised.victory), moment: riseTo(raised.moment) };
}

function clearOf(scale: number, height: number): number {
  return scale * height + LABEL.clear;
}
