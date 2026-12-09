// Summons: Gothmog's Unleash the Orcs calls two Orc grunts beside him, which go into the fight.
// Today they simply appear on the tick they come, with nothing to say where they came from.

import * as THREE from 'three';
import type { UnitId } from '@lotr-tactics/sim';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, smooth, NOISE_GLSL } from '../kit.js';
import { at, type Actor, type Ctx } from '../stage.js';
import { swing, todayRing, windUp } from './marks-parts.js';

type K = 'gothmog' | 'gruntL' | 'gruntR' | 'aragorn' | 'gimli';

interface Beats {
  /** When the grunts come: the cast's release, the tick their `summon` events are on. */
  readonly arrive: number;
  readonly grunts: readonly Actor[];
}

/** Gothmog's ability colour (unit-looks.ts). */
const EMBER = 0xe06a2a;
const DUST = 0x8a7660;

/** Back-out easing: past 1 and back, for a spring or a pop. */
function back(x: number, over = 1.7): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 + (over + 1) * (x - 1) ** 3 + over * (x - 1) ** 2;
}

/** Hides each grunt until `from`, then shows it at `alpha`, with its bar from the tick it comes. */
function reveal(grunt: Actor, b: Beats, alpha: (t: number) => number): void {
  grunt.alpha = (t) => (t < b.arrive ? 0 : alpha(t));
}

// ---------------------------------------------------------------------------------------------
// 1. Spring up

function springUp(ctx: Ctx, b: Beats): void {
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    g.grow = (t) => {
      const x = (t - b.arrive) / 0.4;
      return x < 0 ? 0 : 0.05 + 0.95 * back(x, 2.2);
    };
    reveal(g, b, () => 1);
    ctx.add(new Burst(ctx.root, { count: 10, at: at.clone().setY(0.08), start: b.arrive, colour: DUST, size: [0.08, 0.15], speed: [0.8, 1.8], life: [0.45, 0.75], up: 0.25, gravity: 1, shape: 'puff', opacity: 0.75, seed: 3 + i }));
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: b.arrive, seconds: 0.45, from: 0.3, to: 1, colour: 0xf0e0c0, opacity: 0.85, width: 0.1, sides: 6 }));
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: b.arrive + 0.12, seconds: 0.45, from: 0.3, to: 0.85, colour: 0xf0e0c0, opacity: 0.5, width: 0.08, sides: 6 }));
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Dropped in

function droppedIn(ctx: Ctx, b: Beats): void {
  const fall = 0.3;
  const height = 2.6;
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const lands = b.arrive + fall + i * 0.06;
    reveal(g, b, () => 1);
    g.barShown = (t) => t >= lands;
    g.hit(lands, at, 1.4);
    // Its shadow grows on the hex as it falls, so you see where it will land.
    const shadow = groundQuad(ctx.root, 1.3, new THREE.MeshBasicMaterial({ map: ringTexture(0.15, 0.55), color: 0x000000, transparent: true, depthWrite: false }), 0.05);
    ctx.each((t) => {
      const x = (t - b.arrive) / (lands - b.arrive);
      if (x >= 0 && x < 1) g.group.position.y += height * (1 - x * x);
      shadow.visible = x >= 0 && x < 1.6;
      if (!shadow.visible) return;
      shadow.position.set(at.x, 0.05, at.z);
      shadow.scale.setScalar(0.4 + 0.6 * Math.min(1, x));
      (shadow.material as THREE.MeshBasicMaterial).opacity = x < 1 ? 0.25 + 0.4 * x : 0.65 * (1 - (x - 1) / 0.6);
    });
    // The thud: dust out in a ring, grit, a crack in the ground and a shake.
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: lands, seconds: 0.5, from: 0.3, to: 1.3, colour: 0xd8c4a0, opacity: 0.9, width: 0.12 }));
    ctx.add(new Burst(ctx.root, { count: 14, at: at.clone().setY(0.06), start: lands, colour: DUST, size: [0.08, 0.16], speed: [1.5, 3], life: [0.4, 0.8], up: 0.15, gravity: 1, shape: 'puff', opacity: 0.8, seed: 10 + i }));
    ctx.add(new Burst(ctx.root, { count: 10, at: at.clone().setY(0.06), start: lands, colour: 0x4a3a2c, size: [0.03, 0.06], speed: [1.5, 3], life: [0.3, 0.5], up: 0.9, gravity: 9, shard: true, seed: 20 + i }));
    ctx.add(new CrackMark(ctx.root, at, lands));
    ctx.shake(lands, 0.05);
  });
}

