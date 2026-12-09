// Pieces the heal, lifesteal and untargetable decisions share: a health bar that fills over time
// rather than jumping, a point on a unit's health bar, and a few shapes (a leaf, a plus) drawn with
// a dark outline so they read on the pale stone. Each is a pure function of the scene's time.

import * as THREE from 'three';
import { NOISE_GLSL, easeOut } from '../kit.js';
import type { Actor, Ctx, View } from '../stage.js';

/**
 * A close-up over `points` from the game camera's angle, as the page frames one, but `d` back and
 * aimed `lift` higher, so the bars and numbers over units on the far row stay in the picture.
 */
export function viewOver(points: readonly THREE.Vector3[], d: number, lift = 0.5): View {
  const c = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length);
  return { position: [c.x, 0.5 + lift + d * 0.66, c.z + d * 0.75], target: [c.x, 0.5 + lift, c.z] };
}

/** The width of a health bar, as stage.ts draws it. */
export const BAR_WIDTH = 1.05;

/**
 * Gives `actor` `amount` of health from `t`: at once for `seconds` 0, as the game does, or filling
 * over `seconds`, fast then slower. Call it in time order with the actor's other bar changes.
 */
export function fillHealth(actor: Actor, t: number, amount: number, seconds: number): void {
  if (seconds <= 0) {
    actor.heal(t, amount);
    return;
  }
  const steps = Math.max(2, Math.round(seconds * 30));
  let given = 0;
  for (let k = 1; k <= steps; k++) {
    const want = amount * easeOut(k / steps);
    actor.heal(t + ((k - 1) / steps) * seconds, want - given);
    given = want;
  }
}

/** The camera's right, along the screen, for placing things along a health bar. */
export function cameraRight(ctx: Ctx, out = new THREE.Vector3()): THREE.Vector3 {
  ctx.camera.updateMatrixWorld();
  return out.setFromMatrixColumn(ctx.camera.matrixWorld, 0).normalize();
}

/** The point at `x` (0 its left end, 1 its right) along `actor`'s health bar at `t`. */
export function barPoint(ctx: Ctx, actor: Actor, t: number, x: number, out = new THREE.Vector3()): THREE.Vector3 {
  actor.bar(t, out);
  return out.addScaledVector(cameraRight(ctx), (x - 0.5) * BAR_WIDTH);
}

/** Where the health in `actor`'s bar ends at `t`, from 0 to 1 of the bar. */
export function healthEnd(actor: Actor, t: number): number {
  const b = actor.barAt(t);
  return b.hp / Math.max(1, b.hp + b.shield);
}

/** A sprite drawn over the health bars, for a flash or a glint on one. */
export function barSprite(parent: THREE.Object3D, colour: number, map: THREE.Texture | null, blending: THREE.Blending = THREE.AdditiveBlending): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: colour, transparent: true, blending, depthTest: false, depthWrite: false }));
  sprite.renderOrder = 14;
  sprite.visible = false;
  parent.add(sprite);
  return sprite;
}

/** A leaf, flat, pointing up its y axis, a unit long: athelas, kingsfoil. */
export const LEAF = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.lineTo(0.2, -0.22);
  s.lineTo(0.26, 0.05);
  s.lineTo(0.14, 0.32);
  s.lineTo(0, 0.5);
  s.lineTo(-0.14, 0.32);
  s.lineTo(-0.26, 0.05);
  s.lineTo(-0.2, -0.22);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025);
})();

/** A plus, a unit across, in its xy plane: the heal numbers' sign as a shape. */
export const PLUS = (() => {
  const a = 0.18;
  const s = new THREE.Shape();
  const pts: [number, number][] = [
    [-a, 0.5], [a, 0.5], [a, a], [0.5, a], [0.5, -a], [a, -a], [a, -0.5], [-a, -0.5], [-a, -a], [-0.5, -a], [-0.5, a], [-a, a],
  ];
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.11);
})();

/**
 * Instanced copies of a shape with a dark outline behind each (an inverted hull), so a pale piece
 * reads on pale stone. `place(i)` gives each copy's matrix, or null to hide it.
 */
export class Outlined {
  readonly body: THREE.InstancedMesh;
  readonly outline: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly grow = new THREE.Matrix4();
  constructor(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    readonly count: number,
    material: THREE.Material,
    o: { outline?: number; width?: number } = {},
  ) {
    this.body = new THREE.InstancedMesh(geometry, material, count);
    this.outline = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color: o.outline ?? 0x14100c, side: THREE.BackSide, transparent: true, opacity: 0.85, depthWrite: false }), count);
    this.grow.makeScale(1 + (o.width ?? 0.22), 1 + (o.width ?? 0.22), 1 + (o.width ?? 0.22) * 2);
    for (const mesh of [this.body, this.outline]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      parent.add(mesh);
    }
    this.outline.renderOrder = 5;
  }
  place(f: (i: number, out: THREE.Matrix4) => THREE.Matrix4 | null): void {
    let any = false;
    for (let i = 0; i < this.count; i++) {
      const m = f(i, this.m);
      if (m === null) {
        this.body.setMatrixAt(i, this.zero);
        this.outline.setMatrixAt(i, this.zero);
        continue;
      }
      any = true;
      this.body.setMatrixAt(i, m);
      this.outline.setMatrixAt(i, this.m.clone().multiply(this.grow));
    }
    this.body.visible = this.outline.visible = any;
    this.body.instanceMatrix.needsUpdate = this.outline.instanceMatrix.needsUpdate = true;
  }
}

/** A ribbon of light along a tube, drawn from `tail` to `head` (0 to 1 along its uv's x), flickering, brightest at its head. */
export function streamMaterial(colour: number, core = 0xffffff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, head: { value: 0 }, tail: { value: 0 }, colour: { value: new THREE.Color(colour) }, core: { value: new THREE.Color(core) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float head; uniform float tail; uniform vec3 colour; uniform vec3 core;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      ${NOISE_GLSL}
      void main() {
        float u = vUv.x;
        if (u > head || u < tail) discard;
        float tip = smoothstep(head - 0.25, head, u);
        float back = smoothstep(tail, tail + 0.3, u);
        float n = noise3(vec3(u * 14.0 - time * 9.0, vUv.y * 6.2831, 0.0));
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float k = (0.5 + 0.9 * n) * back * (0.6 + 1.6 * tip) * (0.35 + 0.65 * facing);
        gl_FragColor = vec4(mix(colour, core, tip * 0.8 + facing * 0.3) * k, 1.0);
      }`,
  });
}
