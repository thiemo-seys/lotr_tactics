// Stun immunity: Uglúk's Bred for war makes him immune to stuns for 3 s (and raises his Attack Speed);
// Beregond's Shield bash lands on him in that time and its stun doesn't take; then it wears off.
// Today nothing shows on the board, only an icon on his label.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Arrow, Burst, Flight, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, smooth } from '../kit.js';
import { NUMBER_COLOURS, type Actor, type Ctx } from '../stage.js';
import { lasting, skin, skinMaterial, strike, swing, todayRing, windUp } from './marks-parts.js';

type K = 'ugluk' | 'beregond';

interface Beats {
  /** When the immunity comes, and when it wears off. */
  readonly start: number;
  readonly end: number;
  /** When the Shield bash lands, its stun bouncing off. */
  readonly bash: number;
}

/** The stun's gold (look.ts, EFFECTS.stun). */
const STUN = 0xffd34d;
const STEEL = 0xc8d4e0;
const SHIELD = 'M12 2.8l7.5 2.8v5.8c0 4.7-3.1 8.2-7.5 9.8-4.4-1.6-7.5-5.1-7.5-9.8V5.6z';

/** The label's stun-immunity icon (icons.ts, `stun-immune`): a shield with a tick, white with a dark outline. */
function immuneIcon(): THREE.CanvasTexture {
  return canvasTexture(128, (g) => {
    g.scale(128 / 24, 128 / 24);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const shield = new Path2D(SHIELD);
    g.strokeStyle = 'rgba(10,6,4,0.95)';
    g.lineWidth = 2.6;
    g.stroke(shield);
    g.fillStyle = '#fff';
    g.fill(shield);
    g.lineWidth = 2;
    g.stroke(new Path2D('M8.8 12.2l2.3 2.3 4.3-4.6'));
  });
}

/** A five-pointed star, as the game's stun stars are. */
function starGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false });
  g.translate(0, 0, -0.175);
  return g;
}

/**
 * The stun's three gold stars as the bash lands, as if it were taking: they come round his head, and
 * then, as it doesn't take, they are thrown off (`ricochet`), break into sparks (`shatter`), or go up
 * in smoke (`smoke`).
 */
function bouncingStars(ctx: Ctx, c: Record<K, Actor>, b: Beats, fate: 'ricochet' | 'shatter' | 'smoke'): void {
  const material = new THREE.MeshStandardMaterial({ color: STUN, emissive: STUN, emissiveIntensity: 0.9, flatShading: true, transparent: true });
  const geometry = starGeometry();
  const stars = [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    ctx.root.add(mesh);
    return mesh;
  });
  const hold = 0.14;
  const life = fate === 'ricochet' ? 0.6 : 0;
  const head = c.ugluk.head(b.bash);
  const where = (i: number, t: number, out = new THREE.Vector3()) => {
    const a = (i / 3) * Math.PI * 2 + (t - b.bash) * 6;
    return out.set(head.x + Math.cos(a) * 0.36, head.y + 0.06 * Math.sin(a * 2), head.z + Math.sin(a) * 0.36);
  };
  ctx.each((t) => {
    const age = t - b.bash;
    stars.forEach((mesh, i) => {
      const live = age >= 0 && age < hold + life;
      mesh.visible = live;
      if (!live) return;
      if (age < hold) {
        where(i, t, mesh.position);
        mesh.rotation.set(0, -(i / 3) * Math.PI * 2 - age * 6, 0);
        mesh.scale.setScalar(0.13 * easeOut(age / 0.06) * (fate === 'ricochet' ? 1 : 1 - 0.3 * easeIn(age / hold)));
        return;
      }
      // Thrown off along the way it was turning, up and out, tumbling, and falling.
      const x = age - hold;
      const from = where(i, b.bash + hold);
      const a = (i / 3) * Math.PI * 2 + hold * 6;
      const out = new THREE.Vector3(Math.cos(a) - Math.sin(a) * 0.8, 0, Math.sin(a) + Math.cos(a) * 0.8).normalize();
      mesh.position.copy(from).addScaledVector(out, 2.4 * x).add(new THREE.Vector3(0, 2.2 * x - 5 * x * x, 0));
      mesh.rotation.set(x * 14, x * 9, x * 11);
      mesh.scale.setScalar(0.13 * (1 - easeIn(x / life)));
    });
  });
  const at = (i: number) => where(i, b.bash + hold);
  for (let i = 0; i < 3; i++) {
    if (fate === 'shatter') ctx.add(new Burst(ctx.root, { count: 9, at: at(i), start: b.bash + hold, colour: STUN, size: [0.025, 0.05], speed: [1.5, 3.5], life: [0.25, 0.45], up: 0.5, gravity: 6, glow: true, shard: true, seed: 30 + i }));
    if (fate === 'smoke') {
      ctx.add(new Burst(ctx.root, { count: 5, at: at(i), start: b.bash + hold, colour: 0x4a4440, size: [0.09, 0.15], speed: [0.3, 0.8], life: [0.5, 0.8], up: 1.5, gravity: -1.2, shape: 'puff', opacity: 0.75, seed: 40 + i }));
      ctx.add(new Burst(ctx.root, { count: 4, at: at(i), start: b.bash + hold, colour: STUN, size: [0.02, 0.035], speed: [0.8, 1.6], life: [0.2, 0.35], up: 1, glow: true, seed: 50 + i }));
    }
    if (fate === 'ricochet') ctx.add(new Glow(ctx.root, () => at(i), (t) => kick(t - b.bash - hold, 0.2, 0.15), 0.6, 0xffffff));
  }
}

