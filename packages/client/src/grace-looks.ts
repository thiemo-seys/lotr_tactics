// How the viewer draws roster slice C's Grace and the save (docs/viewer-spec.md section 5, Grace and
// the save): the Evenstar's gem at a unit's chest, the fall of light as Grace lands, and the burst of
// rays as it saves. Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest
// of the effects' look is in look.ts.

export const GRACE_LOOKS = {
  /**
   * The gem (section 5, Grace): a pale faceted gem `gem` across in a crescent setting `size` across,
   * open at the top over `arc` radians of a ring, in silver-white over a darker `edge`, held `ahead`
   * of the unit's chest towards the camera so the model doesn't hide it. A faint glow `glow` across
   * glints `rate` times a second, between `glint[0]` and `glint[1]` of its strength; steady at
   * `glint[0]` under reduced motion. It grows in over `grow` as Grace lands; an unspent Grace fades
   * over `fade` to its expiry, and one on a unit that dies shrinks away over `grow`.
   */
  gem: {
    colour: 0xe6ecf5,
    edge: 0x3a4250,
    shine: 0xf4f8ff,
    size: 0.2,
    gem: 0.11,
    arc: 3.5,
    ahead: 0.38,
    glow: 0.34,
    glint: [0.35, 0.8],
    rate: 0.6,
    grow: 0.15,
    fade: 0.3,
  },
  /**
   * The fall of light as Grace lands (section 5, Grace): a beam `width` thick in the ability's
   * colour, its head falling from `from` above the chest to it over `seconds`, `tail` long, with a
   * glow at its head. None under reduced motion.
   */
  fall: { seconds: 0.35, from: 1.5, tail: 0.55, width: 0.03, glow: 0.4 },
  /**
   * The save (section 5, The save): eight rays of white light `length` long and `width` thick burst
   * from the chest over `seconds`, with a ring of `sparks` pale sparks spreading `spread` out round
   * it and a flash `flash` across. The Grace's heal fills the health bar from its sliver over `fill`,
   * after the hit's chunk has held for `hold`, as it starts to drain (look.ts, EFFECTS.drain).
   */
  save: { seconds: 0.4, rays: 8, length: 0.85, width: 0.028, colour: 0xffffff, sparks: 12, spread: 0.7, spark: 0xdfe8f5, flash: 1.1, hold: 0.25, fill: 0.35 },
} as const;
