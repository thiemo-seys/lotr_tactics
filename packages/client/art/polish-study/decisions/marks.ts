// Buffs and debuffs: Éowyn's Shieldmaiden raises her own Armor and Magic Resist, Sharku's Warg bite
// slows Merry, and Merry's Barrow-blade cuts Sharku's Armor and Magic Resist, so the three statuses
// land and last side by side. Today each is the same thin hex ring under the unit, in another colour.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, smooth, NOISE_GLSL } from '../kit.js';
import type { Actor, Ctx } from '../stage.js';
import { hexPath, hexPoint, lasting, skin, skinMaterial, strike, swing, todayRing, windUp } from './marks-parts.js';

type K = 'eowyn' | 'merry' | 'sharku';
type Kind = 'buff' | 'slow' | 'reduce';

interface Mark {
  readonly kind: Kind;
  readonly on: Actor;
  readonly by: Actor;
  /** When it lands, and when it runs out. */
  readonly start: number;
  readonly end: number;
}

interface Beats {
  readonly marks: readonly Mark[];
}

/** Today's colours (look.ts, EFFECTS.buff's Armor and EFFECTS.rings), and today's ring sizes. */
const TODAY = { buff: { colour: 0xffc94d, size: 0.86 }, slow: { colour: 0x9fd8ff, size: 0.76 }, reduce: { colour: 0x8a1f1a, size: 0.96 } } as const;
/** The options' colours: today's, with the reduction's red lifted so it shows on the dark ground. */
const GOLD = 0xffc94d;
const ICE = 0x9fd8ff;
const RED = 0xe0402c;
const COLOURS: Record<Kind, number> = { buff: GOLD, slow: ICE, reduce: RED };

/** How much of a mark's time is left, from 1 as it lands to 0 as it runs out. */
const left = (m: Mark, t: number) => Math.max(0, Math.min(1, (m.end - t) / (m.end - m.start)));

// ---------------------------------------------------------------------------------------------
// 1. Patterned rings

/** A ring's pattern: a double line with points at its corners, dashes, or a broken, toothed band. */
function ringTexture(kind: Kind): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    const c = 128;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const line = (r: number, w: number, dash: number[] = []) => {
      g.setLineDash(dash);
      hexPath(g, c, c, r);
      g.strokeStyle = 'rgba(12,6,4,0.9)';
      g.lineWidth = w + 6;
      g.stroke();
      hexPath(g, c, c, r);
      g.strokeStyle = '#fff';
      g.lineWidth = w;
      g.stroke();
    };
    const shape = (points: [number, number][]) => {
      g.setLineDash([]);
      g.beginPath();
      points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.closePath();
      g.strokeStyle = 'rgba(12,6,4,0.9)';
      g.lineWidth = 6;
      g.stroke();
      g.fillStyle = '#fff';
      g.fill();
    };
    if (kind === 'buff') {
      line(100, 7);
      line(84, 4);
      // A point out from each corner, like a crown's.
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
        const along = (r: number, side: number) => [c + Math.cos(a) * r + Math.cos(a + Math.PI / 2) * side, c + Math.sin(a) * r + Math.sin(a + Math.PI / 2) * side] as [number, number];
        shape([along(104, -9), along(122, 0), along(104, 9)]);
      }
    } else if (kind === 'slow') {
      // Three dashes a side, a gap at each corner.
      const side = 92;
      line(92, 9, [side / 3 - 13, 13]);
      g.setLineDash([]);
    } else {
      // Six broken pieces, their inner edges toothed.
      for (let i = 0; i < 6; i++) {
        const pts: [number, number][] = [];
        const s0 = i / 6 + 0.012;
        const s1 = (i + 1) / 6 - 0.012;
        for (let k = 0; k <= 6; k++) pts.push(hexPoint(c, c, 106, s0 + ((s1 - s0) * k) / 6));
        for (let k = 10; k >= 0; k--) pts.push(hexPoint(c, c, k % 2 === 0 ? 94 : 80, s0 + ((s1 - s0) * k) / 10));
        shape(pts);
      }
    }
  });
}