// ---------------------------------------------------------------------------------------------
// 1. The label's shield over his head

function shieldPip(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const texture = immuneIcon();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, color: 0xe8eef4, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  front.renderOrder = 9;
  const halo = glowSprite(ctx.root, STEEL, { order: 8 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 4, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.renderOrder = 9;
  ctx.root.add(front, ring);
  const spot = new THREE.Vector3();
  ctx.each((t) => {
    const live = t >= b.start && t < b.end;
    front.visible = ring.visible = live;
    halo.visible = live;
    if (!live) return;
    const age = t - b.start;
    // It drops into the stars' place over his head, turning to show its face, and swings as the bash strikes it.
    c.ugluk.head(t, spot).add(new THREE.Vector3(0, 0.12 + 0.4 * (1 - easeOut(age / 0.25)), 0));
    const struck = kick(t - b.bash, 0.45, 0.12);
    front.position.copy(spot);
    front.quaternion.copy(ctx.camera.quaternion);
    front.rotateY(Math.sin(age * 2.2) * 0.5 + struck * 1.4);
    const out = 1 - easeIn((t - (b.end - 0.18)) / 0.18);
    const blink = b.end - t < 0.6 ? 0.6 + 0.4 * Math.cos((b.end - t) * 26) : 1;
    front.scale.setScalar(0.5 * easeOut(age / 0.2) * out * (1 + 0.3 * struck));
    front.material.opacity = blink;
    front.material.color.setHex(struck > 0.05 ? 0xffffff : 0xe8eef4);
    halo.position.copy(spot);
    halo.scale.setScalar(0.55 + 0.3 * struck);
    halo.material.opacity = (0.3 + 0.5 * struck) * out * blink;
    // A ring runs out from it as it is struck, as a struck bell's would.
    const rx = (t - b.bash) / 0.4;
    ring.visible = rx >= 0 && rx < 1;
    ring.position.copy(spot);
    ring.quaternion.copy(ctx.camera.quaternion);
    ring.scale.setScalar(0.55 + 0.75 * easeOut(rx));
    ring.material.opacity = 0.8 * (1 - easeIn(rx));
  });
  bouncingStars(ctx, c, b, 'ricochet');
  ctx.add(new Burst(ctx.root, { count: 10, at: c.ugluk.head(b.bash).add(new THREE.Vector3(0, 0.12, 0)), start: b.bash, colour: 0xffffff, size: [0.02, 0.04], speed: [2, 4], life: [0.15, 0.3], up: 0.4, glow: true, shard: true, seed: 3 }));
}

// ---------------------------------------------------------------------------------------------
// 2. The White Hand on the ground, raised against the bash

function handTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    g.translate(128, 136);
    const hand = new Path2D();
    // The palm and four fingers, spread, and the thumb out to the side.
    const finger = (x: number, y: number, w: number, h: number, a: number) => {
      const p = new Path2D();
      p.roundRect(-w / 2, -h, w, h + 10, w / 2);
      const m = new DOMMatrix().translate(x, y).rotate(a);
      hand.addPath(p, m);
    };
    finger(-33, -18, 20, 62, -14);
    finger(-11, -26, 21, 80, -4);
    finger(12, -26, 21, 78, 4);
    finger(33, -18, 19, 60, 13);
    finger(-46, 28, 20, 56, -58);
    const palm = new Path2D();
    palm.roundRect(-44, -26, 88, 92, 26);
    hand.addPath(palm);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(12,8,6,0.95)';
    g.lineWidth = 12;
    g.stroke(hand);
    g.fillStyle = '#fff';
    g.fill(hand);
  });
}

