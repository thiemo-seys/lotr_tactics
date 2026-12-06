// How the viewer draws roster slice B's marks (docs/viewer-spec.md section 5, Pulls, drains, Despair
// and feeding): the pull's chain, the mana drain's chunk and wisp, the Despair circlet and the Sage's
// thread of light. Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest
// of the effects' look is in look.ts.

export const TETHER_LOOKS = {
  /**
   * A pull (section 5, Pull): a taut chain from the caster's hand to the pulled unit's chest, `links`
   * faceted links `link` long and `width` thick in the ability's colour darkened to `dark`, over a
   * thin line of light in its colour, `line` thick; the hand is `hand` ahead of the caster's chest.
   * With no `displace` event, it reaches the unit over `reach` seconds and snaps back over `snap`.
   */
  pull: { links: 9, link: 0.16, width: 0.05, dark: 0.42, line: 0.018, hand: 0.3, reach: 0.12, snap: 0.18 },
  /**
   * A mana drain (section 5, Mana drain): the mana lost shows as a pale chunk after the mana bar,
   * holding `hold` and draining over `seconds`, as the health bar's does; and a wisp `size` across in
   * the ability's colour flies from the target's chest to the caster's over `wisp`, `arc` above the
   * line at its middle, with `trail` glows behind it.
   */
  drain: { hold: 0.25, seconds: 0.35, wisp: 0.4, size: 0.45, arc: 0.6, trail: 5 },
  /**
   * Despair (section 5, Despair): a broken circlet, a ring `size` across with a gap of `gap` radians,
   * hanging `above` the unit's head, tipped `tilt` radians, in a dull ash grey with a darker edge,
   * sinking and rising by `bob` `rate` times a second; it grows in and out over `grow`.
   */
  despair: { colour: 0x8a857d, edge: 0x2b2926, size: 0.34, gap: 0.9, above: 0.12, tilt: 0.22, opacity: 0.9, bob: 0.05, rate: 0.45, grow: 0.15 },
  /**
   * Feeding the carry (section 5, Feeding the carry): a thread of light in the Sage trait's colour
   * runs from the Sage's chest to the fed unit's over `seconds`, `width` thick, with `motes` motes
   * along it, then fades over `fade`; at `faint` of its strength when it fed nothing. As it arrives,
   * `burst` sparks at the fed unit's mana bar, `bar` above its head, and the mana it gained glows on
   * the bar for `glow`.
   */
  feed: { seconds: 0.4, fade: 0.3, width: 0.025, motes: 5, faint: 0.3, burst: 8, bar: 0.55, glow: 0.5 },
} as const;