/** Cracks in the ground where something landed, fading. */
class CrackMark {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor(
    parent: THREE.Object3D,
    at: THREE.Vector3,
    private readonly start: number,
  ) {
    const texture = canvasTexture(128, (g) => {
      g.translate(64, 64);
      g.strokeStyle = 'rgba(30,18,10,1)';
      g.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        let a = (i / 7) * Math.PI * 2 + hash(i, 1);
        let r = 8;
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        while (r < 56) {
          r += 9 + 6 * hash(i, r);
          a += (hash(r, i) - 0.5) * 0.6;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          g.lineWidth *= 0.8;
        }
        g.stroke();
      }
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(at.x, 0.048, at.z);
    this.mesh.renderOrder = 2;
    parent.add(this.mesh);
  }
  update(t: number): void {
    const x = (t - this.start) / 1.6;
    this.mesh.visible = x >= 0 && x < 1;
    this.mesh.material.opacity = 0.8 * (1 - easeIn(x));
  }
}

// ---------------------------------------------------------------------------------------------
// 3. Black smoke

function blackSmoke(ctx: Ctx, b: Beats): void {
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    // It steps out of the smoke as the smoke thins.
    reveal(g, b, (t) => smooth((t - b.arrive - 0.25) / 0.4));
    const puffs = Array.from({ length: 26 }, () => glowSprite(ctx.root, 0x15100e, { blending: THREE.NormalBlending, order: 7 }));
    ctx.each((t) => {
      puffs.forEach((s, k) => {
        const r = (n: number) => hash(i * 31 + k, n);
        const born = b.arrive + 0.25 * r(1);
        const life = 0.8 + 0.7 * r(2);
        const x = (t - born) / life;
        s.visible = x >= 0 && x < 1;
        if (!s.visible) return;
        // Boils up out of the hex in a column and spreads; drifts off.
        const a = r(3) * Math.PI * 2 + x * 1.5;
        const radius = 0.1 + 0.3 * r(4) + 0.35 * x;
        s.position.set(at.x + Math.cos(a) * radius, 0.15 + (0.3 + 1.3 * r(5)) * easeOut(x), at.z + Math.sin(a) * radius);
        s.scale.setScalar((0.6 + 0.5 * r(6)) * (0.6 + 0.8 * easeOut(x * 2)));
        s.material.opacity = (x < 0.08 ? x / 0.08 : 1 - smooth((x - 0.3) / 0.7));
      });
    });
    ctx.add(new Burst(ctx.root, { count: 16, at: at.clone().setY(0.2), start: b.arrive, colour: 0xff7a30, size: [0.02, 0.04], speed: [0.6, 1.6], life: [0.5, 0.9], up: 2.5, gravity: -0.5, glow: true, stagger: 0.3, seed: 30 + i }));
    ctx.add(new Glow(ctx.root, () => at.clone().setY(0.3), (t) => 0.7 * kick(t - b.arrive, 0.5, 0.2), 1.6, EMBER));
  });
}

// ---------------------------------------------------------------------------------------------
// 4. The Eye's sigil: drawn on the hex, a column of red light, and the grunt lit red as it comes

function sigilTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineJoin = 'round';
    const hex = (r: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = -Math.PI / 2 + (k / 6) * Math.PI * 2;
        if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.stroke();
    };
    hex(112, 6);
    hex(96, 3);
    // Spikes in from each corner, and the slit eye in the middle.
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
      g.lineTo(Math.cos(a + 0.09) * 66, Math.sin(a + 0.09) * 66);
      g.lineTo(Math.cos(a - 0.09) * 66, Math.sin(a - 0.09) * 66);
      g.closePath();
      g.fill();
    }
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-58, 0);
    g.quadraticCurveTo(0, -46, 58, 0);
    g.quadraticCurveTo(0, 46, -58, 0);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 0, 7, 30, 0, 0, Math.PI * 2);
    g.fill();
  });
}

