// The five ambient layers the motes study (README.md) offers for Mordor, each drawn on the GPU from
// the time alone, so a frame costs the CPU nothing per particle: embers, falling ash, breathing lava,
// smoke and ash gusts. Not part of the game: the one picked moves into src/ with its numbers in look.ts.

import * as THREE from "three";

/** Uniforms every layer reads, shared by reference, so setting one sets it for all. */
export const shared = {
  uTime: { value: 0 },
  uCam: { value: new THREE.Vector3() },
  /** Device pixels per world unit at a depth of 1: a point's size in pixels is size × uScale / depth. */
  uScale: { value: 1 },
  uFogNear: { value: 43 },
  uFogFar: { value: 150 },
  /** The board and bench on the ground, as min x, min z, max x, max z. */
  uBoard: { value: new THREE.Vector4() },
  /** Where the wind blows, per second along the ground: from Mount Doom, off to the far left. */
  uWind: {
    value: new THREE.Vector2(0.8, 0.6).normalize().multiplyScalar(0.45),
  },
};

const COMMON = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform float uScale;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec4 uBoard;
  uniform vec2 uWind;

  float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float fogAt(float depth) { return smoothstep(uFogNear, uFogFar, depth); }

  /** 1 where p is seen over the board or bench: where the ray from the camera through it meets the ground. */
  float overBoard(vec3 p) {
    if (p.y >= uCam.y - 0.01) return 0.0;
    vec2 g = uCam.xz + (p.xz - uCam.xz) * (uCam.y / (uCam.y - p.y));
    vec2 d = max(uBoard.xy - g, g - uBoard.zw);
    return 1.0 - smoothstep(0.0, 2.0, length(max(d, 0.0)));
  }
  /** 1 on the board or bench, for a point on the ground. */
  float onBoard(vec2 g, float margin) {
    vec2 d = max(uBoard.xy - g, g - uBoard.zw);
    return 1.0 - smoothstep(margin, margin + 1.0, length(max(d, 0.0)));
  }
