// How a unit immune to stuns looks (docs/viewer-spec.md section 5, Statuses, Iron skin): irons.ts times
// it, iron-skins.ts draws the plates over its model and fx-iron.ts the rest. From the polish study
// (art/polish-study/decisions/stun-immune.ts, Iron skin). Seconds and world units.

export const IRON_LOOKS = {
  /** Steel: the plates, the hex's glow, the sparks as it comes and the ring of a bounce. */
  steel: 0xc8d4e0,
  /** Its cold light, and the dark iron of the hex under the glow and of the flakes as it ends. */
  light: 0xdfe8ff,
  iron: 0x3a3e44,
  flakes: 0x8a9098,
  /** The stun's gold, for its stars breaking on the plates (look.ts, EFFECTS.stun). */
  stun: 0xffd34d,
  /** How long it takes to close up the body from the feet as it comes, and to peel away down it as it ends. */
  close: 0.45,
  peel: 0.35,
  /** How it grows in and fades out, and how bright the plates are, wavering. */
  grow: 0.3,
  shrink: 0.35,
  skin: 0.75,
  waver: 0.1,
  /** How strong the plates' pattern is against their rim. */
  fill: 0.35,
  /** The ground: a pool of light under it, and a hex of iron with a glowing edge round it. */
  pool: { size: 2.2, strength: 0.22 },
  hex: { radius: 0.88, dark: 0.8, glow: 0.35 },
  /** As it comes: steel sparks rising off it, and a flare of its light. */
  rise: { sparks: 18, seconds: 0.5, flare: 3 },
  /** As it ends: grey flakes of iron falling off it. */
  fall: { flakes: 22, seconds: 0.7 },
  /** A stun bouncing off: the plates flaring with a band of light running up them, sparks where it struck, the stun's stars breaking, a steel ring, and a flare. */
  bounce: { seconds: 0.4, flash: 1.2, fill: 0.4, sparks: 26, stars: 3, starSparks: 9, ring: 1.9, ringSeconds: 0.45, flare: 6 },
} as const;
