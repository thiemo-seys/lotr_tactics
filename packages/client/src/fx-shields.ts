// Draws the shields that shields.ts says are live (docs/viewer-spec.md section 5, Shields): the aegis
// of light round a shielded unit, with the ripples of the blows it absorbs, its cracks and the pool
// of its light on the ground; the column of light that drops an ability's shield on; and the shell
// breaking. Part of FxView (fx.ts): its glows and sparks are FxView's own layers, and its shells,
// pools, columns, rings and shards are layers FxView begins, ends, compiles and disposes with the
// rest, so a frame adds no draw call for a mark that isn't on screen and allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { SharedLayers } from './fx-tethers.js';
import type { Effects, ThrownState } from './effects.js';
import type { FxUnits } from './fx-types.js';
import { Layer, fading, flatOn, glowTexture, light } from './fx-parts.js';
import type { MutablePoint, Playback } from './playback.js';
import { SHIELD_LOOKS } from './shield-looks.js';
import type { AegisState, Shields } from './shields.js';

const T = TICKS_PER_SECOND;

/** How many of each piece can be on screen at once; more are left out. */
const CAPACITY = { shells: 24, columns: 12, rings: 24, shards: 360 } as const;

/** Just above the tiles' tops, under the other effects' marks (fx.ts, GROUND). */
const POOL = 0.018;
const RING = 0.05;

/** No blow to ripple: its age, in seconds, is past any ripple's. */
const NO_BLOW = 99;

/** GLSL: value noise in 3D and a few octaves of it, for the light flowing through the shell. */
const NOISE = /* glsl */ `
  float aegisHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float aegisNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(aegisHash(i), aegisHash(i + vec3(1, 0, 0)), f.x), mix(aegisHash(i + vec3(0, 1, 0)), aegisHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(aegisHash(i + vec3(0, 0, 1)), aegisHash(i + vec3(1, 0, 1)), f.x), mix(aegisHash(i + vec3(0, 1, 1)), aegisHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float aegisFbm(vec3 p) { return 0.55 * aegisNoise(p) + 0.3 * aegisNoise(p * 2.03 + 3.1) + 0.15 * aegisNoise(p * 4.1 + 7.7); }`;

/**
 * The shell's light, added to the scene: a bright rim, light flowing through it, a fine hex lattice,
 * ripples running out from up to two blows, a flash where each struck, and cracks as it wears. Its
 * instance colour is its strength, and its own attributes the cracks, a seed and the two blows.
 */
