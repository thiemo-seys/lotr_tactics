// How the viewer draws roster slice D's poison (docs/viewer-spec.md section 5, Poison and Wounded):
// drops of venom gathering at a poisoned unit's chest and falling to the ground, each leaving a small
// ring where it lands, or a still bead under reduced motion. Wounded draws nothing on the board; its
// mark is the label's cracked heart. Colours are sRGB hex, sizes world units, times seconds,
// *(placeholders)*; the rest of the effects' look is in look.ts.

export const POISON_LOOKS = {
  /**
   * A drop (section 5, Poisoned): a faceted teardrop `size` tall, its point up, in a dark sickly
   * `colour` inside a pale `rim` a little larger round it, so its shape reads on dark models and pale
   * stone alike. One gathers `rate` times a second at the chest, `ahead` of it towards the camera so
   * the model doesn't hide it, each in turn to one side and the other, `spread` out at most, beside
   * Grace's gem rather than over it, swelling in over `gather`, then falls to the ground over `fall`,
   * faster as it goes, with a faint glow `glow` across behind it.
   */
  drop: {
    colour: 0x3f5a12,
    rim: 0xd3e58c,
    glowColour: 0x8fb43a,
    size: 0.22,
    rimScale: 1.25,
    rate: 3,
    gather: 0.2,
    fall: 0.3,
    ahead: 0.34,
    spread: 0.3,
    glow: 0.3,
  },
  /**
   * The ring a drop leaves where it lands: a flat ring spreading to `size` across over `seconds` and
   * fading, `width` of its radius thick, in the drop's `rim`, with `sparks` tiny splashes of `spark` across.
   */
  ring: { seconds: 0.35, size: 0.34, width: 0.3, sparks: 3, spark: 0.025, ground: 0.05 },
  /**
   * Under reduced motion, a still bead of venom at the chest instead of the fall: the drop's shape at
   * `size`, growing in over `grow`.
   */
  bead: { size: 0.22, grow: 0.15 },
  /** Everything of a unit's poison shrinks away over `shrink` as it dies, as its status marks do, and its bead as its poisons expire. */
  shrink: 0.15,
} as const;
