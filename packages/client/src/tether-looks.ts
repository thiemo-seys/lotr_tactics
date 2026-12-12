export const TETHER_LOOKS = {
  pull: { links: 16, link: 0.2, width: 0.09, dark: 0.6, line: 0.03, hand: 0.3, reach: 0.12, snap: 0.18 },
  drain: { hold: 0.25, seconds: 0.35, wisp: 0.4, size: 0.6, arc: 0.6, trail: 5 },
  despair: { colour: 0x8a857d, edge: 0x2b2926, size: 0.34, gap: 1.3, above: 0.12, tilt: 0.45, opacity: 0.9, bob: 0.05, rate: 0.45, grow: 0.15 },
  feed: { seconds: 0.4, fade: 0.3, width: 0.025, motes: 5, faint: 0.3, burst: 8, bar: 0.55, glow: 0.5 },
} as const;
