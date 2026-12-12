export const HEAL_LOOKS = {
  colour: 0x9cf0b0,
  core: 0xe2ffe8,
  circle: { size: 1.9, turn: 0.9, strength: 0.85, swell: 0.25, flare: 0.6, fade: 0.5 },
  release: { glow: 2.2, sparks: 16, seconds: 0.45 },
  ribbon: { lead: 0.2, tail: 0.3, swing: 0.35, arc: 0.75, width: 0.045, segments: 14, glow: 0.55 },
  bloom: { seconds: 1.35, in: 0.08, out: 0.6, circle: 2, turn: 1.2, radius: 0.55, height: 2.4, motes: 14, sparks: 18, ring: 1.2, ringSeconds: 0.5, flash: 2, light: 7 },
  bar: { fill: 0.45, glow: 0.7 },
} as const;
