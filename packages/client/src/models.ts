import { TICKS_PER_SECOND, type Star, type UnitState } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import MODEL_FILES from 'virtual:models';
import { aimOf } from './aim.js';
import { assetUrl } from './assets.js';
import { unitMaterial } from './back-light.js';
import { CLIPS, clipsNeeded, type ClipLengths, type ClipName, type ClipSet, type PoseHeights } from './animation.js';
import { liveryOf } from './livery.js';
import { modelLoadOrder } from './load-order.js';
import { OPENING, URGENT, loads } from './load-queue.js';
import { labelHeight, pickModel, poseRises, starColour, starScale } from './stars.js';
import { hasAbility, isLarge, modelStar } from './units.js';

const TEAM_MATERIAL = 'team';

const TRIM_MATERIAL = 'trim';

const CHEST_SHARE = 0.85;

const STATIC_CHEST_SHARE = 0.69;

const ARROW_AHEAD = 0.3;

export interface BowShot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly line: number;
}

const HEIGHT_STEPS = 2;

const AVAILABLE: ReadonlySet<string> = new Set(MODEL_FILES);

export type ModelShader = 'skinned' | 'static';

interface Model {
  readonly unitId: UnitState['unitId'];
  readonly scene: THREE.Object3D;
  readonly shader: ModelShader;
  readonly large: boolean;
  readonly clips: ClipSet<THREE.AnimationClip> | null;
  readonly lengths: ClipLengths | null;
  readonly reach: number;
  readonly standing: number;
  readonly top: number;
  readonly aim: number;
  readonly bow: BowShot | null;
  readonly strike: number;
  readonly raised: PoseHeights;
  readonly chest: number | null;
  readonly muzzle: Muzzle | null;
}

export type Muzzle = readonly [number, number, number];

const models = new Map<string, Model | null>();
let loaded = 0;
const openingModels = new Set<string>();
let openingSettled = 0;
let loader: GLTFLoader | null = null;
const shaders: ModelShader[] = [];
const samples = new Map<ModelShader, Model>();

export function loadModels(): void {
  for (const { id, priority } of modelLoadOrder()) {
    const name = pickModel(id, 1, AVAILABLE);
    if (name === null) continue;
    if (priority === OPENING) openingModels.add(name);
    load(name, id, priority);
  }
}

export function openingModelsSettled(): { readonly done: number; readonly total: number } {
  return { done: openingSettled, total: openingModels.size };
}

export function modelsLoaded(): number {
  return loaded;
}

export function modelShaders(): readonly ModelShader[] {
  return shaders;
}

export function modelShader(unitId: UnitState['unitId'], star: Star): ModelShader | null {
  return request(unitId, star)?.shader ?? null;
}

export function copyModel(unitId: UnitState['unitId'], star: Star): ModelCopy | null {
  const model = request(unitId, star);
  return model === null ? null : new ModelCopy(model, modelStar(unitId, star));
}

export function shaderSample(shader: ModelShader): ModelCopy {
  return new ModelCopy(samples.get(shader)!, 1);
}

function request(unitId: UnitState['unitId'], given: Star): Model | null {
  const star = modelStar(unitId, given);
  const name = pickModel(unitId, star, AVAILABLE);
  if (name === null) return null;
  load(name, unitId, URGENT);
  if (star < 3) {
    const next = pickModel(unitId, (star + 1) as Star, AVAILABLE);
    if (next !== null) load(next, unitId, URGENT);
  }
  return models.get(name) ?? null;
}

function load(name: string, unitId: UnitState['unitId'], priority: number): void {
  const url = assetUrl('models', name);
  loads.add(url, priority, () =>
    (loader ??= new GLTFLoader())
      .loadAsync(url)
      .then((gltf) => {
        const model = prepare(name, unitId, gltf.scene, gltf.animations);
        models.set(name, model);
        if (!samples.has(model.shader)) {
          samples.set(model.shader, model);
          shaders.push(model.shader);
        }
        loaded++;
      })
      .catch((error: unknown) => {
        models.set(name, null);
        console.warn(`The model ${name} didn't load, so its unit is drawn as a pawn.`, error);
      })
      .finally(() => {
        if (openingModels.has(name)) openingSettled++;
      }),
  );
}

