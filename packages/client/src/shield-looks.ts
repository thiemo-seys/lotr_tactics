// How the viewer draws shields (docs/viewer-spec.md section 5, Shields): the aegis of light round a
// shielded unit, the column of light that drops an ability's shield onto it, the ripples where blows
// strike it, and its breaking. Picked from the study in art/polish-study/ (Aegis of light). Colours
// are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest of the effects' look is
// in look.ts.

export const SHIELD_LOOKS = {
  /**
   * The shell (section 5, Shields): a sphere of living light round the unit, `size` of its chest
   * height plus `pad` in radius, at most `maxRadius`, its middle `centre` of its radius up. Light
   * flows through it in `colour`, with a fine hex lattice in `lattice` and a bright rim; struck
   * parts and cracks go to `core`. It pops in over `grow` from `from` of its size, past it and back,
   * fades over `fade` as it expires, and dims from `strength[1]` to `strength[0]` as it wears. Worn
   * past `crackFrom` of what was given, cracks open in it, up to `crack`; below `flickerBelow` it
   * flickers, `flicker` deep, except under reduced motion.
   */
  shell: {
    colour: 0x9fd8ff,
    core: 0xe8f4ff,
    lattice: 0x6fb8ff,
    size: 0.95,
    pad: 0.1,
    maxRadius: 0.95,
    centre: 0.8,
    grow: 0.32,
    from: 0.2,
    fade: 0.25,
    strength: [0.55, 1],
    crackFrom: 0.2,
    crack: 0.5,
    flickerBelow: 0.35,
    flicker: 0.3,
  },
  /**
   * A blow it absorbs (section 5, Shields): a ring of light runs out over the shell from where it
   * struck, at `speed` radians a second, for `seconds`, with a flash there; `sparks` sparks fly off
   * the struck point over `sparkSeconds`, and a glow `glow` across flares there.
   */
  hit: { seconds: 0.8, speed: 4.2, sparks: 10, sparkSeconds: 0.3, spark: 0xffffff, glow: 0.8 },
  /** A soft pool of its light on the ground under it, `size` across, at `strength`, dimming as it wears. */
  pool: { size: 2, strength: 0.32 },
  /**
   * An ability's shield (section 5, Shields): a column of light `width` across drops onto the unit
   * from `from` above over `seconds`, narrowing and fading as it lands; `sparks` sparks spiral in
   * onto the shell, a ring spreads `ring` out on the ground, and a flash `flash` across at its chest.
   * None for a shield from a trait, an item or a Gift; Light of Valinor has its own column.
   */
  land: { seconds: 0.55, from: 2.4, width: 0.55, height: 4, colour: 0xe8f4ff, sparks: 14, ring: 1.5, flash: 1.3 },
  /**
   * Used up (section 5, Shields): the shell bursts into `shards` faceted shards of its light and
   * `sparks` white sparks, flying out and falling over `seconds`, with a flash `flash` across and a
   * ring out to `ring` on the ground.
   */
  break: { seconds: 0.8, shards: 26, sparks: 16, flash: 1.9, ring: 2, colour: 0x9fd8ff, spark: 0xffffff },
} as const;
