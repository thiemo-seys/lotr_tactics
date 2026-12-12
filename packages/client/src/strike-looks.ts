export const STRIKE_LOOKS = {
  white: 0xfff6ea,
  hot: 0xffd9a0,
  hexes: { cool: 1.1 },
  windup: { grit: 16, size: 0.06, rise: 0.35, colour: 0x7a6650, dark: 3.2, darkness: 0.5, fling: 5 },
  swing: { inner: 0.35, outer: 1.3, height: 0.85, pad: 0.35, lead: 0.14, follow: 0.06, trail: 0.18, fade: 0.2, slices: 28 },
  wave: { seconds: 0.8, strength: 1.3 },
  dust: { puffs: 16, colour: 0x9a8670, size: 0.38, seconds: 1.4, strength: 0.5 },
  cracks: { size: 3.2, seconds: 2.4, embers: 24 },
  light: { colour: 0xff9a40, gather: 2.5, flare: 12, flareSeconds: 0.7 },
} as const;
