// Draws the signature strikes that strikes.ts says are live (docs/viewer-spec.md section 5, Signature
// strikes): each hex heating under its telegraph through the wind-up, flashing white-hot as it lands
// and cooling to glowing cracks; grit lifting round the caster over a dark patch; the swing's trail of
// fire round the caster; a burning shockwave across the ground, dust and flung rock; the cracks the
// blow leaves, embers rising off them; and the light gathering and flaring. Part of FxView (fx.ts):
// its sparks are FxView's own layer, its lights FxView's two, and its hexes, dark patches, trails,
// shockwaves, cracks, rocks and dust layers FxView begins, ends, compiles and disposes with the rest,
// so a frame allocates nothing.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { easeIn, easeOut, hash, kick } from './easing.js';
import type { Effects } from './effects.js';
import type { SharedLayers } from './fx-tethers.js';
import type { FxUnits, Lamp } from './fx-types.js';
import { Layer, NOISE_GLSL, faceted, flatOn, glowTexture, light, paint } from './fx-parts.js';
import type { Playback } from './playback.js';
import { STRIKE_LOOKS } from './strike-looks.js';
import { swingAt, type BlowState, type HeatState, type StrikeBlow, type Strikes } from './strikes.js';

const T = TICKS_PER_SECOND;

/** How many blows can land at once, and how many hexes burn at once; more are left out. */
const CAPACITY = 6;
const HEXES = 64;

/** Just above the telegraph's fill and under its edge (fx.ts, GROUND.mark), then the shockwave and cracks over it. */
const MOLTEN = 0.031;
const DARK = 0.026;
const WAVE = 0.046;
const CRACKS = 0.04;

/** A hex's heat, in the instance's colour, from its `heat` attribute: heat, flash, cool and seed. */
function moltenMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 heat;
      varying vec2 vLocal;
      varying vec3 vColour;
      varying vec4 vHeat;
      void main() {
        vLocal = position.xz;
        vColour = instanceColor;
        vHeat = heat;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vLocal;
      varying vec3 vColour;
      varying vec4 vHeat;
      ${NOISE_GLSL}
      void main() {
        float heat = vHeat.x; float flash = vHeat.y; float cool = vHeat.z; float seed = vHeat.w;
        // How far out towards the hex's edge, 0 at its middle and 1 at its sides; its corners are along z.
        vec2 a = abs(vLocal);
        float hexR = max(a.x, a.x * 0.5 + a.y * 0.866) / (0.84 * 0.866);
        vec3 q = vec3(vLocal * 2.2, seed * 7.0);
        float n = fxFbm(q + vec3(0.0, 0.0, time * 0.8));
        // Cracks: thin bands where the noise crosses its middle.
        float crack = smoothstep(0.06, 0.0, abs(fxFbm(q * 1.7 + 3.1) - 0.5));
        // Wind-up: heat creeping in from the rim, embers stirring, a pulse quickening.
        float pulse = 0.5 + 0.5 * sin(heat * heat * 26.0);
        float creep = smoothstep(1.05 - heat, 1.25 - heat, hexR);
        float wind = heat * (0.12 + 0.3 * heat + 0.08 * pulse) * (0.45 + 0.9 * n) * (0.35 + 0.65 * creep) + crack * heat * 0.35;
        // The blow: white-hot, then cooling to embers in the cracks.
        float hot = flash * (0.9 + 0.4 * n);
        float ember = cool * (crack * 1.4 + 0.12 * n);
        vec3 c = vColour * wind * 1.2 + vec3(1.0, 0.92, 0.75) * hot + mix(vColour, vec3(1.0, 0.85, 0.6), 0.35 * cool) * ember;
        gl_FragColor = vec4(c * smoothstep(1.0, 0.92, hexR), 1.0);
      }`,
  });
}

/** The swing's trail of fire, a piece of it an instance, from its `fire` attribute: strength, how far back along the trail, and seed. */
function fireMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 fire;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vFire;
      void main() {
        vUv = uv;
        vColour = instanceColor;
        vFire = fire;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vFire;
      ${NOISE_GLSL}
      void main() {
        float strength = vFire.x; float along = vFire.y + vUv.x * 0.04;
        // From the caster outwards, 0 at its inner edge and 1 at the blade's.
        float outward = 1.0 - vUv.y;
        float n = fxFbm(vec3(along * 9.0 - time * 9.0, outward * 3.0, time * 2.0 + vFire.z));
        float edge = smoothstep(0.45, 1.0, outward);
        float body = smoothstep(0.15, 0.9, n + outward * 0.45 - along * 0.6) * smoothstep(0.0, 0.15, outward) * smoothstep(1.0, 0.94, outward);
        vec3 hot = mix(vColour, vec3(1.0, 0.85, 0.55), edge * 0.6);
        vec3 c = mix(hot, vec3(1.0, 0.98, 0.9), smoothstep(0.82, 1.0, outward) * (1.0 - along));
        gl_FragColor = vec4(c * body * (0.8 + edge) * strength, 1.0);
      }`,
  });
}

