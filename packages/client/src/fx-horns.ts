// Draws the horns that horns.ts says are live (docs/viewer-spec.md section 5, Horns): the glow and
// light gathering at the caster's hand through the wind-up; as the horn sounds, a dome of rippling air
// and light bursting out over the hexes it reaches, shafts of light from the hand, a bright ring and a
// gold one on the ground, dust thrown up as it passes and a pool of light under it; a column of light,
// embers and a hex ring on each ally as it reaches it; and a chain of light snapping from the caster to
// each enemy it taunts. Part of FxView (fx.ts): its glows, sparks and lines are FxView's own layers,
// its lights FxView's two, and its domes, rays, pools, rings, dust, columns and links layers FxView
// begins, ends, compiles and disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { FORWARD, Layer, NOISE_GLSL, flatOn, glowTexture, light, paint } from './fx-parts.js';
import { HORN_LOOKS } from './horn-looks.js';
import { passesAfter, type BlastState, type HornBlast, type HornCall, type Horns } from './horns.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many horns can sound at once; more are left out. */
const CAPACITY = 4;
/** How many units horns can reach at once. */
const CALLS = 24;

/** Just above the tiles' tops, under the other effects' marks (fx.ts, GROUND). */
const POOL = 0.035;
const RING = 0.05;

/** Every other link of a chain turns a quarter about the chain, as links do. */
const QUARTER_TURN = new THREE.Quaternion().setFromAxisAngle(FORWARD, Math.PI / 2);

