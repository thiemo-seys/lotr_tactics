export const HORN_LOOKS = {
  colour: 0xffd27a,
  core: 0xfff0c0,
  blast: { seconds: 0.85, from: 0.3, height: 0.45, strength: 0.7, lag: 0.08, pool: 3.2, poolSeconds: 1.2 },
  hand: { glow: 1.8, gather: 2, rays: 9, ray: 2.2, raySeconds: 0.6, flare: 6, flareSeconds: 0.6, light: 0xffd890 },
  dust: { puffs: 18, colour: 0xa08a6c, size: 0.34, seconds: 1.3, strength: 0.55 },
  ally: { height: 2.6, radius: 0.5, seconds: 1.1, embers: 12, ring: 0.85, ringSeconds: 0.8, light: 4, lightColour: 0xffc860 },
  chain: { links: 12, seconds: 0.7, snap: 0.2, sag: 0.25, sparks: 10, flash: 1.2 },
} as const;