function whiteHand(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const texture = handTexture();
  const stamp = new THREE.MeshBasicMaterial({ map: texture, color: 0xf2eee6, transparent: true, depthWrite: false });
  const ground = groundQuad(ctx.root, 1.4, stamp, 0.05);
  const field = new THREE.MeshBasicMaterial({ color: 0x14100e, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.8, 6, Math.PI / 2), field);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 2;
  ctx.root.add(shadow);
  const palm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(0xffffff, texture));
  palm.renderOrder = 8;
  palm.visible = false;
  ctx.root.add(palm);
  const fwd = new THREE.Vector3();
  ctx.each((t) => {
    const g = lasting(t, b.start, b.end, 0.25, 0.3);
    ground.visible = shadow.visible = g > 0.001;
    const p = c.ugluk.position(t);
    if (ground.visible) {
      const age = t - b.start;
      // Stamped down as it comes, its fingers towards his foe; it fades from the fingers as it ends.
      ground.position.set(p.x, 0.05, p.z);
      shadow.position.set(p.x, 0.045, p.z);
      const f = c.ugluk.forwardAt(t);
      ground.rotation.z = Math.atan2(-f.x, -f.z);
      ground.scale.setScalar((1 + 0.5 * (1 - easeOut(age / 0.2))) * (1 + 0.08 * kick(t - b.bash, 0.4, 0.15)));
      stamp.opacity = 0.92 * g;
      stamp.color.setHex(t - b.bash >= 0 && t - b.bash < 0.25 ? 0xffffff : 0xe6e0d4);
      field.opacity = 0.72 * g;
    }
    // At the bash it rises before him, palm out, and the stars break on it.
    const x = (t - b.bash + 0.04) / 0.55;
    palm.visible = x >= 0 && x < 1;
    if (palm.visible) {
      fwd.copy(c.ugluk.forwardAt(t));
      palm.position.copy(c.ugluk.chest(t)).addScaledVector(fwd, 0.45);
      palm.position.y += 0.1 + 0.15 * easeOut(x * 3);
      palm.lookAt(palm.position.clone().add(fwd));
      palm.scale.setScalar(0.8 * easeOut(x * 4) * (1 + 0.1 * x));
      palm.material.opacity = x < 0.2 ? 1 : 1 - smooth((x - 0.2) / 0.8);
    }
  });
  bouncingStars(ctx, c, b, 'shatter');
  ctx.add(new Burst(ctx.root, { count: 12, at: c.ugluk.chest(b.bash).addScaledVector(c.ugluk.forwardAt(b.bash), 0.45), start: b.bash, colour: 0xffffff, size: [0.02, 0.045], speed: [2, 4], life: [0.2, 0.35], up: 0.3, glow: true, shard: true, seed: 5 }));
  ctx.add(new Ring(ctx.root, { at: c.ugluk.position(b.start).setY(0.05), start: b.start, seconds: 0.4, from: 0.3, to: 1.2, colour: 0xf2eee6, opacity: 0.8, width: 0.08, sides: 6 }));
}

