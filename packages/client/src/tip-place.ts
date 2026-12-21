export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const TIP_GAP = 8;

export function placeTip(
  anchor: Box,
  card: { readonly width: number; readonly height: number },
  view: { readonly width: number; readonly height: number },
  avoid: Box | null = null,
): { left: number; top: number } {
  const { width, height } = card;
  const level = (box: Box) => clamp((box.top + box.bottom) / 2 - height / 2, TIP_GAP, view.height - height - TIP_GAP);
  if (avoid !== null) {
    const placed = overOf(anchor, card, view);
    if (overlaps(placed.left, placed.top, width, height, avoid)) {
      const left = Math.min(anchor.left, avoid.left);
      const right = Math.max(anchor.right, avoid.right);
      const onLeft = left - TIP_GAP - width >= TIP_GAP;
      const onRight = right + TIP_GAP + width <= view.width - TIP_GAP;
      const leftFirst = (anchor.left + anchor.right) / 2 <= (avoid.left + avoid.right) / 2;
      if (onLeft && (leftFirst || !onRight)) return { left: left - TIP_GAP - width, top: level(anchor) };
      if (onRight) return { left: right + TIP_GAP, top: level(anchor) };
    }
    return placed;
  }
  return overOf(anchor, card, view);
}

export function besideCard(
  placed: { readonly left: number; readonly top: number },
  card: { readonly width: number; readonly height: number },
  view: { readonly width: number },
  keep: Box | null,
): { left: number; top: number } {
  const { left, top } = placed;
  if (keep === null || !overlaps(left, top, card.width, card.height, keep)) return { left, top };
  const spots = [keep.left - TIP_GAP - card.width, keep.right + TIP_GAP].filter((x) => x >= TIP_GAP && x + card.width <= view.width - TIP_GAP);
  const nearest = spots.sort((a, b) => Math.abs(a - left) - Math.abs(b - left))[0];
  return { left: nearest ?? left, top };
}

function overOf(anchor: Box, { width, height }: { readonly width: number; readonly height: number }, view: { readonly width: number; readonly height: number }): { left: number; top: number } {
  const left = clamp((anchor.left + anchor.right) / 2 - width / 2, TIP_GAP, view.width - width - TIP_GAP);
  const above = anchor.top - height - TIP_GAP;
  const below = anchor.bottom + TIP_GAP;
  const top = above >= TIP_GAP ? above : below + height <= view.height - TIP_GAP ? below : Math.max(TIP_GAP, view.height - height - TIP_GAP);
  return { left, top };
}

function overlaps(left: number, top: number, width: number, height: number, box: Box): boolean {
  return left < box.right && left + width > box.left && top < box.bottom && top + height > box.top;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
