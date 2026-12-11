// Draws the living auras that auras.ts says are live (docs/viewer-spec.md section 5, Statuses, Living
// auras), on the board: under a buffed unit a turning circle of runes in its stat's colour, a column
// of light and streaks rising round it; under a slowed one frost spreading, ice spikes round its feet
// and mist; under a weakened one scorched ground with glowing cracks and flakes falling off it; and
// each landing's sparks, flash, ring and light. The skins over the models are aura-skins.ts's. Part
// of FxView (fx.ts): its glows, sparks and lines are FxView's own layers, its lights FxView's two,
// and its decals, columns, spikes, flakes, mist and rings layers FxView begins, ends, compiles and
// disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { AURA_LOOKS } from './aura-looks.js';
import { auraInto, cycleInto, type AuraState, type CycleState } from './auras.js';
import { easeIn, easeOut, hash, smooth } from './easing.js';
import type { StatusRing } from './effect-types.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, NOISE_GLSL, faceted, flatOn, glowTexture, light, paint } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many auras of a kind can be on screen at once; more are left out. */
const CAPACITY = 24;

/** Just above the tiles' tops, as the status rings were (fx.ts, GROUND.status), the runes over the frost and cracks. */
const DECAL = 0.042;
const RUNES = 0.05;

/** The pattern of each kind's ground, for the instance's colour, at the strength, spread and seed in its `aura` attribute. */
const DECALS = {
  runes: `float ring = smoothstep(0.035, 0.0, abs(r - 0.36)) + smoothstep(0.02, 0.0, abs(r - 0.42)) * 0.8 + smoothstep(0.018, 0.0, abs(r - 0.25)) * 0.6;
          float ang = atan(p.y, p.x);
          float ticks = step(0.55, fract((ang + time * 0.5 + seed) * 24.0 / 6.2831853)) * smoothstep(0.03, 0.0, abs(r - 0.39));
          float rays = pow(abs(cos((ang - time * 0.3 - seed) * 6.0)), 18.0) * smoothstep(0.34, 0.05, r) * 0.55;
          float k = (ring + ticks * 1.2 + rays) * smoothstep(0.0, 0.1, grow) * step(r, 0.46 * grow + 0.02);
          gl_FragColor = vec4(vColour * k * strength * (0.8 + 0.2 * sin(time * 4.0)), 1.0);`,
  frost: `float n = fxFbm(vec3(p * 7.0, 1.3 + seed));
          float reach = 0.47 * grow + (n - 0.5) * 0.16;
          float inside = smoothstep(reach, reach - 0.06, r);
          float lines = smoothstep(0.06, 0.0, abs(fxNoise(vec3(p * 18.0, 4.0 + seed)) - 0.5)) * smoothstep(0.35, 0.6, n);
          float edge = smoothstep(0.05, 0.0, abs(r - reach + 0.02));
          vec3 c = mix(vColour, vec3(1.0), lines * 0.8 + edge * 0.5);
          gl_FragColor = vec4(c, inside * strength * (0.08 + lines * 0.75 + edge * 0.5 + smoothstep(0.55, 0.8, n) * 0.2));`,
  cracks: `float n = fxNoise(vec3(p * 6.5, 2.0 + seed));
           float crack = smoothstep(0.04, 0.0, abs(n - 0.5));
           float inside = smoothstep(0.46 * grow, 0.46 * grow - 0.1, r + (fxNoise(vec3(p * 3.0, 7.0 + seed)) - 0.5) * 0.12);
           float throb = 0.75 + 0.25 * sin(time * 7.0 + r * 20.0);
           vec3 hot = mix(vColour, vec3(1.0, 0.85, 0.6), crack * 0.4);
           vec3 col = mix(vec3(0.07, 0.025, 0.02), hot * 1.6 * throb, crack);
           gl_FragColor = vec4(col, inside * strength * (0.55 + crack * 0.45));`,
} as const;

