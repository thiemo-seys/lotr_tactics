export const GRACE_LOOKS = {
  gem: {
    colour: 0xe6ecf5,
    edge: 0x3a4250,
    shine: 0xf4f8ff,
    size: 0.2,
    gem: 0.11,
    arc: 3.5,
    ahead: 0.38,
    glow: 0.34,
    glint: [0.35, 0.8],
    rate: 0.6,
    grow: 0.15,
    fade: 0.3,
  },
  fall: { seconds: 0.35, from: 1.5, tail: 0.55, width: 0.03, glow: 0.4 },
  save: { seconds: 0.4, rays: 8, length: 0.85, width: 0.028, colour: 0xffffff, sparks: 12, spread: 0.7, spark: 0xdfe8f5, flash: 1.1, hold: 0.25, fill: 0.35 },
} as const;
