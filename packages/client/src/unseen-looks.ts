// How a unit that can't be targeted looks (docs/viewer-spec.md section 5, Into the Unseen): unseen.ts
// times it, unseen-skins.ts draws its body's ghosts and fx-unseen.ts the rest. From the polish study
// (art/polish-study/decisions/untargetable.ts, Into the Unseen). Seconds and world units.

export const UNSEEN_LOOKS = {
  /** Its cold light: the motes, the rings' bright edge and its flare. */
  colour: 0xdfe8ff,
  /** The ghosts' colours: their body, and their edge where they burn. */
  ghost: 0x5d7ab8,
  edge: 0xe8f2ff,
  /** The outline's colours while it is unseen. */
  rim: 0x7f9ad8,
  rimEdge: 0xd8e6ff,
  /** The body fading out as it goes, and back in at the last of its coming back. */
  fade: 0.12,
  back: 0.03,
  /** How long it burns away upward as it goes, and how long it forms again from the feet up as it comes back. */
  burn: 0.38,
  form: 0.22,
  /** The outline: fading in after it goes, and out just before it comes back; how bright, and how fast it wavers. */
  outline: { after: 0.2, before: 0.1, grow: 0.3, shrink: 0.15, strength: 1.3, waver: 0.2 },
  /** A pawn, which has no ghosts, fades to this instead of to nothing. */
  pawn: 0.35,
  /** The dark spot under it: how wide, how dark, and how fast it comes and goes. */
  shadow: { size: 1.8, darkness: 0.55, grow: 0.2, shrink: 0.1 },
  /** The motes: how many; torn off upward as it goes, drifting round it, rushing back as it returns. */
  motes: { count: 26, out: 0.6, spread: 0.55, rise: 0.5, near: 0.18, size: 0.11, drift: 0.05, rush: 0.3 },
  /** The ripple as it goes: a dark ring and a pale one just behind it, out across the ground. */
  ripple: { seconds: 0.7, from: 0.3, to: 2.4, colour: 0x120c1c, darkness: 0.8, pale: 0.6, paleTo: 2, paleLag: 0.04 },
  /** Its light: a cold flare as it goes, and a smaller one as it comes back. */
  light: { flare: 4, seconds: 0.45, back: 2.5, backSeconds: 0.3 },
} as const;
