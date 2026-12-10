// Summon pit: the look picked for summons, From the pits, has the grunts come up out of the ground
// at their hexes. This decision puts five ways of opening and shutting that pit side by side, on the
// same scene as the summons decision: the first is the pick as it stands.

import * as THREE from 'three';
import { stoneTiles } from '../../../src/tiles.js';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, groundQuad, hash, kick, smooth, NOISE_GLSL } from '../kit.js';
import type { Actor, Ctx } from '../stage.js';
import { DUST, EMBER, R, SHAFT, SUMMON, back, corners, fromThePits, holeMaterial, lavaMaterial, reveal, seamsTexture, tileAt, wallMaterial, type Beats, type K } from './summon.js';

/** The tile's own colour and stone shading, for pieces of the tile that move. */
function stoneOf(ctx: Ctx, at: THREE.Vector3): { tile: THREE.Color; stone: THREE.MeshStandardMaterial } {
  const tile = tileAt(ctx, at).colour.multiplyScalar(0.82);
  const stone = new THREE.MeshStandardMaterial({ color: tile.clone(), flatShading: true, transparent: true });
  stoneTiles(stone, R);
  return { tile, stone };
}

/** The hole through the board at a hex and the shaft of fire under it, drawn after the board and before the units. */
function shaftAt(ctx: Ctx, at: THREE.Vector3): (t: number, open: boolean) => void {
  const hole = new THREE.Mesh(new THREE.CircleGeometry(R, 6, Math.PI / 2).rotateX(-Math.PI / 2), holeMaterial());
  hole.position.set(at.x, 0.001, at.z);
  hole.renderOrder = -0.5;
  const walls = wallMaterial();
  walls.uniforms.heat!.value = 1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(R, R, SHAFT, 6, 6, true), walls);
  shaft.position.set(at.x, -SHAFT / 2, at.z);
  shaft.renderOrder = -0.4;
  const lava = lavaMaterial();
  const fire = new THREE.Mesh(new THREE.CircleGeometry(R, 6, Math.PI / 2), lava);
  fire.rotation.x = -Math.PI / 2;
  fire.position.set(at.x, -SHAFT + 0.01, at.z);
  fire.renderOrder = -0.4;
  const lip = new THREE.Mesh(new THREE.RingGeometry(R * 0.88, R * 1.01, 6, 1, Math.PI / 2).rotateX(-Math.PI / 2), additive(0xff8a3a));
  lip.position.set(at.x, 0.015, at.z);
  lip.renderOrder = 3;
  ctx.root.add(hole, shaft, fire, lip);
  return (t, open) => {
    hole.visible = shaft.visible = fire.visible = lip.visible = open;
    walls.uniforms.time!.value = t;
    lava.uniforms.time!.value = t;
    lip.material.opacity = 0.7;
  };
}

/** The hex's seams glowing: quickening before it splits, then white-hot where it has shut, cooling. */
function seams(ctx: Ctx, at: THREE.Vector3, opens: number, shuts: number, texture: THREE.Texture): void {
  const quad = groundQuad(ctx.root, 2 * R * 1.04, additive(0xff7a2a, texture), 0.012);
  const hot = new THREE.Color(0xffe0a0);
  const cool = new THREE.Color(0xb02008);
  ctx.each((t) => {
    const before = t < opens ? smooth((t - (opens - 0.45)) / 0.45) * (0.7 + 0.3 * Math.sin(t * (30 + 40 * Math.max(0, t - opens + 0.45)))) : 0;
    const after = t >= shuts ? 1 - smooth((t - shuts) / 1.3) : 0;
    quad.visible = before > 0.01 || after > 0.01;
    if (!quad.visible) return;
    quad.position.set(at.x, 0.012, at.z);
    const m = quad.material as THREE.MeshBasicMaterial;
    m.color.copy(cool).lerp(hot, t < opens ? 0.35 * before : after * after);
    m.opacity = Math.max(before, Math.min(1, after * 1.3));
  });
}

