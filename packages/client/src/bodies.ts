import type { Star, Team, UnitState } from '@lotr-tactics/sim';
import * as THREE from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Animator } from './animator.js';
import { ModelSwaps } from './drawing.js';
import type { Vec3Out } from './effects.js';
import { copyModel, modelShader, modelShaders, shaderSample, type BowShot, type ModelCopy, type ModelShader, type Muzzle, type Shell } from './models.js';
import { PAWN_COLOUR } from './look.js';
import { LABEL, LARGE_PAWN_SCALE, MINOR_PAWN_SCALE } from './stars.js';
import type { UnitLabel } from './ui/labels.js';
import { isLarge, modelStar } from './units.js';

export const PAWN_CHEST = 0.9;

const COMPILE_WAIT_MS = 3000;

export interface Body {
  readonly object: THREE.Object3D;
  readonly turn: THREE.Object3D;
  readonly model: boolean;
  readonly unitId: UnitState['unitId'] | null;
  readonly star: Star | null;
  readonly labelHeight: number;
  readonly labelRise: number;
  readonly chest: number;
  readonly aim: number;
  readonly bow: BowShot | null;
  readonly muzzle: Muzzle | null;
  readonly animator: Animator | null;
  fade(opacity: number): void;
  glow(colour: number, strength: number): void;
  shell(material: THREE.Material): Shell;
  reset(): void;
  dispose(): void;
}

export interface StarUpParts {
  old: Body | null;
  shell: Shell | null;
  shellMaterial: THREE.MeshStandardMaterial | null;
  held: number;
}

export interface UnitView {
  readonly group: THREE.Group;
  readonly squash: THREE.Group;
  readonly unitId: UnitState['unitId'];
  star: Star;
  readonly owned: Star;
  readonly team: Team;
  readonly look: Team;
  readonly summon: boolean;
  readonly minor: boolean;
  readonly key: number;
  body: Body;
  readonly label: CSS2DObject;
  readonly overlay: UnitLabel;
  starUp: StarUpParts | null;
}

const geometry = {
  body: new THREE.CylinderGeometry(0.3, 0.42, 0.9, 6),
  head: new THREE.IcosahedronGeometry(0.25, 0),
  nose: new THREE.ConeGeometry(0.09, 0.28, 4),
};

const noseMaterial = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, flatShading: true });

export class Bodies {
  private readonly shaders = new Map<ModelShader, 'compiling' | 'ready'>();
  private shadersReady = 0;
  private readonly swaps = new ModelSwaps();
  private readonly retired: Body[] = [];

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly target: THREE.WebGLRenderTarget,
    private readonly camera: THREE.Camera,
    private readonly scene: THREE.Scene,
    private readonly samples: (copy: ModelCopy) => THREE.Object3D[],
  ) {}

  get shadersSettled(): boolean {
    return modelShaders().every((shader) => this.shaders.get(shader) === 'ready');
  }

  swapIn(loaded: number, views: Iterable<UnitView>, skip: (view: UnitView) => boolean): boolean {
    this.compileShaders();
    const progress = loaded + this.shadersReady;
    if (!this.swaps.due(this.shadersReady > 0, progress)) return false;
    return this.swaps.swapIn(progress, views, (view) => !skip(view) && this.swapInModel(view)) > 0;
  }

  bodyFor(unitId: UnitState['unitId'], given: Star, minor: boolean): Body {
    const star = modelStar(unitId, given);
    const i = this.retired.findIndex((body) => body.model && body.unitId === unitId && body.star === star);
    if (i >= 0) {
      const body = this.retired.splice(i, 1)[0]!;
      body.reset();
      return body;
    }
    const copy = this.modelReady(unitId, star) ? copyModel(unitId, star) : null;
    if (copy !== null) return modelBody(copy, unitId, star);
    return pawnBody(isLarge(unitId) ? LARGE_PAWN_SCALE : minor ? MINOR_PAWN_SCALE : 1);
  }

  restar(view: UnitView, star: Star): void {
    this.replace(view, this.bodyFor(view.unitId, star, view.minor));
    view.star = star;
  }

  retire(body: Body): void {
    this.retired.push(body);
  }

  disposeRetired(): void {
    for (const body of this.retired) body.dispose();
    this.retired.length = 0;
  }

  private compileShaders(): void {
    const needed = modelShaders();
    if (needed.length === this.shaders.size) return;
    for (const shader of needed) {
      if (this.shaders.has(shader)) continue;
      this.shaders.set(shader, 'compiling');
      const ready = () => {
        if (this.shaders.get(shader) === 'ready') return;
        this.shaders.set(shader, 'ready');
        this.shadersReady++;
      };
      const sample = new THREE.Group().add(...this.samples(shaderSample(shader)));
      this.renderer.setRenderTarget(this.target);
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
        this.renderer.compileAsync(sample, this.camera, this.scene).then(ready, ready);
        setTimeout(ready, COMPILE_WAIT_MS);
      } else {
        this.renderer.compile(sample, this.camera, this.scene);
        queueMicrotask(ready);
      }
      this.renderer.setRenderTarget(null);
    }
  }

  private modelReady(unitId: UnitState['unitId'], star: Star): boolean {
    const shader = modelShader(unitId, star);
    return shader !== null && this.shaders.get(shader) === 'ready';
  }

  private swapInModel(view: UnitView): boolean {
    if (view.body.model) return false;
    if (!this.modelReady(view.unitId, view.star)) return false;
    const copy = copyModel(view.unitId, view.star);
    if (copy === null) return false;
    this.replace(view, modelBody(copy, view.unitId, modelStar(view.unitId, view.star)));
    return true;
  }

  private replace(view: UnitView, body: Body): void {
    const facing = facingOf(view.body);
    view.squash.remove(view.body.object);
    this.retired.push(view.body);
    view.body = body;
    body.turn.rotation.y = facing - body.aim;
    view.squash.add(body.object);
    view.label.position.y = body.labelHeight;
  }
}

