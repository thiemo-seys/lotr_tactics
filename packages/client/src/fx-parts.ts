// The pieces fx.ts draws the effects with: the instanced layers, and their materials and geometry
// (docs/viewer-spec.md section 5, Effects).

import * as THREE from 'three';
import { clamp01 } from './easing.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOARD_EXTENT } from './layout.js';
import { EFFECTS } from './look.js';

/**
 * One kind of piece: an instanced mesh whose instances are filled afresh each frame. With `alpha`,
 * each instance has its own opacity too, for pieces painted over the ground rather than added to it,
 * such as the side-coloured edges, which light added to pale stone would wash out.
 */
export class Layer {
  readonly mesh: THREE.InstancedMesh;
  private readonly alpha: THREE.InstancedBufferAttribute | null;
  /** Attributes of its own shader's, one value or vector an instance (`extra`). */
  private readonly extras: THREE.InstancedBufferAttribute[] = [];
  private count = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    readonly capacity: number,
    renderOrder = 0,
    alpha = false,
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    // Its instance colours exist from the start, so its shader is the one compiled for it.
    this.mesh.setColorAt(0, WHITE);
    this.mesh.count = 0;
    this.mesh.visible = false;
    if (alpha) {
      this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
      geometry.setAttribute('instanceAlpha', this.alpha);
      withInstanceAlpha(material);
    } else {
      this.alpha = null;
    }
  }

  begin(): void {
    this.count = 0;
  }

  /** Adds an attribute of `size` numbers an instance, `name` in the layer's shader: set slot `next` in it before its `put`. */
  extra(name: string, size: number): THREE.InstancedBufferAttribute {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * size), size);
    this.mesh.geometry.setAttribute(name, attribute);
    this.extras.push(attribute);
    return attribute;
  }

  /** The slot the next `put` fills, for its extra attributes; the capacity or more when it is full. */
  get next(): number {
    return this.count;
  }

  /** Adds an instance, if there is room: drawn with `matrix`, in `colour`, and for a layer with alpha at `opacity`. */
  put(matrix: THREE.Matrix4, colour: THREE.Color, opacity = 1): void {
    if (this.count >= this.capacity) return;
    this.mesh.setMatrixAt(this.count, matrix);
    this.mesh.setColorAt(this.count, colour);
    this.alpha?.setX(this.count, opacity);
    this.count++;
  }

  end(): void {
    const { mesh, count, alpha } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.clearUpdateRanges();
    mesh.instanceColor!.addUpdateRange(0, count * 3);
    mesh.instanceColor!.needsUpdate = true;
    if (alpha !== null) {
      alpha.clearUpdateRanges();
      alpha.addUpdateRange(0, count);
      alpha.needsUpdate = true;
    }
    for (const extra of this.extras) {
      extra.clearUpdateRanges();
      extra.addUpdateRange(0, count * extra.itemSize);
      extra.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

const WHITE = new THREE.Color(0xffffff);
export const UP = new THREE.Vector3(0, 1, 0);
export const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * Gives a basic material an opacity per instance, from the geometry's `instanceAlpha`: a small change
 * to its shader, with a cache key of its own, compiled once as the scene starts like the rest.
 */
export function withInstanceAlpha(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float instanceAlpha;\nvarying float vInstanceAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceAlpha = instanceAlpha;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceAlpha;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= vInstanceAlpha;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'instance-alpha';
}

/**
 * Fades a material out across the board's edge, over EFFECTS.shockwave.edgeFade, so a ring round an
 * area near a corner stops at the board rather than running over the arena. Its instances are placed
 * in the board's own frame (the group's), which is what the fade reads.
 */
export function withBoardFade(material: THREE.Material): void {
  const f = (n: number): string => n.toFixed(4);
  const fade = EFFECTS.shockwave.edgeFade / 2;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBoard;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvec4 boardPosition = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nboardPosition = instanceMatrix * boardPosition;\n#endif\nvBoard = boardPosition.xz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBoard;')
      .replace(
        '#include <opaque_fragment>',
        `vec2 pastBoard = abs(vBoard) - vec2(${f(BOARD_EXTENT.x)}, ${f(BOARD_EXTENT.z)});\ndiffuseColor.a *= 1.0 - smoothstep(${f(-fade)}, ${f(fade)}, max(pastBoard.x, pastBoard.y));\n#include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'board-fade';
}

/** GLSL: value noise in 3D and a few octaves of it, for light flowing through shells and columns (fx-shields.ts, fx-heals.ts). */
export const NOISE_GLSL = /* glsl */ `
  float fxHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float fxNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fxHash(i), fxHash(i + vec3(1, 0, 0)), f.x), mix(fxHash(i + vec3(0, 1, 0)), fxHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(fxHash(i + vec3(0, 0, 1)), fxHash(i + vec3(1, 0, 1)), f.x), mix(fxHash(i + vec3(0, 1, 1)), fxHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fxFbm(vec3 p) { return 0.55 * fxNoise(p) + 0.3 * fxNoise(p * 2.03 + 3.1) + 0.15 * fxNoise(p * 4.1 + 7.7); }`;

/**
 * A ribbon of light along a curve, drawn as a run of lines on a layer, as heals' and lifesteal's are
 * (fx-heals.ts, fx-lifesteal.ts): from `a` to `b`, which the caller sets, bending out to one side and
 * up at its middle (`bend`), and shown from `tail` to `head`, 0 at `a` and 1 at `b`, brightest and
 * widest at its head, flickering. It allocates nothing.
 */
export class CurveRibbon {
  readonly a = new THREE.Vector3();
  readonly b = new THREE.Vector3();
  /** The point it bends towards. */
  private readonly c = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();

  constructor(private readonly lines: Layer) {}

  /** Bends it so it passes through its middle moved `swing` out to the side `side` (1 or −1) and `arc` up. */
  bend(swing: number, arc: number, side: number): this {
    this.d.subVectors(this.b, this.a).cross(UP);
    if (this.d.lengthSq() < 1e-6) this.d.set(1, 0, 0);
    this.d.normalize().multiplyScalar(swing * side);
    this.c.addVectors(this.a, this.b).multiplyScalar(0.5).add(this.d);
    this.c.y += arc;
    this.c.multiplyScalar(2).addScaledVector(this.a, -0.5).addScaledVector(this.b, -0.5);
    return this;
  }

  /** The point `u` along it, from 0 at `a` to 1 at `b`, into `out`. */
  point(u: number, out: THREE.Vector3): THREE.Vector3 {
    const v = 1 - u;
    return out.copy(this.a).multiplyScalar(v * v).addScaledVector(this.c, 2 * v * u).addScaledVector(this.b, u * u);
  }

  /** Draws it from `tail` to `head` in `segments` lines `width` thick, in `colour`, its head's part in `core`, at `seconds` for its flicker. */
  draw(tail: number, head: number, segments: number, width: number, colour: number, core: number, seconds: number): void {
    for (let i = 0; i < segments; i++) {
      const u0 = Math.max(i / segments, tail);
      const u1 = Math.min((i + 1) / segments, head);
      if (u1 <= u0) continue;
      const tip = clamp01(1 - (head - u1) / 0.35) ** 2;
      const flicker = 0.85 + 0.15 * Math.sin(seconds * 20 + i * 1.7);
      this.point(u0, this.p);
      this.point(u1, this.p2);
      this.d.subVectors(this.p2, this.p);
      const length = this.d.length();
      if (length < 1e-4) continue;
      this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
      this.s.set(width * (0.6 + 0.6 * tip), length, width * (0.6 + 0.6 * tip));
      this.matrix.compose(this.d.copy(this.p).lerp(this.p2, 0.5), this.q, this.s);
      this.lines.put(this.matrix, this.colour.setHex(tip > 0.5 ? core : colour).multiplyScalar((0.5 + 1.1 * tip) * flicker));
    }
  }
}

/** Painted over what is behind, faded by instance: unlit, not writing depth. */
export function paint(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options });
}

/** Light on: additive, unlit, not writing depth, as glows and flashes are. */
export function light(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...options });
}

/** Darkening the ground by a colour: white leaves it as it is (premultiplied, so three.js allows MultiplyBlending). */
export function shade(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false });
}

/** Faceted and lit like the models, coloured by instance. */
export function faceted(options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.75, metalness: 0, ...options });
}

/** A geometry lying on the ground, from one drawn in the xy plane. */
export function flatOn(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  return geometry.rotateX(-Math.PI / 2);
}

/** A soft round spot, for glows, built in code so it needs no image or canvas. */
export function glowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      // As the study's gradient: bright at the heart, a soft falloff, nothing at the edge.
      const a = r >= 1 ? 0 : r < 0.25 ? 1 - r : r < 0.6 ? 0.75 - ((r - 0.25) / 0.35) * 0.57 : 0.18 * (1 - (r - 0.6) / 0.4);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** An arrow along +z, its tip at the origin's front: shaft, a metal head and fletching, in vertex colours. */
export function arrowGeometry(): THREE.BufferGeometry {
  const part = (geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry => {
    const g = geometry.toNonIndexed();
    const c = new THREE.Color(colour);
    const colours = new Float32Array(g.attributes.position!.count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    return g;
  };
  const shaft = new THREE.CylinderGeometry(0.022, 0.022, 0.7, 4).rotateX(Math.PI / 2);
  const head = new THREE.ConeGeometry(0.06, 0.16, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42);
  const fletch = new THREE.BoxGeometry(0.12, 0.006, 0.16).translate(0, 0, -0.3);
  const fletch2 = new THREE.BoxGeometry(0.006, 0.12, 0.16).translate(0, 0, -0.3);
  const merged = mergeGeometries([part(shaft, 0x6b4a2e), part(head, 0xffe08a), part(fletch, 0xe8e0d0), part(fletch2, 0xe8e0d0)])!;
  merged.computeVertexNormals();
  return merged;
}

/** A five-pointed star, centred, for stunned units. */
export function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.175);
}

/**
 * Colours a geometry's vertices from 1 to 0 along an axis, from `from` to `to` on it, for pieces of
 * light that fade along their length; the instance's colour multiplies it.
 */
export function fading(geometry: THREE.BufferGeometry, axis: 'x' | 'y', from: number, to: number): THREE.BufferGeometry {
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const v = axis === 'x' ? position.getX(i) : position.getY(i);
    const k = Math.max(0, Math.min(1, (v - to) / (from - to)));
    colours[3 * i] = colours[3 * i + 1] = colours[3 * i + 2] = k * k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** Whether an effect is live at `time`: from its start until its end. */
export function live(effect: { start: number; end: number }, time: number): boolean {
  return effect.start <= time && time < effect.end;
}

/** How far through an effect is at `time`, from 0 at its start to 1 at its end. */
export function through(effect: { start: number; end: number }, time: number): number {
  return (time - effect.start) / (effect.end - effect.start);
}
