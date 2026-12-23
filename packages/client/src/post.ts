import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ARENAS, BLUR, DEFAULT_ARENA, type ArenaLook } from './look.js';

export const CANVAS: THREE.WebGLRendererParameters = { antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };

const SMALL = 2;

const BLUR_MASK = `
  uniform sampler2D tDepth;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform vec3 focus;
  uniform float inner;
  uniform float outer;

  float blurAt(vec2 uv) {
    float depth = texture2D(tDepth, uv).x;
    if (depth >= 1.0) return 1.0;
    vec4 view = projectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec3 world = (cameraWorld * vec4(view.xyz / view.w, 1.0)).xyz;
    return smoothstep(inner, outer, length(world.xz - focus.xz));
  }
`;

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COPY_FRAGMENT = `
  uniform sampler2D tColour;
  varying vec2 vUv;
  ${BLUR_MASK}

  void main() {
    gl_FragColor = vec4(texture2D(tColour, vUv).rgb, blurAt(vUv));
  }
`;

const BLUR_FRAGMENT = `
  uniform sampler2D tColour;
  uniform vec2 direction;
  varying vec2 vUv;

  void main() {
    vec4 here = texture2D(tColour, vUv);
    vec3 sum = here.rgb * 0.2270270270;
    float total = 0.2270270270;
    if (here.a > 0.001) {
      float weights[4] = float[4](0.1945945946, 0.1216216216, 0.0540540541, 0.0162162162);
      for (int i = 0; i < 4; i++) {
        vec2 offset = direction * here.a * float(i + 1);
        vec4 a = texture2D(tColour, vUv + offset);
        vec4 b = texture2D(tColour, vUv - offset);
        float wa = weights[i] * (0.15 + 0.85 * a.a);
        float wb = weights[i] * (0.15 + 0.85 * b.a);
        sum += a.rgb * wa + b.rgb * wb;
        total += wa + wb;
      }
    }
    gl_FragColor = vec4(sum / total, here.a);
  }
`;

const FRAME_FRAGMENT = `
  uniform sampler2D tColour;
  uniform sampler2D tBlurred;
  /** How much of the blurred copy shows for each share of the blur: all of it once the blur spreads over more than the copy's own pixels. */
  uniform bool painted;
  uniform float sharpness;
  uniform vec3 warmth;
  uniform float saturation;
  uniform float contrast;
  uniform float centre;
  uniform float vignette;
  uniform float vignetteInner;
  uniform float vignetteOuter;
  uniform float aspect;
  #ifdef HEAT
  uniform sampler2D tMask;
  uniform float time;
  uniform vec2 css;
  uniform float amount;
  #endif
  varying vec2 vUv;
  ${BLUR_MASK}

  vec3 toDisplay(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }

  void main() {
    vec2 uv = vUv;
    #ifdef HEAT
    float m = min(1.0, texture2D(tMask, vUv).r);
    if (m > 0.0) {
      vec2 px = vUv * css;
      vec2 w = vec2(
        sin(px.y * 0.13 + time * 5.0 + sin(px.x * 0.05 + time * 1.3) * 2.0),
        cos(px.x * 0.09 - time * 4.3 + sin(px.y * 0.07) * 2.0));
      uv += w * m * amount / css;
    }
    #endif
    float blur = painted ? 0.0 : blurAt(uv);
    vec3 scene = texture2D(tColour, uv).rgb;
    if (blur > 0.0) scene = mix(scene, texture2D(tBlurred, uv).rgb, min(1.0, blur * sharpness));
    vec3 colour = toDisplay(scene);
    vec3 graded = colour * warmth;
    float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    graded = mix(vec3(luma), graded, saturation);
    graded = (graded - 0.5) * contrast + 0.5;
    colour = mix(colour, graded, mix(centre, 1.0, blur));
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    colour *= mix(1.0 - vignette * (painted ? 0.35 : 1.0), 1.0, 1.0 - smoothstep(vignetteInner, vignetteOuter, length(p)));
    gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
  }
`;

export interface Heat {
  readonly amount: number;
  readonly time: number;
  drawMask(renderer: THREE.WebGLRenderer, camera: THREE.Camera, depth: THREE.Texture, target: THREE.WebGLRenderTarget): void;
}

export class Post {
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly small: THREE.WebGLRenderTarget;
  private readonly across: THREE.WebGLRenderTarget;
  private readonly copy: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly frame: THREE.ShaderMaterial;
  private readonly frameHeat: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private paintedArena = false;
  private pixelRatio = 1;

