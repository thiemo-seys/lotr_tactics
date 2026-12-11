// How the viewer draws buffs, slows and Armor or Magic Resist reductions while they last
// (docs/viewer-spec.md section 5, Statuses, Living auras): each its own aura, told apart by its shape
// and how it moves, not only by its colour. A buff stands in a turning circle of runes and a column
// of light, sparks rising round it and light running up its armour; a slow stands on spreading frost,
// ice spikes round its feet, mist drifting and a frosted skin; a reduction stands on scorched ground
// with glowing cracks, flakes falling off it and cracks in its armour. Picked from the study in
// art/polish-study/ (Living auras). Colours are sRGB hex, sizes world units, times seconds,
// *(placeholders)*; the rest of the effects' look is in look.ts.

export const AURA_LOOKS = {
  /**
   * How an aura comes and goes: in over `in` from its status, out over `out` before it ends; a
   * newer status of the same kind keeps it, to the later end (effects.ts, statusRing). The landing's
   * flash runs over `land`.
   */
  in: 0.25,
  out: 0.35,
  land: 0.45,
  /**
   * A buff, in its stat's colour (look.ts, EFFECTS.buff): a circle of runes `runes` across on the
   * ground, opening over `open`; a column of light `column` high, `radius` round, flaring `flare`
   * as it lands, its light `columnGlow` strong while it lasts; `motes` streaks of light rising round
   * the unit, each `mote` long; and a skin of light over its armour at `skin`, flaring `skinFlare`
   * as it lands, with a band of light running up it every `sweep`. As it lands, `sparks` sparks rise
   * from its chest and a hex ring spreads to `ring` across; a warm light `light` strong, `glow` while
   * it lasts, in `lightColour`.
   */
  buff: {
    runes: 2.1,
    open: 0.35,
    column: 2.2,
    radius: 0.46,
    flare: 0.3,
    columnGlow: 0.18,
    motes: 14,
    mote: 0.24,
    skin: 0.55,
    skinFlare: 1.2,
    sweep: 1.2,
    sparks: 18,
    ring: 1.4,
    light: 4,
    glow: 1,
    lightColour: 0xffd27a,
  },
  /**
   * A slow, in ice: frost `frost` across spreading on the ground over `spread` and drawing back over
   * the aura's `out`; `spikes` ice spikes shooting up round its feet, `spike` high, one after another;
   * `puffs` puffs of mist drifting round them; a frosted skin at `skin`. As it lands, `shards` shards
   * of ice burst from its chest with a flash, and an icy light `light` strong; as it ends, its spikes
   * shatter into `shatter` shards.
   */
  slow: { colour: 0x9fd8ff, frost: 2, spread: 0.5, spikes: 9, spike: 0.34, puffs: 6, skin: 0.45, shards: 20, light: 3, shatter: 14 },
  /**
   * A reduction, in a red lifted from today's so it shows on the dark ground: scorched ground `cracks`
   * across with cracks glowing in it, spreading over `spread`; `flakes` dark flakes with glowing
   * edges peeling off its shoulders and falling; a skin of glowing cracks at `skin`, flaring as it
   * lands. As it lands, `shards` dark shards and as many hot sparks burst from its chest, and a red
   * light `light` strong, `glow` while it lasts, throbbing.
   */
  reduce: { colour: 0xe0402c, cracks: 2.3, spread: 0.3, flakes: 14, flake: 0.05, skin: 0.75, shards: 12, light: 3.5, glow: 0.8 },
} as const;
