export const CLICK_SLOP = 5;

interface Point {
  readonly x: number;
  readonly y: number;
}

export function isClick(from: Point, to: Point): boolean {
  return (to.x - from.x) ** 2 + (to.y - from.y) ** 2 <= CLICK_SLOP ** 2;
}
