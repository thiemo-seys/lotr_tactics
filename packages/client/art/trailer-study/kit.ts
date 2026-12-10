// What the trailer study's clips share (README.md): easing, camera moves, the fights they film, when
// things happen in them, and overlay pieces such as grain, bars and fades.

import { createCombat, TICKS_PER_SECOND, TRAITS, UNITS, type CombatEvent, type CombatInput, type PlacedUnit, type Team, type UnitId, type UnitState } from '@lotr-tactics/sim';
import { assetUrl } from '../../src/assets.js';
import { TRAIT_ICONS, iconSvg } from '../../src/icons.js';
import type { ShotContext, Vec3, View } from './engine.js';

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smoothstep, for eased moves. */
export const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
/** Fast out, slow in: for slams and punches. */
export const out = (t: number) => 1 - (1 - clamp01(t)) ** 3;
/** How far through [a, b] t is, eased. */
export const span = (t: number, a: number, b: number, ease = smooth) => ease((t - a) / (b - a));
/** 0 before `a`, up to 1 by `b`, down again from `c` to 0 by `d`. */
export const envelope = (t: number, a: number, b: number, c: number, d: number) => Math.min(span(t, a, b), 1 - span(t, c, d));
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** A repeatable noise in [-1, 1], for shake and flicker. */
export const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/** A camera circling `centre` at `radius`, `height` up, `angle` radians round from +z. */
export function orbit(centre: Vec3, radius: number, height: number, angle: number, fov = 40, lift = 0): View {
  return { position: [centre[0] + Math.sin(angle) * radius, centre[1] + height, centre[2] + Math.cos(angle) * radius], target: [centre[0], centre[1] + lift, centre[2]], fov };
}

/** A camera moving from one view to another over the shot, eased. */
export function move(from: View, to: View, t: number): View {
  return { position: mix(from.position, to.position, t), target: mix(from.target, to.target, t), fov: lerp(from.fov ?? 45, to.fov ?? 45, t) };
}

/** A camera near a unit, `offset` from where it stands, looking at it `lift` up. */
export function near(context: ShotContext, unitId: UnitState['unitId'], team: Team, offset: Vec3, lift: number, fov = 30): View {
  const at = context.at(unitId, team);
  return { position: plus(at, offset), target: plus(at, [0, lift, 0]), fov };
}

/** Shakes a view by `amount`, by shot second. */
export function shake(view: View, t: number, amount: number): View {
  const k = t * 30;
  return { ...view, position: plus(view.position, [noise(k) * amount, noise(k + 7) * amount, noise(k + 13) * amount * 0.5]) };
}

export const placed = (unitId: UnitId, col: number, row: number, star: PlacedUnit['star'] = 2): PlacedUnit => ({ unitId, star, col, row, items: [] });

// One Guardian a side in each fight: two would shield the whole team for its first 8 seconds, and
// the shields' domes would fill the close shots.

/** The Fellowship against Mordor's host: Aragorn's Andúril at 2.7 s, the Witch-king's mace at 5.0 s, Gandalf's stand at 5.7 s; Aragorn falls at 8.7 s. */
export const FELLOWSHIP_VS_MORDOR: CombatInput = {
  seed: 1,
  stage: 4,
  teams: {
    A: [placed('gimli', 2, 3), placed('aragorn', 3, 3, 3), placed('merry', 4, 3), placed('legolas', 1, 0), placed('gandalf', 3, 0, 3), placed('frodo', 5, 1), placed('pippin', 4, 1)],
    B: [placed('olog-hai', 2, 3), placed('gothmog', 3, 3), placed('grishnakh', 4, 3), placed('witch-king', 3, 1, 3), placed('khamul', 1, 1), placed('lurtz', 5, 2), placed('mouth-of-sauron', 4, 0)],
  },
};

/** Rohan against Isengard and Treebeard: Éowyn at 3.1 s, Treebeard's Hoom at 3.4 s, Saruman's fire at 4.8 s, Théoden's charge at 5.3 s. */
export const ROHAN_VS_ISENGARD: CombatInput = {
  seed: 5,
  stage: 4,
  teams: {
    A: [placed('theoden', 3, 3, 3), placed('eomer', 2, 3), placed('eowyn', 4, 3, 3), placed('arwen', 1, 3), placed('gamling', 5, 3), placed('legolas', 2, 0), placed('gandalf', 4, 0)],
    B: [placed('lurtz', 2, 3, 3), placed('ugluk', 4, 0), placed('sharku', 3, 3), placed('saruman', 3, 0, 3), placed('grima', 1, 1), placed('gorbag', 4, 3), placed('treebeard', 5, 3)],
  },
};

const played = new Map<CombatInput, readonly CombatEvent[]>();

/** Every event of a fight, played to its end once. */
function eventsOf(input: CombatInput): readonly CombatEvent[] {
  let events = played.get(input);
  if (events === undefined) {
    const combat = createCombat(input);
    while (!combat.isOver()) combat.step();
    events = combat.events;
    played.set(input, events);
  }
  return events;
}

/** When, in fight seconds, a unit's `nth` event of a kind happens: its cast, attack or death; the fight's end for 'end'. */
export function moment(input: CombatInput, type: 'cast' | 'attack' | 'death' | 'end', unitId?: UnitId, team: Team = 'A', nth = 0): number {
  const events = eventsOf(input);
  const units = createCombat(input).state.units;
  const unit = unitId === undefined ? -1 : units.find((u) => u.unitId === unitId && u.team === team)?.id;
  const found = events.filter((e) => e.type === type && (type === 'end' || ('unit' in e && e.unit === unit)));
  const event = found[nth] ?? found[found.length - 1];
  if (event === undefined) throw new Error(`No ${type} for ${unitId} on ${team}`);
  return event.tick / TICKS_PER_SECOND;
}

/** A unit's name, ability and traits, from the game's data. */
export function card(unitId: UnitId): { name: string; ability: string; cost: number; traits: { name: string; icon: string }[] } {
  const unit = UNITS[unitId];
  const traits = [unit.origin, ...unit.classes].map((trait) => ({ name: TRAITS[trait].name, icon: iconSvg(TRAIT_ICONS[trait]) }));
  return { name: unit.name, ability: unit.ability.name, cost: unit.cost, traits };
}

export const portrait = (unitId: UnitId) => assetUrl('portraits', unitId);

/** Film grain over the frame: noise with a new seed each frame, laid over in soft light. */
export function grain(frame: number, opacity = 0.09): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='${frame % 97}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.4 -0.2'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  return `<div style="position:absolute;inset:0;opacity:${opacity};mix-blend-mode:overlay;background:url(&quot;data:image/svg+xml;utf8,${svg}&quot;);background-position:${(frame * 37) % 256}px ${(frame * 91) % 256}px"></div>`;
}

export const vignette = (strength = 0.6) => `<div style="position:absolute;inset:0;background:radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${strength}) 100%)"></div>`;

/** Black bars for an aspect ratio wider than the frame's. */
export function letterbox(width: number, height: number, ratio: number): string {
  const bar = Math.max(0, (height - width / ratio) / 2);
  return `<div style="position:absolute;left:0;right:0;top:0;height:${bar}px;background:#000"></div><div style="position:absolute;left:0;right:0;bottom:0;height:${bar}px;background:#000"></div>`;
}

export const black = (opacity: number, colour = '#000') => (opacity <= 0 ? '' : `<div style="position:absolute;inset:0;background:${colour};opacity:${opacity.toFixed(3)}"></div>`);
