// Draws the eruptions eruptions.ts says are live (docs/viewer-spec.md section 5, Summons, Eruption):
// on a summon's hex, its seams flashing white-hot and cooling, a roaring column of fire bursting up
// and falling back into the ground, a flash and the fire's light, embers thrown up, dark rocks flung
// out, a ring of fire out over the ground, and smoke rising after. The scene raises the summon out of
// the ground inside it. Part of FxView (fx.ts): its embers and flash are FxView's own sparks and glows,
// its light one of FxView's two, and its columns, seams, rings, rocks and smoke layers FxView begins,
// ends, compiles and disposes with the rest, so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick, smooth } from './easing.js';
import type { Effects } from './effects.js';
import { ERUPTION_LOOKS } from './eruption-looks.js';
import type { Eruption } from './eruptions.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, NOISE_GLSL, faceted, flatOn, glowTexture, light, paint } from './fx-parts.js';
import type { Playback } from './playback.js';

const T = TICKS_PER_SECOND;

/** How many summons can erupt at once; more are left out. */
const CAPACITY = 8;

/** Just above the tiles' tops (fx.ts, GROUND): the seams, then the ring. */
const SEAMS = 0.03;
const RING = 0.05;

/** A column of fire, open at both ends, rising from its foot: tongues of flame licking up it, white-hot where its noise runs hot. Its `flame` attribute is how strong it is. */
function flameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float flame;
      varying vec2 vUv;
      varying float vFlame;
      void main() {
        vUv = uv;
        vFlame = flame;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float vFlame;
      ${NOISE_GLSL}
      void main() {
        float a = vUv.x * 6.2831853;
        float n = fxFbm(vec3(cos(a) * 1.4, sin(a) * 1.4, vUv.y * 3.0 - time * 5.0));
        float tongue = smoothstep(1.0, 0.15, vUv.y + (n - 0.5) * 0.7);
        float body = smoothstep(0.3, 0.6, n + 0.35 * (1.0 - vUv.y));
        vec3 colour = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.85, 0.5), smoothstep(0.55, 0.9, n * (1.3 - vUv.y)));
        gl_FragColor = vec4(colour * vFlame * tongue * body, 1.0);
      }`,
  });
}

/** The six corners of a hex `r` from its middle to a corner, round from the one on +y, as the board's tiles have them. */
function corners(r: number): [number, number][] {
  return [0, 1, 2, 3, 4, 5].map((k) => [r * Math.sin((k * Math.PI) / 3), r * Math.cos((k * Math.PI) / 3)]);
}

/** A hex's seams: jagged spokes from its middle out to its corners, and its rim a little in from its edge, white on clear. */
function seamsTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g !== null) {
    const c = size / 2;
    const points = corners(c / 1.04).map(([x, y]) => [c + x, c - y] as const);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = '#fff';
    g.shadowBlur = 10;
    points.forEach(([px, py], k) => {
      const len = Math.hypot(px - c, py - c);
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(c, c);
      for (let j = 1; j <= 5; j++) {
        const f = j / 5;
        const n = j === 5 ? 0 : (hash(k, j) - 0.5) * 14;
        g.lineTo(c + (px - c) * f - ((py - c) / len) * n, c + (py - c) * f + ((px - c) / len) * n);
      }
      g.stroke();
    });
    g.lineWidth = 6;
    g.beginPath();
    points.forEach(([px, py], k) => (k === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.closePath();
    g.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

export class EruptionView {
  private readonly columns: Layer;
  private readonly strength: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private readonly seams: Layer;
  private readonly rings: Layer;
  private readonly rocks: Layer;
  private readonly smoke: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly hot = new THREE.Color(ERUPTION_LOOKS.hot);

  /** `billboard` turns the flash and the smoke to face the camera, as FxView keeps it each frame; `lamp` lights the fire. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const { column } = ERUPTION_LOOKS;
    this.material = flameMaterial();
    this.columns = new Layer(new THREE.CylinderGeometry(column.top, column.foot, column.height, 12, 1, true).translate(0, column.height / 2, 0), this.material, CAPACITY, 3);
    this.strength = this.columns.extra('flame', 1);
    this.seams = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: seamsTexture() }), CAPACITY, 2);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(0.93, 1, 6, 1, Math.PI / 2)), light({ side: THREE.DoubleSide }), CAPACITY, 2);
    this.rocks = new Layer(new THREE.TetrahedronGeometry(1), faceted(), CAPACITY * ERUPTION_LOOKS.rocks.count, 5);
    this.smoke = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: glowTexture() }), CAPACITY * ERUPTION_LOOKS.smoke.count, 4, true);
    this.layers = [this.columns, this.seams, this.rings, this.rocks, this.smoke];
  }

  /** Fills the layers from the eruptions live at `time`. */
  draw(fx: Effects, _playback: Playback, _units: FxUnits, time: number): void {
    const { list, still } = fx.eruptions;
    this.material.uniforms.time!.value = still ? 0 : time / T;
    for (let i = 0; i < list.length; i++) {
      const eruption = list[i]!;
      if (time >= eruption.start && time < eruption.end) this.drawOne(eruption, still, time);
    }
  }

  private drawOne(eruption: Eruption, still: boolean, time: number): void {
    const { column, seams, firelight, flash, ring, fire, cool, light: glow } = ERUPTION_LOOKS;
    const { x, z, seed } = eruption;
    const age = (time - eruption.start) / T;
    // The fire's light: a flare as it bursts, dying away; one of the two lights, by the summon, so two side by side each have one.
    const flicker = still ? 1 : 0.88 + 0.12 * Math.sin(age * 23 + seed);
    const k = (firelight.flare * kick(age, firelight.seconds, 0.05) + firelight.ember * (1 - smooth(age / firelight.fade))) * flicker;
    if (k > 0.01) this.lamp((eruption.unit % 2) as 0 | 1, this.p.set(x, firelight.height, z), glow, k);
    // The column bursts up tall, roars, then falls back into the ground.
    const grow = easeOut(age / column.grow);
    const fall = smooth((age - column.falls) / column.fall);
    const strength = grow * (1 - fall);
    if (strength > 0.01) {
      this.strength.setX(this.columns.next, column.strength * strength);
      this.matrix.compose(this.p.set(x, 0, z), this.q.identity(), this.s.set(1 + 0.15 * fall, Math.max(0.05, grow * (1 - 0.85 * fall)), 1 + 0.15 * fall));
      this.columns.put(this.matrix, this.colour.setHex(fire));
    }
    // The seams, white-hot as it bursts and cooling to a dull red.
    const after = 1 - smooth(age / seams.cool);
    this.flat(this.seams, x, SEAMS, z, seams.size, this.colour.setHex(cool).lerp(this.hot, after * after), Math.min(1, after * 1.3));
    // A flash over it, and a ring of fire out over the ground.
    this.glow(x, firelight.height, z, flash.size, fire, flash.strength * kick(age, flash.seconds, 0.06));
    if (age < ring.seconds) this.flat(this.rings, x, RING, z, ring.from + (ring.to - ring.from) * easeOut(age / ring.seconds), this.colour.setHex(0xffa060), 0.9 * (1 - age / ring.seconds));
    if (!still) this.thrown(eruption, age);
  }

  /** What it throws out: embers rising and falling, dark rocks flung out, and smoke rising after. */
  private thrown(eruption: Eruption, age: number): void {
    const { embers, rocks, smoke } = ERUPTION_LOOKS;
    const { x, z, seed } = eruption;
    for (let i = 0; i < embers.count; i++) {
      const since = age - 0.2 * hash(seed, i);
      const life = 0.4 + (embers.seconds - 0.4) * hash(seed, i + 30);
      if (since < 0 || since >= life) continue;
      const a = hash(seed, i + 60) * Math.PI * 2;
      const out = (0.4 + 1.2 * hash(seed, i + 90)) * since;
      const y = 0.1 + (2.5 + 2.5 * hash(seed, i + 120)) * since - 1 * since * since;
      this.p.set(x + Math.cos(a) * out, y, z + Math.sin(a) * out);
      this.matrix.compose(this.p, this.q.identity(), this.s.setScalar((0.02 + 0.03 * hash(seed, i + 150)) * (1 - since / life)));
      this.shared.sparks.put(this.matrix, this.colour.setHex(0xffa040).multiplyScalar(1 - easeIn(since / life)));
    }
    for (let i = 0; i < rocks.count; i++) {
      const life = 0.4 + (rocks.seconds - 0.4) * hash(seed, i + 200);
      if (age >= life) continue;
      const a = hash(seed, i + 230) * Math.PI * 2;
      const speed = 2 + 1.5 * hash(seed, i + 260);
      const y = 0.1 + speed * 0.6 * age - 4.5 * age * age;
      if (y < 0.02) continue;
      this.q.setFromEuler(this.e.set(age * 11 + i, age * 7, age * 9));
      this.matrix.compose(this.p.set(x + Math.cos(a) * speed * 0.5 * age, y, z + Math.sin(a) * speed * 0.5 * age), this.q, this.s.setScalar(0.05 + 0.05 * hash(seed, i + 290)));
      this.rocks.put(this.matrix, this.colour.setHex(0x3a2a22));
    }
    for (let i = 0; i < smoke.count; i++) {
      const since = age - smoke.after - 0.5 * hash(seed, i + 320);
      const life = 0.9 + 0.4 * hash(seed, i + 350);
      if (since < 0 || since >= life) continue;
      const a = hash(seed, i + 380) * Math.PI * 2;
      const out = (0.4 + 0.5 * hash(seed, i + 410)) * since;
      this.p.set(x + Math.cos(a) * out, 0.3 + 0.9 * since + 0.4 * since * since, z + Math.sin(a) * out);
      this.matrix.compose(this.p, this.billboard, this.s.setScalar((0.24 + 0.2 * hash(seed, i + 440)) * (1 + since)));
      this.smoke.put(this.matrix, this.colour.setHex(smoke.colour), 0.3 * (1 - easeIn(since / life)) * smooth(since / 0.15));
    }
  }

  private flat(layer: Layer, x: number, y: number, z: number, size: number, colour: THREE.Color, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    layer.put(this.matrix, colour.multiplyScalar(strength));
  }

  private glow(x: number, y: number, z: number, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(this.p.set(x, y, z), this.billboard, this.s.setScalar(size));
    this.shared.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(Math.min(1.5, strength)));
  }
}
