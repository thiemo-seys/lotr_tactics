export const CONTROL_LOOKS = {
  shrug: { colour: 0xffe08a, seconds: 0.3, size: 1.1, count: 6, speed: 2.4, side: 0.35 },
  knockback: { fade: 0.3, kick: 6, kickSize: 0.26, every: 0.05, size: 0.17, seconds: 0.3 },
  swap: { width: 0.45, strength: 0.45 },
  throw: { tumble: 1, trail: 12, hideBoulder: 0.3 },
  execute: { seconds: 0.4, cut: 0.25, length: 1.8, width: 0.1, tilt: 0.6, sparks: 0x9a1410, count: 18, speed: 5, sparkSeconds: 0.45 },
  silence: { colour: 0x6f7a86, mist: 0x2a3038, size: 0.42, above: 0.38, opacity: 0.85, turnsPerSecond: 0.2, motes: 5, moteSize: 0.075, grow: 0.15 },
  taunt: { width: 0.03, strength: 0.8, pulse: 0.45, rate: 1.2 },
} as const;
