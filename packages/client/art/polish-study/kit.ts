// What the polish study's options are built from: the effects study's pieces (bursts, glows,
// rings, flights, arrows, balls, ribbons) and a few more, each a pure function of the scene's time.
// No piece keeps state between frames, so scrubbing and looping draw the same frame every time.

import * as THREE from 'three';
import { glowMap } from '../effects-study/fx.js';

export { Arrow, Ball, Burst, Daze, Flare, Flight, Glow, HexMarks, Ribbon, Ring, Scorch, clamp01, easeIn, easeOut, glowMap, hash, kick, smooth, stretch, type BurstOptions } from '../effects-study/fx.js';

/** 0 before `start`, rising to 1 over `fadeIn`, holding, then falling to 0 over `fadeOut` before `end`. */
export function envelope(t: number, start: number, end: number, fadeIn = 0.15, fadeOut = 0.2): number {
  if (t < start || t >= end) return 0;
  const a = fadeIn <= 0 ? 1 : Math.min(1, (t - start) / fadeIn);
  const b = fadeOut <= 0 ? 1 : Math.min(1, (end - t) / fadeOut);
  return Math.min(a, b);
}

/** How far through `start` to `start + seconds` `t` is, from 0 to 1, or -1 outside it. */
export function through(t: number, start: number, seconds: number): number {
  const x = (t - start) / seconds;
  return x < 0 || x >= 1 ? -1 : x;
}

/** A soft additive sprite, for glows and motes, that a callback places and lights each frame. */
export function glowSprite(parent: THREE.Object3D, colour: number, o: { map?: THREE.Texture; blending?: THREE.Blending; order?: number; depthTest?: boolean } = {}): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: o.map ?? glowMap(), color: colour, transparent: true, blending: o.blending ?? THREE.AdditiveBlending, depthWrite: false, depthTest: o.depthTest ?? true }),
  );
  sprite.renderOrder = o.order ?? 5;
  sprite.visible = false;
  parent.add(sprite);
  return sprite;
}

/** A canvas texture drawn once by `draw`, on a square `size` pixels across. */
export function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void, w = size): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A texture of a glyph or icon drawn in white on clear, from an SVG path in a 24 by 24 box, with a dark outline. */
export function iconTexture(path: string, o: { outline?: boolean; fill?: string; stroke?: number } = {}): THREE.CanvasTexture {
  return canvasTexture(128, (g) => {
    g.scale(128 / 24, 128 / 24);
    const p = new Path2D(path);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (o.outline ?? true) {
      g.strokeStyle = 'rgba(10,6,4,0.85)';
      g.lineWidth = 3.2;
      g.stroke(p);
    }
    if (o.stroke !== undefined) {
      g.strokeStyle = o.fill ?? '#fff';
      g.lineWidth = o.stroke;
      g.stroke(p);
    } else {
      g.fillStyle = o.fill ?? '#fff';
      g.fill(p);
    }
  });
}

/** A soft ring's texture: a band at `radius` (0 to 1 of the half-width), `width` wide. */
export function ringTexture(radius = 0.8, width = 0.12): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    const gradient = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    const r = radius;
    gradient.addColorStop(Math.max(0, r - width), 'rgba(255,255,255,0)');
    gradient.addColorStop(r, 'rgba(255,255,255,1)');
    gradient.addColorStop(Math.min(1, r + width), 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 256);
  });
}

/** A flat mesh on the ground, facing up, for decals, sigils and pools of light. */
export function groundQuad(parent: THREE.Object3D, size: number, material: THREE.Material, lift = 0.03): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = lift;
  mesh.renderOrder = 2;
  mesh.visible = false;
  parent.add(mesh);
  return mesh;
}

/** An additive material with a map, for ground decals and sheets of light. */
export function additive(colour: number, map?: THREE.Texture, o: { side?: THREE.Side; depthTest?: boolean } = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: colour, map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: o.side ?? THREE.DoubleSide, depthTest: o.depthTest ?? true });
}