// ---------------------------------------------------------------------------------------------
// 3. Battle fury: a heartbeat of heat in him, steam off his shoulders

function fury(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  // Two beats a second, the second softer, as a heart's.
  const beat = (t: number) => {
    const x = ((t - b.start) * 1.6) % 1;
    return kick(x, 0.22, 0.25) + 0.6 * kick(x - 0.22, 0.22, 0.25);
  };
  c.ugluk.tint = (t) => {
    const g = lasting(t, b.start, b.end, 0.15, 0.35);
    const k = g * (0.12 + 0.3 * beat(t)) + 0.45 * kick(t - b.bash, 0.35, 0.1) + 0.4 * kick(t - b.start, 0.4, 0.1);
    return k > 0.001 ? { colour: 0xff5a1e, k } : null;
  };
  const puffs = Array.from({ length: 12 }, () => glowSprite(ctx.root, 0xd8d0c8, { blending: THREE.NormalBlending, order: 6 }));
  ctx.each((t) => {
    const p = c.ugluk.position(t);
    const top = c.ugluk.copy.chest + 0.25;
    puffs.forEach((s, i) => {
      const r = (k: number) => hash(i * 3.3, k);
      const period = 0.8 + 0.4 * r(1);
      const n = Math.floor((t - b.start - r(2) * period) / period);
      const born = b.start + r(2) * period + n * period;
      const x = (t - born) / period;
      s.visible = born >= b.start && born < b.end - 0.2;
      if (!s.visible) return;
      // Steam off each shoulder, in time with the beat.
      const side = i % 2 === 0 ? 1 : -1;
      const f = c.ugluk.forwardAt(t);
      const across = new THREE.Vector3(f.z, 0, -f.x);
      s.position.set(p.x, top + 0.55 * easeOut(x), p.z).addScaledVector(across, side * (0.16 + 0.12 * x)).addScaledVector(f, -0.05);
      s.scale.setScalar(0.14 + 0.3 * x);
      s.material.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, x * 1.2));
    });
  });
  // He shrugs the stun off: a shove of heat out from him, and the stars go up in smoke.
  ctx.add(new Ring(ctx.root, { at: c.ugluk.position(b.bash).setY(0.05), start: b.bash + 0.05, seconds: 0.4, from: 0.4, to: 1.5, colour: 0xff7a3a, opacity: 0.9, width: 0.1, blending: THREE.AdditiveBlending }));
  ctx.add(new Burst(ctx.root, { count: 14, at: c.ugluk.chest(b.bash), start: b.bash + 0.05, colour: 0xff8a4a, size: [0.02, 0.04], speed: [2, 4], life: [0.25, 0.45], up: 0.6, glow: true, seed: 7 }));
  ctx.add(new Burst(ctx.root, { count: 12, at: c.ugluk.chest(b.start), start: b.start, colour: 0xff8a4a, size: [0.02, 0.04], speed: [1.5, 3], life: [0.3, 0.5], up: 1.2, glow: true, seed: 8 }));
  bouncingStars(ctx, c, b, 'smoke');
}

// ---------------------------------------------------------------------------------------------
// 4. Stakes: a ring of iron-shod stakes driven into the ground round him