function aegisMaterial(): THREE.ShaderMaterial {
  const { colour, core, lattice } = SHIELD_LOOKS.shell;
  const { speed, seconds } = SHIELD_LOOKS.hit;
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      colour: { value: new THREE.Color(colour) },
      core: { value: new THREE.Color(core) },
      lattice: { value: new THREE.Color(lattice) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aegisState;
      attribute vec4 aegisBlowA;
      attribute vec4 aegisBlowB;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vStrength;
      varying vec2 vState;
      varying vec4 vBlowA;
      varying vec4 vBlowB;
      void main() {
        vLocal = normalize(position);
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec4 view = viewMatrix * world;
        vNormal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * position);
        vView = normalize(-view.xyz);
        vStrength = instanceColor;
        vState = aegisState;
        vBlowA = aegisBlowA;
        vBlowB = aegisBlowB;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 colour;
      uniform vec3 core;
      uniform vec3 lattice;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vStrength;
      varying vec2 vState;
      varying vec4 vBlowA;
      varying vec4 vBlowB;
      ${NOISE}
      float hexEdge(vec2 p) {
        p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5;
        p = abs(fract(p) - 0.5);
        return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0);
      }
      void blow(vec4 b, inout float ripple, inout float flash) {
        if (b.w < 0.0 || b.w > ${seconds.toFixed(2)}) return;
        float angle = acos(clamp(dot(vLocal, normalize(b.xyz)), -1.0, 1.0));
        ripple += smoothstep(0.28, 0.0, abs(angle - b.w * ${speed.toFixed(2)})) * (1.0 - b.w / ${seconds.toFixed(2)});
        flash += smoothstep(0.9, 0.0, angle) * max(0.0, 1.0 - b.w / 0.25);
      }
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float rim = pow(1.0 - facing, 2.2);
        float seed = vState.y;
        float flow = smoothstep(0.45, 0.85, aegisFbm(vLocal * 3.0 + vec3(seed, -time * 0.9, time * 0.3))) * 0.6 + 0.03;
        float hex = smoothstep(0.12, 0.0, hexEdge(vec2(atan(vLocal.z, vLocal.x) * 3.0, vLocal.y * 5.0)));
        float ripple = 0.0;
        float flash = 0.0;
        blow(vBlowA, ripple, flash);
        blow(vBlowB, ripple, flash);
        float crack = vState.x;
        float cracks = crack > 0.0 ? smoothstep(0.05 * crack, 0.0, abs(aegisNoise(vLocal * 6.0 + seed) - 0.5)) * crack : 0.0;
        float k = rim * 1.1 + flow * 0.3 + ripple * 1.2 + flash * 0.9 + cracks * 2.0;
        vec3 c = mix(colour, core, clamp(ripple * 0.6 + flash + cracks + rim * 0.25, 0.0, 1.0));
        c = c * k + lattice * hex * (0.05 + 0.25 * rim);
        gl_FragColor = vec4(c * vStrength, 1.0);
      }`,
  });
}

export class ShieldView {
  /** The shells, each its own light: a sphere smooth enough for its rim. */
  private readonly shells: Layer;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly blowA: THREE.InstancedBufferAttribute;
  private readonly blowB: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  /** A soft pool of each shell's light on the ground under it. */
  private readonly pools: Layer;
  /** The columns of light that drop ability shields on, fading towards the top. */
  private readonly columns: Layer;
  /** Thin rings on the ground, as a shield lands and as it breaks. */
  private readonly rings: Layer;
  /** A breaking shell's shards. */
  private readonly shards: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly from: MutablePoint = { x: 0, z: 0 };
  private readonly aegis: AegisState = { size: 0, strength: 0, crack: 0, left: 0 };
  private readonly flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
  /** The frame's effects and time, for `lift`. */
  private fx: Effects | null = null;
  private time = 0;
  /** How far a thrown unit is off the ground now: its shell flies with it. Made once, so a frame allocates nothing. */
  private readonly lift = (unit: number): number => (this.fx !== null && this.fx.thrownInto(this.flying, unit, this.time) ? this.flying.lift : 0);

  /** `billboard` turns a glow to face the camera, as FxView keeps it each frame. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
  ) {
    this.material = aegisMaterial();
    this.shells = new Layer(new THREE.IcosahedronGeometry(1, 5), this.material, CAPACITY.shells, 6);
    this.state = this.shells.extra('aegisState', 2);
    this.blowA = this.shells.extra('aegisBlowA', 4);
    this.blowB = this.shells.extra('aegisBlowB', 4);
    this.pools = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: glowTexture() }), CAPACITY.shells, 1);
    this.columns = new Layer(fading(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0), 'y', 0, 1), light({ side: THREE.DoubleSide, vertexColors: true }), CAPACITY.columns, 5);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(0.93, 1, 48)), light({ side: THREE.DoubleSide }), CAPACITY.rings, 2);
    this.shards = new Layer(new THREE.TetrahedronGeometry(1, 0), light(), CAPACITY.shards, 4);
    this.layers = [this.shells, this.pools, this.columns, this.rings, this.shards];
  }

  /** Fills the layers from the shields live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const shields = fx.shields;
    const lift = this.lift;
    this.fx = fx;
    this.time = time;
    this.material.uniforms.time!.value = time / T;
    this.drawShells(shields, playback, units, time, lift);
    this.drawLandings(shields, playback, units, time);
    this.drawBlows(shields, playback, units, time, lift);
    this.drawBreaks(shields, playback, units, time, lift);
  }

  /** Each shell round its unit, while it has a shield, with the ripples of its last two blows, and its pool. */
  private drawShells(shields: Shields, playback: Playback, units: FxUnits, time: number, lift: (unit: number) => number): void {
    const { colour } = SHIELD_LOOKS.shell;
    const pool = SHIELD_LOOKS.pool;
    for (let n = 0; n < shields.aegises.length; n++) {
      const mark = shields.aegises[n]!;
      if (time < mark.start || time >= mark.end || !units.shielded(mark.unit)) continue;
      const { size, strength, crack } = shields.aegisInto(this.aegis, mark, time);
      if (strength <= 0.001) continue;
      const r = this.centre(playback, units, mark.unit, time, lift);
      const slot = this.shells.next;
      if (slot < this.shells.capacity) {
        this.state.setXY(slot, crack, (mark.unit * 7.31) % 10);
        this.blow(playback, mark.blows, mark.unit, time, 1, this.blowA, slot);
        this.blow(playback, mark.blows, mark.unit, time, 2, this.blowB, slot);
      }
      this.matrix.compose(this.c, this.q.identity(), this.s.setScalar(r * size));
      this.shells.put(this.matrix, this.colour.setScalar(strength));
      this.matrix.compose(this.p.set(this.c.x, POOL, this.c.z), this.q.identity(), this.s.setScalar(pool.size * size));
      this.pools.put(this.matrix, this.colour.setHex(colour).multiplyScalar(pool.strength * strength));
    }
  }

  /** The `back`-th latest blow on a shell, into `out` at `slot`: the way to where it struck, and its age in seconds. */
  private blow(playback: Playback, blows: readonly number[], unit: number, time: number, back: number, out: THREE.InstancedBufferAttribute, slot: number): void {
    // The blows past `time`, from scrubbing back, don't count.
    let i = blows.length - 2;
    while (i >= 0 && blows[i]! > time) i -= 2;
    i -= 2 * (back - 1);
    if (i < 0 || (time - blows[i]!) / T > SHIELD_LOOKS.hit.seconds) {
      out.setXYZW(slot, 0, 1, 0, NO_BLOW);
      return;
    }
    this.towards(playback, unit, blows[i + 1]!, blows[i]!);
    out.setXYZW(slot, this.d.x, this.d.y, this.d.z, (time - blows[i]!) / T);
  }

  /** An ability's shield landing: the column of light dropping onto the unit, sparks spiralling in, a ring and a flash. */
  private drawLandings(shields: Shields, playback: Playback, units: FxUnits, time: number): void {
    if (shields.still) return;
    const { seconds, from, width, height, colour, sparks, ring, flash } = SHIELD_LOOKS.land;
    for (let n = 0; n < shields.landings.length; n++) {
      const mark = shields.landings[n]!;
      const x = (time - mark.start) / (seconds * T);
      if (x < 0 || x >= 1) continue;
      const { x: ux, z: uz } = playback.positionInto(this.at, mark.unit, time);
      const chest = units.chest(mark.unit);
      // Dropping fast from above, narrowing and fading as it lands.
      const bottom = from * (1 - easeOut(Math.min(1, x * 3)));
      const w = width * (1 - 0.7 * easeIn(x));
      this.matrix.compose(this.p.set(ux, bottom, uz), this.q.identity(), this.s.set(w, height, w));
      this.columns.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.9 * (1 - easeIn(x))));
      // Sparks spiralling in onto the shell.
      const r = Math.min(SHIELD_LOOKS.shell.maxRadius, chest * SHIELD_LOOKS.shell.size + SHIELD_LOOKS.shell.pad);
      const y = x / 0.6;
      if (y < 1) {
        for (let i = 0; i < sparks; i++) {
          const a = (i / sparks) * Math.PI * 2 + hash(mark.seed, i) + 4 * y;
          const out = r * (1 + 1.4 * (1 - easeOut(y)));
          this.p.set(ux + Math.cos(a) * out, chest + 0.9 * (1 - y) + 0.2 * (hash(mark.seed, i + 40) - 0.5), uz + Math.sin(a) * out);
          this.spark(this.p, 0.045 * (1 - 0.5 * y), colour, 1 - y * y);
        }
      }
      this.ring(ux, uz, 0.3 + (ring - 0.3) * easeOut(x), SHIELD_LOOKS.shell.colour, 0.9 * (1 - x));
      this.glow(this.p.set(ux, chest, uz), flash, colour, 1.4 * kick(time - mark.start, 0.4 * T, 0.15));
    }
  }

  /** A blow the shell absorbed: sparks off it where it struck, and a glow there. */
  private drawBlows(shields: Shields, playback: Playback, units: FxUnits, time: number, lift: (unit: number) => number): void {
    if (shields.still) return;
    const { sparks, sparkSeconds, spark, glow } = SHIELD_LOOKS.hit;
    for (let n = 0; n < shields.blows.length; n++) {
      const mark = shields.blows[n]!;
      const age = (time - mark.start) / T;
      if (age < 0 || age >= sparkSeconds) continue;
      const r = this.centre(playback, units, mark.unit, mark.start, lift);
      this.towards(playback, mark.unit, mark.source, mark.start);
      // The struck point, where the unit stands now.
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      this.p.set(x + this.d.x * r, this.c.y + this.d.y * r, z + this.d.z * r);
      const share = age / sparkSeconds;
      this.glow(this.p, glow, spark, 1.2 * (1 - share));
      for (let i = 0; i < sparks; i++) {
        const speed = 2.5 + 2.5 * hash(mark.seed, i);
        const sx = this.d.x + (hash(mark.seed, i + 20) - 0.5) * 1.6;
        const sy = this.d.y + (hash(mark.seed, i + 40) - 0.5) * 1.6 + 0.3;
        const sz = this.d.z + (hash(mark.seed, i + 60) - 0.5) * 1.6;
        const k = speed * age * (1 - 0.5 * share);
        this.c.set(this.p.x + sx * k, this.p.y + sy * k - 3 * age * age, this.p.z + sz * k);
        this.spark(this.c, 0.035 * (1 - share), spark, 1 - share);
      }
    }
  }

  /** A shell breaking: shards of its light and white sparks flying out and falling, a flash and a ring. */
  private drawBreaks(shields: Shields, playback: Playback, units: FxUnits, time: number, lift: (unit: number) => number): void {
    const { seconds, shards, sparks, flash, ring, colour, spark } = SHIELD_LOOKS.break;
    for (let n = 0; n < shields.breaks.length; n++) {
      const mark = shields.breaks[n]!;
      const age = (time - mark.start) / T;
      if (age < 0 || age >= seconds) continue;
      const share = age / seconds;
      const r = this.centre(playback, units, mark.unit, mark.start, lift);
      const { x: cx, y: cy, z: cz } = this.c;
      this.glow(this.c, flash, spark, 1.5 * kick(time - mark.start, 0.35 * T, 0.08));
      this.ring(cx, cz, 0.4 + (ring - 0.4) * easeOut(share), colour, 1 - share);
      for (let i = 0; i < shards + sparks; i++) {
        const shard = i < shards;
        // A way out over the sphere, each its own.
        const u = hash(mark.seed, 3 * i + 1);
        const v = hash(mark.seed, 3 * i + 2);
        const a = u * Math.PI * 2;
        const dy = 2 * v - 1;
        const flat = Math.sqrt(1 - dy * dy);
        this.d.set(Math.cos(a) * flat, 0.6 * Math.abs(dy) + 0.2, Math.sin(a) * flat);
        const speed = (shard ? 2.5 : 3) + 3 * hash(mark.seed, 3 * i + 3);
        const k = speed * age * (1 - 0.45 * share);
        this.p.set(cx + this.d.x * (r + k), cy + this.d.y * k - 4 * age * age, cz + this.d.z * (r + k));
        if (shard) {
          const size = (0.05 + 0.09 * hash(mark.seed, i + 90)) * (1 - share);
          this.e.set(age * 9 + u * 6, age * 7 + v * 6, 0);
          this.matrix.compose(this.p, this.q.setFromEuler(this.e), this.s.set(size, size * 1.8, size));
          this.shards.put(this.matrix, this.colour.setHex(colour).multiplyScalar(1.4 * (1 - share)));
        } else {
          this.spark(this.p, 0.03 * (1 - share), spark, 1 - share);
        }
      }
    }
  }

  /** The middle of a unit's shell at `time`, into `this.c`, and its radius. */
  private centre(playback: Playback, units: FxUnits, unit: number, time: number, lift: (unit: number) => number): number {
    const { size, pad, maxRadius, centre } = SHIELD_LOOKS.shell;
    const r = Math.min(maxRadius, units.chest(unit) * size + pad);
    const { x, z } = playback.positionInto(this.at, unit, time);
    this.c.set(x, r * centre + lift(unit), z);
    return r;
  }

  /** The way from a unit to the unit that struck it, as they stood on `tick`, a little upwards, into `this.d`. */
  private towards(playback: Playback, unit: number, source: number, tick: number): void {
    const { x, z } = playback.positionInto(this.at, unit, tick);
    const { x: sx, z: sz } = playback.positionInto(this.from, source, tick);
    this.d.set(sx - x, 0, sz - z);
    if (this.d.lengthSq() < 1e-6) this.d.set(0, 0, 1);
    this.d.normalize();
    this.d.y = 0.25;
    this.d.normalize();
  }

  private ring(x: number, z: number, radius: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, RING, z), this.q.identity(), this.s.setScalar(radius));
    this.rings.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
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
