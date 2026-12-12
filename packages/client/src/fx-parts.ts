import * as THREE from 'three';
import { clamp01 } from './easing.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOARD_EXTENT } from './layout.js';
import { EFFECTS } from './look.js';

export class Layer {
  readonly mesh: THREE.InstancedMesh;
  private readonly alpha: THREE.InstancedBufferAttribute | null;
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

  extra(name: string, size: number): THREE.InstancedBufferAttribute {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * size), size);
    this.mesh.geometry.setAttribute(name, attribute);
    this.extras.push(attribute);
    return attribute;
  }

  get next(): number {
    return this.count;
  }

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

export const NOISE_GLSL = `
  float fxHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float fxNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fxHash(i), fxHash(i + vec3(1, 0, 0)), f.x), mix(fxHash(i + vec3(0, 1, 0)), fxHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(fxHash(i + vec3(0, 0, 1)), fxHash(i + vec3(1, 0, 1)), f.x), mix(fxHash(i + vec3(0, 1, 1)), fxHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fxFbm(vec3 p) { return 0.55 * fxNoise(p) + 0.3 * fxNoise(p * 2.03 + 3.1) + 0.15 * fxNoise(p * 4.1 + 7.7); }`;

export class CurveRibbon {
  readonly a = new THREE.Vector3();
  readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();

  constructor(private readonly lines: Layer) {}

  bend(swing: number, arc: number, side: number): this {
    this.d.subVectors(this.b, this.a).cross(UP);
    if (this.d.lengthSq() < 1e-6) this.d.set(1, 0, 0);
    this.d.normalize().multiplyScalar(swing * side);
    this.c.addVectors(this.a, this.b).multiplyScalar(0.5).add(this.d);
    this.c.y += arc;
    this.c.multiplyScalar(2).addScaledVector(this.a, -0.5).addScaledVector(this.b, -0.5);
    return this;
  }

  point(u: number, out: THREE.Vector3): THREE.Vector3 {
    const v = 1 - u;
    return out.copy(this.a).multiplyScalar(v * v).addScaledVector(this.c, 2 * v * u).addScaledVector(this.b, u * u);
  }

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

export function paint(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options });
}

export function light(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...options });
}

export function shade(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false });
}

export function faceted(options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.75, metalness: 0, ...options });
}

export function flatOn(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  return geometry.rotateX(-Math.PI / 2);
}

export function glowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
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

export function live(effect: { start: number; end: number }, time: number): boolean {
  return effect.start <= time && time < effect.end;
}

export function through(effect: { start: number; end: number }, time: number): number {
  return (time - effect.start) / (effect.end - effect.start);
}