export function stand(body: Body, team: Team): void {
  body.turn.rotation.y = (team === 'A' ? Math.PI : 0) - body.aim;
}

export function bowInto(out: Vec3Out, body: Body | undefined): boolean {
  const bow = body?.bow;
  if (!bow) return false;
  const turn = body!.turn.rotation.y;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  out.x = bow.x * cos + bow.z * sin;
  out.y = bow.y;
  out.z = bow.z * cos - bow.x * sin;
  return true;
}

export function muzzleInto(out: Vec3Out, body: Body | undefined): boolean {
  const muzzle = body?.muzzle;
  if (!muzzle) return bowInto(out, body);
  const turn = body!.turn.rotation.y;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  out.x = muzzle[0] * cos + muzzle[2] * sin;
  out.y = muzzle[1];
  out.z = muzzle[2] * cos - muzzle[0] * sin;
  return true;
}

export function facingOf(body: Body | undefined): number {
  return body === undefined ? 0 : body.turn.rotation.y + body.aim;
}

export function pawnBody(scale: number): Body {
  const material = new THREE.MeshStandardMaterial({ color: PAWN_COLOUR, flatShading: true, transparent: true });
  const body = new THREE.Mesh(geometry.body, material);
  body.position.y = 0.45;
  const head = new THREE.Mesh(geometry.head, material);
  head.position.y = 1.1;
  const nose = new THREE.Mesh(geometry.nose, noseMaterial);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.1, 0.3);
  const object = new THREE.Group();
  object.add(body, head, nose);
  object.scale.setScalar(scale);
  return {
    object,
    turn: object,
    model: false,
    unitId: null,
    star: null,
    labelHeight: LABEL.height * scale,
    labelRise: 0,
    chest: PAWN_CHEST * scale,
    aim: 0,
    bow: null,
    muzzle: null,
    animator: null,
    fade: (opacity) => (material.opacity = opacity),
    glow: (colour, strength) => {
      material.emissive.setHex(colour).multiplyScalar(strength);
    },
    shell: (shellMaterial) => {
      const copy = object.clone();
      copy.traverse((node) => {
        if (node instanceof THREE.Mesh) node.material = shellMaterial;
      });
      return { object: copy, follow: () => {}, dispose: () => {} };
    },
    reset: () => {
      material.opacity = 1;
      material.emissive.setHex(0);
    },
    dispose: () => material.dispose(),
  };
}

function modelBody(copy: ModelCopy, unitId: UnitState['unitId'], star: Star): Body {
  const animator = copy.clips === null || copy.lengths === null ? null : new Animator(copy.model, copy.clips, copy.lengths);
  return {
    object: copy.object,
    turn: copy.model,
    model: true,
    unitId,
    star,
    labelHeight: copy.labelHeight,
    labelRise: copy.labelRise,
    chest: copy.chest,
    aim: copy.aim,
    bow: copy.bow,
    muzzle: copy.muzzle,
    animator,
    fade: (opacity) => copy.fade(opacity),
    glow: (colour, strength) => copy.glow(colour, strength),
    shell: (material) => copy.shell(material),
    reset: () => {
      copy.fade(1);
      copy.glow(0, 0);
      animator?.reset();
    },
    dispose: () => {
      animator?.dispose();
      copy.dispose();
    },
  };
}
