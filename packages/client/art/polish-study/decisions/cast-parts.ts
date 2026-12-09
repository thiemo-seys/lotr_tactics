// Pieces the horns, strikes and bolts decisions share: today's cast marks as the game draws them
// (telegraph, aim line, shockwave, a landing's sparks and glows), lines between units, points on a
// model that follow its clip, and a stand-in to face that moves over time. Each a pure function of t.

import * as THREE from 'three';
import { TEAM_ROWS, distance, fromOffset } from '@lotr-tactics/sim';
import { HEX_RADIUS, HEX_SPACING } from '../../../src/layout.js';
import { stoneTiles } from '../../../src/tiles.js';
import { BOARD_COLOURS, EFFECTS, TEAM_COLOURS } from '../../../src/look.js';
import { Burst, Glow, Ring, easeOut, kick, stretch } from '../kit.js';
import { Actor, at, type Ctx, type Timed } from '../stage.js';

/** The sides' colours, which telegraphs, aim lines and taunt lines are edged or drawn in. */
export const SIDE = TEAM_COLOURS;
/** Projectiles fly at the sim's 12 hexes a second. */
export const SPEED = 12 * HEX_SPACING;
/** When a melee blow lands after its attack starts. */
export const STRIKE = 0.22;

/** The ground points of the board's hexes within `radius` of a hex, the hex itself included. */
export function hexesWithin(col: number, row: number, radius: number): THREE.Vector3[] {
  const centre = fromOffset({ col, row });
  const out: THREE.Vector3[] = [];
  for (let r = 0; r < 8; r++) for (let q = 0; q < 7; q++) if (distance(centre, fromOffset({ col: q, row: r })) <= radius) out.push(at(q, r));
  return out;
}

/** How far a shockwave reaches from `centre` over `points`: the furthest, and half a hex more. */
export function reachOf(centre: THREE.Vector3, points: readonly THREE.Vector3[]): number {
  return Math.max(...points.map((p) => Math.hypot(p.x - centre.x, p.z - centre.z))) + HEX_SPACING / 2;
}

/** When a ring easing out from `from` to `to` over `seconds` from `start` passes `radius`. */
export function ringPasses(start: number, seconds: number, from: number, to: number, radius: number): number {
  const k = Math.min(1, Math.max(0, (radius - from) / (to - from)));
  return start + seconds * (1 - Math.cbrt(1 - k));
}

/** Something to face that moves over time: `face` takes an actor, so this is one that is only a position. */
export function faceOver(f: (t: number) => THREE.Vector3): Actor {
  const o = Object.create(Actor.prototype) as Actor;
  Object.defineProperty(o, 'position', { value: (t: number, out = new THREE.Vector3()) => out.copy(f(t)) });
  return o;
}

/** Faces `before` until `t`, then `after`. */
export function faceSwitch(before: Actor, after: Actor, t: number): Actor {
  return faceOver((x) => (x < t ? before : after).position(x));
}

/** A point that moves with something drawn, such as a weapon's head. */
export interface Point {
  at(out?: THREE.Vector3): THREE.Vector3;
}

/**
 * A point on a model that follows its clip: the vertex of the part held by `bone` that `pick` scores
 * highest in the bind pose (the highest by default: an axe's head, a staff's top, a horn's bell).
 */
export class Grip implements Point {
  private mesh: THREE.SkinnedMesh | null = null;
  private index = -1;
  constructor(
    private readonly actor: Actor,
    bone: string,
    pick: (v: THREE.Vector3) => number = (v) => v.y,
  ) {
    // A model with several materials loads as several skinned meshes, one a material: search them all.
    const meshes: THREE.SkinnedMesh[] = [];
    actor.copy.model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) meshes.push(o);
    });
    const v = new THREE.Vector3();
    let best = -Infinity;
    for (const mesh of meshes) {
      const b = mesh.skeleton.bones.findIndex((x) => x.name === bone);
      const pos = mesh.geometry.attributes.position!;
      const si = mesh.geometry.attributes.skinIndex!;
      const sw = mesh.geometry.attributes.skinWeight!;
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === b) w += sw.getComponent(i, k);
        if (w < 0.99) continue;
        const score = pick(v.fromBufferAttribute(pos, i));
        if (score > best) {
          best = score;
          this.mesh = mesh;
          this.index = i;
        }
      }
    }
  }
  /** Where it is in the world as the actor is drawn now: call after the actors are updated for the frame. */
  at(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.mesh === null || this.index < 0) return this.actor.chest(0, out);
    this.actor.group.updateMatrixWorld(true);
    out.fromBufferAttribute(this.mesh.geometry.attributes.position!, this.index);
    this.mesh.applyBoneTransform(this.index, out);
    return out.applyMatrix4(this.mesh.matrixWorld);
  }
}

