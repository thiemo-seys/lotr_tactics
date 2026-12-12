// How the viewer draws a spell bolt (docs/viewer-spec.md section 5, Spell bolts): an ability's
// projectile of kind `bolt` that flies straight to a unit, such as Alatar's Blue fire and the
// Ringwraith's Black Breath. A roiling ball of living fire in the ability's colour, white-hot at its
// heart, kindled at the caster's hand through the wind-up, trailing fire and smoke and lighting the
// ground and the units as it passes; each strike bursts in a flare, catches on the unit and burns a
// moment, and leaves a scorch and embers. Picked from the study in art/polish-study/ (Living blue
// fire). Colours are sRGB hex, sizes world units, times seconds, *(placeholders)*; the rest of the
// effects' look is in look.ts.

export const BOLT_LOOKS = {
  /** The white-hot heart of the fire, and its smoke. */
  core: 0xe8fbff,
  smoke: 0x1a2a34,
  /**
   * Kindling at the caster's hand through the wind-up: a ball growing to `size` across over `grow`
   * from `delay` after the cast, a light `light` strong on it; as it leaves, `sparks` sparks burst
   * from the hand over `sparkSeconds`.
   */
  kindle: { size: 0.14, delay: 0.05, grow: 0.4, light: 3, sparks: 16, sparkSeconds: 0.3 },
  /**
   * In flight: a ball `size` across, stretched `stretch` times along its flight, in a shell `shell`
   * times as big, with a glow `halo` times as big round it and a light `light` strong; `puffs` puffs
   * of fire stream behind it, each lasting `puffSeconds`, and `smoke` puffs of smoke each `smokeSeconds`.
   */
  flight: { size: 0.24, stretch: 1.5, shell: 1.5, halo: 5, light: 6, puffs: 12, puffSeconds: 0.25, smoke: 6, smokeSeconds: 0.9 },
  /**
   * Each strike: a ball of fire bursting to `blast` across over `blastSeconds`; the fire catching on
   * the unit, a flame `flame` across burning at its chest for `burnSeconds`; `sparks` white-hot shards
   * and `embers` embers rising; a ring on the ground spreading to `ring` over `ringSeconds`; a pool of
   * light under it over `poolSeconds`, a scorch over `scorchSeconds`; a light `flare` strong.
   */
  strike: { blast: 0.55, blastSeconds: 0.35, flame: 0.5, burnSeconds: 0.6, sparks: 20, embers: 10, ring: 1.1, ringSeconds: 0.35, pool: 2.4, poolSeconds: 0.6, scorchSeconds: 1.6, flare: 7 },
} as const;