/** Firelight at a hex, at the height and strength `f` gives, or none. */
function firelight(ctx: Ctx, i: number, at: THREE.Vector3, f: (t: number) => { k: number; y: number }): void {
  const light = ctx.light(i as 0 | 1);
  ctx.each((t) => {
    const { k, y } = f(t);
    if (k <= 0.01) return;
    light.position.set(at.x, y, at.z);
    light.color.setHex(0xff6a2a);
    light.intensity = Math.max(light.intensity, k * (0.88 + 0.12 * Math.sin(t * 23 + i)));
  });
}

/** The grunt hidden in the shaft until `start`, then up out of it in a leap and down onto its hex. Returns when it lands. */
function leap(ctx: Ctx, g: Actor, b: Beats, start: number, o: { climb?: number; drop?: number; apex?: number; from?: number } = {}): number {
  const climb = o.climb ?? 0.3;
  const drop = o.drop ?? 0.18;
  const apex = o.apex ?? 0.4;
  const from = o.from ?? -SHAFT;
  reveal(g, b, (t) => (t < start - 0.05 ? 0 : 1));
  ctx.each((t) => {
    const x = t - start;
    if (x < 0) g.group.position.y += from;
    else if (x < climb) g.group.position.y += from + (apex - from) * easeOut(x / climb);
    else if (x < climb + drop) g.group.position.y += apex * (1 - easeIn((x - climb) / drop));
  });
  return start + climb + drop;
}

/** Glowing from the fire, cooling once it has landed. */
function hot(g: Actor, from: number, lands: number, k = 0.6): void {
  g.tint = (t) => {
    const x = t < from ? 0 : k * (1 - smooth((t - lands) / 1));
    return x > 0.001 ? { colour: 0xff5a1a, k: x } : null;
  };
}

interface Slab {
  /** Turns the slab on its hinge, positive taking its free edge down, and moves the hinge up and out. */
  place(angle: number, lift?: number, out?: number): void;
  show(visible: boolean): void;
}

/**
 * A piece of the tile: a polygon of its top in the tile's own coordinates (x, z), as thick as the
 * tile, hinged on the edge from `a` to `b`. Its stone matches the tile's, as the tile shader reads
 * the tile's own coordinates.
 */
function slab(ctx: Ctx, at: THREE.Vector3, points: readonly THREE.Vector2[], a: THREE.Vector2, b: THREE.Vector2, material: THREE.Material): Slab {
  const thick = 0.12;
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.y))), { depth: thick, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -thick, 0);
  const hinge = new THREE.Vector3((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
  geometry.translate(-hinge.x, 0, -hinge.z);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -0.4;
  const pivot = new THREE.Object3D();
  pivot.add(mesh);
  pivot.visible = false;
  ctx.root.add(pivot);
  const axis = new THREE.Vector3(b.x - a.x, 0, b.y - a.y).normalize();
  const centre = points.reduce((s, p) => s.add(new THREE.Vector3(p.x, 0, p.y)), new THREE.Vector3()).divideScalar(points.length).sub(hinge);
  const sign = centre.clone().applyAxisAngle(axis, 0.5).y < 0 ? 1 : -1;
  const outward = new THREE.Vector3(hinge.x, 0, hinge.z).normalize();
  return {
    place(angle, lift = 0, out = 0) {
      pivot.quaternion.setFromAxisAngle(axis, sign * angle);
      pivot.position.set(at.x + hinge.x + outward.x * out, lift, at.z + hinge.z + outward.z * out);
    },
    show(visible) {
      pivot.visible = visible;
    },
  };
}

/** The ground's answer as a pit shuts: dust out from under it, sparks from the seams, steam, a small shake. */
function slam(ctx: Ctx, at: THREE.Vector3, t: number, i: number): void {
  ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: t, seconds: 0.45, from: 0.5, to: 1.35, colour: 0xd8c4a0, opacity: 0.8, width: 0.1, sides: 6 }));
  ctx.add(new Burst(ctx.root, { count: 12, at: at.clone().setY(0.06), start: t, colour: DUST, size: [0.08, 0.15], speed: [1.2, 2.4], life: [0.4, 0.7], up: 0.2, gravity: 1, shape: 'puff', opacity: 0.7, seed: 10 + i }));
  ctx.add(new Burst(ctx.root, { count: 16, at: at.clone().setY(0.05), start: t, colour: 0xffc060, size: [0.015, 0.035], speed: [1.5, 3], life: [0.25, 0.5], up: 1.2, gravity: 6, glow: true, seed: 30 + i }));
  ctx.add(new Burst(ctx.root, { count: 12, at: at.clone().setY(0.08), start: t + 0.1, colour: 0x6a5e58, size: [0.12, 0.22], speed: [0.4, 0.9], life: [0.9, 1.4], up: 0.7, gravity: -0.8, shape: 'puff', opacity: 0.3, stagger: 0.9, seed: 70 + i }));
  ctx.shake(t, 0.035);
}

