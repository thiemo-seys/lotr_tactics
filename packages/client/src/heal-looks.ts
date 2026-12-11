// How the viewer draws an ability's heals (docs/viewer-spec.md section 5, Heals): the rune circle
// under the healer through its wind-up, the ribbons of light to the units it heals, and the bloom on
// each, with its health bar filling. Picked from the study in art/polish-study/ (Grace of Imladris).
// Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest of the effects'
// look is in look.ts.

export const HEAL_LOOKS = {
  /** A heal's light, the same for every healer so a heal reads as one, and a paler cut of it for the brightest parts. */
  colour: 0x9cf0b0,
  core: 0xe2ffe8,
  /**
   * The circle of runes on the ground under the healer (section 5, Heals): `size` across, turning
   * `turn` radians a second, growing in through the wind-up to `strength`, swelling by `swell` and
   * flaring by `flare` as the heal goes off, and fading over `fade` after.
   */
  circle: { size: 1.9, turn: 0.9, strength: 0.85, swell: 0.25, flare: 0.6, fade: 0.5 },
  /** As the heal goes off: a flash `glow` across at the healer's hand, and `sparks` pale sparks bursting from it over `seconds`. */
  release: { glow: 2.2, sparks: 16, seconds: 0.45 },
  /**
   * A ribbon of light from the healer's hand to each unit healed (section 5, Heals): its head leaves
   * `lead` before the heal lands, its tail follows it in over `tail`, along a curve that swings `swing`
   * out to the side and `arc` up; `width` thick, in `segments` pieces, with a glow `glow` across at its head.
   */
  ribbon: { lead: 0.2, tail: 0.3, swing: 0.35, arc: 0.75, width: 0.045, segments: 14, glow: 0.55 },
  /**
   * The bloom on a unit healed (section 5, Heals): over `seconds`, coming in over `in` and going over
   * `out`, a circle of runes `circle` across on the ground under it, turning `turn` radians a second
   * the other way, and a column of rising light `radius` round and `height` tall; `motes` motes spiral up it,
   * `sparks` pale sparks burst up from its feet, a ring spreads out to `ring` over `ringSeconds`, a
   * flash `flash` across lights its chest, and a light `light` strong lights it and the ground.
   */
  bloom: { seconds: 1.35, in: 0.08, out: 0.6, circle: 2, turn: 1.2, radius: 0.55, height: 2.4, motes: 14, sparks: 18, ring: 1.2, ringSeconds: 0.5, flash: 2, light: 7 },
  /** Its health bar fills over `fill`, rather than jumping, and the part healed glows on it over `glow`. */
  bar: { fill: 0.45, glow: 0.7 },
} as const;