function sigil(ctx: Ctx, b: Beats): void {
  const texture = sigilTexture();
  const beamTexture = canvasTexture(64, (g) => {
    const h = g.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,1)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h;
    g.fillRect(0, 0, 64, 64);
  });
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const mark = groundQuad(ctx.root, 1.7, additive(0xff3a1a, texture), 0.05);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true), additive(0xff5a2a, beamTexture));
    beam.renderOrder = 8;
    ctx.root.add(beam);
    // Lit red from within as it comes, cooling to itself.
    g.tint = (t) => {
      const k = t < b.arrive ? 0 : 1.1 * (1 - smooth((t - b.arrive - 0.15) / 0.7));
      return k > 0.001 ? { colour: 0xff3a1a, k } : null;
    };
    reveal(g, b, (t) => smooth((t - b.arrive - 0.05) / 0.2));
    ctx.each((t) => {
      const age = t - b.arrive - i * 0.05;
      mark.visible = age >= 0 && age < 1.2;
      if (mark.visible) {
        // Drawn in, turning, then fading.
        mark.position.set(at.x, 0.05, at.z);
        mark.rotation.z = 1.2 * (1 - easeOut(age / 0.3));
        mark.scale.setScalar(0.6 + 0.4 * easeOut(age / 0.2));
        (mark.material as THREE.MeshBasicMaterial).opacity = Math.min(1, age / 0.08) * (1 - smooth((age - 0.5) / 0.7));
      }
      const x = age / 0.5;
      beam.visible = x >= 0 && x < 1;
      if (beam.visible) {
        // A ring of light rising up the grunt, from the ground to over its head.
        const h = 0.5 + 1.4 * easeOut(x);
        beam.position.set(at.x, h / 2, at.z);
        beam.scale.set(1 - 0.3 * x, h, 1 - 0.3 * x);
        beam.material.opacity = 0.55 * (1 - easeIn(x)) * Math.min(1, x * 6);
      }
    });
    ctx.add(new Burst(ctx.root, { count: 12, at: at.clone().setY(0.1), start: b.arrive, colour: 0xff6a3a, size: [0.02, 0.04], speed: [1, 2.2], life: [0.3, 0.6], up: 2, gravity: 0, glow: true, seed: 40 + i }));
  });
  // From Gothmog: a red ring out across the ground as he calls them.
  ctx.add(new Ring(ctx.root, { at: b.grunts[0]!.position(b.arrive).lerp(b.grunts[1]!.position(b.arrive), 0.5).setY(0.05), start: b.arrive, seconds: 0.45, from: 0.4, to: 2.2, colour: 0xff3a1a, opacity: 0.8, width: 0.04, blending: THREE.AdditiveBlending, sides: 6 }));
}

// ---------------------------------------------------------------------------------------------
// 5. AAA: up out of a molten pit

function pitMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, open: { value: 0 }, heat: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float open; uniform float heat;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p);
        float wobble = (noise3(vec3(p * 6.0, 2.0)) - 0.5) * 0.12;
        // The pit: molten at its heart, dark round it; cracks running out from it.
        float pit = smoothstep(0.3 * open + 0.02, 0.3 * open - 0.03, r + wobble);
        float lava = fbm3(vec3(p * 9.0, time * 0.8));
        float c = abs(noise3(vec3(p * 7.0, 5.0)) - 0.5);
        float crack = smoothstep(0.05, 0.0, c) * smoothstep(0.5 * min(1.0, open * 1.4), 0.1, r);
        vec3 hot = mix(vec3(1.0, 0.35, 0.06), vec3(1.0, 0.85, 0.4), smoothstep(0.5, 0.8, lava));
        vec3 col = mix(vec3(0.05, 0.015, 0.01), hot * (1.2 + lava), pit * (0.35 + 0.65 * smoothstep(0.35, 0.7, lava)));
        col = mix(col, hot * 1.4, crack * (1.0 - pit));
        float a = max(pit, crack * 0.9) * heat + smoothstep(0.48, 0.3, r) * 0.35 * heat * open;
        gl_FragColor = vec4(col, a);
      }`,
  });
}

function fromThePits(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const depth = 1.0;
  const rise = 0.45;
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const start = b.arrive + 0.12 + i * 0.08;
    const up = start + rise;
    const material = pitMaterial();
    const pit = groundQuad(ctx.root, 1.9, material, 0.05);
    // An opaque mouth to the pit, which hides the part of it still under the ground.
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), new THREE.MeshBasicMaterial({ color: 0x120604 }));
    mouth.rotation.x = -Math.PI / 2;
    mouth.position.set(at.x, 0.03, at.z);
    ctx.root.add(mouth);
    reveal(g, b, (t) => (t < start ? 0 : smooth((t - start) / 0.15)));
    g.barShown = (t) => t >= up - 0.1;
    // Glowing from the fire it came out of, cooling over a second.
    g.tint = (t) => {
      const k = t < start ? 0 : 1.3 * (1 - smooth((t - up) / 1.1));
      return k > 0.001 ? { colour: 0xff5a1a, k } : null;
    };
    const light = ctx.light(i as 0 | 1);
    ctx.each((t) => {
      const x = (t - start) / rise;
      if (x >= 0 && x < 1) g.group.position.y -= depth * (1 - back(x, 1.2));
      const open = t < b.arrive ? 0 : easeOut((t - b.arrive) / 0.14) * (1 - smooth((t - up - 0.25) / 0.5));
      const heat = t < b.arrive ? 0 : 1 - smooth((t - up - 0.2) / 1.4);
      pit.visible = heat > 0.001;
      pit.position.set(at.x, 0.05, at.z);
      material.uniforms.time!.value = t;
      material.uniforms.open!.value = open;
      material.uniforms.heat!.value = heat;
      mouth.visible = t >= b.arrive && t < up + 0.05;
      mouth.scale.setScalar(Math.max(0.01, open));
      // Firelight from the pit on the grunt and the ground round it.
      const k = heat * 2.2 * (0.85 + 0.15 * Math.sin(t * 23 + i)) + 5 * kick(t - b.arrive, 0.35, 0.1);
      if (k > 0.01) {
        light.position.set(at.x, 0.5, at.z);
        light.color.setHex(0xff6a2a);
        light.intensity = Math.max(light.intensity, k);
      }
    });
    // The ground bursting: rock thrown up, fire, smoke, embers.
    ctx.add(new Burst(ctx.root, { count: 16, at: at.clone().setY(0.1), start: b.arrive, colour: 0x3a2a22, size: [0.05, 0.11], speed: [2, 4], life: [0.4, 0.7], up: 1.2, gravity: 9, shard: true, seed: 50 + i }));
    ctx.add(new Burst(ctx.root, { count: 22, at: at.clone().setY(0.15), start: b.arrive, colour: 0xffa040, size: [0.02, 0.05], speed: [1.5, 3.5], life: [0.4, 0.9], up: 2.4, gravity: 1, glow: true, stagger: 0.4, seed: 60 + i }));
    ctx.add(new Burst(ctx.root, { count: 10, at: at.clone().setY(0.25), start: start + 0.1, colour: 0x2a2220, size: [0.12, 0.2], speed: [0.3, 0.8], life: [0.8, 1.2], up: 2, gravity: -0.8, shape: 'puff', opacity: 0.7, stagger: 0.3, seed: 70 + i }));
    ctx.add(new Glow(ctx.root, () => at.clone().setY(0.35), (t) => 1.2 * kick(t - b.arrive, 0.45, 0.12), 2.2, 0xff7a30));
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: up, seconds: 0.4, from: 0.4, to: 1.3, colour: 0xffa060, opacity: 0.9, width: 0.07, blending: THREE.AdditiveBlending, sides: 6 }));
  });
  // Gothmog's call: the ground shakes, a hit-stop as they break out, a flash of fire.
  ctx.shake(b.arrive, 0.08);
  ctx.stop(b.arrive + 0.02, 0.06);
  ctx.screen(b.arrive, '#ff8a40', 0.14, 0.3);
  ctx.add(new Ring(ctx.root, { at: c.gothmog.position(b.arrive).setY(0.05), start: b.arrive, seconds: 0.5, from: 0.4, to: 2.4, colour: EMBER, opacity: 0.9, width: 0.05, blending: THREE.AdditiveBlending, sides: 6 }));
}

// ---------------------------------------------------------------------------------------------

export default decision<Beats, K>({
  id: 'summon',
  title: 'Summons',
  today: 'The grunts are simply there on the tick they come, with their health bars, and nothing says where they came from. Easy to miss in a busy fight, and it looks like a pop-in.',
  scene: "Gothmog's Unleash the Orcs calls two Orc grunts beside him and raises his side's Attack Damage. The grunts arrive, step up and go for Gimli and Aragorn while Gothmog follows them in.",
  units: {
    gothmog: { unit: 'gothmog', team: 'B', col: 3, row: 5 },
    gruntL: { unit: 'orc-grunt' as UnitId, team: 'B', col: 2, row: 5 },
    gruntR: { unit: 'orc-grunt' as UnitId, team: 'B', col: 4, row: 5 },
    gimli: { unit: 'gimli', team: 'A', col: 2, row: 3 },
    aragorn: { unit: 'aragorn', team: 'A', col: 3, row: 3 },
  },
  duration: 4.8,

  base(ctx, c) {
    const arrive = windUp(ctx, c.gothmog, 0.3, 0.4, EMBER);
    const grunts = [c.gruntL, c.gruntR];
    const b: Beats = { arrive, grunts };
    for (const g of grunts) {
      g.alpha = (t) => (t < arrive ? 0 : 1);
      g.barShown = (t) => t >= arrive;
    }
    // The Attack Damage buff on Gothmog and the grunts, as the game draws it today.
    for (const a of [c.gothmog, ...grunts]) todayRing(ctx, a, arrive, arrive + 5, 0xff8a4a, 0.86);
    c.gruntL.face = c.gimli;
    c.gruntR.face = c.aragorn;
    c.gothmog.face = c.aragorn;
    c.gimli.face = c.gruntL;
    c.aragorn.face = c.gothmog;
    // They step up into the fight, Gothmog behind them.
    c.gruntL.move(1.45, 1.95, at(2, 4));
    c.gruntR.move(1.5, 2.0, at(4, 4));
    c.gothmog.move(1.65, 2.15, at(3, 4));
    swing(ctx, c.gruntL, c.gimli, 2.1, 0.05);
    swing(ctx, c.gruntR, c.aragorn, 2.25, 0.05);
    swing(ctx, c.gothmog, c.aragorn, 2.4, 0.07);
    swing(ctx, c.gimli, c.gruntL, 2.6, 0.18);
    swing(ctx, c.aragorn, c.gothmog, 2.8, 0.06);
    swing(ctx, c.gruntL, c.gimli, 3.0, 0.05);
    swing(ctx, c.gruntR, c.aragorn, 3.2, 0.05);
    swing(ctx, c.gothmog, c.aragorn, 3.45, 0.07);
    swing(ctx, c.gimli, c.gruntL, 3.6, 0.18);
    swing(ctx, c.aragorn, c.gothmog, 3.85, 0.06);
    swing(ctx, c.gruntL, c.gimli, 3.95, 0.05);
    swing(ctx, c.gruntR, c.aragorn, 4.15, 0.05);
    return b;
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build() {},
  },

  options: [
    {
      id: 'spring',
      name: 'Spring up',
      blurb: 'Each grunt springs up out of a squash with a puff of dust and two hex rings on its tile, as a unit that stars up does. Cheap and in keeping with the game; says "new unit here" and no more.',
      build(ctx, _c, b) {
        springUp(ctx, b);
      },
    },
    {
      id: 'dropped',
      name: 'Dropped in',
      blurb: 'Each grunt drops onto its hex from above, its shadow growing under it first, and lands with a thud: dust out in a ring, grit, cracks in the ground and a small shake. Heavy and physical, and the shadow shows where it lands.',
      build(ctx, _c, b) {
        droppedIn(ctx, b);
      },
    },
    {
      id: 'smoke',
      name: 'Black smoke',
      blurb: 'A column of black smoke boils up on each hex with embers in it, and the grunt steps out of it as it thins. Mordor\'s look, and the dark smoke stands out on the pale stone.',
      build(ctx, _c, b) {
        blackSmoke(ctx, b);
      },
    },
    {
      id: 'sigil',
      name: 'Red sigil',
      blurb: "A red sigil with the Eye's slit is drawn on each hex, a ring of red light rises up it, and the grunt comes lit red from within, cooling to its own colours. Clearly magic, and clearly Gothmog's doing.",
      build(ctx, _c, b) {
        sigil(ctx, b);
      },
    },
    {
      id: 'pits',
      name: 'From the pits',
      aaa: true,
      blurb: 'AAA: the ground splits into a molten pit with cracks running out, rock and fire burst up, and the grunt climbs out of it glowing and cooling, lit by the fire below. A shake, a hit-stop and a flash of fire as the ground breaks.',
      build(ctx, c, b) {
        fromThePits(ctx, c, b);
      },
    },
  ],
});
