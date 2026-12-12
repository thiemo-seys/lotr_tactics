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

const CAPACITY = 8;

const SEAMS = 0.03;
const RING = 0.05;

function flameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float flame;
      varying vec2 vUv;
      varying float vFlame;
      void main() {
        vUv = uv;
        vFlame = flame;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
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

function corners(r: number): [number, number][] {
  return [0, 1, 2, 3, 4, 5].map((k) => [r * Math.sin((k * Math.PI) / 3), r * Math.cos((k * Math.PI) / 3)]);
}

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
  readonly layers: readonly Layer[];

  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly hot = new THREE.Color(ERUPTION_LOOKS.hot);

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
    const flicker = still ? 1 : 0.88 + 0.12 * Math.sin(age * 23 + seed);
    const k = (firelight.flare * kick(age, firelight.seconds, 0.05) + firelight.ember * (1 - smooth(age / firelight.fade))) * flicker;
    if (k > 0.01) this.lamp((eruption.unit % 2) as 0 | 1, this.p.set(x, firelight.height, z), glow, k);
    const grow = easeOut(age / column.grow);
    const fall = smooth((age - column.falls) / column.fall);
    const strength = grow * (1 - fall);
    if (strength > 0.01) {
      this.strength.setX(this.columns.next, column.strength * strength);
      this.matrix.compose(this.p.set(x, 0, z), this.q.identity(), this.s.set(1 + 0.15 * fall, Math.max(0.05, grow * (1 - 0.85 * fall)), 1 + 0.15 * fall));
      this.columns.put(this.matrix, this.colour.setHex(fire));
    }
    const after = 1 - smooth(age / seams.cool);
    this.flat(this.seams, x, SEAMS, z, seams.size, this.colour.setHex(cool).lerp(this.hot, after * after), Math.min(1, after * 1.3));
    this.glow(x, firelight.height, z, flash.size, fire, flash.strength * kick(age, flash.seconds, 0.06));
    if (age < ring.seconds) this.flat(this.rings, x, RING, z, ring.from + (ring.to - ring.from) * easeOut(age / ring.seconds), this.colour.setHex(0xffa060), 0.9 * (1 - age / ring.seconds));
    if (!still) this.thrown(eruption, age);
  }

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