/** A ring's material: its pattern in its colour, the part of its time used up dimmed, going round. */
function drainMaterial(map: THREE.Texture, colour: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, colour: { value: new THREE.Color(colour) }, opacity: { value: 1 }, left: { value: 1 }, flash: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 colour; uniform float opacity; uniform float left; uniform float flash;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(map, vUv);
        vec2 p = vUv - 0.5;
        float f = fract(atan(p.x, p.y) / 6.2831853 + 1.0);
        float on = smoothstep(left + 0.006, left - 0.006, f);
        vec3 c = mix(colour, vec3(1.0), flash) * tex.rgb;
        gl_FragColor = vec4(c, tex.a * opacity * mix(0.2, 1.0, on));
      }`,
  });
}

function patternedRing(ctx: Ctx, m: Mark): void {
  const size = { buff: 1.9, slow: 1.75, reduce: 2.05 }[m.kind];
  const material = drainMaterial(ringTexture(m.kind), COLOURS[m.kind]);
  const quad = groundQuad(ctx.root, size, material, 0.045);
  ctx.each((t) => {
    const g = lasting(t, m.start, m.end, 0.12, 0.2);
    quad.visible = g > 0.001;
    if (!quad.visible) return;
    const p = m.on.position(t);
    const age = t - m.start;
    quad.position.set(p.x, 0.045, p.z);
    // Snaps in from bigger; the slow's turns slowly, the reduction's shudders inward now and then.
    const snap = 1 + 0.4 * (1 - easeOut(age / 0.25));
    const shudder = m.kind === 'reduce' ? 1 - 0.035 * kick((age % 1.1) - 0.2, 0.25, 0.3) : 1;
    quad.scale.setScalar(snap * shudder);
    quad.rotation.z = m.kind === 'slow' ? age * 0.35 : 0;
    material.uniforms.opacity!.value = g;
    material.uniforms.left!.value = left(m, t);
    material.uniforms.flash!.value = 0.8 * kick(age, 0.3, 0.1);
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Badges

const SHIELD = 'M12 2.8l7.5 2.8v5.8c0 4.7-3.1 8.2-7.5 9.8-4.4-1.6-7.5-5.1-7.5-9.8V5.6z';

/** A badge's glyph, white with a dark outline: a shield with arrows up, an hourglass, or a cracked shield with arrows down. */
function badgeIcon(kind: Kind): THREE.CanvasTexture {
  return canvasTexture(128, (g) => {
    g.scale(128 / 24, 128 / 24);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const solid = (d: string) => {
      const p = new Path2D(d);
      g.strokeStyle = 'rgba(10,6,4,0.95)';
      g.lineWidth = 2.4;
      g.stroke(p);
      g.fillStyle = '#fff';
      g.fill(p);
    };
    const dark = (d: string, w = 2.1) => {
      g.strokeStyle = 'rgba(10,6,4,0.95)';
      g.lineWidth = w;
      g.stroke(new Path2D(d));
    };
    if (kind === 'buff') {
      solid(SHIELD);
      dark('M8.3 12.2l3.7-3.4 3.7 3.4M8.3 16.2l3.7-3.4 3.7 3.4');
    } else if (kind === 'slow') {
      solid('M6 2.8h12v1.8c0 3.6-3.9 5.4-3.9 7.4s3.9 3.8 3.9 7.4v1.8H6v-1.8c0-3.6 3.9-5.4 3.9-7.4S6 8.2 6 4.6z');
      g.fillStyle = 'rgba(10,6,4,0.95)';
      g.fill(new Path2D('M8.6 19.4h6.8l-3.4-3.6z'));
      g.fill(new Path2D('M9.4 6.6h5.2l-2.6 2.6z'));
    } else {
      solid(SHIELD);
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = 1.6;
      g.stroke(new Path2D('M12.6 2 L10.8 7.4 L13.4 10.6 L10.6 14.6 L12.4 22'));
      g.restore();
      dark('M7.8 9.4l3.2 3 M16.2 9.4l-3.2 3 M7.8 13.6l3.2 3 M16.2 13.6l-3.2 3', 1.9);
    }
  });
}

/** A badge: a dark disc with its glyph, and a rim that runs down as its time does. */
function badgeMaterial(icon: THREE.Texture, colour: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: icon }, colour: { value: new THREE.Color(colour) }, opacity: { value: 1 }, left: { value: 1 }, flash: { value: 0 } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 colour; uniform float opacity; uniform float left; uniform float flash;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p);
        float outline = smoothstep(0.5, 0.485, r);
        float disc = smoothstep(0.375, 0.36, r);
        float rim = smoothstep(0.375, 0.39, r) * smoothstep(0.47, 0.455, r);
        float f = fract(atan(p.x, p.y) / 6.2831853 + 1.0);
        float on = smoothstep(left + 0.008, left - 0.008, f);
        vec4 icon = texture2D(map, p / 0.68 + 0.5);
        vec3 c = vec3(0.05, 0.035, 0.03);
        c = mix(c, mix(colour, vec3(1.0), 0.35) * icon.rgb, icon.a * disc);
        c = mix(c, mix(vec3(0.16), colour, on), rim);
        c += flash;
        gl_FragColor = vec4(c, outline * opacity);
      }`,
  });
}

function badge(ctx: Ctx, m: Mark): void {
  const material = badgeMaterial(badgeIcon(m.kind), COLOURS[m.kind]);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.renderOrder = 14;
  mesh.visible = false;
  ctx.root.add(mesh);
  const slot = new THREE.Vector3();
  const from = new THREE.Vector3();
  ctx.each((t) => {
    const live = t >= m.start && t < m.end;
    mesh.visible = live;
    if (!live) return;
    const age = t - m.start;
    // It leaves the unit's chest and pops up into place over its bar.
    m.on.bar(t, slot).add(new THREE.Vector3(0, 0.26, 0));
    m.on.chest(t, from);
    const fly = easeOut(age / 0.22);
    mesh.position.lerpVectors(from, slot, fly);
    mesh.quaternion.copy(ctx.camera.quaternion);
    const out = 1 - easeIn((t - (m.end - 0.14)) / 0.14);
    const pop = 1 + 0.45 * kick(age - 0.2, 0.3, 0.2);
    mesh.scale.setScalar(0.4 * (0.4 + 0.6 * fly) * pop * out);
    // It blinks in its last half second, as it is about to run out.
    const blink = m.end - t < 0.6 ? 0.65 + 0.35 * Math.cos((m.end - t) * 26) : 1;
    material.uniforms.opacity!.value = blink;
    material.uniforms.left!.value = left(m, t);
    material.uniforms.flash!.value = 0.5 * kick(age - 0.2, 0.25, 0.15);
  });
}

