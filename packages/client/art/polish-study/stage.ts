// The stage of the ability-polish study (README.md): the game's board, Mordor arena, lights, grade
// and rigged models, with a timeline that a decision's scene and each of its options fill. Adapted
// from the effects study's (../effects-study/study.ts), in the punchy style the game draws.
// Every piece is a pure function of the scene's time, so any frame can be drawn on its own.

import * as THREE from 'three';
import { BOARD_HEXES, TEAM_ROWS, fromOffset, toOffset, type Star, type UnitState } from '@lotr-tactics/sim';
import { CLIPS, type ClipName } from '../../src/animation.js';
import { HEX_RADIUS, hexToWorld } from '../../src/layout.js';
import { BOARD_COLOURS } from '../../src/look.js';
import type { ModelCopy } from '../../src/models.js';
import { stoneTiles } from '../../src/tiles.js';
import { Number3D, STYLES, kick, type Timed } from '../effects-study/fx.js';

export type { Timed };
export const STYLE = STYLES.punchy;

// ---------------------------------------------------------------------------------------------
// The board, as scene.ts draws it.

const TILE_HEIGHT = 0.16;
const TILE_BEVEL = 0.05;

export function buildBoard(): THREE.InstancedMesh {
  const profile = [
    new THREE.Vector2(HEX_RADIUS, -TILE_HEIGHT),
    new THREE.Vector2(HEX_RADIUS, -TILE_BEVEL),
    new THREE.Vector2(HEX_RADIUS - TILE_BEVEL, 0),
    new THREE.Vector2(0, 0),
  ];
  const material = new THREE.MeshStandardMaterial({ flatShading: true, transparent: true, opacity: 0.72 });
  stoneTiles(material, HEX_RADIUS);
  const board = new THREE.InstancedMesh(new THREE.LatheGeometry(profile, 6), material, BOARD_HEXES.length);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  BOARD_HEXES.forEach((hex, i) => {
    const { x, z } = hexToWorld(hex);
    board.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    const { col, row } = toOffset(hex);
    board.setColorAt(i, colour.setHex(BOARD_COLOURS[row < TEAM_ROWS ? 'A' : 'B'][col % 2]!));
  });
  board.renderOrder = -1;
  return board;
}

/** The ground point at a hex, by column (0 to 6) and row (0 to 7, the near side's rows 0 to 3). */
export function at(col: number, row: number): THREE.Vector3 {
  const { x, z } = hexToWorld(fromOffset({ col, row }));
  return new THREE.Vector3(x, 0, z);
}

// ---------------------------------------------------------------------------------------------
// Units

const TEAM_BAR = { A: 0x4f9be8, B: 0xe0503e } as const;
const BAR = { width: 1.05, height: 0.11 } as const;
const FADE = 0.1;
const LOOPS = new Set<ClipName>(['idle', 'move', 'stun']);

interface ClipKey {
  readonly t: number;
  readonly clip: ClipName;
  readonly speed: number;
}
interface Segment {
  readonly t0: number;
  readonly t1: number;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly hop: number;
  readonly face: boolean;
}
interface Hit {
  readonly t: number;
  readonly from: THREE.Vector3;
  readonly power: number;
}
interface BarKey {
  readonly t: number;
  readonly hp: number;
  readonly shield: number;
}

export interface ActorSpec {
  /** A unit's, monster's or summon's id, written as `unit: '<id>'`: build.mjs finds the models to ship by it. */
  readonly unit: UnitState['unitId'];
  readonly star?: Star;
  readonly team: 'A' | 'B';
  readonly col: number;
  readonly row: number;
  /** Health at the start, from 0 to 1. */
  readonly hp?: number;
}

