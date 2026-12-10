// Summons: Gothmog's Unleash the Orcs calls two Orc grunts beside him, which go into the fight.
// Today they simply appear on the tick they come, with nothing to say where they came from.

import * as THREE from 'three';
import { decision, type Decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, smooth, NOISE_GLSL } from '../kit.js';
import { stoneTiles } from '../../../src/tiles.js';
import { at, type Actor, type Ctx } from '../stage.js';
import { swing, todayRing, windUp } from './marks-parts.js';

export type K = 'gothmog' | 'gruntL' | 'gruntR' | 'aragorn' | 'gimli';

export interface Beats {
  /** When the grunts come: the cast's release, the tick their `summon` events are on. */
  readonly arrive: number;
  readonly grunts: readonly Actor[];
}

/** Gothmog's ability colour (unit-looks.ts). */
export const EMBER = 0xe06a2a;
export const DUST = 0x8a7660;

/** Back-out easing: past 1 and back, for a spring or a pop. */
export function back(x: number, over = 1.7): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 + (over + 1) * (x - 1) ** 3 + over * (x - 1) ** 2;
}

/** Hides each grunt until `from`, then shows it at `alpha`, with its bar from the tick it comes. */
export function reveal(grunt: Actor, b: Beats, alpha: (t: number) => number): void {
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
// 5. AAA: up out of a pit of fire, on the molten rock that wells up it

/** How far down the shaft goes, and the hex's corner radius (src/layout.ts). */
export const SHAFT = 1.2;
export const R = 0.94;

/** The six corners of a hex, round from the one on +z, as the board's tiles have them. */
export function corners(r: number): THREE.Vector2[] {
  return Array.from({ length: 6 }, (_, k) => new THREE.Vector2(r * Math.sin((k * Math.PI) / 3), r * Math.cos((k * Math.PI) / 3)));
}

/** The board's tiles and the index of the one at a point, to take its colour from. */
export function tileAt(ctx: Ctx, p: THREE.Vector3): { colour: THREE.Color } {
  const colour = new THREE.Color(0xc08a5a);
  const board = ctx.root.parent?.children.find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  if (board === undefined) return { colour };
  const m = new THREE.Matrix4();
  const q = new THREE.Vector3();
  for (let i = 0; i < board.count; i++) {
    board.getMatrixAt(i, m);
    q.setFromMatrixPosition(m);
    if (Math.abs(q.x - p.x) < 0.05 && Math.abs(q.z - p.z) < 0.05) {
      board.getColorAt(i, colour);
      break;
    }
  }
  return { colour };
}

/**
 * Paints the far depth over the hex, after the board and the ground under it are drawn and before
 * the shaft and the units are, so the shaft and the grunt in it show through the hole and nowhere
 * else: the ground round the hex still hides what is under it.
 */
export function holeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthFunc: THREE.AlwaysDepth,
    depthWrite: true,
    vertexShader: /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */ `void main() { gl_FragColor = vec4(0.02, 0.008, 0.005, 1.0); }`,
  });
}

/** The shaft's walls: dark rock at the top, glowing hotter down to the fire, with molten veins. */
export function wallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, heat: { value: 0 } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float heat;
      varying vec3 vP;
      ${NOISE_GLSL}
      void main() {
        float a = atan(vP.x, vP.z);
        float down = clamp(-vP.y / ${SHAFT.toFixed(2)}, 0.0, 1.0);
        down = smoothstep(0.15, 1.0, down);
        float rock = 0.55 + 0.7 * fbm3(vec3(a * 2.0, vP.y * 5.0, 1.0));
        float strata = 0.85 + 0.15 * sin(vP.y * 38.0 + noise3(vec3(a * 3.0, vP.y, 0.0)) * 4.0);
        vec3 col = vec3(0.09, 0.05, 0.04) * rock * strata;
        // Veins of fire running up the walls, flowing.
        float v = abs(noise3(vec3(a * 2.6, vP.y * 2.2 - time * 0.9, 3.0)) - 0.5);
        float vein = smoothstep(0.06, 0.0, v) * smoothstep(0.05, 0.6, down);
        vec3 hot = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.75, 0.3), down * down);
        col = mix(col, hot * 1.8, clamp(pow(down, 1.2) * 1.3 + vein, 0.0, 1.0) * heat);
        // The rim in shadow, so the hole reads as deep.
        col *= mix(0.35, 1.0, smoothstep(0.0, 0.18, down));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/**
 * The molten rock that wells up the shaft: churning fire while `heat` is 1, a dark crust forming
 * over it with glowing cracks as it cools, and gone, to the tile under it, at 0.
 */
