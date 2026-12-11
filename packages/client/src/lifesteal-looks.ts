// How the viewer draws lifesteal (docs/viewer-spec.md section 5, Lifesteal): the ribbon of light each
// hit tears out of the unit struck into the unit that drinks it, and for an ability that heals from
// its damage, Gollum's My precious, the hunger: shards and a red flash on the unit bitten, a light on
// each, and a gold ring turning at the drinker's feet. Picked from the study in art/polish-study/
// (Precious hunger). Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the
// rest of the effects' look is in look.ts.

export const LIFESTEAL_LOOKS = {
  /** Lifesteal's gold, the same for every drinker so it reads as one, and a paler cut of it. */
  colour: 0xf0c040,
  core: 0xfff0b8,
  /**
   * A ribbon of the Health taken (section 5, Lifesteal): it leaves the unit struck, at its chest a
   * little towards the drinker, as the hit lands, and reaches the drinker's chest `travel` later,
   * when its health bar starts to fill, over `fill`; its tail follows over `tail`. It swings `swing`
   * out to the side, each bite in turn to the other, and `arc` up; `width` thick, in `segments`
   * pieces, with a glow `glow` across at its head, and a glow `arrive` across at the drinker's chest
   * as it arrives. An item's, Glamdring's, is `item` as thick and bright, and has nothing more.
   */
  ribbon: { travel: 0.2, tail: 0.28, fill: 0.2, swing: 0.45, arc: 0.4, width: 0.05, segments: 12, glow: 0.42, arrive: 1.3, item: 0.6 },
  /**
   * An ability's bite (section 5, Lifesteal): `shards` shards torn out of the unit bitten towards the
   * drinker over `seconds`, in `shard`, with a flash `flash` across in `flashColour`; a red light
   * `light` strong on it and a gold one `drink` strong on the drinker as the ribbon arrives.
   */
  bite: { shards: 12, seconds: 0.4, shard: 0xff8a50, flash: 1.3, flashColour: 0xffb080, light: 2.5, lightColour: 0xff6a3a, drink: 1.6 },
  /**
   * The hunger (section 5, Lifesteal): a gold ring `radius` round at the drinker's feet, turning
   * `turn` radians a second and bobbing, from its first bite's arrival until `linger` after its
   * last, coming in over `in` and going over `out`; brighter with each bite, up to `bites`, and
   * swelling by `swell` as each arrives, over a soft pool of gold `pool` across. As its last bite
   * arrives, `sparks` pale gold sparks rise from its feet.
   */
  hunger: { radius: 0.5, turn: 1.6, linger: 1.1, in: 0.12, out: 0.5, bites: 3, swell: 0.12, pool: 1.9, sparks: 16 },
} as const;