/** A unit in a scene, with everything it does over the scene's time. */
export class Actor {
  readonly group = new THREE.Group();
  private readonly turn = new THREE.Group();
  private readonly squash = new THREE.Group();
  readonly home: THREE.Vector3;
  readonly team: 'A' | 'B';
  private readonly mixer: THREE.AnimationMixer | null;
  private readonly actions = new Map<ClipName, THREE.AnimationAction>();
  private readonly clipKeys: ClipKey[] = [{ t: -100, clip: 'idle', speed: 1 }];
  private readonly segments: Segment[] = [];
  private readonly hits: Hit[] = [];
  private readonly bars: BarKey[];
  private readonly bg: THREE.Sprite;
  private readonly fill: THREE.Sprite;
  private readonly shieldBar: THREE.Sprite;
  private readonly drain: THREE.Sprite;
  private readonly idleOffset: number;
  /** Where it looks when it isn't going anywhere: a point, or another actor. */
  face: THREE.Vector3 | Actor | null = null;
  death: number | null = null;
  /** An option's fade of the whole body, such as untargetable's: 1 is solid. */
  alpha: ((t: number) => number) | null = null;
  /** An option's light from within: a colour and how strong, or null for none. */
  tint: ((t: number) => { colour: number; k: number } | null) | null = null;
  /** An option's scale of the whole body over time, such as a summon growing in. */
  grow: ((t: number) => number) | null = null;
  /** An option's lift of the whole body above (or below) the ground, such as a summon dropping in. */
  lift: ((t: number) => number) | null = null;
  /** Whether its health bar is drawn. */
  barShown: (t: number) => boolean = () => true;

