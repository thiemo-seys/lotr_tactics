// How the viewer draws a horn (docs/viewer-spec.md section 5, Horns): a cast that rallies the allies
// round its caster, such as Boromir's Horn of Gondor and Gamling's Horn of the Hornburg. Its blast
// bursts from the caster's hand as a dome of rippling air and light out over the hexes it reaches,
// with shafts of light, dust thrown up along the ground and a light on the units; a column of light
// rises from each ally as the blast reaches it, and a chain of light snaps from the caster to each
// enemy it taunts. Picked from the study in art/polish-study/ (Call of Gondor). Colours are sRGB hex,
// sizes world units, times seconds, *(placeholders)*; the rest of the effects' look is in look.ts.

export const HORN_LOOKS = {
  /** The blast's light, warm gold for every horn, and its pale core. */
  colour: 0xffd27a,
  core: 0xfff0c0,
  /**
   * The blast: a dome of rippling air and light from the caster's hex out to the hexes it reaches over
   * `seconds`, from `from` across, `height` as high as it is wide, fading as it goes, its edge a thin
   * bright ring on the ground with a wider gold one `lag` behind; a pool of light `pool` across on the
   * ground, fading over `poolSeconds`.
   */
  blast: { seconds: 0.55, from: 0.3, height: 0.45, strength: 0.7, lag: 0.08, pool: 3.2, poolSeconds: 1.2 },
  /**
   * At the caster's hand: a glow gathering through the wind-up, `glow` across, and a light `gather`
   * strong; as the horn sounds the glow flares, `rays` shafts of light `ray` long burst from it,
   * turning, over `raySeconds`, and the light flares to `flare` over `flareSeconds`, in `light`.
   */
  hand: { glow: 1.8, gather: 2, rays: 9, ray: 2.2, raySeconds: 0.6, flare: 6, flareSeconds: 0.6, light: 0xffd890 },
  /** Dust thrown up along the ground as the blast passes: `puffs` places round it, three puffs each, `size` across, lasting `seconds`. */
  dust: { puffs: 18, colour: 0xa08a6c, size: 0.34, seconds: 0.9, strength: 0.55 },
  /**
   * Each ally the blast reaches, as it reaches it: a column of light `height` high rising from it and
   * narrowing over `seconds`; `embers` embers rising round it; a hex ring spreading to `ring` across
   * over `ringSeconds`; a light `light` strong on the allies, in `lightColour`.
   */
  ally: { height: 2.6, radius: 0.5, seconds: 0.8, embers: 12, ring: 0.85, ringSeconds: 0.5, light: 4, lightColour: 0xffc860 },
  /**
   * Each enemy its cast taunts, as the blast reaches it: a chain of `links` links of light from the
   * caster's chest to its own snaps out over `snap` of its `seconds`, sagging, pulls taut and fades
   * over its second half, with sparks and a flash `flash` across at its chest as it catches.
   */
  chain: { links: 12, seconds: 0.7, snap: 0.2, sag: 0.25, sparks: 10, flash: 1.2 },
} as const;