function prepare(name: string, unitId: UnitState['unitId'], scene: THREE.Object3D, animations: readonly THREE.AnimationClip[]): Model {
  const meshes = skinnedMeshes(scene);
  const skinned = meshes.length > 0;
  const clips: Partial<Record<ClipName, THREE.AnimationClip>> = {};
  for (const clip of animations) if ((CLIPS as readonly string[]).includes(clip.name)) clips[clip.name as ClipName] = clip;
  const missing = clipsNeeded(hasAbility(unitId)).filter((clip) => clips[clip] === undefined);
  if (skinned && missing.length > 0) console.warn(`The model ${name} has no ${missing.join(', ')} clip, so it is drawn static.`);
  const complete = skinned && missing.length === 0 ? (clips as ClipSet<THREE.AnimationClip>) : null;
  scene.updateMatrixWorld(true);
  const rest = measure(scene);
  let strike = rest.top;
  let raised: PoseHeights = { victory: rest.top, moment: rest.top };
  let reach = rest.reach;
  if (complete !== null) {
    const posed = new PosedCopy(scene, meshes);
    strike = Math.max(rest.top, posed.highest(complete.cast === undefined ? [complete.attack] : [complete.attack, complete.cast]));
    raised = { victory: posed.highest([complete.victory]), moment: complete.moment === undefined ? rest.top : posed.highest([complete.moment]) };
    posed.dispose();
    const extra = armatureReach(scene);
    if (extra === null) console.warn(`The model ${name} has no reach in its armature's extras, so it is bounded by its reach as it stands.`);
    else reach = extra;
    boundPoses(meshes, reach, Math.max(strike, raised.victory, raised.moment));
  }
  const head = scene.getObjectByName('head');
  return {
    unitId,
    scene,
    shader: skinned ? 'skinned' : 'static',
    large: isLarge(unitId),
    clips: complete,
    lengths: complete === null ? null : lengthsOf(complete),
    reach,
    standing: rest.reach,
    top: rest.top,
    aim: aimOf(name),
    bow: complete === null ? null : bowOf(scene),
    strike,
    raised,
    chest: head instanceof THREE.Bone ? CHEST_SHARE * head.getWorldPosition(new THREE.Vector3()).y : null,
    muzzle: complete === null ? null : armatureMuzzle(scene),
  };
}

function bowOf(scene: THREE.Object3D): BowShot | null {
  const arrow = scene.getObjectByName('arrow');
  if (!(arrow instanceof THREE.Bone)) return null;
  const nock = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  arrow.matrixWorld.decompose(nock, turn, new THREE.Vector3());
  const along = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
  const flat = Math.hypot(along.x, along.z);
  if (flat < 1e-6) return null;
  const at = nock.addScaledVector(along, ARROW_AHEAD);
  return { x: at.x, y: at.y, z: at.z, line: (at.x * along.z - at.z * along.x) / flat };
}

function muzzleOf(model: Model): Muzzle | null {
  return model.muzzle ?? models.get(model.unitId)?.muzzle ?? null;
}

function armatureMuzzle(scene: THREE.Object3D): Muzzle | null {
  let muzzle: Muzzle | null = null;
  scene.traverse((node) => {
   const value: unknown = node.userData.muzzle;
   if (muzzle === null && Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === 'number' && Number.isFinite(v))) {
     muzzle = [value[0] as number, value[1] as number, value[2] as number];
   }
  });
  return muzzle;
}

function chestOf(model: Model): number {
  return model.chest ?? models.get(model.unitId)?.chest ?? STATIC_CHEST_SHARE * model.top;
}

function measure(scene: THREE.Object3D): { top: number; reach: number } {
  const v = new THREE.Vector3();
  let reach = 0;
  let top = 0;
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = (object.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      reach = Math.max(reach, Math.hypot(v.x, v.z));
      top = Math.max(top, v.y);
    }
  });
  return { top, reach };
}

function armatureReach(scene: THREE.Object3D): number | null {
  let reach: number | null = null;
  scene.traverse((node) => {
    const value: unknown = node.userData.reach;
    if (reach === null && typeof value === 'number' && value > 0) reach = value;
  });
  return reach;
}

const BOUNDS_MARGIN = 1.1;

function boundPoses(meshes: readonly THREE.SkinnedMesh[], reach: number, height: number): void {
  const inverse = new THREE.Matrix4();
  for (const mesh of meshes) {
    const bounds = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), BOUNDS_MARGIN * Math.hypot(reach, height / 2));
    mesh.boundingSphere = bounds.applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  }
}

function skinnedMeshes(scene: THREE.Object3D): THREE.SkinnedMesh[] {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  return meshes;
}