  constructor(
    readonly copy: ModelCopy,
    spec: ActorSpec,
    index: number,
  ) {
    this.team = spec.team;
    this.home = at(spec.col, spec.row);
    this.group.add(this.turn);
    this.turn.add(this.squash);
    this.squash.add(copy.object);
    this.turn.rotation.y = spec.team === 'A' ? Math.PI : 0;
    this.idleOffset = 0.37 * index;
    this.bars = [{ t: -100, hp: spec.hp ?? 1, shield: 0 }];
    if (copy.clips !== null) {
      this.mixer = new THREE.AnimationMixer(copy.model);
      for (const name of CLIPS) {
        if (copy.clips[name] === undefined) continue;
        const action = this.mixer.clipAction(copy.clips[name]);
        action.weight = 0;
        action.play();
        this.actions.set(name, action);
      }
    } else {
      this.mixer = null;
    }
    const sprite = (colour: number, order: number) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: colour, depthTest: false, depthWrite: false, transparent: true }));
      s.renderOrder = order;
      s.position.y = copy.labelHeight + 0.1;
      this.group.add(s);
      return s;
    };
    this.bg = sprite(0x1b1410, 10);
    this.bg.scale.set(BAR.width + 0.06, BAR.height + 0.06, 1);
    this.fill = sprite(TEAM_BAR[spec.team], 11);
    this.drain = sprite(0xfff4e0, 11);
    this.shieldBar = sprite(0xf2efe8, 12);
  }

  /** Where it stands at `t`, on the ground. */
  position(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    out.copy(this.home);
    for (const s of this.segments) {
      if (t < s.t0) break;
      const x = Math.min(1, (t - s.t0) / (s.t1 - s.t0));
      out.lerpVectors(s.from, s.to, x);
      out.y = s.hop * 4 * x * (1 - x);
    }
    return out;
  }
  /** Its chest, which projectiles leave from and strike. */
  chest(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.position(t, out);
    out.y += this.copy.chest;
    return out;
  }
  /** Just over its head, under its health bar. */
  head(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.position(t, out);
    out.y += this.copy.labelHeight - 0.2;
    return out;
  }
  /** Where its health bar is. */
  bar(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.position(t, out);
    out.y += this.copy.labelHeight + 0.1;
    return out;
  }
  /** The way it faces, along the ground, as drawn last. */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.turn.rotation.y), 0, Math.cos(this.turn.rotation.y));
  }
  /** A little ahead of its chest, where a cast leaves its hand or staff. */
  hand(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.chest(t, out);
    const f = this.forwardAt(t);
    return out.addScaledVector(f, 0.35);
  }
  /** The way it faces at `t`, worked out rather than read from the last frame. */
  forwardAt(t: number): THREE.Vector3 {
    const p = this.position(t);
    for (const seg of this.segments) {
      if (t >= seg.t0 && t < seg.t1 && seg.face) return new THREE.Vector3(seg.to.x - seg.from.x, 0, seg.to.z - seg.from.z).normalize();
    }
    const target = this.face instanceof Actor ? this.face.position(t) : this.face;
    if (target !== null) {
      const d = new THREE.Vector3().subVectors(target, p).setY(0);
      if (d.lengthSq() > 1e-4) return d.normalize();
    }
    return this.forward();
  }
  get height(): number {
    return this.copy.labelHeight;
  }

  play(t: number, clip: ClipName, speed = 1): this {
    if (!this.actions.has(clip)) return this;
    this.clipKeys.push({ t, clip, speed });
    this.clipKeys.sort((a, b) => a.t - b.t);
    return this;
  }
  /** Goes from where it is to `to`, between `t0` and `t1`. */
  move(t0: number, t1: number, to: THREE.Vector3, o: { hop?: number; face?: boolean; clip?: boolean } = {}): this {
    const from = this.position(t0);
    from.y = 0;
    this.segments.push({ t0, t1, from, to: to.clone(), hop: o.hop ?? 0, face: o.face ?? true });
    this.segments.sort((a, b) => a.t0 - b.t0);
    if (o.clip ?? true) {
      const length = this.copy.lengths?.move ?? 1;
      this.play(t0, 'move', (length * Math.max(1, from.distanceTo(to) / 1.73)) / (t1 - t0));
      this.play(t1, 'idle');
    }
    return this;
  }
  /** A blow landing on it from `from`: it is pushed away and squashes. */
  hit(t: number, from: THREE.Vector3, power = 1): this {
    this.hits.push({ t, from: from.clone(), power });
    return this;
  }
  /** Loses `amount` of its health (0 to 1 of the bar), its shield first. Returns how much the shield took. */
  damage(t: number, amount: number): number {
    const last = this.barAt(t);
    const absorbed = Math.min(last.shield, amount);
    this.bars.push({ t, hp: Math.max(0, last.hp - (amount - absorbed)), shield: last.shield - absorbed });
    this.bars.sort((a, b) => a.t - b.t);
    return absorbed;
  }
  /** Gains `amount` of health, up to full. */
  heal(t: number, amount: number): this {
    const last = this.barAt(t);
    this.bars.push({ t, hp: Math.min(1, last.hp + amount), shield: last.shield });
    this.bars.sort((a, b) => a.t - b.t);
    return this;
  }
  shield(t: number, amount: number): this {
    const last = this.barAt(t);
    this.bars.push({ t, hp: last.hp, shield: amount < 0 ? 0 : last.shield + amount });
    this.bars.sort((a, b) => a.t - b.t);
    return this;
  }
  /** Its health and shield at `t`. */
  barAt(t: number): BarKey {
    let last = this.bars[0]!;
    for (const b of this.bars) if (b.t <= t) last = b;
    return last;
  }
  private barBefore(t: number): BarKey {
    let last = this.bars[0]!;
    for (const b of this.bars) if (b.t < t) last = b;
    return last;
  }
  dies(t: number): this {
    this.death = t;
    this.play(t, 'death');
    return this;
  }

  update(t: number): void {
    const style = STYLE;
    const p = this.position(t);
    const away = new THREE.Vector3();
    let squash = 0;
    for (const hit of this.hits) {
      const age = t - hit.t;
      if (age < 0) continue;
      const k = kick(age, style.flinch.seconds) * hit.power;
      if (k > 0) {
        const d = new THREE.Vector3().subVectors(p, hit.from).setY(0);
        if (d.lengthSq() > 1e-6) away.addScaledVector(d.normalize(), k);
      }
      squash = Math.max(squash, kick(age, 0.22, 0.25) * Math.min(1.2, hit.power));
    }
    this.group.position.copy(p).addScaledVector(away, style.flinch.distance);
    this.group.position.y += this.lift?.(t) ?? 0;
    const s = style.squash * squash;
    const g = this.grow?.(t) ?? 1;
    this.squash.scale.set((1 + s * 0.5) * g, (1 - s) * g, (1 + s * 0.5) * g);

    const f = this.forwardAt(t);
    this.turn.rotation.y = Math.atan2(f.x, f.z);

    if (this.mixer !== null) {
      let i = 0;
      for (let k = 0; k < this.clipKeys.length; k++) if (this.clipKeys[k]!.t <= t) i = k;
      const now = this.clipKeys[i]!;
      const before = i > 0 ? this.clipKeys[i - 1]! : null;
      const time = (key: ClipKey) => {
        const length = this.copy.lengths![key.clip] ?? 1;
        let x = (t - key.t) * key.speed;
        if (key.clip === 'idle') x = t + 5 + this.idleOffset;
        return LOOPS.has(key.clip) ? x % length : Math.min(x, length - 1e-4);
      };
      const weight = before === null || now.clip === 'attack' || now.clip === 'cast' ? 1 : Math.min(1, (t - now.t) / FADE);
      for (const [name, action] of this.actions) {
        action.weight = 0;
        if (before !== null && name === before.clip && weight < 1) {
          action.time = time(before);
          action.weight = 1 - weight;
        }
        if (name === now.clip) {
          action.time = time(now);
          action.weight = weight;
        }
      }
      this.mixer.update(0);
    }

    let opacity = this.alpha?.(t) ?? 1;
    if (this.death !== null && t >= this.death) {
      const delay = (this.copy.lengths?.death ?? 0) / 2;
      const x = Math.max(0, Math.min(1, (t - this.death - delay) / 0.5));
      opacity *= 1 - x;
      this.group.position.y -= 0.4 * x;
    }
    this.copy.fade(opacity);
    this.copy.object.visible = opacity > 0.001;
    const tint = this.tint?.(t) ?? null;
    this.copy.glow(tint?.colour ?? 0, tint === null ? 0 : Math.max(0, tint.k));

    // Health bar, with the shield after it and the draining chunk.
    const bar = this.barAt(t);
    const showBar = this.barShown(t) && (this.death === null || t < this.death + 0.4);
    const total = Math.max(1, bar.hp + bar.shield);
    const W = BAR.width;
    const hpW = (W * bar.hp) / total;
    const shieldW = (W * bar.shield) / total;
    const place = (sprite: THREE.Sprite, left: number, width: number) => {
      sprite.visible = showBar && width > 0.002;
      if (!sprite.visible) return;
      sprite.scale.set(width, BAR.height, 1);
      sprite.center.set((W / 2 - left) / width, 0.5);
    };
    this.bg.visible = showBar;
    place(this.fill, 0, hpW);
    place(this.shieldBar, hpW, shieldW);
    let drainW = 0;
    const last = this.bars.filter((b) => b.t <= t).at(-1)!;
    const prev = this.barBefore(last.t);
    if (last.t > -100 && prev.hp > last.hp) {
      const age = t - last.t;
      const k = age < 0.25 ? 1 : 1 - Math.min(1, (age - 0.25) / 0.35);
      drainW = ((W * (prev.hp - last.hp)) / total) * k;
    }
    place(this.drain, hpW + shieldW, drainW);
    for (const sprite of [this.bg, this.fill, this.shieldBar, this.drain]) sprite.position.y = this.copy.labelHeight + 0.1;
  }
}

