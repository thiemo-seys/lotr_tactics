// The arena's fire breathing (docs/viewer-spec.md section 3, Ambience): its glowing materials
// swelling and flowing, firelight flickering on the ground round the fire, and the mask of where
// heat shimmers, which post.ts pushes the frame's pixels about by. The glow and the firelight are
// worked into the arena's own shaders, so they cost a few sums a pixel and no lights the rest of the
// scene would pay for. Numbers in ambient-looks.ts.

import * as THREE from 'three';
import type { LavaLook } from './ambient-looks.js';
import type { Shared } from './ambient-layers.js';
import type { Heat } from './post.js';

/** The firelight's colour, and how bright it is on the ground at its point at full strength. */
const FIRELIGHT = { colour: new THREE.Color(1, 0.42, 0.13), strength: 1.6 };

/**
 * Works the glow and the firelight into every material of the arena: `glowing` names the materials
 * that breathe, with how strongly (whole percent), and `fire` the points the firelight comes from.
 * Returns what moves the firelight's flicker on to a time, in seconds, once a frame for every pixel.
 */
export function breathe(arena: THREE.Object3D, glowing: Readonly<Record<string, number>>, look: LavaLook, shared: Shared, fire: readonly THREE.Vector3[]): (seconds: number) => void {
  // Each point's flicker, in w, is the same for every pixel it lights, so it is worked out here.
  const points = fire.map((p) => new THREE.Vector4(p.x, p.y, p.z, 1));
  const flicker = (seconds: number) => {
    points.forEach((point, i) => {
      const phase = i * 1.7;
      point.w = 0.72 + 0.14 * Math.sin(seconds * 7.3 + phase) + 0.09 * Math.sin(seconds * 13.1 + phase * 1.7) + 0.05 * Math.sin(seconds * 23.7 + phase * 0.4);
    });
  };
  const done = new Set<THREE.Material>();
  arena.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.Material;
    if (!(material instanceof THREE.MeshStandardMaterial) || done.has(material)) return;
    done.add(material);
    const kind = (glowing[material.name] ?? 0) / 100;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = shared.uTime;
      shader.uniforms.uOn = shared.uOn;
      shader.uniforms.uPulse = { value: (look.glow / 100) * kind };
      shader.uniforms.uFire = { value: points };
      shader.uniforms.uFireReach = { value: look.firelightReach };
      shader.uniforms.uFireColour = { value: FIRELIGHT.colour.clone().multiplyScalar((FIRELIGHT.strength * look.firelight) / 100) };
      shader.vertexShader = `varying vec3 vAmbientP;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n  vAmbientP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
      shader.fragmentShader = /* glsl */ `
        #define FIRE_N ${points.length}
        ${kind > 0 ? '#define BREATHES' : ''}
        varying vec3 vAmbientP;
        uniform float uTime;
        uniform float uOn;
        uniform float uPulse;
        uniform float uFireReach;
        uniform vec3 uFireColour;
        #if FIRE_N > 0
        uniform vec4 uFire[FIRE_N];
        #endif
        #ifdef BREATHES
        /** The glow, swelling slowly and flowing across in waves; a material that doesn't glow has nothing to swell. */
        float breathe(vec3 p) {
          float flow = 0.5 * sin(dot(p.xz, vec2(0.42, 0.27)) - uTime * 1.3) + 0.5 * sin(dot(p.xz, vec2(-0.19, 0.53)) * 1.3 - uTime * 0.9 + 1.7);
          float swell = sin(uTime * 0.45 + p.x * 0.04 + p.z * 0.03);
          float fine = sin(p.x * 2.1 + uTime * 2.3) * sin(p.z * 1.7 - uTime * 1.9);
          return max(0.0, 1.0 + uOn * uPulse * (0.42 * flow + 0.25 * swell + 0.14 * fine));
        }
        #endif
        /** Light from the fire's points, flickering, falling to nothing at their reach; none while the ambience is off. */
        vec3 firelight(vec3 p) {
          float sum = 0.0;
          #if FIRE_N > 0
          for (int i = 0; i < FIRE_N; i++) {
            float k = max(0.0, 1.0 - length(p - uFire[i].xyz) / uFireReach);
            sum += k * k * uFire[i].w;
          }
          #endif
          return uFireColour * (sum * uOn);
        }
        ${shader.fragmentShader}`.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  #ifdef BREATHES\n  totalEmissiveRadiance *= breathe(vAmbientP);\n  #endif\n  totalEmissiveRadiance += diffuseColor.rgb * firelight(vAmbientP);',
      );
    };
    material.customProgramCacheKey = () => `ambient-${kind}-${points.length}`;
    material.needsUpdate = true;
  });
  return flicker;
}

/**
 * Where heat shimmers: the fire's own surfaces (`fire`), and sheets standing over it at `sheets`,
 * turned to the camera about the upright, each hidden behind anything nearer, by the scene's depth.
 */
export class HeatMask implements Heat {
  private readonly scene = new THREE.Scene();
  private readonly uniforms = { tDepth: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) } };

  constructor(
    readonly amount: number,
    private readonly shared: Shared,
    fire: readonly THREE.Mesh[],
    sheets: readonly THREE.Vector3[],
  ) {
    const hidden = /* glsl */ `
      uniform sampler2D tDepth;
      uniform vec2 uRes;
      bool behind() { return gl_FragCoord.z > texture2D(tDepth, gl_FragCoord.xy / uRes).x + 0.0001; }
    `;
    const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uniforms } as const;
    const surface = new THREE.ShaderMaterial({
      ...blend,
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${hidden} void main() { if (behind()) discard; gl_FragColor = vec4(0.55, 0.0, 0.0, 1.0); }`,
    });
    for (const mesh of fire) {
      const copy = new THREE.Mesh(mesh.geometry, surface);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(mesh.matrixWorld);
      copy.matrixWorld.copy(mesh.matrixWorld);
      copy.frustumCulled = false;
      this.scene.add(copy);
    }
    const centre: number[] = [];
    const corner: number[] = [];
    const index: number[] = [];
    sheets.forEach((spot, i) => {
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        centre.push(spot.x, spot.y, spot.z);
        corner.push(x, y);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
    geometry.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
    geometry.setIndex(index);
    const sheet = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        ...blend,
        vertexShader: /* glsl */ `
          attribute vec2 aCorner;
          varying vec2 vUv;
          void main() {
            vec3 toCamera = cameraPosition - position;
            vec3 right = normalize(vec3(toCamera.z, 0.0, -toCamera.x));
            vec3 p = position + right * aCorner.x * 3.2 + vec3(0.0, (aCorner.y * 0.5 + 0.5) * 3.6, 0.0);
            vUv = aCorner * 0.5 + 0.5;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          ${hidden}
          varying vec2 vUv;
          void main() {
            if (behind()) discard;
            gl_FragColor = vec4(pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.1, vUv.y) * sin(3.14159 * vUv.x), 0.0, 0.0, 1.0);
          }
        `,
      }),
    );
    sheet.frustumCulled = false;
    this.scene.add(sheet);
  }

  get time(): number {
    return this.shared.uTime.value;
  }

  drawMask(renderer: THREE.WebGLRenderer, camera: THREE.Camera, depth: THREE.Texture, target: THREE.WebGLRenderTarget): void {
    this.uniforms.tDepth.value = depth;
    this.uniforms.uRes.value.set(target.width, target.height);
    const colour = renderer.getClearColor(this.clearColour);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setClearColor(colour, alpha);
  }
  private readonly clearColour = new THREE.Color();
}
