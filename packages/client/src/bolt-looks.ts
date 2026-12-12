export const BOLT_LOOKS = {
  core: 0xe8fbff,
  smoke: 0x1a2a34,
  kindle: { size: 0.14, delay: 0.05, grow: 0.4, light: 3, sparks: 16, sparkSeconds: 0.3 },
  flight: { size: 0.24, stretch: 1.5, shell: 1.5, halo: 5, light: 6, puffs: 12, puffSeconds: 0.25, smoke: 6, smokeSeconds: 0.9 },
  strike: { blast: 0.55, blastSeconds: 0.35, flame: 0.5, burnSeconds: 0.6, sparks: 20, embers: 10, ring: 1.1, ringSeconds: 0.35, pool: 2.4, poolSeconds: 0.6, scorchSeconds: 1.6, flare: 7 },
} as const;