`;

/** A seeded generator, so each layer is the same every load. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seeds(count: number, rng: () => number): Float32Array {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < out.length; i++) out[i] = rng();
  return out;
}

/** A layer of points, drawn up to `count` of `max`. */
abstract class PointLayer {
  readonly object: THREE.Points;
  protected readonly geometry = new THREE.BufferGeometry();
  constructor(
    readonly max: number,
    readonly material: THREE.ShaderMaterial,
  ) {
    this.object = new THREE.Points(this.geometry, material);
    this.object.frustumCulled = false;
  }
  set count(n: number) {
    this.geometry.setDrawRange(
      0,
      Math.max(0, Math.min(this.max, Math.round(n))),
    );
  }
  set visible(on: boolean) {
    this.object.visible = on;
  }
}

// ---------------------------------------------------------------------------------------------
// 1. Embers rising from the rivers of fire, and a few sparks from the cracks.

/** A point the embers rise from, with 0 for a river of fire and 1 for a crack. */
export interface Spawn {
  readonly p: THREE.Vector3;
  readonly kind: 0 | 1;
}

export class Embers extends PointLayer {
  readonly uniforms = {
    ...shared,
    uRise: { value: 1.1 },
    uLife: { value: 4.5 },
    uSize: { value: 0.13 },
    uBright: { value: 5.0 },
  };
  constructor(spawns: readonly Spawn[]) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 aSeed;
        attribute float aKind;
        uniform float uRise;
        uniform float uLife;
        uniform float uSize;
        varying float vHeat;
        varying float vAlpha;
        void main() {
          float life = uLife * mix(0.6, 1.4, aSeed.y) * mix(1.0, 0.4, aKind);
          float t = uTime + aSeed.x * 37.0;
          float cycle = floor(t / life);
          float age = t - cycle * life;
          float x = age / life;
          vec3 p = position;
          // Each rise starts from a different spot near the one it was given.
          p.x += (hash11(cycle * 7.13 + aSeed.z * 91.0) - 0.5) * 1.4;
          p.z += (hash11(cycle * 3.71 + aSeed.w * 57.0) - 0.5) * 1.4;
          float rise = uRise * mix(0.6, 1.4, aSeed.z) * mix(1.0, 0.3, aKind);
          p.y += rise * age * (1.0 - 0.35 * x);
          p.xz += uWind * age * mix(0.4, 1.3, aSeed.w);
          p.x += sin(age * 2.7 + aSeed.x * 40.0) * 0.22 * x;
          p.z += cos(age * 2.1 + aSeed.y * 30.0) * 0.22 * x;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          float flicker = 0.65 + 0.35 * sin(uTime * (14.0 + 10.0 * aSeed.y) + aSeed.x * 50.0);
          vAlpha = smoothstep(0.0, 0.06, x) * (1.0 - smoothstep(0.5, 1.0, x)) * flicker * (1.0 - fogAt(depth)) * (1.0 - overBoard(p));
          vHeat = 1.0 - x;
          float s = uSize * mix(0.6, 1.5, aSeed.w) * (1.0 - 0.5 * x) * uScale / depth;
          vAlpha *= clamp(s / 1.5, 0.0, 1.0);
          gl_PointSize = max(s, 1.5);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uBright;
        varying float vHeat;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.25, 1.0, r)) * vAlpha;
          if (a < 0.004) discard;
          vec3 hot = vec3(1.0, 0.82, 0.45);
          vec3 warm = vec3(1.0, 0.36, 0.07);
          vec3 cool = vec3(0.5, 0.06, 0.02);
          vec3 c = vHeat > 0.5 ? mix(warm, hot, (vHeat - 0.5) * 2.0) : mix(cool, warm, vHeat * 2.0);
          gl_FragColor = vec4(c * uBright, a);
        }
      `,
    });
    super(spawns.length, material);
    material.uniforms = this.uniforms;
    const position = new Float32Array(spawns.length * 3);
    const kind = new Float32Array(spawns.length);
    spawns.forEach((s, i) => {
      s.p.toArray(position, i * 3);
      kind[i] = s.kind;
    });
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(position, 3),
    );
    this.geometry.setAttribute("aKind", new THREE.BufferAttribute(kind, 1));
    this.geometry.setAttribute(
      "aSeed",
      new THREE.BufferAttribute(seeds(spawns.length, random(11)), 4),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// 2. Ash falling through the whole scene, turning as it falls.

const ASH_BOX = {
  min: new THREE.Vector3(-24, -1, -28),
  size: new THREE.Vector3(48, 17, 50),
};

export class Ash extends PointLayer {
  readonly uniforms = {
    ...shared,
    uFall: { value: 0.55 },
    uSize: { value: 0.11 },
    uOpacity: { value: 0.95 },
    /** How much of the ash over the board is taken away: 1 for none over it. */
    uClear: { value: 0.85 },
    uBoxMin: { value: ASH_BOX.min },
    uBoxSize: { value: ASH_BOX.size },
  };
  constructor(max: number) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 aSeed;
        uniform float uFall;
        uniform float uSize;
        uniform float uClear;
        uniform vec3 uBoxMin;
        uniform vec3 uBoxSize;
        varying float vAlpha;
        varying float vSpin;
        varying float vTilt;
        varying float vWarm;
        void main() {
          float speed = mix(0.6, 1.4, aSeed.x);
          vec3 p = position + vec3(uWind.x, -uFall, uWind.y) * uTime * speed;
          p.x += sin(uTime * mix(0.5, 1.3, aSeed.y) + aSeed.z * 30.0) * 0.6;
          p.z += cos(uTime * mix(0.4, 1.1, aSeed.z) + aSeed.y * 20.0) * 0.6;
          p = uBoxMin + mod(p - uBoxMin, uBoxSize);
          vec3 h = (p - uBoxMin) / uBoxSize;
          float edge = smoothstep(0.0, 0.08, h.y) * (1.0 - smoothstep(0.85, 1.0, h.y))
            * smoothstep(0.0, 0.05, h.x) * (1.0 - smoothstep(0.95, 1.0, h.x))
            * smoothstep(0.0, 0.05, h.z) * (1.0 - smoothstep(0.95, 1.0, h.z));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          vAlpha = edge * smoothstep(1.5, 4.0, depth) * (1.0 - fogAt(depth)) * (1.0 - uClear * overBoard(p));
          float s = uSize * mix(0.6, 1.5, aSeed.w) * uScale / depth;
          vAlpha *= clamp(s / 2.0, 0.0, 1.0);
          gl_PointSize = max(s, 2.0);
          vSpin = uTime * mix(-2.0, 2.0, aSeed.y) + aSeed.x * 6.28;
          vTilt = abs(sin(uTime * mix(1.0, 3.0, aSeed.z) + aSeed.w * 6.28));
          vWarm = step(0.88, aSeed.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlpha;
        varying float vSpin;
        varying float vTilt;
        varying float vWarm;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float c = cos(vSpin);
          float s = sin(vSpin);
          q = mat2(c, -s, s, c) * q;
          q.y /= max(0.2, vTilt);
          // A faceted flake: a diamond, flattened as it turns edge on.
          if (abs(q.x) + abs(q.y) > 0.5) discard;
          vec3 col = mix(vec3(0.5, 0.47, 0.45), vec3(0.95, 0.42, 0.16), vWarm);
          col *= 0.55 + 0.45 * vTilt;
          gl_FragColor = vec4(col, vAlpha * uOpacity);
        }
      `,
    });
    super(max, material);
    material.uniforms = this.uniforms;
    const rng = random(23);
    const position = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) {
      position[i * 3] = ASH_BOX.min.x + rng() * ASH_BOX.size.x;
      position[i * 3 + 1] = ASH_BOX.min.y + rng() * ASH_BOX.size.y;
      position[i * 3 + 2] = ASH_BOX.min.z + rng() * ASH_BOX.size.z;
    }
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(position, 3),
    );
    this.geometry.setAttribute(
      "aSeed",
      new THREE.BufferAttribute(seeds(max, rng), 4),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// 3. Breathing lava: the glow of the fire and the cracks flowing and swelling, heat shimmer over
// the rivers, and firelight flickering on their banks.

/** How strongly each glowing material of the arena breathes. */
const BREATHING: Record<string, number> = {
  lava: 1,
  lavahot: 1.1,
  crustwarm: 0.7,
  ember: 0.6,
  crack: 0.5,
  crackwall: 0.4,
};

export class Breath {
  readonly uPulse = { value: 0.6 };
  /** Makes the arena's glowing materials breathe by uPulse. */
  constructor(arena: THREE.Object3D) {
    const done = new Set<THREE.Material>();
    arena.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.MeshStandardMaterial;
      const kind = BREATHING[material.name];
      if (kind === undefined || done.has(material)) return;
      done.add(material);
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = shared.uTime;
        shader.uniforms.uPulse = this.uPulse;
        shader.uniforms.uKind = { value: kind };
        shader.vertexShader =
          `varying vec3 vBreathP;\n${shader.vertexShader}`.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\n  vBreathP = (modelMatrix * vec4(transformed, 1.0)).xyz;",
          );
        shader.fragmentShader = /* glsl */ `
          varying vec3 vBreathP;
          uniform float uTime;
          uniform float uPulse;
          uniform float uKind;
          float breathe(vec3 p) {
            float flow = 0.5 * sin(dot(p.xz, vec2(0.42, 0.27)) - uTime * 1.3) + 0.5 * sin(dot(p.xz, vec2(-0.19, 0.53)) * 1.3 - uTime * 0.9 + 1.7);
            float swell = sin(uTime * 0.45 + p.x * 0.04 + p.z * 0.03);
            float fine = sin(p.x * 2.1 + uTime * 2.3) * sin(p.z * 1.7 - uTime * 1.9);
            return max(0.0, 1.0 + uPulse * uKind * (0.42 * flow + 0.25 * swell + 0.14 * fine));
          }
          ${shader.fragmentShader}`.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= breathe(vBreathP);",
        );
      };
      material.customProgramCacheKey = () => `breathe-${kind}`;
      material.needsUpdate = true;
    });
  }
}

/** Lights low over the rivers of fire, flickering, too short to reach the board. */
export class Firelight {
  readonly lights: THREE.PointLight[] = [];
  strength = 1;
  constructor(scene: THREE.Scene, spots: readonly THREE.Vector3[]) {
    for (const spot of spots) {
      const light = new THREE.PointLight(0xff6a22, 0, 8.5, 1.3);
      light.position.copy(spot);
      scene.add(light);
      this.lights.push(light);
    }
  }
  /** Lit and flickering at `time`, or out. Always in the scene, so turning it on compiles no shader. */
  update(time: number, on: boolean): void {
    this.lights.forEach((light, i) => {
      const f =
        0.72 +
        0.14 * Math.sin(time * 7.3 + i * 1.7) +
        0.09 * Math.sin(time * 13.1 + i * 2.9) +
        0.05 * Math.sin(time * 23.7 + i * 0.6);
      light.intensity = on ? 14 * this.strength * f : 0;
    });
  }
}

/**
 * Heat shimmer: the frame, once graded, drawn again with its pixels pushed about where a mask says,
 * the mask being the lava itself and sheets standing over it, hidden behind anything nearer.
 */
export class Shimmer {
  /** Where the graded frame is drawn instead of the canvas while the shimmer is on. */
  readonly frame = new THREE.WebGLRenderTarget(1, 1);
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
  });
  private readonly scene = new THREE.Scene();
  private readonly quad: THREE.Mesh;
  private readonly quadCamera = new THREE.OrthographicCamera(
    -1,
    1,
    1,
    -1,
    0,
    1,
  );
  private readonly maskUniforms: {
    tDepth: { value: THREE.Texture | null };
    uRes: { value: THREE.Vector2 };
  };
  readonly uAmount = { value: 2.5 };
  private readonly css = new THREE.Vector2(1, 1);

  constructor(lava: readonly THREE.Mesh[], spots: readonly THREE.Vector3[]) {
    this.maskUniforms = {
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    const hidden = /* glsl */ `
      uniform sampler2D tDepth;
      uniform vec2 uRes;
      bool behind() { return gl_FragCoord.z > texture2D(tDepth, gl_FragCoord.xy / uRes).x + 0.0001; }
    `;
    const blend = {
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    } as const;
    // The lava's own surfaces, where they show.
    const surface = new THREE.ShaderMaterial({
      ...blend,
      uniforms: this.maskUniforms,
      vertexShader:
        "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${hidden} void main() { if (behind()) discard; gl_FragColor = vec4(0.55, 0.0, 0.0, 1.0); }`,
    });
    for (const mesh of lava) {
      const copy = new THREE.Mesh(mesh.geometry, surface);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(mesh.matrixWorld);
      copy.matrixWorld.copy(mesh.matrixWorld);
      copy.frustumCulled = false;
      this.scene.add(copy);
    }
    // Sheets standing over the rivers, turned to the camera about the upright.
    const corners = [-1, -1, 1, -1, 1, 1, -1, 1];
    const centre: number[] = [];
    const corner: number[] = [];
    const index: number[] = [];
    spots.forEach((spot, i) => {
      for (let k = 0; k < 4; k++) {
        centre.push(spot.x, spot.y, spot.z);
        corner.push(corners[k * 2]!, corners[k * 2 + 1]!);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const sheets = new THREE.BufferGeometry();
    sheets.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(centre, 3),
    );
    sheets.setAttribute("aCorner", new THREE.Float32BufferAttribute(corner, 2));
    sheets.setIndex(index);
    const sheet = new THREE.Mesh(
      sheets,
      new THREE.ShaderMaterial({
        ...blend,
        uniforms: this.maskUniforms,
        vertexShader: /* glsl */ `
          attribute vec2 aCorner;
          varying vec2 vUv;
          void main() {
            vec3 toCam = cameraPosition - position;
            vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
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
            float a = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.1, vUv.y) * sin(3.14159 * vUv.x);
            gl_FragColor = vec4(a, 0.0, 0.0, 1.0);
          }
        `,
      }),
    );
    sheet.frustumCulled = false;
    this.scene.add(sheet);

    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tFrame: { value: this.frame.texture },
          tMask: { value: this.mask.texture },
          uTime: shared.uTime,
          uCss: { value: this.css },
          uAmount: this.uAmount,
        },
        vertexShader:
          "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: /* glsl */ `
          uniform sampler2D tFrame;
          uniform sampler2D tMask;
          uniform float uTime;
          uniform vec2 uCss;
          uniform float uAmount;
          varying vec2 vUv;
          void main() {
            float m = min(1.0, texture2D(tMask, vUv).r);
            vec2 px = vUv * uCss;
            vec2 w = vec2(
              sin(px.y * 0.13 + uTime * 5.0 + sin(px.x * 0.05 + uTime * 1.3) * 2.0),
              cos(px.x * 0.09 - uTime * 4.3 + sin(px.y * 0.07) * 2.0));
            gl_FragColor = texture2D(tFrame, vUv + w * m * uAmount / uCss);
          }
        `,
      }),
    );
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width * pixelRatio));
    const h = Math.max(1, Math.floor(height * pixelRatio));
    this.frame.setSize(w, h);
    this.mask.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.maskUniforms.uRes.value.set(Math.ceil(w / 2), Math.ceil(h / 2));
    this.css.set(width, height);
  }

  /** Draws the mask with the scene's depth, then the frame, shimmering, to the canvas. */
  finish(
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    depth: THREE.Texture,
    toCanvas: () => void,
  ): void {
    this.maskUniforms.tDepth.value = depth;
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.scene, camera);
    toCanvas();
    renderer.render(this.quad, this.quadCamera);
  }
}

// ---------------------------------------------------------------------------------------------
// 4. Smoke: banks drifting with the wind beyond the court, and steam rising off the fire.

/** 1 over the rivers of fire, as mordor.py's channel() has them, in the scene's axes (its y is -z). */
const RIVER_HEAT = /* glsl */ `
  float riverHeat(vec2 xz) {
    float yB = -xz.y;
    float far = 1.0 - smoothstep(0.0, 1.0, abs(yB - (17.5 + 2.5 * sin(xz.x * 0.12))) / 7.0);
    float right = (1.0 - smoothstep(0.0, 1.0, abs(xz.x - (17.0 + 1.8 * sin(yB * 0.15 + 1.0))) / 6.0)) * step(-30.0, yB);
    return max(far, right);
  }
`;

const SMOKE_BOX = {
  min: new THREE.Vector3(-34, 0, -40),
  size: new THREE.Vector3(68, 0, 64),
};

export class Smoke {
  readonly object: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  readonly max: number;
  readonly uniforms = {
    ...shared,
    uSize: { value: 5.5 },
    uOpacity: { value: 0.6 },
    uClear: { value: 1 },
    uBoxMin: { value: SMOKE_BOX.min },
    uBoxSize: { value: SMOKE_BOX.size },
  };

  /** `banks` drift at heights from `ground`; `plumes` rise from spots on the fire. */
  constructor(
    banks: readonly THREE.Vector3[],
    plumes: readonly THREE.Vector3[],
  ) {
    this.max = banks.length + plumes.length;
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute("position", quad.getAttribute("position"));
    this.geometry.setAttribute("uv", quad.getAttribute("uv"));
    // Banks and plumes in turn, so any number drawn has some of each.
    const all: { p: THREE.Vector3; plume: number }[] = [];
    for (let i = 0; i < Math.max(banks.length, plumes.length); i++) {
      if (i < banks.length) all.push({ p: banks[i]!, plume: 0 });
      if (i < plumes.length) all.push({ p: plumes[i]!, plume: 1 });
    }
    const centre = new Float32Array(all.length * 4);
    all.forEach((s, i) => {
      s.p.toArray(centre, i * 4);
      centre[i * 4 + 3] = s.plume;
    });
    this.geometry.setAttribute(
      "aCentre",
      new THREE.InstancedBufferAttribute(centre, 4),
    );
    this.geometry.setAttribute(
      "aSeed",
      new THREE.InstancedBufferAttribute(seeds(all.length, random(37)), 4),
    );
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        ${COMMON}
        ${RIVER_HEAT}
        attribute vec4 aCentre;
        attribute vec4 aSeed;
        uniform float uSize;
        uniform float uClear;
        uniform vec3 uBoxMin;
        uniform vec3 uBoxSize;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vHeat;
        varying float vSeed;
        void main() {
          vec3 c = aCentre.xyz;
          float size = uSize * mix(0.7, 1.4, aSeed.x);
          float a = 1.0;
          if (aCentre.w > 0.5) {
            // Steam off the fire: rises, grows, drifts with the wind and fades.
            float life = mix(7.0, 12.0, aSeed.y);
            float x = fract((uTime + aSeed.z * 50.0) / life);
            c += vec3(uWind.x, 0.0, uWind.y) * x * life * 0.7 + vec3(0.0, x * 5.5, 0.0);
            size *= mix(0.35, 1.2, x);
            a = smoothstep(0.0, 0.15, x) * (1.0 - smoothstep(0.45, 1.0, x)) * 0.8;
          } else {
            // A bank drifting with the wind, wrapped round a box, kept off the court.
            c.xz += uWind * uTime * mix(0.5, 1.0, aSeed.y);
            c.xz = uBoxMin.xz + mod(c.xz - uBoxMin.xz, uBoxSize.xz);
            vec2 h = (c.xz - uBoxMin.xz) / uBoxSize.xz;
            a = smoothstep(0.0, 0.1, h.x) * (1.0 - smoothstep(0.9, 1.0, h.x)) * smoothstep(0.0, 0.1, h.y) * (1.0 - smoothstep(0.9, 1.0, h.y));
            a *= 1.0 - onBoard(c.xz, size * 0.5 + 1.0);
            c.y += size * 0.28 + sin(uTime * 0.3 + aSeed.z * 9.0) * 0.3;
          }
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float ang = uTime * mix(-0.06, 0.06, aSeed.y) + aSeed.x * 6.28;
          vec2 corner = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * position.xy;
          vec4 mv = viewMatrix * vec4(c + (right * corner.x + up * corner.y) * size, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          vAlpha = a * (1.0 - fogAt(depth)) * smoothstep(3.0, 8.0, depth) * (1.0 - uClear * overBoard(c));
          vHeat = riverHeat(c.xz);
          vUv = uv;
          vSeed = aSeed.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vHeat;
        varying float vSeed;
        float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float n = vnoise(vUv * 3.0 + vSeed * 17.0 + uTime * 0.05) * 0.6 + vnoise(vUv * 6.5 - vSeed * 11.0 - uTime * 0.08) * 0.4;
          float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.8) * vAlpha * uOpacity;
          if (a < 0.003) discard;
          vec3 col = mix(vec3(0.05, 0.028, 0.022), vec3(0.5, 0.13, 0.04), vHeat * (1.0 - vUv.y) * 0.9 + 0.08 * n);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.object = new THREE.Mesh(this.geometry, material);
    this.object.frustumCulled = false;
  }
  set count(n: number) {
    this.geometry.instanceCount = Math.max(
      0,
      Math.min(this.max, Math.round(n)),
    );
  }
  set visible(on: boolean) {
    this.object.visible = on;
  }
}

/** Spots for the smoke banks: anywhere in its box, a little above the ground. */
export function bankSpots(count: number): THREE.Vector3[] {
  const rng = random(41);
  return Array.from(
    { length: count },
    () =>
      new THREE.Vector3(
        SMOKE_BOX.min.x + rng() * SMOKE_BOX.size.x,
        0,
        SMOKE_BOX.min.z + rng() * SMOKE_BOX.size.z,
      ),
  );
}

// ---------------------------------------------------------------------------------------------
// 5. Ash gusts: pale dust skating along the ground in fronts that sweep across with the wind.

const GUST_BOX = {
  min: new THREE.Vector3(-24, 0, -26),
  size: new THREE.Vector3(48, 0, 46),
};

/** The height of the ground, on a grid, as a texture the gusts sample. */
export interface Ground {
  readonly texture: THREE.Texture;
  /** min x, min z, size x, size z */
  readonly box: THREE.Vector4;
}

export class Gusts extends PointLayer {
  readonly uniforms;
  constructor(max: number, ground: Ground) {
    const uniforms = {
      ...shared,
      tHeight: { value: ground.texture },
      uHeightBox: { value: ground.box },
      uSpeed: { value: 2.2 },
      uSize: { value: 0.09 },
      uOpacity: { value: 0.85 },
      uBoxMin: { value: GUST_BOX.min },
      uBoxSize: { value: GUST_BOX.size },
    };
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 aSeed;
        uniform sampler2D tHeight;
        uniform vec4 uHeightBox;
        uniform float uSpeed;
        uniform float uSize;
        uniform vec3 uBoxMin;
        uniform vec3 uBoxSize;
        varying float vAlpha;
        void main() {
          vec2 dir = normalize(uWind);
          vec2 side = vec2(-dir.y, dir.x);
          float speed = uSpeed * mix(0.7, 1.3, aSeed.x);
          vec2 g = position.xz + dir * speed * uTime + side * sin(uTime * mix(0.6, 1.6, aSeed.y) + aSeed.z * 20.0) * 0.5;
          g = uBoxMin.xz + mod(g - uBoxMin.xz, uBoxSize.xz);
          vec2 h = (g - uBoxMin.xz) / uBoxSize.xz;
          float edge = smoothstep(0.0, 0.06, h.x) * (1.0 - smoothstep(0.94, 1.0, h.x)) * smoothstep(0.0, 0.06, h.y) * (1.0 - smoothstep(0.94, 1.0, h.y));
          // Fronts across the wind, moving a little slower than the dust, broken along their length.
          float front = sin(dot(g, dir) * 0.32 - uTime * uSpeed * 0.26 + sin(dot(g, side) * 0.17) * 1.6);
          float gust = smoothstep(0.2, 0.9, front) * (0.55 + 0.45 * sin(dot(g, side) * 0.21 + uTime * 0.15 + 2.0));
          float hop = abs(sin(uTime * mix(3.0, 6.0, aSeed.w) + aSeed.x * 30.0)) * 0.22 * aSeed.w * gust;
          float ground = texture2D(tHeight, (g - uHeightBox.xy) / uHeightBox.zw).r;
          vec3 p = vec3(g.x, ground + 0.05 + hop, g.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          vAlpha = edge * gust * (1.0 - fogAt(depth)) * (1.0 - onBoard(g, 0.3));
          float s = uSize * mix(0.6, 1.4, aSeed.z) * uScale / depth;
          vAlpha *= clamp(s / 1.5, 0.0, 1.0);
          gl_PointSize = max(s, 1.5);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.3, 1.0, r)) * vAlpha * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(0.58, 0.54, 0.5, a);
        }
      `,
    });
    super(max, material);
    this.uniforms = uniforms;
    const rng = random(53);
    const position = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) {
      position[i * 3] = GUST_BOX.min.x + rng() * GUST_BOX.size.x;
      position[i * 3 + 2] = GUST_BOX.min.z + rng() * GUST_BOX.size.z;
    }
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(position, 3),
    );
    this.geometry.setAttribute(
      "aSeed",
      new THREE.BufferAttribute(seeds(max, rng), 4),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// What the layers need from the arena: where its fire and cracks are, and how high its ground is.

/** The arena's materials that make up its ground, for its height. */
const GROUND = /^(mortar|slab|kerb|ash|cinder|scorch|ember|lava|crust|char)/;

export interface ArenaParts {
  /** Points on the rivers of fire, by area, shuffled. */
  readonly lava: THREE.Vector3[];
  /** Points on the glowing cracks, shuffled. */
  readonly cracks: THREE.Vector3[];
  /** The meshes of the fire's surface, for the shimmer's mask. */
  readonly lavaMeshes: THREE.Mesh[];
  readonly ground: Ground;
}

/** Reads what the layers need from the arena's meshes, by their materials' names. */
export function readArena(
  arena: THREE.Object3D,
  keepOut: (x: number, z: number) => boolean,
): ArenaParts {
  const rng = random(7);
  const lavaMeshes: THREE.Mesh[] = [];
  const lavaTris: THREE.Triangle[] = [];
  const crackTris: THREE.Triangle[] = [];
  const cell = 0.5;
  const box = new THREE.Vector4(-40, -40, 80, 80);
  const cols = Math.round(box.z / cell);
  const rows = Math.round(box.w / cell);
  const height = new Float32Array(cols * rows).fill(-Infinity);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  arena.updateMatrixWorld(true);
  arena.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const name = (object.material as THREE.Material).name;
    const isLava = name === "lava" || name === "lavahot";
    const isCrack = name === "crack";
    const isGround = GROUND.test(name);
    if (!isLava && !isCrack && !isGround) return;
    if (isLava) lavaMeshes.push(object);
    const geometry = object.geometry as THREE.BufferGeometry;
    const pos = geometry.getAttribute("position");
    const index = geometry.index;
    const n = index ? index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i + 1) : i + 1;
      const ic = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(object.matrixWorld);
      // The fire round Mount Doom's crater is far off and high: no camera sees it.
      if (isLava && a.y < 5 && Math.abs(a.x) < 34 && a.z > -34 && a.z < 26)
        lavaTris.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
      if (isCrack)
        crackTris.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
      if (isGround) {
        const x = (a.x + b.x + c.x) / 3;
        const z = (a.z + b.z + c.z) / 3;
        const y = Math.max(a.y, b.y, c.y);
        const col = Math.floor((x - box.x) / cell);
        const row = Math.floor((z - box.y) / cell);
        if (
          col >= 0 &&
          col < cols &&
          row >= 0 &&
          row < rows &&
          y > height[row * cols + col]!
        )
          height[row * cols + col] = y;
      }
    }
  });
  // Fill the cells no face landed in from their neighbours.
  for (let pass = 0; pass < 8; pass++) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (height[row * cols + col] !== -Infinity) continue;
        let sum = 0;
        let k = 0;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const v = height[(row + dr) * cols + col + dc];
          if (
            row + dr >= 0 &&
            row + dr < rows &&
            col + dc >= 0 &&
            col + dc < cols &&
            v !== undefined &&
            v !== -Infinity
          ) {
            sum += v;
            k++;
          }
        }
        if (k > 0) height[row * cols + col] = sum / k;
      }
    }
  }
  const half = new Uint16Array(cols * rows);
  for (let i = 0; i < half.length; i++)
    half[i] = THREE.DataUtils.toHalfFloat(
      height[i] === -Infinity ? 0 : height[i]!,
    );
  const texture = new THREE.DataTexture(
    half,
    cols,
    rows,
    THREE.RedFormat,
    THREE.HalfFloatType,
  );
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const sample = (tris: THREE.Triangle[], count: number): THREE.Vector3[] => {
    const areas = tris.map((t) => t.getArea());
    const total = areas.reduce((s, x) => s + x, 0);
    const out: THREE.Vector3[] = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 20) {
      let r = rng() * total;
      let i = 0;
      while (i < areas.length - 1 && r > areas[i]!) r -= areas[i++]!;
      const t = tris[i]!;
      let u = rng();
      let v = rng();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const p = t.a
        .clone()
        .addScaledVector(b.subVectors(t.b, t.a), u)
        .addScaledVector(c.subVectors(t.c, t.a), v);
      if (!keepOut(p.x, p.z)) out.push(p);
    }
    return out;
  };
  return {
    lava: sample(lavaTris, 2000),
    cracks: sample(crackTris, 400),
    lavaMeshes,
    ground: { texture, box },
  };
}

/** Points at least `apart` from each other, from `points` in order, at most `count`. */
export function spread(
  points: readonly THREE.Vector3[],
  apart: number,
  count: number,
): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const p of points) {
    if (out.length >= count) break;
    if (out.every((q) => q.distanceToSquared(p) > apart * apart)) out.push(p);
  }
  return out;
}