/** A thin line between two points that move, drawn while `strength(t)` is above 0. */
export class Line implements Timed {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  constructor(
    parent: THREE.Object3D,
    private readonly ends: (t: number, a: THREE.Vector3, b: THREE.Vector3) => void,
    private readonly strength: (t: number) => number,
    private readonly width: number,
    colour: number,
    o: { additive?: boolean; order?: number } = {},
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 5, 1, true),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending }),
    );
    this.mesh.renderOrder = o.order ?? 4;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  update(t: number): void {
    const k = this.strength(t);
    if (k <= 0.001) {
      this.mesh.visible = false;
      return;
    }
    this.ends(t, this.a, this.b);
    stretch(this.mesh, this.a, this.b, this.width);
    this.mesh.material.opacity = Math.min(1, k);
  }
}

const HEX_FILL = new THREE.CircleGeometry(0.84, 6, Math.PI / 2);
/** The hex edge the game draws telegraphs with. */
export const HEX_EDGE = new THREE.RingGeometry(0.74, 0.88, 6, 1, Math.PI / 2);

/**
 * Today's telegraph: the hexes lit in the ability's colour, edged in the caster's side's colour,
 * building and pulsing faster towards the release, each flashing as it lands and fading over 0.35 s.
 */
export function telegraph(ctx: Ctx, points: readonly THREE.Vector3[], colour: number, side: 'A' | 'B', start: number, land: number): void {
  const fill = new THREE.MeshBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const edge = new THREE.MeshBasicMaterial({ color: SIDE[side], transparent: true, depthWrite: false });
  const group = new THREE.Group();
  for (const p of points) {
    for (const [g, m, y] of [
      [HEX_FILL, fill, 0.03],
      [HEX_EDGE, edge, 0.032],
    ] as const) {
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(p.x, y, p.z);
      mesh.renderOrder = 1;
      group.add(mesh);
    }
  }
  ctx.root.add(group);
  const linger = EFFECTS.telegraph.linger;
  ctx.each((t) => {
    group.visible = t >= start && t < land + linger;
    if (!group.visible) return;
    if (t < land) {
      const x = (t - start) / (land - start);
      const pulse = 0.5 + 0.5 * Math.sin(x * x * 26);
      fill.opacity = 0.08 + 0.14 * x + 0.06 * pulse;
      edge.opacity = 0.35 + 0.45 * x;
    } else {
      const x = (t - land) / linger;
      fill.opacity = 0.55 * (1 - easeOut(x));
      edge.opacity = 0.9 * (1 - easeOut(x));
    }
  });
}

/** Today's aim line: from the caster's chest to the target's, firming up through the wind-up, in the ability's colour over the side's. */
export function aimLine(ctx: Ctx, from: Actor, to: Actor, start: number, end: number, colour: number): void {
  const { aimLine: w } = EFFECTS;
  const x = (t: number) => (t - start) / (end - start);
  const ends = (t: number, a: THREE.Vector3, b: THREE.Vector3) => {
    from.chest(t, a);
    to.chest(t, b);
  };
  const strength = (t: number) => (t >= start && t < end ? 0.25 + 0.6 * x(t) : 0);
  const edge = ctx.add(new Line(ctx.root, ends, strength, w.to * 1.6, SIDE[from.team], { additive: false, order: 3 }));
  const core = ctx.add(new Line(ctx.root, ends, strength, w.to, colour));
  ctx.each((t) => {
    if (t < start || t >= end) return;
    const r = w.from + (w.to - w.from) * x(t);
    edge.mesh.scale.x = edge.mesh.scale.z = r * 1.6;
    core.mesh.scale.x = core.mesh.scale.z = r;
  });
}

