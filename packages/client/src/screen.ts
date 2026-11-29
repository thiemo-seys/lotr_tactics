// The play page's size and shape (docs/game-spec.md section 12, Phones and tablets): whether it is in
// portrait, which a cover asks the person to turn, and whether it takes the compact layout, for a
// phone in landscape. Whether a press comes from a finger is decided per press, by the pointer
// event's type, so a laptop with a touch screen takes both the mouse and touch. No DOM.

/** The tallest page that takes the compact layout, in CSS pixels. */
export const COMPACT_HEIGHT = 500;

/** The smallest page everything works on and can be read at, in CSS pixels. */
export const SMALLEST_SCREEN = { width: 568, height: 300 } as const;

/** What the page's size decides. */
export interface ScreenShape {
  /** Taller than wide: a cover asks for landscape. */
  readonly portrait: boolean;
  /** At most COMPACT_HEIGHT tall: the overlay folds up so the board fills most of the page. */
  readonly compact: boolean;
}

/** The page's shape from its width and height in CSS pixels. */
export function screenShape(width: number, height: number): ScreenShape {
  return { portrait: height > width, compact: height <= COMPACT_HEIGHT };
}

/**
 * Whether the device is a touch device, from the media queries on its main pointer: one that can't
 * hover and is coarse, a finger. Such a device shows no keys on its buttons or in tooltips, and caps
 * the frame rate unless the person has chosen.
 */
export function isTouchDevice(media: { readonly hover: boolean; readonly coarse: boolean }): boolean {
  return !media.hover && media.coarse;
}
