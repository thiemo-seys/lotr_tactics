// Draws the spell bolts that bolts.ts says are live (docs/viewer-spec.md section 5, Spell bolts): the
// fire kindling at the caster's hand through the wind-up and its sparks as it leaves; each bolt in
// flight, a roiling ball of fire in its ability's colour, white-hot at its heart, stretched along its
// flight, with a glow and a light on it and fire and smoke streaming behind it; and each strike, a
// ball of fire bursting on the unit, the fire catching and burning on it a moment, white-hot shards
// and embers, a ring, a pool of light and a scorch on the ground, and a flare of light. Part of FxView
// (fx.ts): its glows and sparks are FxView's own layers, its lights FxView's two, and its fire,
// flames, smoke, rings, pools and scorches layers FxView begins, ends, compiles and disposes with the
// rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { BOLT_LOOKS } from './bolt-looks.js';
import { isSpellBolt, type BoltStrike, type Bolts, type Kindle } from './bolts.js';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { MissileState } from './effect-types.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, NOISE_GLSL, flatOn, glowTexture, light, paint } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many bolts can fly, kindle or strike at once; more are left out. */
const CAPACITY = 16;

/** Just above the tiles' tops (fx.ts, GROUND): the scorch, then the pool and the ring over it. */
const SCORCH = 0.024;
const POOL = 0.04;
const RING = 0.047;

/**
 * Living fire on a ball, in the instance's colour, white-hot where it faces the camera and where its
 * noise runs hot; its `fire` attribute: how strong it is, and how fine its noise.
 */
function fireMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 fire;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vColour;
      varying vec2 vFire;
      void main() {
        vLocal = position;
        vec4 view = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vView = normalize(-view.xyz);
        vColour = instanceColor;
        vFire = fire;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vColour;
      varying vec2 vFire;
      ${NOISE_GLSL}
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float n = fxFbm(vLocal * vFire.y + vec3(0.0, -time * 6.0, time * 2.0));
        float heat = clamp(facing * 0.75 + n * 0.95 - 0.45, 0.0, 1.0);
        vec3 c = mix(vColour * 0.22, vColour, smoothstep(0.15, 0.6, heat));
        c = mix(c, vec3(0.92, 1.0, 1.0), smoothstep(0.8, 1.0, heat));
        gl_FragColor = vec4(c * smoothstep(0.2, 0.5, heat) * vFire.x * 1.15, 1.0);
      }`,
  });
}

/** A flame: a round body with a tongue of fire licking up from it, brightest at its heart, pointing up; white, for the instance's colour to tint. */
function flameTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g !== null) {
    for (const [alpha, k] of [
      [0.45, 1],
      [0.75, 0.74],
      [1, 0.45],
    ] as const) {
      const r = 34 * k;
      const cy = 96 - 6 * (1 - k);
      g.fillStyle = `rgba(255,255,255,${alpha})`;
      g.beginPath();
      g.moveTo(64 - r, cy);
      g.arc(64, cy, r, Math.PI, 0, true);
      // The tongue: up the right side, a lick to the left near its tip, down the left side.
      g.bezierCurveTo(64 + r, cy - 30 * k, 64 + 16 * k, cy - 52 * k, 64 + 6 * k, cy - 92 * k);
      g.bezierCurveTo(64 - 4 * k, cy - 70 * k, 64 - 22 * k, cy - 66 * k, 64 - 14 * k, cy - 50 * k);
      g.bezierCurveTo(64 - 30 * k, cy - 40 * k, 64 - r, cy - 20 * k, 64 - r, cy);
      g.fill();
    }
  }
  return new THREE.CanvasTexture(canvas);
}

export class BoltView {
  /** The balls of fire, their shells and the bursts, and their `fire` attribute. */
  private readonly fire: Layer;
  private readonly fireStrength: THREE.InstancedBufferAttribute;
  private readonly fireMaterial: THREE.ShaderMaterial;
  /** The fire catching on a unit struck: its body, painted, and its light, added. */
  private readonly flames: Layer;
  private readonly flameLight: Layer;
  private readonly smoke: Layer;
  private readonly rings: Layer;
  private readonly pools: Layer;
  private readonly scorches: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly look = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly flight: MissileState = { fromX: 0, fromZ: 0, toX: 0, toZ: 0, share: 0 };

  /** `billboard` turns glows, flames and smoke to face the camera, as FxView keeps it each frame; `lamp` lights the fire. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const { flight } = BOLT_LOOKS;
    const glow = glowTexture();
    const flame = flameTexture();
    this.fireMaterial = fireMaterial();
    this.fire = new Layer(new THREE.SphereGeometry(1, 24, 16), this.fireMaterial, CAPACITY * 3, 7);
    this.fireStrength = this.fire.extra('fire', 2);
    this.flames = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: flame }), CAPACITY, 8, true);
    this.flameLight = new Layer(new THREE.PlaneGeometry(1, 1), light({ map: flame }), CAPACITY, 9);
    this.smoke = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: glow }), CAPACITY * flight.smoke, 4, true);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(0.9, 1, 48)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.pools = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: glow }), CAPACITY, 1);
    this.scorches = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), paint({ map: glow }), CAPACITY, 0, true);
    this.layers = [this.fire, this.flames, this.flameLight, this.smoke, this.rings, this.pools, this.scorches];
  }

  /** Fills the layers from the bolts live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const bolts = fx.bolts;
    this.fireMaterial.uniforms.time!.value = bolts.still ? 0 : time / T;
    for (let n = 0; n < bolts.kindles.length; n++) {
      const kindle = bolts.kindles[n]!;
      if (time >= kindle.start && time < kindle.end) this.drawKindle(bolts, kindle, playback, units, time);
    }
    for (let n = 0; n < fx.missiles.length; n++) {
      const m = fx.missiles[n]!;
      if (!isSpellBolt(m) || m.to === null || time < m.start || time >= m.end) continue;
      const f = fx.missileInto(this.flight, m, time);
      const fromY = units.chest(m.from);
      const toY = units.chest(m.to);
      this.along(this.p, f, fromY, toY, f.share);
      this.along(this.b, f, fromY, toY, Math.min(1, f.share + 0.05));
      const { flight } = BOLT_LOOKS;
      // Stretched back along its flight.
      this.look.lookAt(this.b, this.p, THREE.Object3D.DEFAULT_UP);
      this.q.setFromRotationMatrix(this.look);
      const r = flight.size;
      this.ball(this.p, this.q, this.s.set(r, r, r * flight.stretch), m.colour, 1, 4);
      this.ball(this.p, this.q, this.s.set(r * flight.shell, r * flight.shell, r * flight.shell * 1.7), m.colour, 0.7, 2.5);
      this.glow(this.p, r * flight.halo, m.colour, 0.45);
      this.lamp(0, this.p, m.colour, flight.light);
      if (!bolts.still) this.drawWake(m.end - m.start, m.colour, f, fromY, toY);
    }
    for (let n = 0; n < bolts.strikes.length; n++) {
      const strike = bolts.strikes[n]!;
      if (time >= strike.start && time < strike.end) this.drawStrike(bolts, strike, playback, units, time);
    }
  }

  /** Fire and smoke streaming behind a bolt `span` ticks in flight: puffs left where it was a moment before, rising and fading. */
  private drawWake(span: number, colour: number, f: MissileState, fromY: number, toY: number): void {
    const { flight, core, smoke } = BOLT_LOOKS;
    for (let i = 1; i <= flight.puffs; i++) {
      const age = (i / flight.puffs) * flight.puffSeconds;
      const share = f.share - (age * T) / span;
      if (share < 0) break;
      this.along(this.a, f, fromY, toY, share);
      this.a.set(this.a.x + (hash(i, 1) - 0.5) * 0.15, this.a.y + age * 0.8, this.a.z + (hash(i, 2) - 0.5) * 0.15);
      const x = age / flight.puffSeconds;
      this.glow(this.a, 0.45 * (1 - x) + 0.1, i % 4 === 0 ? core : colour, 0.85 * (1 - x));
    }
    for (let i = 1; i <= flight.smoke; i++) {
      const age = (i / flight.smoke) * flight.smokeSeconds;
      const share = f.share - (age * T) / span;
      if (share < 0) break;
      this.along(this.a, f, fromY, toY, share);
      this.a.y += 0.5 * age;
      this.matrix.compose(this.a, this.billboard, this.s.setScalar(0.25 + 0.5 * age));
      this.smoke.put(this.matrix, this.colour.setHex(smoke), 0.35 * (1 - age / flight.smokeSeconds));
    }
  }

  /** The fire kindling at the caster's hand, and its sparks bursting from the hand as it leaves. */
  private drawKindle(bolts: Bolts, kindle: Kindle, playback: Playback, units: FxUnits, time: number): void {
    const { kindle: look, core } = BOLT_LOOKS;
    const { x, z } = playback.positionInto(this.at, kindle.unit, time);
    const facing = units.facing(kindle.unit);
    // At its staff or hand, as its gathering glow is (fx.ts): above its chest, a little ahead of it.
    this.p.set(x + Math.sin(facing) * 0.25, units.chest(kindle.unit) + 0.5, z + Math.cos(facing) * 0.25);
    const grown = bolts.kindleAt(kindle, time);
    if (grown > 0.001) {
      this.ball(this.p, this.q.identity(), this.s.setScalar(look.size * grown), kindle.colour, 1, 4);
      this.ball(this.p, this.q, this.s.setScalar(look.size * grown * 1.4), kindle.colour, 0.7, 2.5);
      this.lamp(0, this.p, kindle.colour, look.light * grown);
    }
    const age = (time - kindle.release) / T;
    if (bolts.still || kindle.dropped !== null || age < 0 || age >= look.sparkSeconds) return;
    for (let i = 0; i < look.sparks; i++) {
      const life = look.sparkSeconds * (0.5 + 0.5 * hash(kindle.start, i));
      const s = age / life;
      if (s >= 1) continue;
      const a = facing + (hash(kindle.start, i + 20) - 0.5) * 2;
      const speed = 2 + 2 * hash(kindle.start, i + 40);
      this.a.set(this.p.x + Math.sin(a) * speed * age, this.p.y + 0.3 * speed * age * (hash(kindle.start, i + 60) - 0.3), this.p.z + Math.cos(a) * speed * age);
      this.spark(this.a, 0.035 * (1 - s), core, 1 - s);
    }
  }

  /** A strike: its burst, the fire burning on the unit, shards and embers, its ring, pool and scorch, and its flare. */
  private drawStrike(bolts: Bolts, strike: BoltStrike, playback: Playback, units: FxUnits, time: number): void {
    const { strike: look, core } = BOLT_LOOKS;
    const age = (time - strike.start) / T;
    const { x, z } = playback.positionInto(this.at, strike.unit, time);
    const chest = units.chest(strike.unit);
    this.p.set(x, chest, z);
    this.lamp(1, this.a.set(x, 1.2, z), strike.colour, look.flare * kick(age, 0.4, 0.08));
    // The scorch it leaves, the pool of light and the ring.
    this.flat(this.scorches, x, SCORCH, z, 1, 0x081820, 0.45 * (1 - easeIn(age / look.scorchSeconds)));
    const pool = kick(age, look.poolSeconds, 0.08);
    if (pool > 0.01) this.flat(this.pools, x, POOL, z, look.pool, strike.colour, 0.7 * pool);
    if (age < look.ringSeconds) this.flat(this.rings, x, RING, z, 0.2 + (look.ring - 0.2) * easeOut(age / look.ringSeconds), strike.colour, 0.9 * (1 - age / look.ringSeconds));
    // The ball of fire bursting on it.
    const blast = age / look.blastSeconds;
    if (blast < 1) this.ball(this.p, this.q.identity(), this.s.setScalar(0.15 + (look.blast - 0.15) * easeOut(blast)), strike.colour, 0.75 * (1 - easeIn(blast)), 3);
    // The fire catching on it and burning a moment, flickering.
    const burn = (age - 0.04) / look.burnSeconds;
    if (burn >= 0 && burn < 1) {
      for (let k = 0; k < 2; k++) {
        const flick = bolts.still ? 1 : 1 + 0.2 * Math.sin(time * 1.37 + strike.seed + k) * Math.sin(time * 0.63 + k);
        this.a.set(x + (k - 0.5) * 0.12, chest + 0.1, z).addScaledVector(this.b.set(0, 0, 1).applyQuaternion(this.billboard), 0.2);
        this.matrix.compose(this.a, this.billboard, this.s.set(look.flame * flick * (1 - 0.5 * burn), look.flame * 1.5 * (2 - flick) * (1 - 0.3 * burn), 1));
        const strength = 1 - easeIn(burn);
        if (k === 0) this.flames.put(this.matrix, this.colour.setHex(strike.colour), 0.85 * strength);
        else this.flameLight.put(this.matrix, this.colour.setHex(core).multiplyScalar(0.6 * strength));
      }
    }
    if (bolts.still) return;
    // White-hot shards flying off it, and embers rising.
    for (let i = 0; i < look.sparks; i++) {
      const life = 0.2 + 0.2 * hash(strike.seed, i);
      const s = age / life;
      if (s >= 1) continue;
      const a = hash(strike.seed, i + 20) * Math.PI * 2;
      const speed = 3 + 3 * hash(strike.seed, i + 40);
      this.a.set(x + Math.cos(a) * speed * age, chest + speed * age * (0.5 * hash(strike.seed, i + 60)) - 2.5 * age * age, z + Math.sin(a) * speed * age);
      this.spark(this.a, 0.04 * (1 - s), core, 1 - s);
    }
    for (let i = 0; i < look.embers; i++) {
      const since = age - 0.05 - 0.3 * hash(strike.seed, i + 80);
      const life = 0.6 + 0.4 * hash(strike.seed, i + 90);
      const s = since / life;
      if (s < 0 || s >= 1) continue;
      const a = hash(strike.seed, i + 100) * Math.PI * 2;
      const r = 0.25 * hash(strike.seed, i + 110) + 0.4 * since;
      this.a.set(x + Math.cos(a) * r, chest + 1.5 * since, z + Math.sin(a) * r);
      this.spark(this.a, 0.025 * (1 - s), strike.colour, 1 - s);
    }
  }

  /** A point `share` of the way along a bolt's straight flight. */
  private along(out: THREE.Vector3, f: MissileState, fromY: number, toY: number, share: number): THREE.Vector3 {
    return out.set(f.fromX + (f.toX - f.fromX) * share, fromY + (toY - fromY) * share, f.fromZ + (f.toZ - f.fromZ) * share);
  }

  /** A ball of fire at `at`, turned by `turn` and scaled by `scale`, `strength` strong, its noise `fine`. */
  private ball(at: THREE.Vector3, turn: THREE.Quaternion, scale: THREE.Vector3, colour: number, strength: number, fine: number): void {
    if (strength <= 0.001) return;
    this.fireStrength.setXY(this.fire.next, strength, fine);
    this.matrix.compose(at, turn, scale);
    this.fire.put(this.matrix, this.colour.setHex(colour));
  }

  private flat(layer: Layer, x: number, y: number, z: number, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.b.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    if (layer === this.scorches) layer.put(this.matrix, this.colour.setHex(colour), strength);
    else layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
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
