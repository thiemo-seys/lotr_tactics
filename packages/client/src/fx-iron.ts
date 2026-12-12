// Draws what irons.ts says of units immune to stuns, beside their iron skins (iron-skins.ts;
// docs/viewer-spec.md section 5, Statuses, Iron skin): a pool of cold light under each, a hex of dark
// iron round it with a glowing edge, and a steady cold light on it; as it comes, steel sparks rising
// off it and a flare; as a stun bounces off, sparks where it struck, the stun's three gold stars
// coming round its head and breaking into gold sparks, a steel hex ring out across the ground and a
// flare; and as it ends, grey flakes of iron falling off it. Part of FxView (fx.ts): its sparks and
// glows are FxView's own, its lights FxView's two, and its pools, hexes, rings, stars and flakes layers
// FxView begins, ends, compiles and disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, faceted, flatOn, glowTexture, light, paint } from './fx-parts.js';
import { IRON_LOOKS } from './iron-looks.js';
import type { Bounce, IronSkin, IronState } from './irons.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many units can be immune at once, and how many bounces can show at once; more are left out. */
const CAPACITY = 16;

/** Just above the tiles' tops (fx.ts, GROUND): the pool, then the hex and its edge, then a bounce's ring. */
const POOL = 0.04;
const HEX = 0.044;
const EDGE = 0.046;
const RING = 0.05;

/** A five-pointed star, as the stun's are, a fifth as deep as it is wide. */
function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.175);
}

/** A hex outline lying on the ground, a corner towards +z as the board's hexes, from `inner` to 1 across. */
function hexRing(inner: number): THREE.BufferGeometry {
  return flatOn(new THREE.RingGeometry(inner, 1, 6, 1, Math.PI / 2));
}

export class IronView {
  private readonly pools: Layer;
  private readonly hexes: Layer;
  private readonly edges: Layer;
  private readonly rings: Layer;
  private readonly stars: Layer;
  private readonly flakes: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly from: MutablePoint = { x: 0, z: 0 };
  private readonly state: IronState = { strength: 0, sweep: -9, flash: 0, age: 0, left: 0 };

