// How the viewer draws a signature strike (docs/viewer-spec.md section 5, Signature strikes): an
// ability whose blow lands on the hexes round its caster or an area, such as Gimli's And my axe! and
// the Balrog's Whip of flame. Its hexes heat through the wind-up as grit lifts off the ground, then
// the blow sweeps a trail of fire round its caster, a burning shockwave crosses the ground with dust
// and rock, the hexes flash white-hot and cool to glowing cracks. Picked from the study in
// art/polish-study/ (Cataclysm). Each strike burns in its ability's colour, with white-hot light at
// the blow. Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest of the
// effects' look is in look.ts.

export const STRIKE_LOOKS = {
  /** The white-hot light of the blow, and the heat behind it. */
  white: 0xfff6ea,
  hot: 0xffd9a0,
  /**
   * Its hexes, under the telegraph's own marks: heat creeping in from each one's rim through the
   * wind-up, embers stirring and a pulse quickening; as each lands it flashes white-hot, then cools
   * to glowing cracks over `cool`.
   */
  hexes: { cool: 1.1 },
  /**
   * Through the wind-up: `grit` stones lift off the ground round the caster, up to `rise` high, over
   * a dark patch `dark` across, `darkness` deep; at the blow they are flung out at `fling`.
   */
  windup: { grit: 16, size: 0.06, rise: 0.35, colour: 0x7a6650, dark: 3.2, darkness: 0.5, fling: 5 },
  /**
   * The swing: a trail of fire sweeping round the caster, `inner` to `outer` from it at `height`,
   * over the angle its hexes take up and `pad` more at each end, from `lead` before the blow to
   * `follow` after, its tail `trail` behind its head; it fades over `fade` from just after the blow.
   * Drawn in `slices` pieces.
   */
  swing: { inner: 0.35, outer: 1.3, height: 0.85, pad: 0.35, lead: 0.14, follow: 0.06, trail: 0.18, fade: 0.2, slices: 28 },
  /** The burning shockwave across the ground, out past the hexes' reach over `seconds`. */
  wave: { seconds: 0.8, strength: 1.3 },
  /** Dust thrown up round the blow: `puffs` places, three puffs each, `size` across, lasting `seconds`. */
  dust: { puffs: 16, colour: 0x9a8670, size: 0.38, seconds: 1.4, strength: 0.5 },
  /** The cracks the blow leaves in the ground, `size` across, cooling from white-hot over `seconds`; embers rising off them. */
  cracks: { size: 3.2, seconds: 2.4, embers: 24 },
  /** The light: gathering at the caster through the wind-up to `gather`, flaring to `flare` at the blow over `flareSeconds`. */
  light: { colour: 0xff9a40, gather: 2.5, flare: 12, flareSeconds: 0.7 },
} as const;