export function lavaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, heat: { value: 1 } },
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    vertexShader: /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float heat;
      varying vec3 vP;
      ${NOISE_GLSL}
      vec2 hash22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // How far a point is from the edge between two cells of a Voronoi pattern: the cracks between plates.
      float cellEdge(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        float d1 = 8.0; float d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 r = g + hash22(i + g) - f;
          float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
        }
        return sqrt(d2) - sqrt(d1);
      }
      void main() {
        vec2 p = vP.xy;
        float l = fbm3(vec3(p * 3.0, time * 1.2));
        float crack = smoothstep(0.12, 0.0, cellEdge(p * 3.2 + vec2(0.0, 5.0)));
        vec3 molten = mix(vec3(0.95, 0.22, 0.03), vec3(1.0, 0.62, 0.18), smoothstep(0.5, 0.85, l)) * (0.75 + 0.5 * l);
        molten *= mix(0.75, 1.35, crack);
        // The crust: a dark film in plates over the tile, the cracks between them glowing, both fading out.
        float crust = smoothstep(0.85, 0.5, heat);
        vec3 plate = mix(molten, vec3(0.06, 0.03, 0.02), crust);
        float plateA = mix(1.0, 0.65, crust) * smoothstep(0.0, 0.45, heat);
        float glow = crack * crust;
        vec3 col = mix(plate, molten * 1.2, glow);
        float a = mix(plateA, smoothstep(0.05, 0.5, heat), glow);
        gl_FragColor = vec4(col, a);
      }`,
  });
}

/** Cracks from the hex's middle to its corners and round its rim, where it splits into six. */
export function seamsTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    const c = s / 2;
    const r = (s / 2) * (R / (R * 1.04));
    const pts = corners(r).map((p) => new THREE.Vector2(c + p.x, c - p.y));
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = '#fff';
    g.shadowBlur = 10;
    // Jagged spokes out to the corners.
    pts.forEach((p, k) => {
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(c, c);
      for (let j = 1; j <= 5; j++) {
        const f = j / 5;
        const n = j === 5 ? 0 : (hash(k, j) - 0.5) * 14;
        const x = c + (p.x - c) * f;
        const y = c + (p.y - c) * f;
        const len = Math.hypot(p.x - c, p.y - c);
        g.lineTo(x + (-(p.y - c) / len) * n, y + ((p.x - c) / len) * n);
      }
      g.stroke();
    });
    // The rim, a little in from the edge.
    g.lineWidth = 6;
    g.beginPath();
    pts.forEach((p, k) => (k === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.stroke();
  });
}

/** One of the six wedges of the tile, which drops open on a hinge at its outer edge. */
function wedge(parent: THREE.Object3D, at: THREE.Vector3, k: number, material: THREE.Material): { pivot: THREE.Object3D; turn: (angle: number) => void } {
  const c = corners(R * 0.985);
  const a = c[k]!;
  const b = c[(k + 1) % 6]!;
  const thick = 0.1;
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(a.x, -a.y), new THREE.Vector2(b.x, -b.y)]);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  // Laid flat with its top at the ground, in the tile's own coordinates, so the stone shader matches.
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -thick, 0);
  const hinge = new THREE.Vector3((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
  geometry.translate(-hinge.x, 0, -hinge.z);
  const mesh = new THREE.Mesh(geometry, material);
  const pivot = new THREE.Object3D();
  pivot.position.set(at.x + hinge.x, 0, at.z + hinge.z);
  pivot.add(mesh);
  mesh.renderOrder = -0.4;
  parent.add(pivot);
  // Turn about the hinge the way that takes the wedge's point down.
  const axis = new THREE.Vector3(b.x - a.x, 0, b.y - a.y).normalize();
  const probe = new THREE.Vector3(-hinge.x, 0, -hinge.z).applyAxisAngle(axis, 0.5);
  const sign = probe.y < 0 ? 1 : -1;
  return { pivot, turn: (angle) => pivot.quaternion.setFromAxisAngle(axis, sign * angle) };
}

export function fromThePits(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const seams = seamsTexture();
  const hexDisc = new THREE.CircleGeometry(R, 6, Math.PI / 2).rotateX(-Math.PI / 2);
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const opens = b.arrive + i * 0.08;
    const rises = opens + 0.25;
    const rise = 0.5;
    const lands = rises + rise;
    const cools = 1.6;

    // The tile's six wedges, coloured and shaded as the tile is, which fall away into the fire.
    const tile = tileAt(ctx, at).colour.multiplyScalar(0.82);
    const stone = new THREE.MeshStandardMaterial({ color: tile.clone(), flatShading: true, transparent: true });
    stoneTiles(stone, R);
    const wedges = Array.from({ length: 6 }, (_, k) => wedge(ctx.root, at, k, stone));
    // The hole and the shaft under it, drawn after the board and before the units.
    const hole = new THREE.Mesh(hexDisc, holeMaterial());
    hole.position.set(at.x, 0.001, at.z);
    hole.renderOrder = -0.5;
    const walls = wallMaterial();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(R, R, SHAFT, 6, 6, true), walls);
    shaft.position.set(at.x, -SHAFT / 2, at.z);
    shaft.renderOrder = -0.4;
    // The molten rock, welling up the shaft with the grunt on it, then cooling into the tile.
    const lava = lavaMaterial();
    const well = new THREE.Mesh(new THREE.CircleGeometry(R * 0.99, 6, Math.PI / 2), lava);
    well.rotation.x = -Math.PI / 2;
    well.renderOrder = -0.4;
    ctx.root.add(hole, shaft, well);
    // The seams of fire where the hex splits.
    const crack = groundQuad(ctx.root, 2 * R * 1.04, additive(0xff7a2a, seams), 0.012);
    // The broken edge of the hole, glowing.
    const lip = new THREE.Mesh(new THREE.RingGeometry(R * 0.88, R * 1.01, 6, 1, Math.PI / 2).rotateX(-Math.PI / 2), additive(0xff8a3a));
    lip.renderOrder = 3;
    ctx.root.add(lip);

    /** Where the top of the molten rock is: at the bottom, up the shaft, and level with the ground. */
    const level = (t: number) => -SHAFT + SHAFT * easeOut(Math.min(1, Math.max(0, (t - rises) / rise)));

    reveal(g, b, (t) => (t < opens + 0.05 ? 0 : 1));
    g.barShown = (t) => t >= lands;
    // Lit by the fire it came up on, cooling.
    g.tint = (t) => {
      const k = t < opens ? 0 : 0.55 * (1 - smooth((t - lands) / 0.9));
      return k > 0.001 ? { colour: 0xff5a1a, k } : null;
    };
    const light = ctx.light(i as 0 | 1);
    ctx.each((t) => {
      const open = t >= opens && t < lands;
      const y = level(t);
      // The grunt stands on the molten rock, and comes up with it.
      if (t < lands) g.group.position.y += y;

      // The wedges tip in on their hinges, then drop away down the shaft, darkening.
      const u = t - opens;
      for (const w of wedges) {
        w.pivot.visible = u >= 0 && u < 0.5;
        if (!w.pivot.visible) continue;
        w.turn(1.1 * easeIn(Math.min(1, u / 0.12)) + 4 * Math.max(0, u - 0.12));
        w.pivot.position.y = -7 * Math.max(0, u - 0.08) ** 2;
      }
      stone.color.copy(tile).multiplyScalar(1 - 0.75 * smooth(u / 0.3));

      hole.visible = shaft.visible = open;
      walls.uniforms.time!.value = t;
      walls.uniforms.heat!.value = 1;
      well.visible = t >= opens && t < lands + cools;
      well.position.set(at.x, t < lands ? y : 0.004, at.z);
      lava.uniforms.time!.value = t;
      lava.uniforms.heat!.value = t < lands ? 1 : 1 - smooth((t - lands) / cools);

      // The seams glow, quickening, as the hex is about to split.
      const before = t < opens ? smooth((t - (opens - 0.45)) / 0.45) * (0.7 + 0.3 * Math.sin(t * (30 + 40 * Math.max(0, t - opens + 0.45)))) : 0;
      crack.visible = before > 0.01;
      if (crack.visible) {
        crack.position.set(at.x, 0.012, at.z);
        (crack.material as THREE.MeshBasicMaterial).opacity = before;
      }
      lip.visible = open;
      lip.position.set(at.x, 0.015, at.z);
      lip.material.opacity = 0.8 * Math.min(1, u / 0.06);

      // Firelight from the rock: up out of the hole onto the grunt, then off the cooling crust.
      const heat = t < lands ? 1 : 1 - smooth((t - lands) / cools);
      const k = (t >= opens ? 6 * heat : 0) * (0.85 + 0.15 * Math.sin(t * 23 + i)) + 4 * kick(u, 0.35, 0.06) + 1.2 * before;
      if (k > 0.01) {
        light.position.set(at.x, Math.min(0.5, y + 0.5), at.z);
        light.color.setHex(0xff6a2a);
        light.intensity = Math.max(light.intensity, k);
      }
    });
    // As it opens: fire and embers up out of the hole, and a burst of light.
    ctx.add(new Burst(ctx.root, { count: 24, at: at.clone().setY(0.05), start: opens + 0.03, colour: 0xffa040, size: [0.02, 0.05], speed: [1.5, 3.5], life: [0.4, 0.9], up: 3, gravity: 1, glow: true, stagger: 0.3, seed: 60 + i }));
    ctx.add(new Glow(ctx.root, () => at.clone().setY(0.2), (t) => 0.9 * kick(t - opens, 0.3, 0.06), 1.8, 0xff7a30));
    // As the rock comes level: a surge of sparks and heat, and a ring out over the ground.
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: lands, seconds: 0.45, from: 0.6, to: 1.4, colour: 0xffa060, opacity: 0.85, width: 0.07, blending: THREE.AdditiveBlending, sides: 6 }));
    ctx.add(new Burst(ctx.root, { count: 18, at: at.clone().setY(0.05), start: lands - 0.04, colour: 0xffc060, size: [0.015, 0.035], speed: [1.5, 3], life: [0.25, 0.5], up: 1.5, gravity: 6, glow: true, seed: 30 + i }));
    // Smoke and steam off the crust as it cools.
    ctx.add(new Burst(ctx.root, { count: 14, at: at.clone().setY(0.08), start: lands + 0.1, colour: 0x6a5e58, size: [0.12, 0.22], speed: [0.4, 0.9], life: [0.9, 1.4], up: 0.7, gravity: -0.8, shape: 'puff', opacity: 0.3, stagger: 1, seed: 70 + i }));
    ctx.shake(lands, 0.03);
  });
  // Gothmog's call: the ground shakes, a hit-stop as the hexes split, a flash of fire.
  ctx.shake(b.arrive, 0.07);
  ctx.stop(b.arrive + 0.02, 0.06);
  ctx.screen(b.arrive, '#ff8a40', 0.12, 0.3);
  ctx.add(new Ring(ctx.root, { at: c.gothmog.position(b.arrive).setY(0.05), start: b.arrive, seconds: 0.5, from: 0.4, to: 2.4, colour: EMBER, opacity: 0.9, width: 0.05, blending: THREE.AdditiveBlending, sides: 6 }));
}

// ---------------------------------------------------------------------------------------------

export const SUMMON: Decision<Beats, K> = {
  id: 'summon',
  title: 'Summons',
  today: 'The grunts are simply there on the tick they come, with their health bars, and nothing says where they came from. Easy to miss in a busy fight, and it looks like a pop-in.',
  scene: "Gothmog's Unleash the Orcs calls two Orc grunts beside him and raises his side's Attack Damage. The grunts arrive, step up and go for Gimli and Aragorn while Gothmog follows them in.",
  units: {
    gothmog: { unit: 'gothmog', team: 'B', col: 3, row: 5 },
    gruntL: { unit: 'orc-grunt', team: 'B', col: 2, row: 5 },
    gruntR: { unit: 'orc-grunt', team: 'B', col: 4, row: 5 },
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
      blurb: "AAA: each grunt's hex cracks along glowing seams, then splits: its six wedges tip in and fall away down a shaft of fire. The grunt rides the molten rock up out of the pit, glowing, and the rock comes level with the board and cools to a dark crust with glowing cracks, fading back into the tile. A shake, a hit-stop and a flash of fire as the hexes split.",
      build(ctx, c, b) {
        fromThePits(ctx, c, b);
      },
    },
  ],
};

export default decision(SUMMON);