/** As a pit opens: fire and embers up out of it, and a burst of light. */
function burst(ctx: Ctx, at: THREE.Vector3, t: number, i: number): void {
  ctx.add(new Burst(ctx.root, { count: 24, at: at.clone().setY(0.05), start: t + 0.03, colour: 0xffa040, size: [0.02, 0.05], speed: [1.5, 3.5], life: [0.4, 0.9], up: 3, gravity: 1, glow: true, stagger: 0.3, seed: 60 + i }));
  ctx.add(new Glow(ctx.root, () => at.clone().setY(0.2), (s) => 0.9 * kick(s - t, 0.3, 0.06), 1.8, 0xff7a30));
}

/** Gothmog's call, which every pit shares: a shake, a hit-stop and a flash of fire as the ground breaks. */
function call(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  ctx.shake(b.arrive, 0.07);
  ctx.stop(b.arrive + 0.02, 0.06);
  ctx.screen(b.arrive, '#ff8a40', 0.12, 0.3);
  ctx.add(new Ring(ctx.root, { at: c.gothmog.position(b.arrive).setY(0.05), start: b.arrive, seconds: 0.5, from: 0.4, to: 2.4, colour: EMBER, opacity: 0.9, width: 0.05, blending: THREE.AdditiveBlending, sides: 6 }));
}

// ---------------------------------------------------------------------------------------------
// 2. Heaved crater: the six wedges shoved up and apart

function crater(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const texture = seamsTexture();
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const opens = b.arrive + i * 0.08;
    const lands = leap(ctx, g, b, opens + 0.1, { climb: 0.3, drop: 0.2, apex: 0.5 });
    const settles = lands - 0.15;
    const { stone } = stoneOf(ctx, at);
    const cs = corners(R * 0.985);
    const wedges = cs.map((a, k) => slab(ctx, at, [new THREE.Vector2(0, 0), a, cs[(k + 1) % 6]!], a, cs[(k + 1) % 6]!, stone));
    const shaft = shaftAt(ctx, at);
    hot(g, opens, lands);
    ctx.each((t) => {
      const open = t >= opens && t < lands;
      shaft(t, open);
      // Shoved up with a jolt, trembling as the fire pushes under them, then dropped back flat.
      const up = back(Math.min(1, Math.max(0, (t - opens) / 0.16)), 2) * (1 - easeIn(Math.min(1, Math.max(0, (t - settles) / 0.15))));
      wedges.forEach((w, k) => {
        w.show(open);
        const tremble = 0.04 * Math.sin(t * 47 + k * 1.7) * up;
        w.place(-(0.72 + tremble) * up, 0.1 * up, 0.14 * up);
      });
    });
    seams(ctx, at, opens, lands, texture);
    firelight(ctx, i, at, (t) => ({ k: t >= opens && t < lands ? 7 : 2 * (t >= lands ? 1 - smooth((t - lands) / 1.2) : 0), y: t < lands ? -0.4 : 0.4 }));
    burst(ctx, at, opens, i);
    slam(ctx, at, lands, i);
    g.barShown = (t) => t >= lands;
  });
  call(ctx, c, b);
}

// ---------------------------------------------------------------------------------------------
// 3. Fissure: the hex tears in two along a jagged line, both halves tipping into the chasm