  /** `billboard` turns glows and flakes to face the camera, as FxView keeps it each frame; `lamp` lights it. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    this.pools = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: glowTexture() }), CAPACITY, 1);
    this.hexes = new Layer(hexRing(0.91), paint({ side: THREE.DoubleSide }), CAPACITY, 2, true);
    this.edges = new Layer(hexRing(0.91), light({ side: THREE.DoubleSide }), CAPACITY, 3);
    this.rings = new Layer(hexRing(0.96), light({ side: THREE.DoubleSide }), CAPACITY, 3);
    this.stars = new Layer(starGeometry(), faceted({ emissive: IRON_LOOKS.stun, emissiveIntensity: 0.9 }), CAPACITY * IRON_LOOKS.bounce.stars, 7);
    this.flakes = new Layer(new THREE.PlaneGeometry(1, 1), paint({ side: THREE.DoubleSide }), CAPACITY * IRON_LOOKS.fall.flakes, 6, true);
    this.layers = [this.pools, this.hexes, this.edges, this.rings, this.stars, this.flakes];
  }

  /** Fills the layers from the iron skins and bounces live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { skins, bounces, still } = fx.irons;
    for (let i = 0; i < skins.length; i++) {
      const skin = skins[i]!;
      if (time >= skin.start && time < skin.end) this.drawSkin(fx, skin, still, playback, units, time);
    }
    for (let i = 0; i < bounces.length; i++) {
      const bounce = bounces[i]!;
      if (time >= bounce.start && time < bounce.end) this.drawBounce(bounce, still, playback, units, time);
    }
  }

  private drawSkin(fx: Effects, skin: IronSkin, still: boolean, playback: Playback, units: FxUnits, time: number): void {
    const { pool, hex, rise, fall, steel, iron, flakes, light: cold } = IRON_LOOKS;
    const s = fx.irons.ironInto(this.state, skin, time);
    const { x, z } = playback.positionInto(this.at, skin.unit, time);
    const chest = units.chest(skin.unit);
    const g = s.strength;
    // Its ground: a pool of light, and a hex of iron with a glowing edge, wavering.
    this.flat(this.pools, x, POOL, z, pool.size, steel, pool.strength * g + 0.5 * s.flash);
    this.flat(this.hexes, x, HEX, z, hex.radius, iron, hex.dark * g);
    this.flat(this.edges, x, EDGE, z, hex.radius, steel, g * (hex.glow + (still ? 0 : 0.15 * Math.sin((time / T) * 4))) + s.flash);
    // Its cold light, flaring as it comes.
    const k = g * 0.9 + (still ? 0 : rise.flare * kick(s.age, 0.4, 0.1));
    if (k > 0.01) this.lamp(0, this.p.set(x, chest + 0.4, z), cold, k);
    if (still) return;
    // As it comes, steel sparks rise off it.
    for (let i = 0; i < rise.sparks; i++) {
      const life = rise.seconds * (0.6 + 0.4 * hash(skin.seed, i));
      const since = s.age / life;
      if (since >= 1) continue;
      const a = hash(skin.seed, i + 20) * Math.PI * 2;
      const r = 0.2 + 0.25 * hash(skin.seed, i + 40);
      const up = (1.2 + 1.6 * hash(skin.seed, i + 60)) * s.age;
      this.spark(this.p.set(x + Math.cos(a) * r * (1 + since), 0.3 + up - 0.5 * s.age * s.age, z + Math.sin(a) * r * (1 + since)), 0.035 * (1 - since), steel, 1 - since);
    }
    // As it ends, grey flakes of iron fall off it, one after another.
    const after = -s.left;
    for (let i = 0; i < fall.flakes; i++) {
      const since = after + 0.3 - 0.25 * hash(skin.seed, i + 80);
      const life = 0.4 + 0.3 * hash(skin.seed, i + 90);
      if (since < 0 || since >= life) continue;
      const a = hash(skin.seed, i + 100) * Math.PI * 2;
      const r = 0.15 + 0.15 * hash(skin.seed, i + 110) + 0.6 * since;
      const y = chest * (0.4 + 0.9 * hash(skin.seed, i + 120)) + 0.5 * since - 4 * since * since;
      if (y < 0.05) continue;
      this.q.setFromEuler(this.e.set(since * 9 + i, since * 7, since * 11));
      this.matrix.compose(this.p.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r), this.q, this.s.setScalar(0.03 + 0.03 * hash(skin.seed, i + 130)));
      this.flakes.put(this.matrix, this.colour.setHex(flakes), 1 - easeIn(since / life));
    }
  }

  private drawBounce(bounce: Bounce, still: boolean, playback: Playback, units: FxUnits, time: number): void {
    const { bounce: look, steel, stun } = IRON_LOOKS;
    const age = (time - bounce.start) / T;
    const { x, z } = playback.positionInto(this.at, bounce.unit, time);
    const chest = units.chest(bounce.unit);
    // Where it struck: towards its source, at the chest.
    const { x: sx, z: sz } = playback.positionInto(this.from, bounce.source, bounce.start);
    const dx = sx - x;
    const dz = sz - z;
    const d = Math.max(0.001, Math.hypot(dx, dz));
    const cx = x + (dx / d) * Math.min(0.35, d * 0.4);
    const cz = z + (dz / d) * Math.min(0.35, d * 0.4);
    this.lamp(1, this.p.set(cx, chest + 0.3, cz), 0xffffff, look.flare * kick(age, 0.35, 0.06));
    this.glow(this.p.set(cx, chest, cz), 1.8, 0xffffff, 1.3 * kick(age, 0.25, 0.08));
    if (age < look.ringSeconds) this.flat(this.rings, x, RING, z, 0.5 + (look.ring - 0.5) * easeOut(age / look.ringSeconds), steel, 1 - age / look.ringSeconds);
    // The stun's stars come round its head, and break.
    const head = chest * 1.55;
    const hold = 0.14;
    for (let i = 0; i < look.stars; i++) {
      const turn = (i / look.stars) * Math.PI * 2 + Math.min(age, hold) * 6;
      this.a.set(x + Math.cos(turn) * 0.36, head + 0.06 * Math.sin(turn * 2), z + Math.sin(turn) * 0.36);
      if (age < hold) {
        this.q.setFromEuler(this.e.set(0, -turn, 0));
        this.matrix.compose(this.a, this.q, this.s.setScalar(0.13 * easeOut(age / 0.06) * (1 - 0.3 * easeIn(age / hold))));
        this.stars.put(this.matrix, this.colour.setHex(stun));
        continue;
      }
      if (still) continue;
      for (let j = 0; j < look.starSparks; j++) {
        const since = age - hold;
        const life = 0.25 + 0.2 * hash(bounce.seed + i, j);
        if (since >= life) continue;
        const a = hash(bounce.seed + i, j + 20) * Math.PI * 2;
        const speed = 1.5 + 2 * hash(bounce.seed + i, j + 40);
        this.spark(this.p.set(this.a.x + Math.cos(a) * speed * since, this.a.y + (0.5 + speed * 0.4) * since - 3 * since * since, this.a.z + Math.sin(a) * speed * since), 0.04 * (1 - since / life), stun, 1 - since / life);
      }
    }
    if (still) return;
    // Sparks thrown off the plates where it struck, back towards the stun's source.
    for (let i = 0; i < look.sparks; i++) {
      const life = 0.2 + 0.25 * hash(bounce.seed, i);
      if (age >= life) continue;
      const a = Math.atan2(dz, dx) + (hash(bounce.seed, i + 20) - 0.5) * 2.8;
      const speed = 3 + 3 * hash(bounce.seed, i + 40);
      this.spark(this.p.set(cx + Math.cos(a) * speed * age, chest + speed * age * 0.5 * hash(bounce.seed, i + 60) - 2.5 * age * age, cz + Math.sin(a) * speed * age), 0.04 * (1 - age / life), 0xfff2d0, 1 - age / life);
    }
  }

  private flat(layer: Layer, x: number, y: number, z: number, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    if (layer === this.hexes) layer.put(this.matrix, this.colour.setHex(colour), Math.min(1, strength));
    else layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }

  private glow(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(at, this.billboard, this.s.setScalar(size));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(Math.min(1.5, strength)));
  }

  private spark(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.q.identity(), this.s.setScalar(size));
    this.shared.sparks.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