function stakes(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const geometry = new THREE.CylinderGeometry(0.06, 0.075, 0.55, 5);
  geometry.translate(0, 0.275, 0);
  const tip = new THREE.ConeGeometry(0.06, 0.18, 5);
  tip.translate(0, 0.64, 0);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, flatShading: true });
  const iron = new THREE.MeshStandardMaterial({ color: 0xd8dce0, metalness: 0.5, roughness: 0.3, flatShading: true, emissive: 0x5a5e64 });
  const COUNT = 7;
  const posts = Array.from({ length: COUNT }, () => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, wood), new THREE.Mesh(tip, iron));
    group.visible = false;
    ctx.root.add(group);
    return group;
  });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 6), new THREE.MeshStandardMaterial({ color: 0x8a8e92, metalness: 0.7, roughness: 0.35, flatShading: true }));
  band.rotation.x = Math.PI / 2;
  band.visible = false;
  ctx.root.add(band);
  const axis = new THREE.Vector3();
  ctx.each((t) => {
    const live = t >= b.start && t < b.end + 0.25;
    band.visible = live && t < b.end;
    const p = c.ugluk.position(t);
    const f = c.ugluk.forwardAt(t);
    const face = Math.atan2(f.x, f.z);
    const age = t - b.start;
    const sink = t > b.end ? easeIn((t - b.end) / 0.25) : 0;
    const shudder = kick(t - b.bash, 0.35, 0.1);
    posts.forEach((post, i) => {
      post.visible = live;
      if (!live) return;
      // Slammed down one after another, leaning out; they shudder at the bash, and sink as it ends.
      const a = face + Math.PI / COUNT + (i / COUNT) * Math.PI * 2;
      const drop = easeOut((age - i * 0.03) / 0.12);
      const radius = 0.52;
      post.position.set(p.x + Math.sin(a) * radius, 0.6 * (1 - drop) - 0.6 * sink, p.z + Math.cos(a) * radius);
      post.rotation.set(0, 0, 0);
      axis.set(Math.cos(a), 0, -Math.sin(a));
      post.rotateOnWorldAxis(axis, 0.42 + 0.14 * Math.sin(t * 60 + i) * shudder);
      post.scale.setScalar(drop > 0 ? 1 : 0);
    });
    band.position.set(p.x, 0.22, p.z);
    band.rotation.z = face;
    band.scale.setScalar(1.12);
  });
  // Dust as they go in, sparks off the iron at the bash.
  ctx.add(new Burst(ctx.root, { count: 14, at: c.ugluk.position(b.start).setY(0.08), start: b.start + 0.08, colour: 0x8a7660, size: [0.07, 0.13], speed: [0.8, 1.8], life: [0.4, 0.7], up: 0.25, gravity: 1, shape: 'puff', opacity: 0.7, seed: 9 }));
  const front = c.ugluk.position(b.bash).addScaledVector(c.ugluk.forwardAt(b.bash), 0.5).setY(0.45);
  ctx.add(new Burst(ctx.root, { count: 14, at: front, start: b.bash, colour: 0xffe0a0, size: [0.02, 0.04], speed: [2, 4], life: [0.15, 0.35], up: 0.5, glow: true, shard: true, seed: 10 }));
  bouncingStars(ctx, c, b, 'ricochet');
}

// ---------------------------------------------------------------------------------------------
// 5. AAA: an iron skin