// ---------------------------------------------------------------------------------------------
// What a scene is built with

/** A camera view: where it is and what it looks at. */
export interface View {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export interface Ctx {
  readonly root: THREE.Group;
  readonly camera: THREE.PerspectiveCamera;
  /** Adds something drawn in time. */
  add<T extends Timed>(timed: T): T;
  /** Calls `f` with the scene's time each frame, for anything simpler than a class. */
  each(f: (t: number) => void): void;
  /** Holds everything for `seconds` (a hit-stop) at a time in the scene. */
  stop(t: number, seconds?: number): void;
  /** Shakes the camera at `t`, by `amount` world units. */
  shake(t: number, amount?: number): void;
  /** Flashes the whole screen. */
  screen(t: number, colour: string, strength: number, seconds?: number): void;
  /** One of two point lights already in the scene, for fire and flashes. */
  light(i: 0 | 1): THREE.PointLight;
  /** A floating number over a unit, such as "-120" or "+300", in a CSS colour. */
  number(actor: Actor, t: number, text: string, colour: string, o?: { big?: boolean; drift?: number; offset?: number }): void;
}

/** The game's colours for numbers. */
export const NUMBER_COLOURS = { physical: '#ffa040', magic: '#7fc0ff', true: '#ffffff', heal: '#6fe06a', absorbed: '#c8c8c8' } as const;

/** A number, as `Ctx.number` draws it. */
export function floatNumber(root: THREE.Object3D, actor: Actor, t: number, text: string, colour: string, o: { big?: boolean; drift?: number; offset?: number } = {}): Timed {
  return new Number3D(root, { text, colour, at: () => actor.bar(t).add(new THREE.Vector3(o.offset ?? 0, 0.15, 0)), start: t, style: STYLE, big: o.big, drift: o.drift });
}