  constructor() {
    const options = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.small = new THREE.WebGLRenderTarget(1, 1, options);
    this.across = new THREE.WebGLRenderTarget(1, 1, options);
    const where = {
      tDepth: { value: this.scene.depthTexture },
      projectionInverse: { value: new THREE.Matrix4() },
      cameraWorld: { value: new THREE.Matrix4() },
      focus: { value: new THREE.Vector3() },
      inner: { value: BLUR.inner },
      outer: { value: BLUR.outer },
    };
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}) =>
      new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false });
    this.copy = pass(COPY_FRAGMENT, { tColour: { value: this.scene.texture }, ...where });
    this.blur = pass(BLUR_FRAGMENT, { tColour: { value: null }, direction: { value: new THREE.Vector2() } });
    const look = {
      tColour: { value: this.scene.texture },
      tBlurred: { value: this.small.texture },
      painted: { value: false },
      sharpness: { value: 1 },
      warmth: { value: new THREE.Vector3() },
      saturation: { value: 1 },
      contrast: { value: 1 },
      centre: { value: 1 },
      vignette: { value: 0 },
      vignetteInner: { value: 0 },
      vignetteOuter: { value: 1 },
      aspect: { value: 1 },
      ...where,
    };
    this.frame = pass(FRAME_FRAGMENT, look);
    this.frameHeat = pass(
      FRAME_FRAGMENT,
      { ...look, tMask: { value: this.mask.texture }, time: { value: 0 }, css: { value: new THREE.Vector2(1, 1) }, amount: { value: 0 } },
      { HEAT: 1 },
    );
    this.setGrade(ARENAS[DEFAULT_ARENA].grade);
  }

  setGrade(grade: ArenaLook['grade'], painted = false): void {
    this.paintedArena = painted;
    const u = this.frame.uniforms;
    (u.warmth!.value as THREE.Vector3).set(...grade.warmth);
    u.saturation!.value = grade.saturation;
    u.contrast!.value = grade.contrast;
    u.centre!.value = grade.centre;
    u.vignette!.value = grade.vignette;
    u.vignetteInner!.value = grade.vignetteInner;
    u.vignetteOuter!.value = grade.vignetteOuter;
  }

  get target(): THREE.WebGLRenderTarget {
    return this.scene;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    const w = Math.max(1, Math.floor(width * pixelRatio));
    const h = Math.max(1, Math.floor(height * pixelRatio));
    this.scene.setSize(w, h);
    for (const target of [this.small, this.across, this.mask]) target.setSize(Math.ceil(w / SMALL), Math.ceil(h / SMALL));
    const u = this.frame.uniforms;
    u.aspect!.value = width / Math.max(1, height);
    u.sharpness!.value = (BLUR.maxRadius * pixelRatio) / SMALL;
    (this.frameHeat.uniforms.css!.value as THREE.Vector2).set(width, height);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, heat: Heat | null = null): void {
    const where = this.frame.uniforms;
    (where.projectionInverse!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (where.focus!.value as THREE.Vector3).copy(focus);
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    (where.cameraWorld!.value as THREE.Matrix4).copy(camera.matrixWorld);

    const behind = scene.background instanceof THREE.Texture;
    where.painted!.value = behind || this.paintedArena;
    if (!where.painted!.value) this.blurFarOff(renderer);
    if (behind || heat === null) {
      this.draw(renderer, this.frame, null);
      return;
    }
    heat.drawMask(renderer, camera, this.scene.depthTexture!, this.mask);
    const u = this.frameHeat.uniforms;
    u.time!.value = heat.time;
    u.amount!.value = heat.amount;
    this.draw(renderer, this.frameHeat, null);
  }

  private blurFarOff(renderer: THREE.WebGLRenderer): void {
    const { width, height } = this.scene;
    const spread = (BLUR.maxRadius * this.pixelRatio) / 4;
    const direction = this.blur.uniforms.direction!.value as THREE.Vector2;
    this.draw(renderer, this.copy, this.small);
    this.blur.uniforms.tColour!.value = this.small.texture;
    direction.set(spread / width, 0);
    this.draw(renderer, this.blur, this.across);
    this.blur.uniforms.tColour!.value = this.across.texture;
    direction.set(0, spread / height);
    this.draw(renderer, this.blur, this.small);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}