class PosedCopy {
  private readonly copy: THREE.Object3D;
  private readonly parts: SkinnedPart[];
  private readonly mixer: THREE.AnimationMixer;
  private readonly matrix = new THREE.Matrix4();

  constructor(scene: THREE.Object3D, meshes: readonly THREE.SkinnedMesh[]) {
    this.copy = cloneSkinned(scene);
    this.parts = skinnedMeshes(this.copy).map((mesh, i) => skinnedPart(mesh, verticesOf(meshes[i]!.geometry)));
    this.mixer = new THREE.AnimationMixer(this.copy);
  }

  highest(clips: readonly THREE.AnimationClip[]): number {
    let top = -Infinity;
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip).play();
      const steps = Math.round(clip.duration * TICKS_PER_SECOND * HEIGHT_STEPS);
      for (let step = 0; step <= steps; step++) {
        action.time = Math.min(step / (TICKS_PER_SECOND * HEIGHT_STEPS), clip.duration);
        this.mixer.update(0);
        this.copy.updateMatrixWorld(true);
        for (const part of this.parts) top = Math.max(top, skinnedTop(part, this.matrix));
      }
      action.stop();
    }
    return top;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.copy);
  }
}

interface Vertices {
  readonly positions: Float32Array;
  readonly bones: Uint16Array;
  readonly weights: Float32Array;
}

function verticesOf(geometry: THREE.BufferGeometry): Vertices {
  const position = geometry.getAttribute('position');
  const index = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const positions = new Float32Array(3 * position.count);
  const bones = new Uint16Array(4 * position.count);
  const weights = new Float32Array(4 * position.count);
  for (let i = 0; i < position.count; i++) {
    positions[3 * i] = position.getX(i);
    positions[3 * i + 1] = position.getY(i);
    positions[3 * i + 2] = position.getZ(i);
    for (let k = 0; k < 4; k++) {
      bones[4 * i + k] = index.getComponent(i, k);
      weights[4 * i + k] = weight.getComponent(i, k);
    }
  }
  return { positions, bones, weights };
}

interface SkinnedPart extends Vertices {
  readonly mesh: THREE.SkinnedMesh;
  readonly rows: Float64Array;
}

function skinnedPart(mesh: THREE.SkinnedMesh, vertices: Vertices): SkinnedPart {
  return { mesh, ...vertices, rows: new Float64Array(4 * mesh.skeleton.bones.length) };
}

function skinnedTop({ mesh, positions, bones, weights, rows }: SkinnedPart, matrix: THREE.Matrix4): number {
  const { skeleton } = mesh;
  for (let b = 0; b < skeleton.bones.length; b++) {
    matrix
      .multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse)
      .multiply(skeleton.bones[b]!.matrixWorld)
      .multiply(skeleton.boneInverses[b]!)
      .multiply(mesh.bindMatrix);
    const e = matrix.elements;
    rows[4 * b] = e[1]!;
    rows[4 * b + 1] = e[5]!;
    rows[4 * b + 2] = e[9]!;
    rows[4 * b + 3] = e[13]!;
  }
  let top = -Infinity;
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[3 * i]!;
    const y = positions[3 * i + 1]!;
    const z = positions[3 * i + 2]!;
    let height = 0;
    for (let k = 0; k < 4; k++) {
      const w = weights[4 * i + k]!;
      if (w === 0) continue;
      const r = 4 * bones[4 * i + k]!;
      height += w * (rows[r]! * x + rows[r + 1]! * y + rows[r + 2]! * z + rows[r + 3]!);
    }
    if (height > top) top = height;
  }
  return top;
}

function lengthsOf(clips: ClipSet<THREE.AnimationClip>): ClipLengths {
  const lengths: Partial<Record<ClipName, number>> = {};
  for (const name of CLIPS) {
    const clip = clips[name];
    if (clip !== undefined) lengths[name] = clip.duration;
  }
  return lengths as ClipLengths;
}

export interface Shell {
  readonly object: THREE.Object3D;
  follow(): void;
  dispose(): void;
}

export class ModelCopy {
  readonly object = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly clips: ClipSet<THREE.AnimationClip> | null;
  readonly lengths: ClipLengths | null;
  readonly scale: number;
  readonly labelHeight: number;
  readonly labelRises: PoseHeights;
  readonly chest: number;
  readonly aim: number;
  readonly bow: BowShot | null;
  readonly muzzle: Muzzle | null;
  private readonly materials: readonly THREE.MeshStandardMaterial[];
  private readonly skeletons: readonly THREE.Skeleton[];
  private opacity = 1;
  private emissives: THREE.Color[] | null = null;
  private glowing = { colour: 0, strength: 0 };