/** A ground decal's material, `pattern` in the instance's colour; its `time` holds still under reduced motion. */
function decalMaterial(pattern: keyof typeof DECALS): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: pattern === 'runes' ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aura;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vAura;
      void main() {
        vUv = uv;
        vColour = instanceColor;
        vAura = aura;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vAura;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p);
        float strength = vAura.x;
        float grow = vAura.y;
        float seed = vAura.z;
        ${DECALS[pattern]}
      }`,
  });
}

/** A column of light's texture: bright down its middle, fading to nothing at its sides and its top. */
function columnTexture(): THREE.Texture {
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

/** A decal layer with its `aura` attribute: strength, spread and seed for each instance. */
interface Decal {
  readonly layer: Layer;
  readonly aura: THREE.InstancedBufferAttribute;
  readonly material: THREE.ShaderMaterial;
}

function decal(pattern: keyof typeof DECALS, order: number): Decal {
  const material = decalMaterial(pattern);
  const layer = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), material, CAPACITY, order);
  return { layer, material, aura: layer.extra('aura', 3) };
}

export class AuraView {
  private readonly runes: Decal;
  private readonly frost: Decal;
  private readonly cracks: Decal;
  /** The buffs' columns of light. */
  private readonly columns: Layer;
  /** The slows' ice spikes, and the reductions' flakes: faceted, lit like the models. */
  private readonly spikes: Layer;
  private readonly flakes: Layer;
  /** The slows' mist, drifting round their feet. */
  private readonly mist: Layer;
  /** The hex rings spreading as buffs land. */
  private readonly rings: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly aura: AuraState = { strength: 0, landed: 0, age: 0, spread: 0, ending: 0 };
  private readonly cycle: CycleState = { x: 0, n: 0 };

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame; `lamp` lights the auras' units. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    this.frost = decal('frost', 1);
    this.cracks = decal('cracks', 1);
    this.runes = decal('runes', 2);
    const { buff, slow } = AURA_LOOKS;
    const column = new THREE.CylinderGeometry(buff.radius * 0.9, buff.radius, 1, 24, 1, true).translate(0, 0.5, 0);
    this.columns = new Layer(column, light({ map: columnTexture(), side: THREE.DoubleSide }), CAPACITY, 6);
    const spike = new THREE.ConeGeometry(0.07, 1, 5).translate(0, 0.5, 0);
    this.spikes = new Layer(spike, faceted({ emissive: 0x3a86c0, emissiveIntensity: 0.6, roughness: 0.2 }), CAPACITY * slow.spikes);
    this.flakes = new Layer(new THREE.TetrahedronGeometry(1, 0), faceted({ emissive: 0xc02a18 }), CAPACITY * AURA_LOOKS.reduce.flakes);
    this.mist = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: glowTexture() }), CAPACITY * slow.puffs, 3, true);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(0.93, 1, 6, 1, Math.PI / 2)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.layers = [this.frost.layer, this.cracks.layer, this.runes.layer, this.columns, this.spikes, this.flakes, this.mist, this.rings];
  }

  /** Fills the layers from the auras live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const still = fx.still;
    const seconds = still ? 0 : time / T;
    this.runes.material.uniforms.time!.value = seconds;
    this.frost.material.uniforms.time!.value = seconds;
    this.cracks.material.uniforms.time!.value = seconds;
    const rings = fx.statusRings;
    for (let n = 0; n < rings.length; n++) {
      const ring = rings[n]!;
      if (!auraInto(this.aura, ring, time)) continue;
      const { x, z } = playback.positionInto(this.at, ring.unit, time);
      const chest = units.chest(ring.unit);
      if (ring.kind === 'buff') this.buff(ring, x, z, chest, time, still);
      else if (ring.kind === 'slow') this.slow(ring, x, z, chest, time, still);
      else this.reduce(ring, x, z, chest, time, still);
    }
  }

  /** A buff: its circle of runes, its column, streaks rising, and as it lands sparks, a flash, a hex ring and a warm light. */
  private buff(ring: StatusRing, x: number, z: number, chest: number, time: number, still: boolean): void {
    const { strength: k, landed, age, spread, ending } = this.aura;
    const look = AURA_LOOKS.buff;
    this.decal(this.runes, x, RUNES, z, look.runes, ring.colour, k, spread, ring.unit);
    const swell = 1 + look.flare * landed;
    this.matrix.compose(this.p.set(x, 0, z), this.q.identity(), this.s.set(swell, look.column * (1 + 0.35 * easeIn(ending)), swell));
    this.columns.put(this.matrix, this.colour.setHex(ring.colour).multiplyScalar(k * (look.columnGlow + (still ? 0 : 0.05 * Math.sin(age * 5))) + 0.6 * landed));
    this.lamp(0, this.p.set(x, chest + 0.3, z), look.lightColour, look.glow * k + look.light * landed);
    if (age < AURA_LOOKS.land) {
      const share = age / AURA_LOOKS.land;
      this.flat(this.rings, x, z, 0.3 + (look.ring - 0.3) * easeOut(share), ring.colour, 0.9 * (1 - share));
      this.glow(this.p.set(x, chest, z), 1.4, 0xfff0c0, landed);
    }
    if (still) return;
    // Streaks of light rising round it, from its feet to over its head.
    const top = chest * 1.9 + 0.25;
    for (let i = 0; i < look.motes; i++) {
      const seed = ring.unit * 31 + i;
      const period = 0.75 + 0.45 * hash(seed, 1);
      if (!cycleInto(this.cycle, ring, time, period, hash(seed, 2) * period * 0.8)) continue;
      const { x: c, n } = this.cycle;
      const a = hash(seed, 3) * Math.PI * 2 + n * 2.1 + c * 0.8;
      const out = 0.3 + 0.16 * hash(seed, 4);
      const length = look.mote * (0.6 + 0.4 * hash(seed, 5));
      this.matrix.compose(this.p.set(x + Math.cos(a) * out, 0.08 + easeIn(c) * top, z + Math.sin(a) * out), this.q.identity(), this.s.set(0.018, length, 0.018));
      this.shared.lines.put(this.matrix, this.colour.setHex(0xfff0c0).multiplyScalar(Math.sin(Math.PI * c) * 0.95 * k));
    }
    this.burst(ring, x, chest, z, age, look.sparks, 0xffe7a0, 1.2, 0.6, 1);
  }

  /** A slow: its frost, ice spikes and mist, a flash and shards of ice as it lands, and its spikes shattering as it ends. */
  private slow(ring: StatusRing, x: number, z: number, chest: number, time: number, still: boolean): void {
    const { strength: k, landed, age, spread, ending } = this.aura;
    const look = AURA_LOOKS.slow;
    this.decal(this.frost, x, DECAL, z, look.frost, 0xcfeaff, k, spread, ring.unit);
    if (age < AURA_LOOKS.land) {
      this.glow(this.p.set(x, chest, z), 1.6, 0xe8f6ff, landed);
      this.lamp(1, this.p, look.colour, look.light * landed);
    }
    // The spikes shoot up one after another, with an overshoot, and shrink away as it ends.
    const shrink = 1 - easeIn(ending);
    for (let i = 0; i < look.spikes; i++) {
      const seed = ring.unit * 17 + i;
      const a = (i / look.spikes) * Math.PI * 2 + hash(seed, 1) * 0.4;
      const out = 0.29 + 0.05 * hash(seed, 2);
      const g = (age - i * 0.025) / 0.22;
      const up = still ? 1 : g <= 0 ? 0 : g >= 1 ? 1 : 1 + 2.2 * (g - 1) ** 3 + 1.2 * (g - 1) ** 2;
      const height = look.spike * (0.6 + 0.6 * hash(seed, 3)) * Math.max(0, up) * shrink;
      if (height <= 0.001) continue;
      this.q.setFromAxisAngle(this.axis.set(-Math.sin(a), 0, Math.cos(a)), 0.4 + 0.15 * hash(seed, 4));
      this.matrix.compose(this.p.set(x + Math.cos(a) * out, 0, z + Math.sin(a) * out), this.q, this.s.set(0.8, height, 0.8));
      this.spikes.put(this.matrix, this.colour.setHex(0xd8f0ff));
    }
    // Mist drifting round its feet.
    for (let i = 0; i < look.puffs; i++) {
      const sec = still ? 0 : time / T;
      const a = (i / look.puffs) * Math.PI * 2 + sec * 0.25 * (i % 2 === 0 ? 1 : -1);
      const out = 0.4 + 0.12 * Math.sin(sec * 0.7 + i);
      this.matrix.compose(this.p.set(x + Math.cos(a) * out, 0.14 + 0.04 * Math.sin(sec + i), z + Math.sin(a) * out), this.billboard, this.s.setScalar(0.4 + 0.08 * Math.sin(sec * 1.1 + i * 2)));
      this.mist.put(this.matrix, this.colour.setHex(0xdcefff), 0.16 * k);
    }
    if (still) return;
    this.burst(ring, x, chest, z, age, look.shards, 0xe8f6ff, 0.3, 6, 2);
    // As it ends, the spikes shatter.
    if (ending > 0) this.burst(ring, x, 0.25, z, ending * AURA_LOOKS.out, look.shatter, 0xd8f0ff, 0.6, 7, 3);
  }

  /** A reduction: its scorched ground, flakes falling, a throbbing red light, and dark shards and hot sparks as it lands. */
  private reduce(ring: StatusRing, x: number, z: number, chest: number, time: number, still: boolean): void {
    const { strength: k, landed, age, spread } = this.aura;
    const look = AURA_LOOKS.reduce;
    this.decal(this.cracks, x, DECAL, z, look.cracks, look.colour, k, spread, ring.unit);
    this.lamp(1, this.p.set(x, 0.35, z), 0xff4a28, look.glow * k * (1 + (still ? 0 : 0.4 * Math.sin((time / T) * 7))) + look.light * landed);
    if (still) return;
    // Dark flakes peeling off its shoulders and falling, tumbling, to the ground.
    const from = chest + 0.25;
    for (let i = 0; i < look.flakes; i++) {
      const seed = ring.unit * 23 + i;
      const period = 0.9 + 0.5 * hash(seed, 1);
      if (!cycleInto(this.cycle, ring, time, period, hash(seed, 2) * period)) continue;
      const { x: c, n } = this.cycle;
      const a = hash(seed, 3) * Math.PI * 2 + n * 1.7;
      const out = 0.22 + 0.2 * hash(seed, 4) + 0.15 * c;
      this.q.setFromAxisAngle(this.axis.set(hash(seed, 5), 1, hash(seed, 6)).normalize(), c * 7);
      const size = look.flake * (0.7 + 0.5 * hash(seed, 7)) * (1 - smooth((c - 0.8) / 0.2)) * Math.min(1, c * 8);
      this.matrix.compose(this.p.set(x + Math.cos(a) * out, Math.max(0.03, from * (1 - easeIn(c))), z + Math.sin(a) * out), this.q, this.s.setScalar(size));
      this.flakes.put(this.matrix, this.colour.setHex(0x3a1410));
    }
    this.burst(ring, x, chest, z, age, look.shards, 0x4a2a24, 0.6, 9, 4);
    this.burst(ring, x, chest, z, age, look.shards, 0xff6a3a, 0.4, 0, 5);
  }

  private decal(d: Decal, x: number, y: number, z: number, size: number, colour: number, strength: number, spread: number, seed: number): void {
    const slot = d.layer.next;
    if (slot >= d.layer.capacity) return;
    d.aura.setXYZ(slot, Math.min(1, strength), spread, (seed * 1.37) % 5);
    this.matrix.compose(this.p.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    d.layer.put(this.matrix, this.colour.setHex(colour));
  }

  /** `count` sparks bursting from a point `age` seconds after the aura's landing, each its own way, rising by `up`, falling by `gravity`. */
  private burst(ring: StatusRing, x: number, y: number, z: number, age: number, count: number, colour: number, up: number, gravity: number, salt: number): void {
    if (age < 0 || age >= 0.6) return;
    for (let i = 0; i < count; i++) {
      const seed = ring.start * 7 + ring.unit * 13 + salt * 101 + i;
      const life = 0.3 + 0.3 * hash(seed, 1);
      const s = age / life;
      if (s >= 1) continue;
      const a = hash(seed, 2) * Math.PI * 2;
      const speed = 2 + 2.5 * hash(seed, 3);
      const rise = (0.3 + up * hash(seed, 4)) * speed;
      this.p.set(x + Math.cos(a) * speed * age, y + rise * age - 0.5 * gravity * age * age, z + Math.sin(a) * speed * age);
      this.spark(this.p, (0.03 + 0.03 * hash(seed, 5)) * (1 - s), colour, 1 - s);
    }
  }

  private flat(layer: Layer, x: number, z: number, radius: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, RUNES + 0.003, z), this.q.identity(), this.s.setScalar(radius));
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