/** Today's shockwave on landing, from `centre` out to `to`, with its fainter second ring and a burst of sparks. */
export function shockwave(ctx: Ctx, centre: THREE.Vector3, to: number, t: number, colour: number, o: { strength?: number; sparks?: number } = {}): void {
  const { shockwave: s } = EFFECTS;
  const k = o.strength ?? 1;
  const ground = new THREE.Vector3(centre.x, 0.045, centre.z);
  ctx.add(new Ring(ctx.root, { at: ground, start: t, seconds: s.seconds, from: 0.3, to, colour, opacity: k, width: s.width, blending: THREE.AdditiveBlending, sides: 64 }));
  if (o.sparks === undefined) return;
  ctx.add(new Ring(ctx.root, { at: ground.clone().setY(0.046), start: t + 0.05, seconds: s.seconds * 1.2, from: 0.3, to: to * 0.85, colour, opacity: 0.3 * k, width: s.width, blending: THREE.AdditiveBlending, sides: 64 }));
  const speed = 4 + 2 * to;
  ctx.add(new Burst(ctx.root, { count: o.sparks, at: new THREE.Vector3(centre.x, 0.35, centre.z), start: t, colour, size: [0.04, 0.08], speed: [speed * 0.5, speed], life: [0.3, 0.6], up: 0.35, gravity: 5, glow: true, seed: 17 }));
}

/** Today's marks on a unit an ability reaches: an enemy's sparks and pale glow, or an ally's glow in the ability's colour. */
export function reached(ctx: Ctx, unit: Actor, t: number, o: { enemy: boolean; colour: number; big: boolean; from?: THREE.Vector3 }): void {
  const { sparks, impactGlow } = EFFECTS;
  const chest = unit.chest(t);
  if (o.enemy) {
    const away = o.from === undefined ? undefined : new THREE.Vector3().subVectors(chest, o.from).setY(0).normalize();
    ctx.add(new Burst(ctx.root, { count: o.big ? sparks.bigCount : sparks.count, at: chest, start: t, colour: o.colour, size: [0.035, 0.08], speed: [sparks.speed * 0.5, sparks.speed], life: [0.15, sparks.seconds], up: 0.5, towards: away, spread: 1.4, gravity: 4, glow: true, seed: chest.x * 7 + chest.z * 13 }));
    ctx.add(new Glow(ctx.root, (x) => unit.chest(x), (x) => kick(x - t, impactGlow.seconds, 0.15), o.big ? impactGlow.bigSize : impactGlow.size, 0xfff0d0));
  } else {
    ctx.add(new Glow(ctx.root, (x) => unit.chest(x), (x) => kick(x - t, 0.4, 0.15), 1.6, o.colour));
  }
}

/** Today's big moment: a shake, and a hit-stop on the landing. */
export function bigMoment(ctx: Ctx, t: number): void {
  ctx.shake(t, EFFECTS.big.shake);
  ctx.stop(t, EFFECTS.big.hitStop);
}

