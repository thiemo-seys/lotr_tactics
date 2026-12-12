// How a summon comes into a fight (docs/viewer-spec.md section 5, Summons, Eruption): eruptions.ts
// times it, fx-eruption.ts draws the fire and the scene raises the summon out of the ground. From the
// polish study (art/polish-study/decisions/pit.ts, Eruption). Seconds and world units.

export const ERUPTION_LOOKS = {
  /** The fire: its body, its hot heart, its light, and the summon glowing from it. */
  fire: 0xff7a30,
  hot: 0xffe0a0,
  cool: 0xb02008,
  light: 0xff6a2a,
  glow: 0xff5a1a,
  /** Each summon of a cast after the one before, so two side by side don't burst as one. */
  stagger: 0.06,
  /** The summon rising out of the ground inside the column: how deep it starts, how long it takes, and when it shows. */
  rise: { depth: 0.9, seconds: 0.3, shows: 0.04 },
  /** How hot it glows as it comes, and how long after it has risen it cools. */
  heat: { strength: 0.55, hold: 0.2, cool: 1 },
  /** The roaring column of fire: its radii at the top and the foot, its height, how fast it bursts up, and when and how fast it falls back. */
  column: { top: 0.52, foot: 0.8, height: 2.6, grow: 0.1, falls: 0.35, fall: 0.3, strength: 1.1 },
  /** The hex's seams, white-hot as it bursts and cooling. */
  seams: { size: 1.96, cool: 1.3 },
  /** The light of the fire: its flare, and how bright it stays as it dies away. */
  firelight: { flare: 8, seconds: 0.6, ember: 1.5, fade: 1.4, height: 0.8 },
  /** What it throws out: embers rising, dark rocks, a flash, a ring out over the ground and smoke after. */
  embers: { count: 30, seconds: 0.9 },
  rocks: { count: 10, seconds: 0.7 },
  flash: { size: 2.6, seconds: 0.5, strength: 1.2 },
  ring: { from: 0.5, to: 1.5, seconds: 0.45 },
  smoke: { count: 12, after: 0.45, seconds: 1.3, colour: 0x6a5e58 },
} as const;