function ironSkin(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const material = skinMaterial({ colour: STEEL, pattern: 'plates', rim: 1.6, inflate: 0.018 });
  const shell = skin(c.ugluk, material);
  const pool = groundQuad(ctx.root, 2.2, additive(STEEL, ringTexture(0.5, 0.35)), 0.04);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.88, 6, 1, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a3e44, transparent: true, depthWrite: false }));
  rim.rotation.x = -Math.PI / 2;
  rim.renderOrder = 2;
  const rimGlow = new THREE.Mesh(rim.geometry, additive(STEEL));
  rimGlow.rotation.x = -Math.PI / 2;
  rimGlow.renderOrder = 3;
  ctx.root.add(rim, rimGlow);
  ctx.each((t) => {
    shell.pose();
    const g = lasting(t, b.start, b.end, 0.3, 0.35);
    const age = t - b.start;
    const u = material.uniforms;
    u.time.value = t;
    // Plates close up him from his feet as it comes; a flash runs over him at the bash; it peels away down him as it ends.
    const closing = age >= 0 && age < 0.45;
    const peeling = t >= b.end - 0.35 && t < b.end;
    u.sweep.value = closing ? -0.1 + age * 4 : peeling ? 1.6 - ((t - (b.end - 0.35)) / 0.35) * 1.8 : t >= b.bash && t < b.bash + 0.35 ? (t - b.bash) * 5 : -9;
    u.fill.value = 0.35 + 0.4 * kick(t - b.bash, 0.4, 0.1);
    u.opacity.value = g * (0.75 + 0.1 * Math.sin(t * 3)) + 1.2 * kick(t - b.bash, 0.35, 0.08);
    const p = c.ugluk.position(t);
    pool.visible = rim.visible = rimGlow.visible = g > 0.001;
    pool.position.set(p.x, 0.04, p.z);
    rim.position.set(p.x, 0.044, p.z);
    rimGlow.position.set(p.x, 0.046, p.z);
    (pool.material as THREE.MeshBasicMaterial).opacity = 0.22 * g + 0.5 * kick(t - b.bash, 0.4, 0.1);
    rim.material.opacity = 0.8 * g;
    rimGlow.material.opacity = g * (0.35 + 0.15 * Math.sin(t * 4)) + kick(t - b.bash, 0.35, 0.1);
    // Cold steel light on him while it lasts, flaring at the bash.
    const k = g * 0.9 + 6 * kick(t - b.bash, 0.35, 0.06) + 3 * kick(age, 0.4, 0.1);
    if (k > 0.01) {
      const light = ctx.light(0);
      light.position.copy(c.ugluk.chest(t)).add(new THREE.Vector3(0, 0.4, 0.4));
      light.color.setHex(0xdfe8ff);
      light.intensity = Math.max(light.intensity, k);
    }
  });
  // The bash: sparks off him where the shield strikes, the stars breaking, a hit-stop, a shake, a flash.
  const contact = c.ugluk.chest(b.bash).lerp(c.beregond.chest(b.bash), 0.4);
  const towards = c.beregond.chest(b.bash).sub(c.ugluk.chest(b.bash)).normalize();
  ctx.add(new Burst(ctx.root, { count: 26, at: contact, start: b.bash, colour: 0xfff2d0, size: [0.02, 0.05], speed: [3, 6], life: [0.2, 0.45], up: 0.5, gravity: 5, glow: true, shard: true, towards, spread: 1.4, seed: 11 }));
  ctx.add(new Glow(ctx.root, () => contact, (t) => 1.3 * kick(t - b.bash, 0.25, 0.08), 1.8, 0xffffff));
  ctx.add(new Ring(ctx.root, { at: c.ugluk.position(b.bash).setY(0.05), start: b.bash, seconds: 0.45, from: 0.5, to: 1.9, colour: STEEL, opacity: 1, width: 0.06, blending: THREE.AdditiveBlending, sides: 6 }));
  ctx.stop(b.bash, 0.09);
  ctx.shake(b.bash, 0.08);
  ctx.screen(b.bash, '#eef4ff', 0.16, 0.25);
  bouncingStars(ctx, c, b, 'shatter');
  // As it comes: sparks up him and a small shake; as it ends, grey flakes of iron fall off him.
  ctx.add(new Burst(ctx.root, { count: 18, at: c.ugluk.position(b.start).setY(0.3), start: b.start, colour: STEEL, size: [0.02, 0.04], speed: [1.5, 3], life: [0.3, 0.5], up: 1.6, gravity: 1, glow: true, shard: true, seed: 12 }));
  ctx.shake(b.start + 0.1, 0.03);
  ctx.add(new Burst(ctx.root, { count: 22, at: c.ugluk.chest(b.end - 0.2), start: b.end - 0.3, colour: 0x8a9098, size: [0.03, 0.06], speed: [0.6, 1.4], life: [0.4, 0.7], up: 0.3, gravity: 8, shard: true, stagger: 0.25, seed: 13 }));
}

// ---------------------------------------------------------------------------------------------

