import { CONTROL_LOOKS } from './control-looks.js';
import type { ShotLook } from './unit-looks.js';

export type Vec3 = readonly [number, number, number];

export const CAMERA = {
  board: { position: [0, 12.5, 12.5], target: [0, 0, -0.4] },
  bench: { position: [0, 16.8, 17.4], target: [0, 0, 1.1] },
} as const satisfies Record<string, { position: Vec3; target: Vec3 }>;

export type Framing = keyof typeof CAMERA;

export const CAMERA_FOV = 45;

export const MAX_PIXEL_RATIO = 2;

export interface CameraView {
  readonly position: Vec3;
  readonly target: Vec3;
}

export const CAMERA_LIMITS = { maxPolar: 1.05, minDistance: 8, maxDistance: 24, maxPan: 9 } as const;

export const BENCH_NOTE_HEIGHT = 2.6;

export const PAWN_COLOUR = 0x8a8378;

export const TEAM_COLOURS = { A: 0x4a90d9, B: 0xd9534f } as const;

export const SIGILS = { size: 1.7, lift: 0.03, icons: 6, pixels: 512, turn: 0.25 } as const;

export const MENTOR_RING = { size: 1.9, lift: 0.05, pixels: 256, colour: '#f4ecd8', ink: '#1b120a' } as const;

export const BOARD_COLOURS = { A: [0xc9ac84, 0xbfa17a], B: [0x9e7a62, 0x94705a] } as const;

export const UNIT_SHADOWS = { radius: 0.8, core: 0.3, darkness: 0.9, large: 1.5, minor: 0.75, lift: 0.012, fadeHeight: 1.6, sinkDepth: 0.4 } as const;

export const BACK_LIGHT = { edge: 2.2, top: 0.6, tint: 0.5 } as const;

export const BLUR = { inner: 11, outer: 20, maxRadius: 8 } as const;

export interface ArenaLook {
  readonly name: string;
  readonly painted?: boolean;
  readonly atmosphere: { readonly colour: number; readonly fogNear: number; readonly fogFar: number };
  readonly lights: {
    readonly sky: number;
    readonly ground: number;
    readonly ambient: number;
    readonly sun: number;
    readonly sunIntensity: number;
    readonly sunFrom: Vec3;
    readonly back: number;
    readonly backStrength: number;
  };
  readonly grade: {
    readonly warmth: Vec3;
    readonly saturation: number;
    readonly contrast: number;
    readonly centre: number;
    readonly vignette: number;
    readonly vignetteInner: number;
    readonly vignetteOuter: number;
  };
}

const MORDOR = {
  painted: true,
  atmosphere: { colour: 0x3a1610, fogNear: 43, fogFar: 150 },
  lights: { sky: 0xffb08a, ground: 0x4a1c10, ambient: 1.45, sun: 0xffc49a, sunIntensity: 2.0, sunFrom: [-9, 11, 7], back: 0xff6a2e, backStrength: 0.9 },
  grade: { warmth: [1.05, 0.98, 0.92], saturation: 0.95, contrast: 1.08, centre: 0.35, vignette: 0.48, vignetteInner: 0.32, vignetteOuter: 0.95 },
} as const;