  constructor(model: Model, star: Star) {
    this.clips = model.clips;
    this.lengths = model.lengths;
    this.scale = starScale(star, model.standing);
    this.labelHeight = labelHeight(this.scale, model.top, model.large, model.strike);
    this.labelRises = poseRises(this.scale, model.top, model.large, model.strike, model.raised);
    this.chest = this.scale * chestOf(model);
    this.aim = model.aim;
    const { bow } = model;
    const k = this.scale;
    this.bow = bow === null ? null : { x: k * bow.x, y: k * bow.y, z: k * bow.z, line: k * bow.line };
    const muzzle = muzzleOf(model);
    this.muzzle = muzzle === null ? null : [muzzle[0] * this.scale, muzzle[1] * this.scale, muzzle[2] * this.scale];
    this.model = model.shader === 'skinned' ? cloneRig(model.scene) : model.scene.clone();
    this.model.scale.setScalar(this.scale);
    const materials = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const skeletons = new Set<THREE.Skeleton>();
    const own = (material: THREE.Material) => {
      let copy = materials.get(material);
      if (copy === undefined) {
        copy = (material as THREE.MeshStandardMaterial).clone();
        if (copy.name === TEAM_MATERIAL) copy.color.setHex(liveryOf(model.unitId));
        if (copy.name === TRIM_MATERIAL) copy.color.setHex(starColour('trim', star));
        unitMaterial(copy);
        materials.set(material, copy);
      }
      return copy;
    };
    this.model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material);
      if (node instanceof THREE.SkinnedMesh) {
        skeletons.add(node.skeleton);
        node.frustumCulled = false;
      }
    });
    this.object.add(this.model);
    this.materials = [...materials.values()];
    this.skeletons = [...skeletons];
  }

  fade(opacity: number): void {
    if (opacity === this.opacity) return;
    this.opacity = opacity;
    for (const material of this.materials) material.opacity = opacity;
  }

  glow(colour: number, strength: number): void {
    const glowing = this.glowing;
    if (colour === glowing.colour && strength === glowing.strength) return;
    glowing.colour = colour;
    glowing.strength = strength;
    this.emissives ??= this.materials.map((material) => material.emissive.clone().multiplyScalar(material.emissiveIntensity));
    for (let i = 0; i < this.materials.length; i++) {
      const material = this.materials[i]!;
      material.emissive.setHex(colour).multiplyScalar(strength).add(this.emissives[i]!);
      material.emissiveIntensity = 1;
    }
  }

  shell(material: THREE.Material): Shell {
    const skinned = this.skeletons.length > 0;
    const copy = skinned ? cloneRig(this.model) : this.model.clone();
    const skeletons = new Set<THREE.Skeleton>();
    copy.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.material = material;
      if (node instanceof THREE.SkinnedMesh) {
        skeletons.add(node.skeleton);
        node.frustumCulled = false;
      }
    });
    const from: THREE.Object3D[] = [];
    const to: THREE.Object3D[] = [];
    pair(this.model, copy, (a, b) => {
      if (a instanceof THREE.Bone) {
        from.push(a);
        to.push(b);
      }
    });
    return {
      object: copy,
      follow: () => {
        for (let i = 0; i < from.length; i++) {
          to[i]!.position.copy(from[i]!.position);
          to[i]!.quaternion.copy(from[i]!.quaternion);
          to[i]!.scale.copy(from[i]!.scale);
        }
      },
      dispose: () => {
        for (const skeleton of skeletons) skeleton.dispose();
      },
    };
  }

  dispose(): void {
    for (const material of this.materials) material.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
  }
}

function cloneRig(source: THREE.Object3D): THREE.Object3D {
  const copy = cloneSkinned(source);
  const shared = new Map<THREE.Skeleton, THREE.Skeleton>();
  pair(source, copy, (from, to) => {
    if (!(from instanceof THREE.SkinnedMesh) || !(to instanceof THREE.SkinnedMesh)) return;
    const skeleton = shared.get(from.skeleton);
    if (skeleton === undefined) shared.set(from.skeleton, to.skeleton);
    else to.bind(skeleton, to.bindMatrix);
  });
  return copy;
}

function pair(a: THREE.Object3D, b: THREE.Object3D, visit: (a: THREE.Object3D, b: THREE.Object3D) => void): void {
  visit(a, b);
  for (let i = 0; i < a.children.length; i++) pair(a.children[i]!, b.children[i]!, visit);
}