/** The tear across the hex, corner to corner along z, jagged. */
function tear(): THREE.Vector2[] {
  const points: THREE.Vector2[] = [];
  for (let j = 0; j <= 8; j++) {
    const z = R * 0.985 * (1 - (2 * j) / 8);
    const x = j === 0 || j === 8 ? 0 : (hash(j, 3) - 0.5) * 0.22;
    points.push(new THREE.Vector2(x, z));
  }
  return points;
}

function tearTexture(line: readonly THREE.Vector2[]): THREE.CanvasTexture {
  return canvasTexture(256, (g, s) => {
    const scale = s / (2 * R * 1.04);
    const c = s / 2;
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = '#fff';
    g.shadowBlur = 12;
    g.lineWidth = 7;
    g.beginPath();
    line.forEach((p, k) => (k === 0 ? g.moveTo(c + p.x * scale, c + p.y * scale) : g.lineTo(c + p.x * scale, c + p.y * scale)));
    g.stroke();
    // Hairline branches off the tear, and the rim.
    g.lineWidth = 3;
    line.slice(2, 7).forEach((p, k) => {
      const side = k % 2 === 0 ? 1 : -1;
      g.beginPath();
      g.moveTo(c + p.x * scale, c + p.y * scale);
      g.lineTo(c + (p.x + side * 0.28) * scale, c + (p.y + (hash(k, 9) - 0.5) * 0.3) * scale);
      g.stroke();
    });
    g.lineWidth = 5;
    g.beginPath();
    corners(R * 0.96).forEach((p, k) => (k === 0 ? g.moveTo(c + p.x * scale, c + p.y * scale) : g.lineTo(c + p.x * scale, c + p.y * scale)));
    g.closePath();
    g.stroke();
  });
}

function fissure(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const line = tear();
  const texture = tearTexture(line);
  const cs = corners(R * 0.985);
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const opens = b.arrive + i * 0.08;
    const lands = leap(ctx, g, b, opens + 0.14, { climb: 0.32, drop: 0.18, apex: 0.45 });
    const shuts = lands - 0.12;
    const { stone } = stoneOf(ctx, at);
    const right = slab(ctx, at, [...line, cs[2]!, cs[1]!], cs[1]!, cs[2]!, stone);
    const left = slab(ctx, at, [...line, cs[4]!, cs[5]!], cs[4]!, cs[5]!, stone);
    const shaft = shaftAt(ctx, at);
    hot(g, opens, lands);
    ctx.each((t) => {
      const open = t >= opens && t < lands;
      shaft(t, open);
      // Torn apart, grinding: the halves drop in a jerk, then swing back up and slam together.
      const x = Math.min(1, Math.max(0, (t - opens) / 0.18));
      const jerk = x < 0.5 ? 0.6 * easeOut(x / 0.5) : 0.6 + 0.4 * easeIn((x - 0.5) / 0.5);
      const angle = 1.0 * jerk * (1 - easeIn(Math.min(1, Math.max(0, (t - shuts) / 0.12))));
      for (const half of [right, left]) {
        half.show(open);
        half.place(angle);
      }
    });
    seams(ctx, at, opens, lands, texture);
    firelight(ctx, i, at, (t) => ({ k: t >= opens && t < lands ? 7 : 2 * (t >= lands ? 1 - smooth((t - lands) / 1.2) : 0), y: t < lands ? -0.4 : 0.4 }));
    burst(ctx, at, opens, i);
    slam(ctx, at, lands, i);
    g.barShown = (t) => t >= lands;
  });
  call(ctx, c, b);
}

// ---------------------------------------------------------------------------------------------
// 4. Fire lift: the whole tile sinks into the fire and comes back up with the grunt on it