// ---------------------------------------------------------------------------------------------
// Shaders

/** GLSL: value noise in 3D and a few octaves of it, for energy, smoke and flames. */
export const NOISE_GLSL = /* glsl */ `
  float hash13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise3(p); p *= 2.03; a *= 0.5; } return v; }
`;

/** The uniforms an energy shell's shader takes; `hitDirs` are unit directions from its centre. */
export interface ShellUniforms {
  [name: string]: THREE.IUniform;
  time: { value: number };
  colour: { value: THREE.Color };
  core: { value: THREE.Color };
  opacity: { value: number };
  /** How cracked it is, 0 to 1, as it breaks. */
  crack: { value: number };
  hitDirs: { value: THREE.Vector3[] };
  /** How long ago each hit was, in seconds; negative or large for none. */
  hitAges: { value: number[] };
}

/**
 * An energy shell's material: a fresnel rim, `pattern` in its body (`noise` for flowing energy,
 * `hex` for a honeycomb), ripples running out from each of four hits, and cracks as it breaks.
 * Drawn additively on both sides, so it never hides the unit inside.
 */
export function shellMaterial(o: { colour: number; core?: number; pattern: 'noise' | 'hex'; rim?: number; body?: number }): THREE.ShaderMaterial & { uniforms: ShellUniforms } {
  const uniforms: ShellUniforms = {
    time: { value: 0 },
    colour: { value: new THREE.Color(o.colour) },
    core: { value: new THREE.Color(o.core ?? 0xffffff) },
    opacity: { value: 1 },
    crack: { value: 0 },
    hitDirs: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 1, 0)) },
    hitAges: { value: [99, 99, 99, 99] },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vLocal = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 colour; uniform vec3 core; uniform float opacity; uniform float crack;
      uniform vec3 hitDirs[4]; uniform float hitAges[4];
      varying vec3 vLocal; varying vec3 vNormalV; varying vec3 vViewDir;
      ${NOISE_GLSL}
      float hexEdge(vec2 p) {
        p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5;
        p = abs(fract(p) - 0.5);
        return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0);
      }
      void main() {
        float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float rim = pow(1.0 - facing, ${(o.rim ?? 2.2).toFixed(2)});
        float body;
        ${
          o.pattern === 'hex'
            ? `vec2 hp = vec2(atan(vLocal.z, vLocal.x) * 3.0, vLocal.y * 5.0);
               float e = hexEdge(hp);
               body = smoothstep(0.12, 0.0, e) * 0.9 + 0.08;`
            : `float n = fbm3(vLocal * 3.0 + vec3(0.0, -time * 0.9, time * 0.3));
               body = smoothstep(0.45, 0.85, n) * 0.6 + 0.08;`
        }
        float ripple = 0.0; float flash = 0.0;
        for (int i = 0; i < 4; i++) {
          float age = hitAges[i];
          if (age < 0.0 || age > 0.8) continue;
          float ang = acos(clamp(dot(vLocal, hitDirs[i]), -1.0, 1.0));
          float front = age * 4.2;
          ripple += smoothstep(0.28, 0.0, abs(ang - front)) * (1.0 - age / 0.8);
          flash += smoothstep(0.9, 0.0, ang) * max(0.0, 1.0 - age / 0.25);
        }
        float cracks = 0.0;
        if (crack > 0.0) {
          float c = abs(noise3(vLocal * 6.0) - 0.5);
          cracks = smoothstep(0.05 * crack, 0.0, c) * crack;
        }
        float k = rim * 1.1 + body * ${(o.body ?? 0.45).toFixed(2)} + ripple * 1.2 + flash * 0.9 + cracks * 2.0;
        vec3 c = mix(colour, core, clamp(ripple * 0.6 + flash + cracks + rim * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(c * k * opacity, 1.0);
      }`,
  }) as THREE.ShaderMaterial & { uniforms: ShellUniforms };
  return material;
}