export default decision<Beats, K>({
  id: 'stun-immune',
  title: 'Stun immunity',
  today: "Nothing on the board: only a small shield icon on the unit's label. A stun that bounces off looks like a plain hit, so you can't tell it was ever stunned at.",
  scene: "Uglúk's Bred for war makes him immune to stuns for 3 s and raises his Attack Speed. Beregond's Shield bash lands on him and its stun doesn't take; Uglúk keeps shooting, and then the immunity wears off.",
  units: {
    beregond: { unit: 'beregond', team: 'A', col: 3, row: 3 },
    ugluk: { unit: 'ugluk', team: 'B', col: 3, row: 4 },
  },
  duration: 5,

  base(ctx, c) {
    c.beregond.face = c.ugluk;
    c.ugluk.face = c.beregond;
    const start = windUp(ctx, c.ugluk, 0.25, 0.4, 0xd04a2a);
    const end = start + 3;
    // His Attack Speed buff, as the game draws it today: its ring under him.
    todayRing(ctx, c.ugluk, start, start + 4, 0xffd34d, 0.86);
    // His shots, faster while buffed: an arrow each, as the game draws them.
    for (const [t, speed] of [
      [1.2, 1.25],
      [1.95, 1.25],
      [2.7, 1.25],
      [3.45, 1.25],
      [4.35, 1],
    ] as const) {
      const loose = t + 0.2 / speed;
      const lands = loose + 0.12;
      c.ugluk.play(t, 'attack', speed);
      c.ugluk.play(t + (c.ugluk.copy.lengths?.attack ?? 0.7) / speed, 'idle');
      ctx.add(new Arrow(ctx.root, new Flight(c.ugluk.hand(loose), c.beregond.chest(lands), loose, lands), { shaft: 0x5a4a44, head: 0x9a9a9a, streakColour: 0xd04a2a, streakOpacity: 0.7, streakLength: 1.2, streakWidth: 0.03 }));
      c.beregond.hit(lands, c.ugluk.position(lands), 0.6);
      c.beregond.damage(lands, 0.05);
      ctx.number(c.beregond, lands, '50', NUMBER_COLOURS.physical);
    }
    // Beregond's Shield bash: its blow lands, and its stun doesn't.
    const bash = windUp(ctx, c.beregond, 1.45, 0.4, 0xdfe6f0);
    strike(ctx, c.beregond, c.ugluk, bash, 0.12, 2);
    swing(ctx, c.beregond, c.ugluk, 2.75, 0.06);
    swing(ctx, c.beregond, c.ugluk, 4.0, 0.06);
    return { start, end, bash };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      // The label's icon, standing in for the label: a small shield with a tick over his bar.
      const icon = glowSprite(ctx.root, 0xffffff, { map: immuneIcon(), blending: THREE.NormalBlending, order: 13, depthTest: false });
      ctx.each((t) => {
        icon.visible = t >= b.start && t < b.end;
        if (!icon.visible) return;
        c.ugluk.bar(t, icon.position).add(new THREE.Vector3(-0.42, 0.17, 0));
        icon.scale.setScalar(0.2);
        icon.material.opacity = 1;
      });
    },
  },

  options: [
    {
      id: 'shield-pip',
      name: 'Shield overhead',
      blurb:
        "The label's own shield-and-tick, big and turning over his head where stun stars would circle. The bash rings it like a bell, and the stars that come are thrown off. Plain, and it says the same thing the label does.",
      build: shieldPip,
    },
    {
      id: 'white-hand',
      name: 'White Hand',
      blurb:
        "Saruman's White Hand stamped on the ground under him, fingers towards his foe. As the bash lands the hand rises before him, palm out, and the stars break on it. Isengard's own mark, for an Isengard ability.",
      build: whiteHand,
    },
    {
      id: 'fury',
      name: 'Battle fury',
      blurb:
        'Heat beats in him like a heart and steam rises off his shoulders while it lasts. The bash makes him flare and shove heat out, and the stars go up in smoke. Says he is too wild to stun, with nothing added to the ground.',
      build: fury,
    },
    {
      id: 'stakes',
      name: 'Dug in',
      blurb:
        'A ring of iron-shod stakes slams into the ground round him, as if he were dug in, and sinks as it ends. They shudder and spark at the bash, and the stars are thrown off. Reads at any distance from its shape.',
      build: stakes,
    },
    {
      id: 'iron-skin',
      name: 'Iron skin',
      aaa: true,
      blurb:
        'AAA: riveted iron plates close up his body from the feet, with a steel hex and cold light round him. The bash flashes across the plates with sparks, a hit-stop, a shake and a flash, and the stars shatter; as it ends the plates peel away down him in flakes.',
      build: ironSkin,
    },
  ],
});