export const ARENAS = {
  ruins: {
    name: 'Ruins',
    atmosphere: { colour: 0x2a2018, fogNear: 43, fogFar: 85 },
    lights: { sky: 0xfff1da, ground: 0x5e4b3a, ambient: 1.55, sun: 0xffe6c0, sunIntensity: 1.9, sunFrom: [-7, 13, 9], back: 0xffd9a8, backStrength: 0.7 },
    grade: { warmth: [1.05, 1.0, 0.88], saturation: 0.86, contrast: 1.06, centre: 0.35, vignette: 0.42, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  osgiliath: {
    name: 'Osgiliath',
    atmosphere: { colour: 0x353254, fogNear: 43, fogFar: 100 },
    lights: { sky: 0xc6caff, ground: 0x5a4a3a, ambient: 1.45, sun: 0xffb468, sunIntensity: 2.1, sunFrom: [-12, 8, 6], back: 0xaab4ff, backStrength: 0.9 },
    grade: { warmth: [1.04, 1.0, 0.94], saturation: 0.95, contrast: 1.06, centre: 0.35, vignette: 0.42, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  edoras: {
    name: 'Edoras',
    atmosphere: { colour: 0xa7c3c8, fogNear: 43, fogFar: 175 },
    lights: { sky: 0xeff8ff, ground: 0x6a6834, ambient: 1.6, sun: 0xfff4de, sunIntensity: 2.0, sunFrom: [-7, 13, 9], back: 0xfff6e6, backStrength: 0.6 },
    grade: { warmth: [1.02, 1.0, 0.96], saturation: 0.98, contrast: 1.05, centre: 0.35, vignette: 0.32, vignetteInner: 0.4, vignetteOuter: 1.0 },
  },
  moria: {
    name: 'Moria',
    atmosphere: { colour: 0x0e1117, fogNear: 43, fogFar: 95 },
    lights: { sky: 0x9fb0cc, ground: 0x3a2618, ambient: 1.35, sun: 0xffae66, sunIntensity: 2.3, sunFrom: [-9, 10, 7], back: 0x8fb8ff, backStrength: 1.1 },
    grade: { warmth: [1.0, 1.0, 0.97], saturation: 0.92, contrast: 1.1, centre: 0.35, vignette: 0.5, vignetteInner: 0.3, vignetteOuter: 0.95 },
  },
  lothlorien: {
    name: 'Lothlórien',
    atmosphere: { colour: 0x2b3d44, fogNear: 43, fogFar: 95 },
    lights: { sky: 0xe8f1ff, ground: 0x3e5236, ambient: 1.55, sun: 0xfff0c4, sunIntensity: 1.9, sunFrom: [-8, 14, 6], back: 0xcff2ff, backStrength: 0.8 },
    grade: { warmth: [1.0, 1.0, 1.0], saturation: 0.95, contrast: 1.05, centre: 0.35, vignette: 0.4, vignetteInner: 0.35, vignetteOuter: 0.95 },
  },
  mordor: { name: 'Mordor', ...MORDOR },
} as const satisfies Record<string, ArenaLook>;

export type ArenaId = keyof typeof ARENAS;

export const ARENA_IDS = Object.keys(ARENAS) as readonly ArenaId[];

export const DEFAULT_ARENA: ArenaId = 'mordor';

export function arenaOf(saved: string | null | undefined): ArenaId {
  return saved !== null && saved !== undefined && Object.hasOwn(ARENAS, saved) ? (saved as ArenaId) : DEFAULT_ARENA;
}

export function cameraAngles(view: { position: Vec3; target: Vec3 }): { distance: number; polar: number } {
  const [dx, dy, dz] = [0, 1, 2].map((i) => view.position[i]! - view.target[i]!) as [number, number, number];
  const distance = Math.hypot(dx, dy, dz);
  return { distance, polar: Math.acos(dy / distance) };
}

export function blurAt(distance: number): number {
  const t = Math.min(Math.max((distance - BLUR.inner) / (BLUR.outer - BLUR.inner), 0), 1);
  return t * t * (3 - 2 * t);
}

export const TILE_TEXTURE = {
  mottle: 0.2,
  grain: 0.07,
  cracks: 0.38,
  edgeWidth: 0.14,
  edgeDarken: 0.26,
  scuffs: 0.08,
  borderInset: 0.15,
  border: 0.24,
} as const;

export { ABILITY_LOOKS, SHOT_LOOKS, type AbilityLook, type ProjectileKind, type ShotKind, type ShotLook } from './unit-looks.js';

export const EFFECTS = {
  maceImpact: { count: 18, speed: 4.5, seconds: 0.32, glow: 1.1 },
  shot: {
    default: { kind: 'bolt', colour: 0xffc850 } as ShotLook,
    ahead: 0.3,
    arc: { arrow: 0.07, stone: 0.16, bolt: 0.02 },
    arrow: { across: 1.25, along: 0.95 },
    streak: { arrow: 1.5, stone: 0.7, width: 0.6 },
    stone: 0.17,
    bolt: { size: 0.12, stretch: 2.2, glow: 1.05, trail: 8, trailSize: 0.7 },
    flash: { seconds: 0.14, bolt: 0.95, arrow: 0.45 },
    impact: { count: 5, speed: 3.5, seconds: 0.22, glow: 0.7 },
  },
  abilityDefault: {
    physical: { colour: 0xffc850, projectile: 'arrow' },
    magic: { colour: 0xbfe0ff, projectile: 'bolt' },
    true: { colour: 0xffffff, projectile: 'bolt' },
  },
  sparks: { physical: 0xffd27a, magic: 0x8ac8ff, true: 0xffffff, count: 8, bigCount: 16, seconds: 0.3, speed: 6 },
  sides: TEAM_COLOURS,
  gather: { size: 1.4, fade: 0.1 },
  telegraph: { linger: 0.6 },
  interrupt: { drop: 0.1, fizzle: { seconds: 0.3, count: 6, speed: 1.6, gravity: 7, size: 0.035, grey: 0x8c8a86, dull: 0.6, dim: 0.65 } },
  aimLine: { from: 0.012, to: 0.032 },
  lob: { arc: 1.3, trail: 1.1 },
  arrow: { across: 1.9, along: 1.3 },
  streak: { length: 3.2, width: 0.08, edge: 0.15, edgeOpacity: 0.6, edgeLightness: 0.3, stoneLength: 1.6 },
  stone: { size: 0.28, lobSize: 0.34, colour: 0x5e5244 },
  ribbon: { seconds: 0.35, width: 1.1, fade: 0.35 },
  shockwave: { seconds: 0.7, width: 0.07, sweep: 0.025, edgeFade: 0.5 },
  scorch: { colour: 0x1a1008, strength: 0.55, seconds: 2.2, radius: 1.5 },
  wave: { seconds: 0.8, strength: 0.4 },
  impactGlow: { seconds: 0.18, size: 1, bigSize: 1.6 },
  hit: { push: 0.22, pushSeconds: 6 / 30, squash: 0.16, squashSeconds: 0.22 },
  drain: { hold: 0.25, seconds: 0.35 },
  numbers: { pop: 1.7, seconds: 4 / 30 },
  big: { units: 3, windup: 0.5, shake: 0.14, shakeSeconds: 0.5, hitStop: 0.08, flashRadius: 2, flash: 0.22, flashSeconds: 0.3 },
  stun: { colour: 0xffd34d, count: 3, size: 0.13, radius: 0.36, turnsPerSecond: 1, grow: 0.15 },
  buff: {
    colours: { attackDamagePct: 0xff8a4a, attackSpeedPct: 0xffd34d, armor: 0xffc94d, magicResist: 0xb89cff, abilityPower: 0x7fc8ff },
  },
  flank: { colour: 0xc8e070 },
  prey: { grow: 0.25, pulse: 0.8, size: 1.1, ping: 1.4, strength: 1, fill: 0.45 },
  file: { colour: 0xd8e4ff, fill: 0.16, edge: 0.55 },
  rings: { slow: 0x9fd8ff, reduce: 0x8a1f1a },
  shards: { count: 16, seconds: 0.7, size: [0.06, 0.14], speed: [1.5, 3.5], gravity: 10 },
  dust: { colour: 0x8a7660, every: 0.1, seconds: 0.8, size: 0.2 },
  ...CONTROL_LOOKS,
} as const;

export const GIFT_FX = {
  tiers: { silver: 0xcfd8e3, gold: 0xe9bb4b, mithril: 0x7fe0f2 },
  sweep: { seconds: 1, band: 1.1, pad: 1.6, hex: 0.5, hexFade: 0.15, strength: 0.5, edgeLightness: 0.42, edgeOpacity: 0.75 },
  ring: { seconds: 1.2, swell: 0.3, from: 0.35, to: 0.82, strength: 0.95, edge: 0.06, edgeLightness: 0.3, edgeOpacity: 0.7 },
  mana: { seconds: 1.1, rise: 0.14, above: 0.35, count: 16, speed: 2.2, gravity: 3.2, size: 0.035, stretch: 3.5, flash: 1.2 },
  column: { seconds: 1, drop: 0.2, height: 3.6, radius: 0.36, core: 0.4, thin: 0.25, strength: 0.4, colour: 0xffcf6a, glow: 1.8 },
  horn: { count: 3, gap: 0.4, seconds: 1.4, width: 0.018, wall: 0.45, strength: 0.9 },
} as const;

export const STAR_UP = {
  stagger: 0.25,
  colours: { 2: 0xdfe6ee, 3: 0xf3d27a },
  shards: { 2: 11, 3: 18, delay: 0.16, seconds: { 2: 0.55, 3: 0.7 }, arc: [0.9, 1.7], wander: 0.6, spread: 0.32, rise: 0.6, size: [0.055, 0.11], below: 1.5 },
  brace: { at: 0.44, seconds: 0.32, squash: 0.14, glow: 0.4 },
  swap: 0.8,
  spring: { 2: { from: 0.14, up: 0.14 }, 3: { from: 0, up: 0.18 }, seconds: 0.6 },
  glow: { 2: 1.1, 3: 1, seconds: 0.6 },
  flash: { 2: 1.9, 3: 2.5, seconds: 0.42 },
  rings: { 2: [1.15], 3: [1.7, 2.6], from: 0.3, gap: 0.16, seconds: 0.65, later: 0.14 },
  medal: { 2: { turn: 90, pop: 0.2, rays: 1 }, 3: { turn: 450, pop: 0.35, rays: 1.5 }, seconds: { 2: 0.46, 3: 0.66 }, raySeconds: { 2: 0.56, 3: 0.8 } },
  shell: { at: 0.4, seconds: 0.44, from: 1.3, to: 1.07, glow: 0.55 },
  blow: { at: 0.94, sparks: 14, sparkSeconds: 0.66, pulse: 1.85, pulseSeconds: 0.26, squash: 0.11, seconds: 0.22, shake: 0.04, shakeSeconds: 0.26 },
  crack: { at: 1.26, hitStop: 0.12, shards: 36, seconds: 1.05, shake: 0.09, shakeSeconds: 0.52 },
  pillar: { height: 5.5, radius: 0.55, seconds: 1.15 },
  moment: 2.8,
  still: { seconds: 0.3 },
} as const;

export const GIFT_ROWS = {
  tint: 0.62,
  colours: { silver: 0xcfd8e3, gold: 0xe9bb4b, mithril: 0x7fe0f2 },
  tagGap: 0.7,
} as const;