/** A texture of a soft vertical fade, bright at the bottom: for walls of light and columns. */
export function fadeUpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  v.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = v;
  g.fillRect(0, 0, 4, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A hex of the board: where it is, and its tile's colour. */
export interface Cell {
  readonly col: number;
  readonly row: number;
  readonly p: THREE.Vector3;
  readonly colour: THREE.Color;
}

/** The board's hexes within `radius` of a hex, with their tiles' colours. */
export function cellsWithin(col: number, row: number, radius: number): Cell[] {
  const centre = fromOffset({ col, row });
  const out: Cell[] = [];
  for (let r = 0; r < 8; r++) {
    for (let q = 0; q < 7; q++) {
      if (distance(centre, fromOffset({ col: q, row: r })) > radius) continue;
      out.push({ col: q, row: r, p: at(q, r), colour: new THREE.Color(BOARD_COLOURS[r < TEAM_ROWS ? 'A' : 'B'][q % 2]!) });
    }
  }
  return out;
}


/**
 * Copies of the board's stone tiles over `cells`, drawn only while lifted: `place` lifts tile `i`,
 * tips it and colours it for this frame. Where it rests it is hidden, so the board shows.
 */
export function stoneHexes(ctx: Ctx, cells: readonly Cell[]): { place(i: number, lift: number, tip: number, colour: THREE.Color): void } {
  const profile = [new THREE.Vector2(HEX_RADIUS, -0.16), new THREE.Vector2(HEX_RADIUS, -0.05), new THREE.Vector2(HEX_RADIUS - 0.05, 0), new THREE.Vector2(0, 0)];
  const material = new THREE.MeshStandardMaterial({ flatShading: true });
  stoneTiles(material, HEX_RADIUS);
  const mesh = new THREE.InstancedMesh(new THREE.LatheGeometry(profile, 6), material, cells.length);
  mesh.frustumCulled = false;
  ctx.root.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Vector3(0, 0, 0);
  const shade = new THREE.Color();
  cells.forEach((cell, i) => {
    mesh.setMatrixAt(i, m.compose(cell.p, q, zero));
    mesh.setColorAt(i, cell.colour);
  });
  return {
    place(i, lift, tip, colour) {
      const cell = cells[i]!;
      const up = lift > 0.003;
      p.set(cell.p.x, lift, cell.p.z);
      q.setFromEuler(e.set(tip, 0, tip * 0.6));
      mesh.setMatrixAt(i, m.compose(p, q, up ? one : zero));
      // The board is drawn a little see-through over the dark ground: darken the copy to match.
      mesh.setColorAt(i, shade.copy(colour).multiplyScalar(0.82));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}

/** A sample of a swing: where the inner and outer edges of a weapon were at a time. */
export interface SwingSample {
  readonly t: number;
  readonly inner: THREE.Vector3;
  readonly outer: THREE.Vector3;
}

/**
 * A weapon's path through a clip: its edges sampled from `from` to `to`, by drawing the actor at each
 * time once, on the first frame, and back at the frame's own time. So a trail can be drawn behind it
 * however the scene is scrubbed. Call `at` from `ctx.each`, which runs after the actors are drawn.
 */
export class Swing {
  private cache: SwingSample[] | null = null;
  constructor(
    private readonly actor: Actor,
    private readonly inner: Point,
    private readonly outer: Point,
    readonly from: number,
    readonly to: number,
    private readonly step = 1 / 120,
    private readonly reach = 0,
  ) {}
  samples(now: number): readonly SwingSample[] {
    if (this.cache === null) {
      const cache: SwingSample[] = [];
      for (let t = this.from; t <= this.to + 1e-6; t += this.step) {
        this.actor.update(t);
        const inner = this.inner.at();
        const outer = this.outer.at();
        if (this.reach !== 0) outer.add(new THREE.Vector3().subVectors(outer, inner).multiplyScalar(this.reach));
        cache.push({ t, inner, outer });
      }
      this.actor.update(now);
      this.cache = cache;
    }
    return this.cache;
  }
  /** The edges at `t`, between samples. */
  at(t: number, now: number, inner: THREE.Vector3, outer: THREE.Vector3): boolean {
    const s = this.samples(now);
    const x = (t - this.from) / this.step;
    if (x < 0 || x > s.length - 1) return false;
    const i = Math.min(s.length - 2, Math.floor(x));
    const f = x - i;
    inner.lerpVectors(s[i]!.inner, s[i + 1]!.inner, f);
    outer.lerpVectors(s[i]!.outer, s[i + 1]!.outer, f);
    return true;
  }
}

/**
 * A trail behind a swing: a strip from its inner to its outer edge over the last `length` seconds,
 * bright at the weapon and fading behind it, drawn between `start` and `end`. `edge` keeps only the
 * outer part of the strip (0 for all of it, 0.8 for its outer fifth).
 */
export class Trail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly positions: Float32Array;
  private readonly colours: Float32Array;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  constructor(
    parent: THREE.Object3D,
    private readonly swing: Swing,
    private readonly o: { start: number; end: number; length: number; edge?: number; strength?: (t: number) => number; material: THREE.Material },
    private readonly segments = 28,
  ) {
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array((segments + 1) * 2 * 3);
    this.colours = new Float32Array((segments + 1) * 2 * 4);
    const uv = new Float32Array((segments + 1) * 2 * 2);
    const index: number[] = [];
    for (let i = 0; i <= segments; i++) {
      uv.set([i / segments, 0, i / segments, 1], i * 4);
      if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colours, 4));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, o.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  update(t: number): void {
    const { o } = this;
    const k = o.strength?.(t) ?? 1;
    this.mesh.visible = t >= o.start && t < o.end && k > 0.001;
    if (!this.mesh.visible) return;
    const edge = o.edge ?? 0;
    for (let i = 0; i <= this.segments; i++) {
      const ti = Math.max(o.start, t - (i / this.segments) * o.length);
      if (!this.swing.at(ti, t, this.a, this.b)) this.swing.at(this.swing.from, t, this.a, this.b);
      this.a.lerp(this.b, edge);
      this.positions.set([this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z], i * 6);
      const fade = (1 - i / this.segments) ** 1.5 * k;
      this.colours.set([1, 1, 1, fade * 0.2, 1, 1, 1, fade], i * 8);
    }
    this.mesh.geometry.attributes.position!.needsUpdate = true;
    this.mesh.geometry.attributes.color!.needsUpdate = true;
  }
}
