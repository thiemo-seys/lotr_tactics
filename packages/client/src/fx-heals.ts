// Draws the heals that heals.ts says are live (docs/viewer-spec.md section 5, Heals): the circle of
// runes under the healer through its wind-up, with a flash and sparks at its hand as the heal goes
// off; the ribbons of light to the units it heals; and the bloom on each, a circle of runes under it,
// a column of rising light, motes spiralling up it, sparks from its feet, a ring, a flash and a light
// on it. Part of FxView (fx.ts): its glows, sparks and lines are FxView's own layers, its light one of
// FxView's two, and its circles of runes, columns and rings layers FxView begins, ends, compiles and
// disposes with the rest, so a frame adds no draw call for a mark that isn't on screen and allocates
// nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits } from './fx-types.js';
import { Layer, NOISE_GLSL, UP, flatOn, light } from './fx-parts.js';
import { HEAL_LOOKS } from './heal-looks.js';
import type { HealRibbon, Heals, RibbonState } from './heals.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many of each piece can be on screen at once; more are left out. */
const CAPACITY = { runes: 24, columns: 12, rings: 12 } as const;

/** Just above the tiles' tops, under the other effects' marks (fx.ts, GROUND). */
const RUNES = 0.03;
const RING = 0.045;

/** Puts one of FxView's lights at a point in the fight's frame, if it isn't lit brighter already. */
export type Lamp = (at: THREE.Vector3, colour: number, intensity: number) => void;

/** A circle of runes, as Elvish letters between two rings, round a six-pointed star of leaves, in white for the instance's colour. */
function runeTexture(): THREE.Texture {
  const n = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d');
  if (g !== null) {
    g.translate(n / 2, n / 2);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 118, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 92, 0, Math.PI * 2);
    g.stroke();
    // Runes between the rings: short strokes in threes.
    for (let i = 0; i < 16; i++) {
      g.save();
      g.rotate((i / 16) * Math.PI * 2);
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(-5, -112);
      g.lineTo(-5, -98);
      g.moveTo(-5, -106);
      g.quadraticCurveTo(4, -112, 6, -100);
      if (i % 2 === 0) {
        g.moveTo(9, -110);
        g.lineTo(9, -99);
      }
      g.stroke();
      g.restore();
    }
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, -20);
      g.quadraticCurveTo(18, -52, 0, -84);
      g.quadraticCurveTo(-18, -52, 0, -20);
      g.stroke();
      g.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A column of rising light, added to the scene: streaks of noise running up it, bright at its foot and
 * nothing at its top, brighter at its edges. Its instance colour is its strength, and its own
 * attribute a seed.
 */
function risingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, colour: { value: new THREE.Color(HEAL_LOOKS.colour) }, core: { value: new THREE.Color(HEAL_LOOKS.core) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float riseSeed;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vStrength;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 view = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vView = normalize(-view.xyz);
        vStrength = instanceColor.r;
        vSeed = riseSeed;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 colour;
      uniform vec3 core;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vStrength;
      varying float vSeed;
      ${NOISE_GLSL}
      void main() {
        float a = vUv.x * 6.2831853;
        float v = vUv.y;
        float streak = smoothstep(0.42, 0.78, fxFbm(vec3(cos(a) * 1.6 + vSeed, sin(a) * 1.6, v * 3.2 - time * 2.6)));
        float fade = smoothstep(0.0, 0.1, v) * pow(1.0 - v, 1.3);
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float edge = 0.3 + 0.7 * pow(1.0 - facing, 1.4);
        gl_FragColor = vec4(mix(colour, core, streak * 0.75) * (0.2 + streak * 1.3) * fade * edge * vStrength, 1.0);
      }`,
  });
}

export class HealView {
  /** The circles of runes under healers and under the units healed. */
  private readonly runes: Layer;
  /** The columns of rising light. */
  private readonly columns: Layer;
  private readonly seeds: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  /** The rings spreading on the ground as a heal lands. */
  private readonly rings: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly ribbon: RibbonState = { tail: 0, head: 0 };

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame; `lamp` lights the unit healed. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const map = runeTexture();
    this.runes = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map, side: THREE.DoubleSide }), CAPACITY.runes, 1);
    this.material = risingMaterial();
    this.columns = new Layer(new THREE.CylinderGeometry(1, 1.24, 1, 32, 1, true).translate(0, 0.5, 0), this.material, CAPACITY.columns, 5);
    this.seeds = this.columns.extra('riseSeed', 1);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(0.93, 1, 48)), light({ side: THREE.DoubleSide }), CAPACITY.rings, 2);
    this.layers = [this.runes, this.columns, this.rings];
  }

  /** Fills the layers from the heals live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const heals = fx.heals;
    this.material.uniforms.time!.value = time / T;
    this.drawCircles(heals, playback, units, time);
    if (!heals.still) this.drawRibbons(heals, playback, units, time);
    this.drawBlooms(heals, playback, units, time);
  }

  /** Each healer's circle, growing in through its wind-up, and the flash and sparks at its hand as the heal goes off. */
  private drawCircles(heals: Heals, playback: Playback, units: FxUnits, time: number): void {
    const { circle, release, core } = HEAL_LOOKS;
    for (let n = 0; n < heals.circles.length; n++) {
      const mark = heals.circles[n]!;
      const k = heals.circleStrength(mark, time);
      if (k <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      const age = (time - mark.release) / T;
      const flare = mark.dropped === null ? kick(age, 0.4, 0.1) : 0;
      this.runeCircle(x, z, circle.size * (0.8 + 0.2 * k + circle.swell * flare), heals.still ? 0 : (time / T) * circle.turn, circle.strength * k + circle.flare * flare);
      if (mark.dropped !== null || age < -0.05 || age >= release.seconds) continue;
      this.hand(units, mark.unit, x, z, this.c);
      this.glow(this.c, release.glow, core, 1.3 * kick(age + 0.05, 0.35, 0.1));
      if (heals.still || age < 0) continue;
      const share = age / release.seconds;
      for (let i = 0; i < release.sparks; i++) {
        const a = hash(mark.unit + mark.release, i) * Math.PI * 2;
        const speed = 2 + 1.5 * hash(mark.release, i + 30);
        const up = 0.6 + 1.2 * hash(mark.unit, i + 60);
        this.p.set(this.c.x + Math.cos(a) * speed * age, this.c.y + up * speed * age - 3 * age * age, this.c.z + Math.sin(a) * speed * age);
        this.spark(this.p, 0.04 * (1 - share), core, 1 - share);
      }
    }
  }

  /** Each ribbon of light from the healer's hand to the unit, as a run of lines along a curve, brightest at its head. */
  private drawRibbons(heals: Heals, playback: Playback, units: FxUnits, time: number): void {
    const { width, segments, glow } = HEAL_LOOKS.ribbon;
    for (let n = 0; n < heals.ribbons.length; n++) {
      const mark = heals.ribbons[n]!;
      // A healer healing itself needs no ribbon: its bloom shows it.
      if (time < mark.start || time >= mark.end || mark.unit === mark.target) continue;
      const { tail, head } = heals.ribbonInto(this.ribbon, mark, time);
      if (head <= 0 || tail >= 1) continue;
      this.curve(playback, units, mark, time);
      for (let i = 0; i < segments; i++) {
        const u0 = Math.max(i / segments, tail);
        const u1 = Math.min((i + 1) / segments, head);
        if (u1 <= u0) continue;
        const tip = easeIn(1 - (head - u1) / 0.35);
        const flicker = 0.85 + 0.15 * Math.sin((time / T) * 20 + i * 1.7);
        this.segment(this.point(u0, this.p), this.point(u1, this.p2), width * (0.6 + 0.6 * tip), tip > 0.5 ? HEAL_LOOKS.core : HEAL_LOOKS.colour, (0.5 + 1.1 * tip) * flicker);
      }
      if (head < 1) this.glow(this.point(head, this.p), glow, HEAL_LOOKS.core, 1);
    }
  }

  /** Each bloom on a unit healed, while the unit lives. */
  private drawBlooms(heals: Heals, playback: Playback, units: FxUnits, time: number): void {
    const { bloom, colour, core } = HEAL_LOOKS;
    for (let n = 0; n < heals.blooms.length; n++) {
      const mark = heals.blooms[n]!;
      const k = heals.bloomStrength(mark, time);
      const death = playback.history(mark.unit).death;
      if (k <= 0.001 || (death !== null && death <= time)) continue;
      const age = (time - mark.start) / T;
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      const chest = units.chest(mark.unit);
      this.runeCircle(x, z, bloom.circle * (0.55 + 0.45 * easeOut(age / 0.3)), heals.still ? 0 : -(time / T) * bloom.turn, 0.9 * k + 0.8 * kick(age, 0.35, 0.1));
      this.glow(this.p.set(x, chest, z), bloom.flash, core, 1.2 * kick(age, 0.4, 0.08));
      this.lamp(this.p.set(x, 0.9, z), colour, bloom.light * (kick(age, 0.45, 0.08) + 0.3 * k));
      if (heals.still) continue;
      // The column of rising light, growing up from the ground.
      const slot = this.columns.next;
      if (slot < this.columns.capacity) this.seeds.setX(slot, (mark.seed * 3.7) % 10);
      const r = bloom.radius * (0.85 + 0.15 * k);
      this.matrix.compose(this.p.set(x, 0, z), this.q.identity(), this.s.set(r, bloom.height * (0.4 + 0.6 * easeOut(age / 0.35)), r));
      this.columns.put(this.matrix, this.colour.setScalar(1.1 * k + 1.2 * kick(age, 0.3, 0.1)));
      if (age < bloom.ringSeconds) this.ring(x, z, 0.3 + (bloom.ring - 0.3) * easeOut(age / bloom.ringSeconds), colour, 1 - age / bloom.ringSeconds);
      // Motes spiralling up it, each setting off a little after the last.
      for (let i = 0; i < bloom.motes; i++) {
        const seed = mark.seed * 41 + i;
        const m = (age - hash(seed, 1) * 0.8) / (0.6 + 0.3 * hash(seed, 2));
        if (m < 0 || m >= 1) continue;
        const a = hash(seed, 3) * Math.PI * 2 + m * 3;
        const out = 0.25 + 0.3 * hash(seed, 4);
        this.p.set(x + Math.cos(a) * out, 0.1 + 1.9 * easeOut(m) * (0.7 + 0.3 * hash(seed, 5)), z + Math.sin(a) * out);
        this.glow(this.p, 0.1 * (0.6 + 0.4 * hash(seed, 6)) * (1 - easeIn((m - 0.6) / 0.4)), hash(seed, 7) < 0.4 ? colour : 0xffffff, 1);
      }
      // Sparks bursting up from its feet and falling back.
      for (let i = 0; i < bloom.sparks; i++) {
        const life = 0.5 + 0.4 * hash(mark.seed, i + 10);
        const s = age / life;
        if (s >= 1) continue;
        const a = hash(mark.seed, i + 20) * Math.PI * 2;
        const speed = 0.6 + 0.7 * hash(mark.seed, i + 30);
        const up = 1.5 + 1.5 * hash(mark.seed, i + 40);
        this.p.set(x + Math.cos(a) * speed * age, 0.2 + up * age - 1.25 * age * age, z + Math.sin(a) * speed * age);
        this.spark(this.p, 0.045 * (1 - s), core, 1 - s);
      }
    }
  }

  /** The healer's hand, above its chest and a little ahead, as the cast's gathering glow is (fx.ts), into `out`. */
  private hand(units: FxUnits, unit: number, x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const facing = units.facing(unit);
    return out.set(x + Math.sin(facing) * 0.25, units.chest(unit) + 0.45, z + Math.cos(facing) * 0.25);
  }

  /** A ribbon's curve at `time`, from the healer's hand to the unit's chest: its ends into `a` and `b`, the point it bends towards into `c`. */
  private curve(playback: Playback, units: FxUnits, ribbon: HealRibbon, time: number): void {
    const { swing, arc } = HEAL_LOOKS.ribbon;
    const { x, z } = playback.positionInto(this.at, ribbon.unit, time);
    this.hand(units, ribbon.unit, x, z, this.a);
    const { x: tx, z: tz } = playback.positionInto(this.at, ribbon.target, time);
    this.b.set(tx, units.chest(ribbon.target), tz);
    // Out to the side and up, so the curve passes through its middle moved so.
    this.d.subVectors(this.b, this.a).cross(UP);
    if (this.d.lengthSq() < 1e-6) this.d.set(1, 0, 0);
    this.d.normalize().multiplyScalar(swing * ribbon.side);
    this.c.addVectors(this.a, this.b).multiplyScalar(0.5).add(this.d);
    this.c.y += arc;
    this.c.multiplyScalar(2).addScaledVector(this.a, -0.5).addScaledVector(this.b, -0.5);
  }

  /** The point `u` along the curve, from 0 at `a` to 1 at `b`, into `out`. */
  private point(u: number, out: THREE.Vector3): THREE.Vector3 {
    const v = 1 - u;
    return out.copy(this.a).multiplyScalar(v * v).addScaledVector(this.c, 2 * v * u).addScaledVector(this.b, u * u);
  }

  private runeCircle(x: number, z: number, size: number, turn: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(this.p.set(x, RUNES, z), this.q.setFromAxisAngle(UP, turn), this.s.setScalar(size));
    this.runes.put(this.matrix, this.colour.setHex(HEAL_LOOKS.colour).multiplyScalar(Math.min(1.6, strength)));
  }

  private ring(x: number, z: number, radius: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, RING, z), this.q.identity(), this.s.setScalar(radius));
    this.rings.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }

  private segment(a: THREE.Vector3, b: THREE.Vector3, radius: number, colour: number, strength: number): void {
    this.d.subVectors(b, a);
    const length = this.d.length();
    if (length < 1e-4 || strength <= 0.001) return;
    this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
    this.s.set(radius, length, radius);
    this.d.copy(a).lerp(b, 0.5);
    this.matrix.compose(this.d, this.q, this.s);
    this.shared.lines.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }

  private glow(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.billboard, this.s.setScalar(size));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(Math.min(1.5, strength)));
  }

  private spark(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.q.identity(), this.s.setScalar(size));
    this.shared.sparks.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