// ---------------------------------------------------------------------------------------------
// 3. Rise, hang, fall: one kind of mote, told apart by how it moves

/** Which cycle of a looping mote is showing at `t`, and how far through it, or null if none: none starts outside the mark. */
function cycle(t: number, m: Mark, period: number, phase: number): { born: number; x: number; n: number } | null {
  const n = Math.floor((t - m.start - phase) / period);
  const born = m.start + phase + n * period;
  if (born < m.start || born >= m.end - 0.1) return null;
  return { born, x: (t - born) / period, n };
}

/** Streaks of light rising round a unit, from its feet to over its head: a buff. */
function risingMotes(ctx: Ctx, m: Mark, o: { count: number; colour: number; width: number; length: number; seed: number }): void {
  const sprites = Array.from({ length: o.count }, () => glowSprite(ctx.root, o.colour, { order: 6 }));
  ctx.each((t) => {
    const p = m.on.position(t);
    const top = m.on.height + 0.25;
    sprites.forEach((s, i) => {
      const r = (k: number) => hash(o.seed * 7.3 + i, k);
      const period = 0.75 + 0.45 * r(1);
      const c = cycle(t, m, period, r(2) * period * 0.8);
      s.visible = c !== null;
      if (c === null) return;
      const a = r(3) * Math.PI * 2 + c.n * 2.1 + c.x * 0.8;
      const radius = 0.3 + 0.16 * r(4);
      s.position.set(p.x + Math.cos(a) * radius, 0.08 + easeIn(c.x * 0.6 + c.x * 0.4) * top, p.z + Math.sin(a) * radius);
      s.scale.set(o.width, o.length * (0.6 + 0.4 * r(5)), 1);
      s.material.opacity = Math.sin(Math.PI * c.x) * 0.95;
    });
  });
}

/** Ice facets hanging round a unit's shins, turning slowly: a slow. */
function hangingIce(ctx: Ctx, m: Mark, o: { count: number; size: number; seed: number }): void {
  const material = new THREE.MeshStandardMaterial({ color: 0xe6f6ff, emissive: ICE, emissiveIntensity: 0.55, flatShading: true, roughness: 0.25 });
  const geometry = new THREE.OctahedronGeometry(1, 0);
  const pieces = Array.from({ length: o.count }, () => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  ctx.each((t) => {
    const p = m.on.position(t);
    const age = t - m.start;
    const live = t >= m.start && t < m.end + 0.35;
    pieces.forEach((mesh, i) => {
      mesh.visible = live;
      if (!live) return;
      const r = (k: number) => hash(o.seed * 3.1 + i, k);
      // Gathers in from wide as it lands, turns slowly, and drops to the ground as it ends.
      const gather = easeOut(age / 0.3);
      const a = (i / o.count) * Math.PI * 2 + age * 0.32;
      const radius = 0.42 + 0.06 * r(1) + 0.5 * (1 - gather);
      const drop = t > m.end ? (t - m.end) / 0.35 : 0;
      const y = (0.16 + 0.2 * r(2) + 0.03 * Math.sin(age * 1.3 + i)) * (1 - easeIn(drop));
      mesh.position.set(p.x + Math.cos(a) * radius, y + 0.02, p.z + Math.sin(a) * radius);
      mesh.rotation.set(0.4 + age * 0.4 * r(3), a, 0.3);
      mesh.scale.set(o.size * 0.6, o.size * (1.1 + 0.6 * r(4)), o.size * 0.6).multiplyScalar(gather * (1 - drop));
    });
  });
}

/** Dark flakes peeling off a unit's shoulders and falling, tumbling, to the ground: a reduction. */
function fallingFlakes(ctx: Ctx, m: Mark, o: { count: number; size: number; colour: number; edge: number; seed: number }): void {
  const material = new THREE.MeshStandardMaterial({ color: o.colour, emissive: o.edge, emissiveIntensity: 1, flatShading: true });
  const geometry = new THREE.TetrahedronGeometry(1, 0);
  const pieces = Array.from({ length: o.count }, () => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  ctx.each((t) => {
    const p = m.on.position(t);
    const from = m.on.copy.chest + 0.25;
    pieces.forEach((mesh, i) => {
      const r = (k: number) => hash(o.seed * 5.7 + i, k);
      const period = 0.9 + 0.5 * r(1);
      const c = cycle(t, m, period, r(2) * period);
      mesh.visible = c !== null;
      if (c === null) return;
      const a = r(3) * Math.PI * 2 + c.n * 1.7;
      const radius = 0.22 + 0.2 * r(4) + 0.15 * c.x;
      mesh.position.set(p.x + Math.cos(a) * radius, Math.max(0.03, from * (1 - easeIn(c.x))), p.z + Math.sin(a) * radius);
      mesh.rotation.set(c.x * 7 * r(5), c.x * 5, c.x * 6 * r(6));
      mesh.scale.setScalar(o.size * (0.7 + 0.5 * r(7)) * (1 - smooth((c.x - 0.8) / 0.2)) * Math.min(1, c.x * 8));
    });
  });
}

// ---------------------------------------------------------------------------------------------
// 4. Tokens: shields round a buffed unit, ice spikes round a slowed one's feet, a broken shield over a reduced one

function shieldShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.5);
  s.lineTo(0.38, 0.4);
  s.lineTo(0.38, 0.02);
  s.lineTo(0, -0.5);
  s.lineTo(-0.38, 0.02);
  s.lineTo(-0.38, 0.4);
  s.closePath();
  return s;
}