function lift(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const texture = seamsTexture();
  const bottom = -(SHAFT - 0.22);
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const opens = b.arrive + i * 0.08;
    const sank = opens + 0.3;
    const rises = opens + 0.42;
    const rise = 0.5;
    const lands = rises + rise;
    const { stone } = stoneOf(ctx, at);
    const geometry = new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.16, 6, 1).translate(0, -0.08, 0);
    const tile = new THREE.Mesh(geometry, stone);
    tile.renderOrder = -0.4;
    tile.visible = false;
    ctx.root.add(tile);
    const shaft = shaftAt(ctx, at);
    /** The top of the tile: dropping, at the bottom in the fire, then up past the ground and back down onto it. */
    const level = (t: number) => {
      if (t < sank) return bottom * easeIn(Math.max(0, (t - opens) / (sank - opens)));
      if (t < rises) return bottom;
      return bottom * (1 - back(Math.min(1, (t - rises) / rise), 1.4));
    };
    reveal(g, b, (t) => (t < sank ? 0 : 1));
    g.barShown = (t) => t >= lands;
    hot(g, sank, lands, 0.7);
    ctx.each((t) => {
      const open = t >= opens && t < lands;
      shaft(t, open);
      tile.visible = open;
      const y = level(t);
      tile.position.set(at.x, y, at.z);
      if (t < lands) g.group.position.y += y;
    });
    seams(ctx, at, opens, lands, texture);
    firelight(ctx, i, at, (t) => ({ k: t >= opens && t < lands ? 7 : 2 * (t >= lands ? 1 - smooth((t - lands) / 1.2) : 0), y: t < lands ? Math.min(0.4, level(t) + 0.6) : 0.4 }));
    burst(ctx, at, opens, i);
    // Fire licking up round the tile's edges as it comes.
    ctx.add(new Burst(ctx.root, { count: 26, at: at.clone().setY(-0.7), start: rises, colour: 0xff7a2a, size: [0.08, 0.16], speed: [0.9, 1.7], life: [0.35, 0.6], up: 3.2, gravity: -3, drag: 0.5, glow: true, opacity: 0.8, stagger: rise - 0.1, seed: 80 + i }));
    slam(ctx, at, lands, i);
  });
  call(ctx, c, b);
}

// ---------------------------------------------------------------------------------------------
// 5. Eruption: no pit to see, a column of fire bursts up out of the hex and the grunt is in it

function flameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, k: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float k;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float a = vUv.x * 6.2831853;
        float n = fbm3(vec3(cos(a) * 1.4, sin(a) * 1.4, vUv.y * 3.0 - time * 5.0));
        float tongue = smoothstep(1.0, 0.15, vUv.y + (n - 0.5) * 0.7);
        float body = smoothstep(0.3, 0.6, n + 0.35 * (1.0 - vUv.y));
        vec3 col = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.85, 0.5), smoothstep(0.55, 0.9, n * (1.3 - vUv.y)));
        gl_FragColor = vec4(col, k * tongue * body);
      }`,
  });
}

function eruption(ctx: Ctx, c: Record<K, Actor>, b: Beats): void {
  const texture = seamsTexture();
  b.grunts.forEach((g, i) => {
    const at = g.position(b.arrive);
    const opens = b.arrive + i * 0.06;
    const up = 0.3;
    const lands = opens + up;
    const material = flameMaterial();
    const column = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.85, 2.6, 12, 1, true).translate(0, 1.3, 0), material);
    column.renderOrder = 3;
    column.visible = false;
    ctx.root.add(column);
    // Up through the floor inside the fire: the board hides what is still under it.
    reveal(g, b, (t) => (t < opens + 0.04 ? 0 : 1));
    g.barShown = (t) => t >= lands;
    hot(g, opens, lands + 0.2, 1);
    ctx.each((t) => {
      const x = t - opens;
      if (x < up) g.group.position.y += -0.9 * (1 - easeOut(Math.max(0, x / up)));
      // Bursts up tall, roars, then falls back into the ground.
      const grow = easeOut(Math.min(1, Math.max(0, x / 0.1)));
      const fall = smooth((x - 0.35) / 0.3);
      const k = x < 0 ? 0 : grow * (1 - fall);
      column.visible = k > 0.01;
      if (!column.visible) return;
      column.position.set(at.x, 0, at.z);
      column.scale.set(1 + 0.15 * fall, Math.max(0.05, grow * (1 - 0.85 * fall)), 1 + 0.15 * fall);
      material.uniforms.time!.value = t;
      material.uniforms.k!.value = 1.1 * k;
    });
    seams(ctx, at, opens, opens + 0.05, texture);
    firelight(ctx, i, at, (t) => ({ k: 8 * kick(t - opens, 0.6, 0.05) + 1.5 * (t >= opens ? 1 - smooth((t - opens) / 1.4) : 0), y: 0.8 }));
    ctx.add(new Burst(ctx.root, { count: 30, at: at.clone().setY(0.1), start: opens, colour: 0xffa040, size: [0.02, 0.05], speed: [2, 4.5], life: [0.4, 0.9], up: 4, gravity: 2, glow: true, stagger: 0.2, seed: 60 + i }));
    ctx.add(new Burst(ctx.root, { count: 10, at: at.clone().setY(0.1), start: opens, colour: 0x3a2a22, size: [0.05, 0.1], speed: [2, 3.5], life: [0.4, 0.7], up: 1.2, gravity: 9, shard: true, seed: 50 + i }));
    ctx.add(new Glow(ctx.root, () => at.clone().setY(0.8), (t) => 1.2 * kick(t - opens, 0.5, 0.06), 2.6, 0xff7a30));
    ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.05), start: opens, seconds: 0.45, from: 0.5, to: 1.5, colour: 0xffa060, opacity: 0.9, width: 0.08, blending: THREE.AdditiveBlending, sides: 6 }));
    ctx.add(new Burst(ctx.root, { count: 12, at: at.clone().setY(0.3), start: opens + 0.45, colour: 0x6a5e58, size: [0.12, 0.22], speed: [0.4, 0.9], life: [0.9, 1.3], up: 0.9, gravity: -0.8, shape: 'puff', opacity: 0.3, stagger: 0.5, seed: 70 + i }));
  });
  call(ctx, c, b);
}

// ---------------------------------------------------------------------------------------------

const AAA = 'AAA: ';

export default decision<Beats, K>({
  ...SUMMON,
  id: 'pit',
  title: 'Summon pit',
  today: SUMMON.today,
  scene: `${SUMMON.scene} Five ways for From the pits, the look picked for summons, to open the ground and shut it again.`,
  options: [
    {
      id: 'rising-rock',
      name: 'Rising rock',
      aaa: true,
      blurb: `${AAA}the pick as it stands. The hex cracks along glowing seams, its six wedges fall away down a shaft of fire, the grunt rides the molten rock up, and the rock cools to a dark crust with glowing cracks that fades back into the tile.`,
      build(ctx, c, b) {
        fromThePits(ctx, c, b);
      },
    },
    {
      id: 'crater',
      name: 'Heaved crater',
      aaa: true,
      blurb: `${AAA}the fire shoves the hex's six wedges up and apart into a ring of tilted slabs, trembling over a glowing pit. The grunt leaps out of it, and the slabs drop back flat under its feet with a slam, the seams white-hot and cooling. The slabs stand up, so it reads even from the game's camera.`,
      build(ctx, c, b) {
        crater(ctx, c, b);
      },
    },
    {
      id: 'fissure',
      name: 'Fissure',
      aaa: true,
      blurb: `${AAA}the hex tears in two along one jagged line, and both halves tip down into a chasm of fire. The grunt leaps out of the gap and the halves grind back together, leaving a glowing scar that cools. One clean tear rather than six pieces.`,
      build(ctx, c, b) {
        fissure(ctx, c, b);
      },
    },
    {
      id: 'lift',
      name: 'Fire lift',
      aaa: true,
      blurb: `${AAA}the whole tile drops into a shaft of fire and comes back up carrying the grunt, with flames licking up round its edges. It punches up past the board and settles into place with a slam, its seams glowing and cooling.`,
      build(ctx, c, b) {
        lift(ctx, c, b);
      },
    },
    {
      id: 'eruption',
      name: 'Eruption',
      aaa: true,
      blurb: `${AAA}no pit to see: the seams flash, a roaring column of fire bursts up out of the hex, and the grunt rises up out of the ground inside it, glowing, as the column falls back. The shortest of the five: the column is gone in under a second, and there's no pit to read.`,
      build(ctx, c, b) {
        eruption(ctx, c, b);
      },
    },
  ],
});