/** The burning shockwave on the ground, in the instance's colour, from its `wave` attribute: how far out, how strong, and seed. */
function waveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 wave;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vWave;
      void main() {
        vUv = uv;
        vColour = instanceColor;
        vWave = wave;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying vec3 vColour;
      varying vec3 vWave;
      ${NOISE_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float radius = vWave.x;
        // Its band wavers with noise round it, read on a circle so it has no seam.
        vec2 dir = r > 0.0001 ? p / r : vec2(1.0, 0.0);
        float n = fxFbm(vec3(dir * 3.0, time * 4.0 - r * 6.0 + vWave.z));
        float band = smoothstep(0.16, 0.0, abs(r - radius + (n - 0.5) * 0.12)) * smoothstep(1.0, 0.85, r);
        float inner = smoothstep(radius, 0.0, r) * 0.25 * n;
        vec3 c = mix(vColour, vec3(1.0, 0.9, 0.6), band * 0.7);
        gl_FragColor = vec4(c * (band * (0.6 + n) + inner) * vWave.y, 1.0);
      }`,
  });
}

/** Cracks running out from the middle, white, for the instance's colour to tint. */
function cracksTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  if (g !== null) {
    g.lineCap = 'round';
    g.strokeStyle = '#fff';
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + hash(k, 1) * 0.5;
      let x = 128;
      let y = 128;
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += Math.cos(a + (hash(k, s) - 0.5) * 1.2) * (12 + 8 * hash(s, k));
        y += Math.sin(a + (hash(k, s) - 0.5) * 1.2) * (12 + 8 * hash(s, k));
        g.lineWidth = 6 - s;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  return new THREE.CanvasTexture(canvas);
}

export class StrikeView {
  /** The molten hexes, and their `heat` attribute. */
  private readonly molten: Layer;
  private readonly heat: THREE.InstancedBufferAttribute;
  private readonly moltenMaterial: THREE.ShaderMaterial;
  /** The dark patch under a caster through its wind-up, and the scorch its blow leaves. */
  private readonly dark: Layer;
  /** The swing's trail, a piece an instance, and its `fire` attribute. */
  private readonly trail: Layer;
  private readonly fire: THREE.InstancedBufferAttribute;
  private readonly fireMaterial: THREE.ShaderMaterial;
  /** The burning shockwaves, and their `wave` attribute. */
  private readonly waves: Layer;
  private readonly wave: THREE.InstancedBufferAttribute;
  private readonly waveMaterial: THREE.ShaderMaterial;
  private readonly cracks: Layer;
  /** The grit lifting through the wind-up and flung by the blow, lit like the models. */
  private readonly rocks: Layer;
  private readonly dust: Layer;
  /** Its own layers, for FxView to begin, end, compile and dispose with its others. */
  readonly layers: readonly Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly other = new THREE.Color();
  private readonly hexState: HeatState = { heat: 0, flash: 0, cool: 0 };
  private readonly blowState: BlowState = { gather: 0, trail: 0, age: 0, wave: 0, cracks: 0 };

  /** `billboard` turns dust to face the camera, as FxView keeps it each frame; `lamp` lights the blow. */
  constructor(
    private readonly shared: SharedLayers,
    private readonly billboard: THREE.Quaternion,
    private readonly lamp: Lamp,
  ) {
    const { windup, swing, dust } = STRIKE_LOOKS;
    this.moltenMaterial = moltenMaterial();
    this.molten = new Layer(flatOn(new THREE.CircleGeometry(0.84, 6, Math.PI / 2)), this.moltenMaterial, HEXES, 1);
    this.heat = this.molten.extra('heat', 4);
    this.dark = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), paint({ map: glowTexture() }), CAPACITY * 2, 0, true);
    this.fireMaterial = fireMaterial();
    this.trail = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), this.fireMaterial, CAPACITY * swing.slices, 7);
    this.fire = this.trail.extra('fire', 3);
    this.waveMaterial = waveMaterial();
    this.waves = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), this.waveMaterial, CAPACITY, 2);
    this.wave = this.waves.extra('wave', 3);
    this.cracks = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ map: cracksTexture() }), CAPACITY, 2);
    this.rocks = new Layer(new THREE.IcosahedronGeometry(1, 0), faceted(), CAPACITY * windup.grit, 3);
    this.dust = new Layer(new THREE.PlaneGeometry(1, 1), paint({ map: glowTexture() }), CAPACITY * dust.puffs * 3, 3, true);
    this.layers = [this.molten, this.dark, this.trail, this.waves, this.cracks, this.rocks, this.dust];
  }

  /** Fills the layers from the strikes live at `time`. */
  draw(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const strikes = fx.strikes;
    const clock = strikes.still ? 0 : time / T;
    this.moltenMaterial.uniforms.time!.value = clock;
    this.fireMaterial.uniforms.time!.value = clock;
    this.waveMaterial.uniforms.time!.value = clock;
    for (let n = 0; n < strikes.hexes.length; n++) {
      const hex = strikes.hexes[n]!;
      if (time < hex.start || time >= hex.end) continue;
      const { heat, flash, cool } = strikes.heatInto(this.hexState, hex, time);
      if (heat + flash + cool <= 0.001) continue;
      this.heat.setXYZW(this.molten.next, heat, flash, cool, hash(hex.seed, 1));
      this.matrix.compose(this.p.set(hex.x, MOLTEN, hex.z), this.q.identity(), this.s.setScalar(1));
      this.molten.put(this.matrix, this.colour.setHex(hex.colour));
    }
    for (let n = 0; n < strikes.blows.length; n++) {
      const blow = strikes.blows[n]!;
      if (time >= blow.start && time < blow.end) this.drawBlow(strikes, blow, units, time);
    }
  }

  /** A blow: the dark patch and grit through its wind-up, then its swing, shockwave, rock, dust, cracks, embers and light. */
  private drawBlow(strikes: Strikes, blow: StrikeBlow, units: FxUnits, time: number): void {
    const { gather, trail, age, wave, cracks } = strikes.blowInto(this.blowState, blow, time);
    const { windup, light: glow } = STRIKE_LOOKS;
    if (gather > 0) {
      this.flat(this.dark, blow.x, DARK, blow.z, windup.dark, 0x000000, windup.darkness * gather);
      this.lamp(0, this.p.set(blow.x, units.chest(blow.unit) + 0.4, blow.z), glow.colour, glow.gather * gather);
    }
    if (!strikes.still) this.drawGrit(blow, gather, age, time);
    if (age < 0) return;
    this.lamp(1, this.p.set(blow.cx, 0.8, blow.cz), glow.colour, glow.flare * kick(age, glow.flareSeconds, 0.06));
    // The scorch the blow leaves, under its cracks.
    const { cracks: look } = STRIKE_LOOKS;
    if (cracks < 1) {
      const size = Math.min(look.size, 2 * blow.reach);
      this.flat(this.dark, blow.cx, DARK, blow.cz, size * 0.7, 0x140a04, 0.5 * (1 - easeIn(cracks)));
      const spread = strikes.still ? 1 : 0.6 + 0.4 * easeOut(cracks * 8);
      // White-hot, cooling to the ability's colour.
      this.colour.setHex(STRIKE_LOOKS.white).lerp(this.other.setHex(blow.colour), Math.min(1, cracks * 2.5));
      this.matrix.compose(this.p.set(blow.cx, CRACKS, blow.cz), this.q.identity(), this.s.setScalar(size * spread));
      this.cracks.put(this.matrix, this.colour.multiplyScalar(1 - easeIn(cracks)));
    }
    if (!blow.cone && wave >= 0 && wave < 1) {
      const size = 2 * (blow.reach + 0.4);
      this.wave.setXYZ(this.waves.next, 0.15 + 0.8 * (strikes.still ? 1 : easeOut(wave)), STRIKE_LOOKS.wave.strength * (1 - easeIn(wave)), hash(blow.seed, 3) * 10);
      this.matrix.compose(this.p.set(blow.cx, WAVE, blow.cz), this.q.identity(), this.s.setScalar(size));
      this.waves.put(this.matrix, this.colour.setHex(blow.colour));
    }
    if (strikes.still) return;
    if (trail > 0.001) this.drawTrail(blow, trail, units, time);
    this.drawDust(blow, age);
    // Embers rising off the cracks.
    for (let i = 0; i < look.embers; i++) {
      const since = age - 0.15 - 0.6 * hash(blow.seed, i);
      const life = 0.8 + 0.6 * hash(blow.seed, i + 10);
      const s = since / life;
      if (s < 0 || s >= 1) continue;
      const a = hash(blow.seed, i + 20) * Math.PI * 2;
      const r = blow.reach * 0.7 * hash(blow.seed, i + 30);
      this.p.set(blow.cx + Math.cos(a) * r, 0.1 + 1.4 * since, blow.cz + Math.sin(a) * r);
      this.spark(this.p, 0.03 * (1 - s), i % 3 === 0 ? STRIKE_LOOKS.hot : blow.colour, 1 - s);
    }
  }

  /** The grit: lifting round the caster through the wind-up, bobbing, then flung out by the blow and falling. */
  private drawGrit(blow: StrikeBlow, gather: number, age: number, time: number): void {
    const { windup } = STRIKE_LOOKS;
    if (gather <= 0 && age < 0) return;
    for (let i = 0; i < windup.grit; i++) {
      const a = hash(blow.seed, i) * Math.PI * 2;
      const r = 0.5 + 0.6 * hash(blow.seed, i + 40);
      const size = windup.size * (0.6 + 0.8 * hash(blow.seed, i + 50));
      const x = blow.x + Math.cos(a) * r;
      const z = blow.z + Math.sin(a) * r;
      if (age < 0) {
        const lift = Math.max(0, gather - 0.15 * hash(blow.seed, i + 60));
        if (lift <= 0) continue;
        this.p.set(x, 0.05 + windup.rise * easeOut(lift) + 0.03 * Math.sin(time * 0.66 + i), z);
      } else {
        const y = windup.rise + age * 3 - 9 * age * age;
        if (y < 0) continue;
        this.p.set(x + Math.cos(a) * age * windup.fling, y, z + Math.sin(a) * age * windup.fling);
      }
      this.q.setFromEuler(this.euler.set(time * 0.17 + i, time * 0.1, 0));
      this.matrix.compose(this.p, this.q, this.s.setScalar(size));
      this.rocks.put(this.matrix, this.colour.setHex(windup.colour));
    }
  }

  /** The swing's trail of fire round the caster, from its head back along where it has swept, a piece at a time. */
  private drawTrail(blow: StrikeBlow, strength: number, units: FxUnits, time: number): void {
    const { swing } = STRIKE_LOOKS;
    const back = (swing.trail * T) / swing.slices;
    const mid = (swing.inner + swing.outer) / 2;
    const height = Math.max(swing.height, units.chest(blow.unit) * 0.9);
    let ahead = swingAt(blow, time);
    for (let i = 0; i < swing.slices; i++) {
      const behind = swingAt(blow, time - (i + 1) * back);
      if (ahead - behind > 1e-4) {
        const angle = blow.from + blow.span * (ahead + behind) * 0.5;
        const length = blow.span * (ahead - behind) * mid * 1.15;
        this.p.set(blow.x + Math.cos(angle) * mid, height, blow.z + Math.sin(angle) * mid);
        // Its local z out from the caster, its x along the swing.
        this.q.setFromEuler(this.euler.set(0, Math.PI / 2 - angle, 0));
        this.matrix.compose(this.p, this.q, this.s.set(length, 1, swing.outer - swing.inner));
        this.fire.setXYZ(this.trail.next, strength, i / swing.slices, hash(blow.seed, 5));
        this.trail.put(this.matrix, this.tint(blow.colour));
      }
      ahead = behind;
    }
  }

  /** Dust thrown up round the blow, out from its heart. */
  private drawDust(blow: StrikeBlow, age: number): void {
    const { dust } = STRIKE_LOOKS;
    const ring = Math.max(0.8, blow.reach * 0.75);
    for (let i = 0; i < dust.puffs; i++) {
      const a = (i / dust.puffs) * Math.PI * 2 + hash(blow.seed, i + 70) * 0.3;
      for (let k = 0; k < 3; k++) {
        const since = age - 0.05;
        const life = dust.seconds * (0.7 + 0.3 * hash(i, k + 10));
        const s = since / life;
        if (s < 0 || s >= 1) continue;
        const go = (0.8 + hash(i, k + 20)) * since * (1 - 0.3 * s);
        const spread = (hash(i, k + 30) - 0.5) * 0.8;
        this.p.set(blow.cx + Math.cos(a + spread) * (ring + go), 0.1 + 0.35 * since, blow.cz + Math.sin(a + spread) * (ring + go));
        this.matrix.compose(this.p, this.billboard, this.s.setScalar(dust.size * (0.6 + 0.8 * s)));
        this.dust.put(this.matrix, this.colour.setHex(dust.colour), dust.strength * (1 - s));
      }
    }
  }

  /** The ability's colour, for a strike to burn in. */
  private tint(colour: number): THREE.Color {
    return this.colour.setHex(colour);
  }

  private flat(layer: Layer, x: number, y: number, z: number, size: number, colour: number, opacity: number): void {
    if (opacity <= 0.001) return;
    this.matrix.compose(this.p.set(x, y, z), this.q.identity(), this.s.setScalar(size));
    layer.put(this.matrix, this.colour.setHex(colour), opacity);
  }

  private spark(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001 || size <= 0.001) return;
    this.matrix.compose(at, this.q.identity(), this.s.setScalar(size));
    this.shared.sparks.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }
}