/** Half a shield, split down a jagged line: the left half, or the right with `right`. */
function halfShield(right: boolean): THREE.ExtrudeGeometry {
  const crack: [number, number][] = [
    [0.04, 0.52],
    [-0.05, 0.22],
    [0.06, 0.02],
    [-0.04, -0.22],
    [0.02, -0.52],
  ];
  const s = new THREE.Shape();
  const side = right ? 1 : -1;
  s.moveTo(crack[0]![0], crack[0]![1]);
  s.lineTo(0.38 * side, 0.4);
  s.lineTo(0.38 * side, 0.02);
  s.lineTo(crack[4]![0], -0.5);
  for (let k = 3; k >= 1; k--) s.lineTo(crack[k]![0], crack[k]![1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
  g.translate(0, 0, -0.04);
  return g;
}

function orbitingShields(ctx: Ctx, m: Mark): void {
  const geometry = new THREE.ExtrudeGeometry(shieldShape(), { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1 });
  geometry.translate(0, 0, -0.04);
  const material = new THREE.MeshStandardMaterial({ color: 0xf0cc6a, emissive: 0x8a5a10, emissiveIntensity: 0.9, metalness: 0.55, roughness: 0.3, flatShading: true });
  const shields = [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  ctx.each((t) => {
    const live = t >= m.start && t < m.end;
    const age = t - m.start;
    const chest = m.on.chest(t);
    // Out from the chest as it lands; back in, turning faster, as it ends.
    const out = easeOut(age / 0.3) * (1 - easeIn((t - (m.end - 0.25)) / 0.25));
    shields.forEach((mesh, i) => {
      mesh.visible = live;
      if (!live) return;
      const a = (i / 3) * Math.PI * 2 + age * 1.5 + 3 * (1 - out);
      const radius = 0.56 * out;
      mesh.position.set(chest.x + Math.cos(a) * radius, chest.y - 0.05 + 0.06 * Math.sin(age * 3 + i * 2), chest.z + Math.sin(a) * radius);
      mesh.rotation.set(0, Math.PI / 2 - a, 0);
      mesh.scale.setScalar(0.36 * out);
    });
  });
  ctx.add(new Glow(ctx.root, (t) => m.on.chest(t), (t) => kick(t - m.start, 0.3, 0.12), 1.4, GOLD));
}

function iceShackle(ctx: Ctx, m: Mark, o: { count?: number; scale?: number; seed?: number } = {}): void {
  const count = o.count ?? 7;
  const scale = o.scale ?? 1;
  const geometry = new THREE.ConeGeometry(0.07, 0.42, 5);
  geometry.translate(0, 0.21, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, emissive: 0x3a86c0, emissiveIntensity: 0.6, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.92 });
  const spikes = Array.from({ length: count }, () => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  ctx.each((t) => {
    const live = t >= m.start && t < m.end;
    const age = t - m.start;
    const p = m.on.position(t);
    spikes.forEach((mesh, i) => {
      mesh.visible = live;
      if (!live) return;
      const r = (k: number) => hash((o.seed ?? 1) * 9.1 + i, k);
      const a = (i / count) * Math.PI * 2 + r(1) * 0.4;
      const radius = (0.36 + 0.06 * r(2)) * scale;
      // Shoots up with an overshoot, one after another.
      const x = (age - i * 0.025) / 0.22;
      const up = x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
      mesh.position.set(p.x + Math.cos(a) * radius, 0, p.z + Math.sin(a) * radius);
      mesh.rotation.set(0, 0, 0);
      mesh.rotateOnWorldAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.4 + 0.15 * r(3));
      mesh.scale.set(scale, scale * (0.6 + 0.6 * r(4)) * Math.max(0, up), scale);
    });
  });
  // It shatters as it ends.
  ctx.add(new Burst(ctx.root, { count: 18, at: m.on.position(m.end).setY(0.25), start: m.end, colour: 0xd8f0ff, size: [0.03, 0.07], speed: [1.2, 2.6], life: [0.3, 0.55], up: 0.6, gravity: 7, shard: true, seed: 4 }));
  ctx.add(new Burst(ctx.root, { count: 10, at: m.on.position(m.start).setY(0.1), start: m.start, colour: 0xe8f6ff, size: [0.05, 0.1], speed: [1, 2], life: [0.3, 0.5], up: 0.2, glow: true, seed: 6 }));
}

function brokenShield(ctx: Ctx, m: Mark): void {
  const material = new THREE.MeshStandardMaterial({ color: 0xd05a40, emissive: 0x8a1a0c, emissiveIntensity: 1, metalness: 0.3, roughness: 0.5, flatShading: true });
  const halves = [false, true].map((right) => {
    const mesh = new THREE.Mesh(halfShield(right), material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  const crack = glowSprite(ctx.root, 0xff6a4a, { order: 7 });
  const right = new THREE.Vector3();
  ctx.each((t) => {
    const live = t >= m.start && t < m.end + 0.3;
    const age = t - m.start;
    right.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion).setY(0).normalize();
    const yaw = Math.atan2(-right.z, right.x);
    const at = m.on.head(t).addScaledVector(right, 0.6).add(new THREE.Vector3(0, -0.3, 0));
    // Whole for a moment, then it snaps in two; the halves drift apart and tip; they drop as it ends.
    const snap = easeOut((age - 0.12) / 0.18);
    const fall = t > m.end ? (t - m.end) / 0.3 : 0;
    halves.forEach((mesh, i) => {
      mesh.visible = live;
      if (!live) return;
      const side = i === 0 ? -1 : 1;
      const apart = 0.035 * snap + 0.025 * Math.sin(age * 1.6) * snap;
      mesh.position.copy(at).addScaledVector(right, side * apart);
      mesh.position.y += -0.02 * snap - 0.5 * easeIn(fall) + 0.02 * Math.sin(age * 2);
      mesh.rotation.set(0, yaw, -side * (0.18 * snap + 0.6 * fall));
      mesh.scale.setScalar(0.46 * easeOut(age / 0.12) * (1 - fall));
    });
    const k = kick(age - 0.12, 0.35, 0.1) + (live && fall === 0 ? 0.25 + 0.1 * Math.sin(age * 9) : 0);
    crack.visible = live && k > 0.01;
    crack.position.copy(at);
    crack.scale.set(0.16, 0.46, 1);
    crack.material.opacity = Math.min(1, k);
  });
  ctx.add(new Burst(ctx.root, { count: 10, at: m.on.head(m.start + 0.12).add(new THREE.Vector3(0.6, -0.3, 0)), start: m.start + 0.12, colour: 0xff7a50, size: [0.02, 0.045], speed: [1.5, 3], life: [0.2, 0.4], up: 0.3, glow: true, shard: true, seed: 8 }));
}

// ---------------------------------------------------------------------------------------------
// 5. AAA: ground decals in shaders, skins over the models, light and particles

/** A decal's material: `runes` turning in a gold circle, `frost` spreading in crystals, or `cracks` glowing in scorched ground. */
function decalMaterial(mode: 'runes' | 'frost' | 'cracks', colour: number): THREE.ShaderMaterial {
  const body = {
    runes: `float ring = smoothstep(0.035, 0.0, abs(r - 0.36)) + smoothstep(0.02, 0.0, abs(r - 0.42)) * 0.8 + smoothstep(0.018, 0.0, abs(r - 0.25)) * 0.6;
            float ang = atan(p.y, p.x);
            float ticks = step(0.55, fract((ang + time * 0.5) * 24.0 / 6.2831853)) * smoothstep(0.03, 0.0, abs(r - 0.39));
            float rays = pow(abs(cos((ang - time * 0.3) * 6.0)), 18.0) * smoothstep(0.34, 0.05, r) * 0.55;
            float k = (ring + ticks * 1.2 + rays) * grow;
            gl_FragColor = vec4(colour * k * opacity * (0.8 + 0.2 * sin(time * 4.0)), 1.0);`,
    frost: `float n = fbm3(vec3(p * 7.0, 1.3));
            float reach = 0.47 * grow + (n - 0.5) * 0.16;
            float inside = smoothstep(reach, reach - 0.06, r);
            float lines = smoothstep(0.06, 0.0, abs(noise3(vec3(p * 18.0, 4.0)) - 0.5)) * smoothstep(0.35, 0.6, n);
            float edge = smoothstep(0.05, 0.0, abs(r - reach + 0.02));
            vec3 c = mix(colour, vec3(1.0), lines * 0.8 + edge * 0.5);
            gl_FragColor = vec4(c, inside * opacity * (0.08 + lines * 0.75 + edge * 0.5 + smoothstep(0.55, 0.8, n) * 0.2));`,
    cracks: `float n = noise3(vec3(p * 6.5, 2.0));
             float c = abs(n - 0.5);
             float crack = smoothstep(0.04, 0.0, c);
             float reach = 0.46 * grow;
             float inside = smoothstep(reach, reach - 0.1, r + (noise3(vec3(p * 3.0, 7.0)) - 0.5) * 0.12);
             float throb = 0.75 + 0.25 * sin(time * 7.0 + r * 20.0);
             vec3 hot = mix(colour, vec3(1.0, 0.85, 0.6), crack * 0.4);
             vec3 col = mix(vec3(0.07, 0.025, 0.02), hot * 1.6 * throb, crack);
             gl_FragColor = vec4(col, inside * opacity * (0.55 + crack * 0.45));`,
  }[mode];
  return new THREE.ShaderMaterial({
    uniforms: { colour: { value: new THREE.Color(colour) }, opacity: { value: 0 }, grow: { value: 0 }, time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: mode === 'runes' ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 colour; uniform float opacity; uniform float grow; uniform float time;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p);
        ${body}
      }`,
  });
}

function decal(ctx: Ctx, m: Mark, mode: 'runes' | 'frost' | 'cracks', colour: number, size: number, f: (t: number) => { opacity: number; grow: number }): void {
  const material = decalMaterial(mode, colour);
  const quad = groundQuad(ctx.root, size, material, mode === 'runes' ? 0.05 : 0.042);
  ctx.each((t) => {
    const { opacity, grow } = f(t);
    quad.visible = opacity > 0.001;
    if (!quad.visible) return;
    const p = m.on.position(t);
    quad.position.set(p.x, quad.position.y, p.z);
    material.uniforms.opacity!.value = opacity;
    material.uniforms.grow!.value = grow;
    material.uniforms.time!.value = t;
  });
}

/** A column of light standing over a unit, its light running upward. */
function column(ctx: Ctx, m: Mark, colour: number): void {
  const texture = canvasTexture(64, (g) => {
    const h = g.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,1)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h;
    g.fillRect(0, 0, 64, 64);
    const v = g.createLinearGradient(0, 0, 0, 64);
    v.addColorStop(0, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 2.2, 24, 1, true), additive(colour, texture));
  mesh.renderOrder = 6;
  ctx.root.add(mesh);
  ctx.each((t) => {
    const g = lasting(t, m.start, m.end, 0.2, 0.4);
    mesh.visible = g > 0.001;
    if (!mesh.visible) return;
    const p = m.on.position(t);
    const age = t - m.start;
    const ending = t > m.end - 0.4 ? (t - (m.end - 0.4)) / 0.4 : 0;
    mesh.position.set(p.x, 1.1 + 0.8 * easeIn(ending), p.z);
    mesh.scale.set(1 + 0.3 * kick(age, 0.4, 0.1), 1, 1 + 0.3 * kick(age, 0.4, 0.1));
    mesh.material.opacity = g * (0.18 + 0.05 * Math.sin(age * 5)) + 0.6 * kick(age, 0.45, 0.1);
  });
}

/** Low mist drifting round a unit's feet. */
function mist(ctx: Ctx, m: Mark, colour: number): void {
  const puffs = Array.from({ length: 8 }, () => glowSprite(ctx.root, colour, { blending: THREE.NormalBlending, order: 3 }));
  ctx.each((t) => {
    const g = lasting(t, m.start, m.end, 0.3, 0.4);
    const p = m.on.position(t);
    puffs.forEach((s, i) => {
      s.visible = g > 0.001;
      if (!s.visible) return;
      const a = (i / puffs.length) * Math.PI * 2 + t * 0.25 * (i % 2 === 0 ? 1 : -1);
      const radius = 0.4 + 0.12 * Math.sin(t * 0.7 + i);
      s.position.set(p.x + Math.cos(a) * radius, 0.14 + 0.04 * Math.sin(t + i), p.z + Math.sin(a) * radius);
      s.scale.setScalar(0.4 + 0.08 * Math.sin(t * 1.1 + i * 2));
      s.material.opacity = 0.16 * g;
    });
  });
}

function aaa(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const [buff, slow, reduce] = (['buff', 'slow', 'reduce'] as const).map((k) => b.marks.find((m) => m.kind === k)!);
  // The buff: a turning ring of runes and a column of light, light running up her armour, sparks rising.
  decal(ctx, buff!, 'runes', GOLD, 2.1, (t) => ({ opacity: lasting(t, buff!.start, buff!.end, 0.25, 0.35), grow: easeOut((t - buff!.start) / 0.35) }));
  column(ctx, buff!, GOLD);
  risingMotes(ctx, buff!, { count: 18, colour: 0xffe7a0, width: 0.05, length: 0.24, seed: 2 });
  const gold = skinMaterial({ colour: GOLD, pattern: 'plates', rim: 1.8 });
  const goldSkin = skin(buff!.on, gold);
  // The slow: frost spreading on the ground, ice round the feet, a frosted skin and mist.
  decal(ctx, slow!, 'frost', 0xcfeaff, 2.0, (t) => {
    const g = lasting(t, slow!.start, slow!.end + 0.3, 0.05, 0.3);
    return { opacity: g, grow: t < slow!.end ? easeOut((t - slow!.start) / 0.5) : 1 - easeIn((t - slow!.end) / 0.3) };
  });
  iceShackle(ctx, slow!, { count: 9, scale: 0.8, seed: 3 });
  mist(ctx, slow!, 0xdcefff);
  const frost = skinMaterial({ colour: ICE, pattern: 'frost', rim: 1.6 });
  const frostSkin = skin(slow!.on, frost);
  // The reduction: cracks glowing in scorched ground, cracks in the armour, flakes falling.
  decal(ctx, reduce!, 'cracks', 0xff4a28, 2.3, (t) => ({ opacity: lasting(t, reduce!.start, reduce!.end, 0.08, 0.4), grow: easeOut((t - reduce!.start) / 0.3) }));
  fallingFlakes(ctx, reduce!, { count: 16, size: 0.05, colour: 0x3a1410, edge: 0xc02a18, seed: 7 });
  const scorched = skinMaterial({ colour: 0xff5030, pattern: 'cracks', rim: 3 });
  const crackSkin = skin(reduce!.on, scorched);

  ctx.each((t) => {
    goldSkin.pose();
    frostSkin.pose();
    crackSkin.pose();
    const gb = lasting(t, buff!.start, buff!.end, 0.2, 0.35);
    gold.uniforms.time.value = t;
    gold.uniforms.opacity.value = gb * 0.55 + 1.2 * kick(t - buff!.start, 0.4, 0.1);
    gold.uniforms.fill.value = 0.25;
    // A band of light runs up her every 1.2 s.
    const sweepAge = (t - buff!.start) % 1.2;
    gold.uniforms.sweep.value = gb > 0 ? -0.2 + sweepAge * 1.6 : -9;
    const gs = lasting(t, slow!.start, slow!.end, 0.3, 0.3);
    frost.uniforms.time.value = t;
    frost.uniforms.opacity.value = gs * 0.45;
    const gr = lasting(t, reduce!.start, reduce!.end, 0.1, 0.4);
    scorched.uniforms.time.value = t;
    scorched.uniforms.opacity.value = gr * (0.75 + 0.25 * hash(Math.floor(t * 12), 3)) + kick(t - reduce!.start, 0.3, 0.1);
    // Light: warm on Éowyn, a red glow from the cracks under Sharku.
    const warm = ctx.light(0);
    const k0 = gb * 1.4 + 5 * kick(t - buff!.start, 0.45, 0.1);
    if (k0 > 0.01) {
      warm.position.copy(buff!.on.chest(t)).add(new THREE.Vector3(0, 0.3, 0.3));
      warm.color.setHex(0xffd27a);
      warm.intensity = Math.max(warm.intensity, k0);
    }
    const hot = ctx.light(1);
    const k1 = gr * (1 + 0.4 * Math.sin(t * 7)) + 4 * kick(t - reduce!.start, 0.35, 0.1) + 3 * kick(t - slow!.start, 0.3, 0.1);
    if (k1 > 0.01) {
      const biting = t - slow!.start < 0.3 && t >= slow!.start;
      hot.position.copy(biting ? slow!.on.chest(t) : reduce!.on.position(t).setY(0.35));
      hot.color.setHex(biting ? ICE : 0xff4a28);
      hot.intensity = Math.max(hot.intensity, k1);
    }
  });
  c.merry.tint = (t) => ({ colour: ICE, k: 0.14 * lasting(t, slow!.start, slow!.end, 0.3, 0.3) });

  // The landings: a flash of light on the buff, frost and a hit-stop on the bite, shards off the armour on the cut.
  ctx.add(new Burst(ctx.root, { count: 20, at: buff!.on.chest(buff!.start), start: buff!.start, colour: 0xffe7a0, size: [0.03, 0.06], speed: [2, 4], life: [0.35, 0.6], up: 1.2, gravity: 1, glow: true, shard: true, seed: 12 }));
  ctx.add(new Ring(ctx.root, { at: buff!.on.position(buff!.start).setY(0.05), start: buff!.start, seconds: 0.45, from: 0.3, to: 1.4, colour: GOLD, opacity: 0.9, width: 0.06, blending: THREE.AdditiveBlending, sides: 6 }));
  ctx.screen(buff!.start, '#ffe6a8', 0.1, 0.25);
  ctx.add(new Burst(ctx.root, { count: 24, at: slow!.on.chest(slow!.start), start: slow!.start, colour: 0xe8f6ff, size: [0.03, 0.07], speed: [2, 4.5], life: [0.3, 0.55], up: 0.3, gravity: 6, glow: true, shard: true, seed: 13 }));
  ctx.add(new Glow(ctx.root, () => slow!.on.chest(slow!.start), (t) => kick(t - slow!.start, 0.3, 0.1), 1.6, 0xe8f6ff));
  ctx.stop(slow!.start, 0.06);
  ctx.shake(slow!.start, 0.04);
  ctx.add(new Burst(ctx.root, { count: 16, at: reduce!.on.chest(reduce!.start), start: reduce!.start, colour: 0x4a2a24, size: [0.05, 0.1], speed: [2, 4], life: [0.4, 0.7], up: 0.6, gravity: 9, shard: true, seed: 14 }));
  ctx.add(new Burst(ctx.root, { count: 14, at: reduce!.on.chest(reduce!.start), start: reduce!.start, colour: 0xff6a3a, size: [0.02, 0.04], speed: [2.5, 5], life: [0.2, 0.4], up: 0.4, glow: true, shard: true, seed: 15 }));
  ctx.stop(reduce!.start, 0.07);
  ctx.shake(reduce!.start, 0.05);
  ctx.screen(reduce!.start, '#ff6a48', 0.1, 0.22);
}

// ---------------------------------------------------------------------------------------------

export default decision<Beats, K>({
  id: 'marks',
  title: 'Buffs and debuffs',
  today:
    'A buff, a slow and an Armor or Magic Resist cut are all the same thin hex ring under the unit, gold, icy blue or dark red, differing only in colour and a little in size. In greyscale they are one mark, and the dark red barely shows on the ground.',
  scene: "Éowyn's Shieldmaiden strikes Sharku and raises her own Armor and Magic Resist. Sharku's Warg bite slows Merry, who swings slower until it wears off; Merry's Barrow-blade cuts Sharku's Armor and Magic Resist. The three end at different times.",
  units: {
    eowyn: { unit: 'eowyn', team: 'A', col: 2, row: 3 },
    merry: { unit: 'merry', team: 'A', col: 3, row: 3 },
    sharku: { unit: 'sharku', team: 'B', col: 3, row: 4 },
  },
  duration: 5.4,

  base(ctx, c) {
    c.eowyn.face = c.sharku;
    c.merry.face = c.sharku;
    c.sharku.face = c.merry;
    // Éowyn's Shieldmaiden: a blow on Sharku, and her Armor and Magic Resist up.
    const shieldmaiden = windUp(ctx, c.eowyn, 0.2, 0.4, 0xfff0c0);
    strike(ctx, c.eowyn, c.sharku, shieldmaiden, 0.11, 1);
    // Sharku's Warg bite: a blow on Merry, who attacks 30% slower.
    const bite = windUp(ctx, c.sharku, 1.0, 0.4, 0xe0573e);
    strike(ctx, c.sharku, c.merry, bite, 0.14, 2);
    // Merry's Barrow-blade, while slowed: a blow on Sharku, and his Armor and Magic Resist cut.
    const blade = windUp(ctx, c.merry, 1.9, 0.4, 0xbfe0ff);
    strike(ctx, c.merry, c.sharku, blade, 0.1, 3);
    const marks: Mark[] = [
      { kind: 'buff', on: c.eowyn, by: c.eowyn, start: shieldmaiden, end: 3.9 },
      { kind: 'slow', on: c.merry, by: c.sharku, start: bite, end: 3.7 },
      { kind: 'reduce', on: c.sharku, by: c.merry, start: blade, end: 4.7 },
    ];
    // Blows between: Éowyn's land harder once his Armor is cut; Merry swings slower while slowed.
    swing(ctx, c.eowyn, c.sharku, 1.45, 0.05);
    swing(ctx, c.sharku, c.merry, 2.4, 0.06);
    swing(ctx, c.eowyn, c.sharku, 2.85, 0.08);
    swing(ctx, c.merry, c.sharku, 3.0, 0.07, 0.7);
    swing(ctx, c.sharku, c.merry, 3.7, 0.06);
    swing(ctx, c.eowyn, c.sharku, 4.15, 0.08);
    swing(ctx, c.merry, c.sharku, 4.35, 0.05);
    swing(ctx, c.eowyn, c.sharku, 5.0, 0.05);
    return { marks };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, _c, b) {
      for (const m of b.marks) todayRing(ctx, m.on, m.start, m.end, TODAY[m.kind].colour, TODAY[m.kind].size);
    },
  },

  options: [
    {
      id: 'patterned-rings',
      name: 'Patterned rings',
      blurb:
        "Today's ring under the unit, with a pattern for each kind: a double line with points at its corners for a buff, dashes for a slow, broken toothed pieces for a cut. Each runs down round the hex as its time does, so you also see how long is left.",
      build(ctx, _c, b) {
        for (const m of b.marks) patternedRing(ctx, m);
      },
    },
    {
      id: 'badges',
      name: 'Badges',
      blurb:
        'A small badge over the health bar, its glyph saying which: a shield with arrows up, an hourglass, a cracked shield with arrows down. Its rim runs down as the status does and it blinks before it ends. Reads anywhere on the board, and keeps the ground clear.',
      build(ctx, _c, b) {
        for (const m of b.marks) badge(ctx, m);
      },
    },
    {
      id: 'rise-hang-fall',
      name: 'Rise, hang, fall',
      blurb:
        'Told apart by movement: light rises up a buffed unit, ice hangs and turns slowly round a slowed one\'s shins, and dark flakes fall off a weakened one. Nothing on the ground or over the bar; the way things move says which.',
      build(ctx, _c, b) {
        for (const m of b.marks) {
          if (m.kind === 'buff') risingMotes(ctx, m, { count: 22, colour: GOLD, width: 0.12, length: 0.42, seed: 1 });
          else if (m.kind === 'slow') hangingIce(ctx, m, { count: 9, size: 0.095, seed: 1 });
          else fallingFlakes(ctx, m, { count: 20, size: 0.085, colour: 0x4a120c, edge: 0xd0301c, seed: 1 });
        }
        const [buff, slow, reduce] = (['buff', 'slow', 'reduce'] as const).map((k) => b.marks.find((m) => m.kind === k)!);
        ctx.add(new Burst(ctx.root, { count: 12, at: buff!.on.position(buff!.start).setY(0.2), start: buff!.start, colour: GOLD, size: [0.03, 0.06], speed: [1.5, 3], life: [0.4, 0.6], up: 2, gravity: 0, glow: true, seed: 21 }));
        ctx.add(new Burst(ctx.root, { count: 10, at: slow!.on.chest(slow!.start), start: slow!.start, colour: 0xe8f6ff, size: [0.03, 0.06], speed: [1.5, 2.5], life: [0.3, 0.5], up: 0.1, glow: true, shard: true, seed: 22 }));
        ctx.add(new Burst(ctx.root, { count: 10, at: reduce!.on.chest(reduce!.start), start: reduce!.start, colour: 0x5a1a14, size: [0.04, 0.07], speed: [1, 2], life: [0.4, 0.6], up: 0.2, gravity: 9, shard: true, seed: 23 }));
      },
    },
    {
      id: 'tokens',
      name: 'Shields and ice',
      blurb:
        'Small things in the world: three gold shields circle a buffed unit, ice spikes close round a slowed one\'s feet and shatter as it ends, and a shield snaps in two over a weakened one\'s head. Each shape says what happened to the unit.',
      build(ctx, _c, b) {
        for (const m of b.marks) {
          if (m.kind === 'buff') orbitingShields(ctx, m);
          else if (m.kind === 'slow') iceShackle(ctx, m);
          else brokenShield(ctx, m);
        }
      },
    },
    {
      id: 'auras',
      name: 'Living auras',
      aaa: true,
      blurb:
        'AAA: a turning ring of gold runes and a column of light over a buffed unit, light running up its armour; frost spreading on the ground, ice at the feet and a frosted skin on a slowed one; scorched ground with glowing cracks, cracks in the armour and falling flakes under a weakened one. Lights, sparks, a hit-stop and a shake as each lands.',
      build(ctx, c, b) {
        aaa(ctx, c, b);
      },
    },
  ],
});