/** A shaft's or a column's texture: bright at its foot, fading to nothing at its top, soft at its sides. */
function fadeUpTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g !== null) {
    const across = g.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across;
    g.fillRect(0, 0, 64, 64);
    const up = g.createLinearGradient(0, 0, 0, 64);
    up.addColorStop(0, 'rgba(0,0,0,1)');
    up.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = up;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/** The blast's dome, added to the scene: air rippling through it, brighter at its rim. Its instance colour's red is its strength. */
function domeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, height: { value: HORN_LOOKS.blast.height }, colour: { value: new THREE.Color(HORN_LOOKS.colour) }, core: { value: new THREE.Color(0xffffff) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vStrength;
      uniform float height;
      void main() {
        vP = position;
        // Squashed to its height as high as it is wide, so its normals stretch up by as much.
        vec3 n = vec3(normal.x, normal.y / height, normal.z);
        vec4 view = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
        vView = normalize(-view.xyz);
        vStrength = instanceColor.r;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 colour;
      uniform vec3 core;
      varying vec3 vP;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vStrength;
      ${NOISE_GLSL}
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 1.4);
        float ripple = fxFbm(vP * 3.0 + vec3(0.0, -time * 2.0, time));
        float k = rim * 1.1 + ripple * 0.15 + smoothstep(0.6, 0.9, ripple) * 0.35;
        gl_FragColor = vec4(mix(colour, core, rim * 0.5) * k * vStrength, 1.0);
      }`,
  });
}

export class HornView {
  private readonly domes: Layer;
  private readonly domeMaterial: THREE.ShaderMaterial;
  /** The shafts of light from the caster's hand. */
  private readonly rays: Layer;
  /** The pools of light under the blasts. */
  private readonly pools: Layer;
  /** The blast's bright ring and its wider gold one, and the hex rings under the allies. */
  private readonly thinRings: Layer;
  private readonly wideRings: Layer;
  private readonly hexRings: Layer;
  /** The dust thrown up as the blast passes. */
  private readonly dust: Layer;
  /** The allies' columns of light. */
  private readonly columns: Layer;
  /** The taunted enemies' chains' links. */
  private readonly links: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly blast: BlastState = { gather: 0, out: 0, radius: 0, strength: 0 };

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame; `lamp` lights the caster and the allies. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const fadeUp = fadeUpTexture();
    this.domeMaterial = domeMaterial();
    this.domes = new Layer(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.domeMaterial, CAPACITY, 7);
    const { hand, chain, dust, ally } = HORN_LOOKS;
    this.rays = new Layer(new THREE.PlaneGeometry(0.16, 1).translate(0, 0.5, 0), light({ map: fadeUp, side: THREE.DoubleSide }), CAPACITY * hand.rays, 8);
    this.pools = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: glowTexture() }), CAPACITY, 1);
    this.thinRings = new Layer(flatOn(new THREE.RingGeometry(0.985, 1, 64)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.wideRings = new Layer(flatOn(new THREE.RingGeometry(0.965, 1, 64)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.hexRings = new Layer(flatOn(new THREE.RingGeometry(0.86, 1, 6, 1, Math.PI / 2)), light({ side: THREE.DoubleSide }), CALLS, 2);
    this.dust = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: glowTexture() }), CAPACITY * dust.puffs * 3, 3, true);
    const column = new THREE.CylinderGeometry(ally.radius * 0.84, ally.radius, 1, 6, 1, true).translate(0, 0.5, 0);
    this.columns = new Layer(column, light({ map: fadeUp, side: THREE.DoubleSide }), CALLS, 7);
    this.links = new Layer(new THREE.TorusGeometry(0.06, 0.016, 4, 8), light(), CALLS * chain.links, 6);
    this.layers = [this.domes, this.rays, this.pools, this.thinRings, this.wideRings, this.hexRings, this.dust, this.columns, this.links];
  }

  /** Fills the layers from the horns live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const horns = fx.horns;
    this.domeMaterial.uniforms.time!.value = time / T;
    for (let n = 0; n < horns.blasts.length; n++) this.drawBlast(horns, horns.blasts[n]!, playback, units, time);
    for (let n = 0; n < horns.calls.length; n++) {
      const call = horns.calls[n]!;
      if (time < call.start || time >= call.end) continue;
      if (call.ally) this.drawColumn(horns, call, playback, units, time);
      else this.drawChain(horns, call, playback, units, time);
    }
  }

  /** A blast: its hand's glow and light, then its dome, rays, rings, dust and pool. */
  private drawBlast(horns: Horns, blast: HornBlast, playback: Playback, units: FxUnits, time: number): void {
    if (time < blast.start || time >= blast.end) return;
    const { gather, out, radius, strength } = horns.blastInto(this.blast, blast, time);
    const { hand, colour, core } = HORN_LOOKS;
    const age = (time - blast.release) / T;
    const { x, z } = playback.positionInto(this.at, blast.unit, time);
    this.hand(units, blast.unit, x, z, this.a);
    this.glow(this.a, hand.glow, core, strength * (0.7 * gather + 1.6 * kick(age, 0.45, 0.1)));
    this.lamp(0, this.p.copy(this.a).setY(this.a.y + 0.3), hand.light, strength * (hand.gather * gather + hand.flare * kick(age, hand.flareSeconds, 0.08)));
    if (age < 0) return;
    const look = HORN_LOOKS.blast;
    this.matrix.compose(this.p.set(blast.x, POOL, blast.z), this.q.identity(), this.s.setScalar(look.pool));
    this.pools.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.8 * kick(age, look.poolSeconds, 0.1)));
    if (horns.still) return;
    if (out < 1) {
      this.matrix.compose(this.p.set(blast.x, 0, blast.z), this.q.identity(), this.s.set(radius, radius * look.height, radius));
      this.domes.put(this.matrix, this.colour.setScalar(look.strength * (1 - easeIn(out))));
      this.flat(this.thinRings, blast.x, blast.z, radius, core, 1 - easeIn(out));
    }
    const wide = (age - look.lag) / (look.seconds * 1.2);
    if (wide >= 0 && wide < 1) this.flat(this.wideRings, blast.x, blast.z, look.from + (blast.reach * 0.8 - look.from) * easeOut(wide), colour, 0.5 * (1 - easeIn(wide)));
    // Shafts of light from the hand as it sounds, turning.
    const rx = (age + 0.05) / hand.raySeconds;
    if (rx < 1) {
      const length = (0.4 + (hand.ray - 0.4) * easeOut(rx * 2)) / hand.ray;
      for (let i = 0; i < hand.rays; i++) {
        this.q.setFromEuler(this.euler.set(0, (i / hand.rays) * Math.PI * 2 + (time / T) * 1.5, (hash(i, 2) - 0.5) * 1.6, 'YXZ'));
        this.matrix.compose(this.a, this.q, this.s.set(length * hand.ray, length * hand.ray, 1));
        this.rays.put(this.matrix, this.colour.setHex(core).multiplyScalar(0.7 * (1 - easeIn(rx)) * (0.6 + 0.4 * hash(i, 5))));
      }
    }
    // Dust thrown up along the ground as the blast passes.
    const { dust } = HORN_LOOKS;
    for (let i = 0; i < dust.puffs; i++) {
      const seed = blast.release + i;
      const a = (i / dust.puffs) * Math.PI * 2 + hash(seed, 1) * 0.3;
      const r = Math.max(0.6, 1.2 + hash(seed, 2) * (blast.reach - 1.5));
      const since = age - passesAfter(blast.reach, r) / T;
      if (since < 0) continue;
      for (let k = 0; k < 3; k++) {
        const life = dust.seconds * (0.7 + 0.3 * hash(seed, k + 10));
        const s = since / life;
        if (s >= 1) continue;
        const speed = 0.6 + 0.8 * hash(seed, k + 20);
        const spread = (hash(seed, k + 30) - 0.5) * 0.8;
        const go = speed * since * (1 - 0.3 * s);
        this.p.set(blast.x + Math.cos(a + spread) * (r + go), 0.08 + 0.3 * since, blast.z + Math.sin(a + spread) * (r + go));
        this.matrix.compose(this.p, this.billboard, this.s.setScalar(dust.size * (0.6 + 0.8 * s)));
        this.dust.put(this.matrix, this.colour.setHex(dust.colour), dust.strength * (1 - s));
      }
    }
  }

  /** An ally the blast reached: its column of light rising and narrowing, embers going up, a hex ring and a light. */
  private drawColumn(horns: Horns, call: HornCall, playback: Playback, units: FxUnits, time: number): void {
    const { ally, colour, core } = HORN_LOOKS;
    const age = (time - call.start) / T;
    const x = age / ally.seconds;
    const { x: ux, z: uz } = playback.positionInto(this.at, call.unit, time);
    this.lamp(1, this.p.set(ux, 1.6, uz), ally.lightColour, ally.light * kick(age, 0.7, 0.12));
    const rise = horns.still ? 1 : 0.3 + 0.7 * easeOut(x * 2);
    const narrow = horns.still ? 1 : 1 - 0.5 * x;
    this.matrix.compose(this.p.set(ux, 0, uz), this.q.identity(), this.s.set(narrow, ally.height * rise, narrow));
    this.columns.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.75 * (1 - easeIn(x))));
    if (horns.still) return;
    if (age < ally.ringSeconds) this.flat(this.hexRings, ux, uz, 0.3 + (ally.ring - 0.3) * easeOut(age / ally.ringSeconds), colour, 1 - age / ally.ringSeconds);
    // Embers going up round it, each setting off a little after the last.
    for (let i = 0; i < ally.embers; i++) {
      const since = age - 0.25 * hash(call.seed, i);
      const life = 0.6 + 0.4 * hash(call.seed, i + 10);
      const s = since / life;
      if (s < 0 || s >= 1) continue;
      const a = hash(call.seed, i + 20) * Math.PI * 2;
      const speed = 0.3 + 0.4 * hash(call.seed, i + 30);
      this.p.set(ux + Math.cos(a) * speed * since, 0.2 + 1.2 * since + 0.75 * since * since, uz + Math.sin(a) * speed * since);
      this.spark(this.p, (0.025 + 0.025 * hash(call.seed, i + 40)) * (1 - s), i % 3 === 0 ? core : colour, 1 - s);
    }
  }

  /** A taunted enemy: a chain of light from the caster's chest to its own, snapping out, sagging, pulling taut and fading, and sparks as it catches. */
  private drawChain(horns: Horns, call: HornCall, playback: Playback, units: FxUnits, time: number): void {
    const { chain, colour, core } = HORN_LOOKS;
    const age = (time - call.start) / T;
    const x = age / chain.seconds;
    const { x: sx, z: sz } = playback.positionInto(this.at, call.source, time);
    this.a.set(sx, units.chest(call.source), sz);
    const { x: ex, z: ez } = playback.positionInto(this.at, call.unit, time);
    this.b.set(ex, units.chest(call.unit), ez);
    this.d.subVectors(this.b, this.a);
    const length = this.d.length();
    if (length < 1e-4) return;
    this.q.setFromUnitVectors(FORWARD, this.p.copy(this.d).divideScalar(length));
    const reach = horns.still ? 1 : Math.min(1, x / chain.snap);
    const sag = horns.still ? 0 : chain.sag * (1 - easeOut((x - 0.15) / 0.15));
    const fade = 1 - easeIn((x - 0.5) / 0.5);
    for (let i = 0; i < chain.links; i++) {
      const s = i / (chain.links - 1);
      if (s > reach) break;
      this.p.copy(this.a).addScaledVector(this.d, s);
      this.p.y -= sag * Math.sin(Math.PI * s);
      this.turn.copy(this.q);
      if (i % 2 === 1) this.turn.multiply(QUARTER_TURN);
      this.matrix.compose(this.p, this.turn, this.s.setScalar(1));
      this.links.put(this.matrix, this.colour.setHex(i % 2 === 0 ? core : colour).multiplyScalar(fade));
    }
    const caught = age - 0.08;
    this.glow(this.b, chain.flash, 0xfff0d0, kick(caught, 0.25, 0.1));
    if (horns.still || caught < 0 || caught >= 0.3) return;
    for (let i = 0; i < chain.sparks; i++) {
      const life = 0.15 + 0.15 * hash(call.seed, i);
      const s = caught / life;
      if (s >= 1) continue;
      const a = hash(call.seed, i + 10) * Math.PI * 2;
      const speed = 2 + 2 * hash(call.seed, i + 20);
      this.p.set(this.b.x + Math.cos(a) * speed * caught, this.b.y + 0.4 * speed * caught * hash(call.seed, i + 30), this.b.z + Math.sin(a) * speed * caught);
      this.spark(this.p, 0.035 * (1 - s), core, 1 - s);
    }
  }

  /** The caster's hand, above its chest and a little ahead, as the cast's gathering glow is (fx.ts), into `out`. */
  private hand(units: FxUnits, unit: number, x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const facing = units.facing(unit);
    return out.set(x + Math.sin(facing) * 0.25, units.chest(unit) + 0.45, z + Math.cos(facing) * 0.25);
  }

  private flat(layer: Layer, x: number, z: number, radius: number, colour: number, strength: number): void {
    if (strength <= 0.001 || radius <= 0.001) return;
    this.matrix.compose(this.p.set(x, RING, z), this.q.identity(), this.s.setScalar(radius));
    layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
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
