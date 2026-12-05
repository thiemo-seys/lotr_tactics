// Where a tooltip's card goes (docs/game-spec.md section 12, Tooltips; Phones and tablets): above
// the element it describes if it fits, otherwise below; in the compact layout, beside it; always
// inside the window. A card that would cover something lit for the element, such as a Captain's
// file while its card shows (docs/viewer-spec.md section 5, The Captain's file), goes beside both
// instead, on the element's side of it, where it fits. No DOM, so it can be tested.

/** A box on screen in CSS pixels. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Space kept between the card and the element, and the edges of the window. */
export const TIP_GAP = 8;

/**
 * The card's top-left corner, for a card `width` × `height` describing `anchor` in a window
 * `view.width` × `view.height`: `beside` in the compact layout, and keeping clear of `avoid` if given.
 */
export function placeTip(
  anchor: Box,
  card: { readonly width: number; readonly height: number },
  view: { readonly width: number; readonly height: number },
  beside: boolean,
  avoid: Box | null = null,
): { left: number; top: number } {
  const { width, height } = card;
  const level = (box: Box) => clamp((box.top + box.bottom) / 2 - height / 2, TIP_GAP, view.height - height - TIP_GAP);
  if (avoid !== null) {
    const placed = beside ? besideOf(anchor, card, view) : overOf(anchor, card, view);
    if (overlaps(placed.left, placed.top, width, height, avoid)) {
      // Beside the element and what it lights together, on the element's side of what it lights first.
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
  return beside ? besideOf(anchor, card, view) : overOf(anchor, card, view);
}

/** Above the element if it fits, otherwise below, centred on it. */
function overOf(anchor: Box, { width, height }: { readonly width: number; readonly height: number }, view: { readonly width: number; readonly height: number }): { left: number; top: number } {
  const left = clamp((anchor.left + anchor.right) / 2 - width / 2, TIP_GAP, view.width - width - TIP_GAP);
  const above = anchor.top - height - TIP_GAP;
  const below = anchor.bottom + TIP_GAP;
  const top = above >= TIP_GAP ? above : below + height <= view.height - TIP_GAP ? below : Math.max(TIP_GAP, view.height - height - TIP_GAP);
  return { left, top };
}

/** To the element's right if it fits, otherwise to its left, level with its middle. */
function besideOf(anchor: Box, { width, height }: { readonly width: number; readonly height: number }, view: { readonly width: number; readonly height: number }): { left: number; top: number } {
  const right = anchor.right + TIP_GAP;
  const left =
    right + width <= view.width - TIP_GAP ? right : anchor.left - TIP_GAP - width >= TIP_GAP ? anchor.left - TIP_GAP - width : Math.max(TIP_GAP, view.width - width - TIP_GAP);
  return { left, top: clamp((anchor.top + anchor.bottom) / 2 - height / 2, TIP_GAP, view.height - height - TIP_GAP) };
}

function overlaps(left: number, top: number, width: number, height: number, box: Box): boolean {
  return left < box.right && left + width > box.left && top < box.bottom && top + height > box.top;
}

/** `value` within `min` and `max`, or `min` where they cross. */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
