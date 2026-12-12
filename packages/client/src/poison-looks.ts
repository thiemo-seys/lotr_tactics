export const POISON_LOOKS = {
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
  ring: { seconds: 0.35, size: 0.34, width: 0.3, sparks: 3, spark: 0.025, ground: 0.05 },
  bead: { size: 0.22, grow: 0.15 },
  shrink: 0.15,
} as const;
