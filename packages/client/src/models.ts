// The models of units, monsters and summons (docs/viewer-spec.md section 4, "Models", "Star levels"
// and "In the viewer"). Each file is loaded once, and every unit drawn with one gets its own copy,
// drawn for its star level, which is always 1★ for monsters and summons: the geometry and clips are
// shared, the materials are its own, with `team` in the unit's livery colour (livery.ts), the same on
// both sides, `trim` in its star level's, and every one able to fade. Until a unit's model has loaded,
// or if it has none, the scene draws the unit as a pawn.

import { TICKS_PER_SECOND, type Star, type UnitState } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import MODEL_FILES from 'virtual:models';
import { aimOf } from './aim.js';
import { assetUrl } from './assets.js';
import { CLIPS, clipsNeeded, type ClipLengths, type ClipName, type ClipSet } from './animation.js';
import { liveryOf } from './livery.js';
import { modelLoadOrder } from './load-order.js';
import { OPENING, URGENT, loads } from './load-queue.js';
import { labelHeight, pickModel, starColour, starScale, victoryRise } from './stars.js';
import { hasAbility, isLarge, modelStar } from './units.js';

/** The material every model has that takes the unit's livery colour, the same on both sides (section 4, Livery). */
const TEAM_MATERIAL = 'team';

/** The material of fittings, coloured by star level (section 4, Star levels: Trim). */
const TRIM_MATERIAL = 'trim';

/** How high a unit's chest is, as a share of the height of its `head` bone, which sits at the neck. */
const CHEST_SHARE = 0.85;

/** Where a model without a `head` bone has its chest, as a share of its height: a pawn's. */
const STATIC_CHEST_SHARE = 0.69;

/**
 * How far ahead of its nock, along the arrow, an archer's shot leaves its bow: about the middle of a
 * nocked arrow, where the projectile drawn in its place is centred.
 */
const ARROW_AHEAD = 0.3;

/**
 * Where an archer's model looses its shot, at its scale (docs/viewer-spec.md section 5, Facing and
 * Projectiles): from its nocked arrow as it stands, in its own frame, and how far to the side of its
 * centre the arrow's line runs, which the scene turns it a little further for, so the line goes
 * through its target: the cross product, x by z less z by x, of where the shot leaves and the way
 * the arrow points, level.
 */
export interface BowShot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly line: number;
}

/**
 * How many times a frame a clip is measured for the heights its label clears: on each frame and
 * halfway to the next, since display time shows the clip between its frames too.
 */
const HEIGHT_STEPS = 2;

/** The files in `public/models`, by name without `.glb`, listed when the client is built or served. */
const AVAILABLE: ReadonlySet<string> = new Set(MODEL_FILES);

/**
 * The shader a model's materials need. Every model's materials are of one kind (double-sided,
 * untextured), so one shader serves every rigged model, skinned on the GPU, and one every static one.
 */
export type ModelShader = 'skinned' | 'static';

interface Model {
  /** The unit it is a model of. */
  readonly unitId: UnitState['unitId'];
  readonly scene: THREE.Object3D;
  readonly shader: ModelShader;
  /** Whether it is a Large unit's, whose label clears its top (stars.ts, modelLabelHeight). */
  readonly large: boolean;
  /**
   * Its clips: all seven, or the six without `cast` for a fighter with no ability; null when it has
   * no rig or not all the clips its fighter needs, so it is drawn static.
   */
  readonly clips: ClipSet<THREE.AnimationClip> | null;
  readonly lengths: ClipLengths | null;
  /**
   * How far it reaches from its centre on the ground, at scale 1, which its meshes' bounds hold: for a
   * model that plays its clips, the furthest any frame of any clip takes it, from its armature's
   * `reach`; for a static one, as it stands.
   */
  readonly reach: number;
  /** How far it reaches from its centre on the ground as it stands, at scale 1, which its star level's scale keeps within the hex. */
  readonly standing: number;
  /** The height of its top as it stands, at scale 1. */
  readonly top: number;
  /** How far to its left it shoots, in radians (aim.ts). */
  readonly aim: number;
  /** Where a rigged archer's shot leaves, from its `arrow` bone, at scale 1; null for any other model. */
  readonly bow: BowShot | null;
  /** The highest it reaches in `attack` and `cast`, which its label clears; never below `top`, and `top` for a static model. */
  readonly strike: number;
  /**
   * The highest it reaches in `victory`, with its weapon raised, which a winner's label rises to
   * clear; never below `top`, and `top` for a static model.
   */
  readonly raised: number;
  /** The height of its chest as it stands, at scale 1, from its `head` bone; null for a model without one. */
  readonly chest: number | null;
  /**
   * Where its ranged attack's shot leaves, at scale 1, in its own frame facing +z: its armature's
   * `muzzle`, where its attack clip looses the shot; null for a model without one.
   */
  readonly muzzle: Muzzle | null;
}

/** A point in a model's own frame, as x, y and z, facing +z: where its shot leaves. */
export type Muzzle = readonly [number, number, number];

/** Models by file name once loaded; null for a file that didn't load. */
const models = new Map<string, Model | null>();
let loaded = 0;
/** The 1★ models of what a game's opening can show (load-order.ts), and how many of them have loaded or failed. */
const openingModels = new Set<string>();
let openingSettled = 0;
let loader: GLTFLoader | null = null;
/** The shaders the models loaded so far need, in the order first needed, and the first model to need each. */
const shaders: ModelShader[] = [];
const samples = new Map<ModelShader, Model>();

/**
 * Queues every unit's, monster's and summon's 1★ model, once, to load in the background in the order
 * load-order.ts gives, the opening's first. A unit's 2★ and 3★ models load once it is drawn (`request`).
 */
export function loadModels(): void {
  for (const { id, priority } of modelLoadOrder()) {
    const name = pickModel(id, 1, AVAILABLE);
    if (name === null) continue;
    if (priority === OPENING) openingModels.add(name);
    load(name, id, priority);
  }
}

/** How many of the opening's 1★ models have loaded or failed, of how many: the play page's loading screen waits for them. */
export function openingModelsSettled(): { readonly done: number; readonly total: number } {
  return { done: openingSettled, total: openingModels.size };
}

/** How many models have loaded so far. The scene swaps pawns for models when it goes up. */
export function modelsLoaded(): number {
  return loaded;
}

/** The shaders the models loaded so far need, in the order they were first needed. */
export function modelShaders(): readonly ModelShader[] {
  return shaders;
}

/**
 * The shader the model for a unit at a star level needs, or null if it has none or it hasn't loaded
 * yet. Starts loading it, if it hasn't, and the model for the next star level.
 */
export function modelShader(unitId: UnitState['unitId'], star: Star): ModelShader | null {
  return request(unitId, star)?.shader ?? null;
}

/**
 * A copy of the model for a unit at a star level, with `team` in its livery colour and
 * `trim` in the star level's colour; null if it has none or it hasn't loaded yet. A monster or
 * summon is drawn at 1★, whatever it is given.
 */
export function copyModel(unitId: UnitState['unitId'], star: Star): ModelCopy | null {
  const model = request(unitId, star);
  return model === null ? null : new ModelCopy(model, modelStar(unitId, star));
}

/**
 * A copy of the first model to load that needs a shader. The scene compiles the shader
 * from it before it draws any model that needs it.
 */
export function shaderSample(shader: ModelShader): ModelCopy {
  return new ModelCopy(samples.get(shader)!, 1);
}

/**
 * A unit's model at a star level, the level below standing in while one doesn't exist (stars.ts,
 * pickModel), or null if it has none or it is still loading. Loads it ahead of everything waiting, if
 * it hasn't, and the next star level's, so a unit that is upgraded has its model sooner. Monsters and
 * summons have their 1★ model only.
 */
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

/** Queues a model file to load at a priority (load-queue.ts), or moves it up to it; each file loads once. */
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
  // All seven, or the six without `cast` for a fighter with no ability, which never casts.
  const missing = clipsNeeded(hasAbility(unitId)).filter((clip) => clips[clip] === undefined);
  if (skinned && missing.length > 0) console.warn(`The model ${name} has no ${missing.join(', ')} clip, so it is drawn static.`);
  const complete = skinned && missing.length === 0 ? (clips as ClipSet<THREE.AnimationClip>) : null;
  scene.updateMatrixWorld(true);
  const rest = measure(scene);
  let strike = rest.top;
  let raised = rest.top;
  let reach = rest.reach;
  if (complete !== null) {
    const posed = new PosedCopy(scene, meshes);
    strike = Math.max(rest.top, posed.highest(complete.cast === undefined ? [complete.attack] : [complete.attack, complete.cast]));
    raised = Math.max(rest.top, posed.highest([complete.victory]));
    posed.dispose();
    const extra = armatureReach(scene);
    if (extra === null) console.warn(`The model ${name} has no reach in its armature's extras, so it is bounded by its reach as it stands.`);
    else reach = extra;
    boundPoses(meshes, reach, Math.max(strike, raised));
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

/**
 * Where a model's nocked arrow looses its shot, from its `arrow` bone as it stands (its head at the
 * nock, along its +y), or null if it has none. The scene's world matrices must be up to date.
 */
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

/**
 * Where a model's shot leaves, at scale 1: from its own armature, or else its unit's 1★ model's,
 * since a gear or book model keeps the unit's build and weapon; null if neither has one, and the
 * scene looses it from an archer's bow, or ahead of the chest.
 */
function muzzleOf(model: Model): Muzzle | null {
  return model.muzzle ?? models.get(model.unitId)?.muzzle ?? null;
}

/**
 * The `muzzle` the rig kit writes into a ranged model's armature node (art/rig.py): where its attack
 * clip looses the shot, on its `strike` frame. null if the model has none, or it isn't three numbers.
 */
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

/**
 * The height of a model's chest as it stands, at scale 1: from its own `head` bone, or else its
 * unit's 1★ model's, since a gear or book model keeps the unit's build, if that has loaded with one;
 * otherwise a share of its height, as a pawn's.
 */
function chestOf(model: Model): number {
  return model.chest ?? models.get(model.unitId)?.chest ?? STATIC_CHEST_SHARE * model.top;
}

/**
 * How high a model's top is as it stands, and how far it reaches from its centre on the ground,
 * vertex by vertex. A rigged model stands as built, in its bind pose, so its vertices are where its
 * mesh puts them.
 */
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

/**
 * The `reach` the rig kit writes into a rigged model's armature node (art/rig.py): the furthest from
 * its centre any frame of any clip takes it, on frames or between them. GLTFLoader puts a node's
 * extras in its userData. null if the model has none.
 */
function armatureReach(scene: THREE.Object3D): number | null {
  let reach: number | null = null;
  scene.traverse((node) => {
    const value: unknown = node.userData.reach;
    if (reach === null && typeof value === 'number' && value > 0) reach = value;
  });
  return reach;
}

/** How much room the bounds of a rigged model's meshes leave round the column its clips keep to. */
const BOUNDS_MARGIN = 1.1;

/**
 * Gives a rigged model's skinned meshes bounds that hold every pose its clips give it: a sphere round
 * the column it keeps to, `reach` from its centre and `height` tall, with a margin. A raycast, as
 * hovering a unit makes, tests a mesh against its bounds before its triangles, and Three.js would
 * otherwise work them out once, in whatever pose the mesh is first hit in, and miss a blow that
 * reaches further. Its copies are given them with the rest of the mesh.
 */
function boundPoses(meshes: readonly THREE.SkinnedMesh[], reach: number, height: number): void {
  const inverse = new THREE.Matrix4();
  for (const mesh of meshes) {
    const bounds = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), BOUNDS_MARGIN * Math.hypot(reach, height / 2));
    // Skinned as it is drawn, a mesh's vertices are in its own space, not the model's.
    mesh.boundingSphere = bounds.applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  }
}

/** The skinned meshes of a model, in the order a traversal visits them. */
function skinnedMeshes(scene: THREE.Object3D): THREE.SkinnedMesh[] {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  return meshes;
}

/**
 * A copy of a rigged model to pose and measure as it loads, so the model itself stays as built for
 * the copies made from it.
 */
class PosedCopy {
  private readonly copy: THREE.Object3D;
  private readonly parts: SkinnedPart[];
  private readonly mixer: THREE.AnimationMixer;
  private readonly matrix = new THREE.Matrix4();

  constructor(scene: THREE.Object3D, meshes: readonly THREE.SkinnedMesh[]) {
    this.copy = cloneSkinned(scene);
    // The copy's skinned meshes share the model's geometry, and its vertices with them.
    this.parts = skinnedMeshes(this.copy).map((mesh, i) => skinnedPart(mesh, verticesOf(meshes[i]!.geometry)));
    this.mixer = new THREE.AnimationMixer(this.copy);
  }

  /**
   * The highest the model reaches in any of these clips: posed HEIGHT_STEPS times a frame, from its
   * first frame to its last.
   */
  highest(clips: readonly THREE.AnimationClip[]): number {
    let top = -Infinity;
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip).play();
      const steps = Math.round(clip.duration * TICKS_PER_SECOND * HEIGHT_STEPS);
      for (let step = 0; step <= steps; step++) {
        // With no time passing, the mixer poses the clip at the time set, its end included.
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

/** A skinned mesh's vertices, with up to four bones and weights each, read once. */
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

/** A skinned mesh of a posed copy, with its vertices. */
interface SkinnedPart extends Vertices {
  readonly mesh: THREE.SkinnedMesh;
  /** For each bone, the row of its whole transform that gives a vertex's height. */
  readonly rows: Float64Array;
}

function skinnedPart(mesh: THREE.SkinnedMesh, vertices: Vertices): SkinnedPart {
  return { mesh, ...vertices, rows: new Float64Array(4 * mesh.skeleton.bones.length) };
}

/**
 * The height of a skinned mesh's highest vertex as its bones stand now, skinned as the GPU draws
 * it. Only heights are needed, so each vertex costs a dot product per bone it follows.
 */
function skinnedTop({ mesh, positions, bones, weights, rows }: SkinnedPart, matrix: THREE.Matrix4): number {
  const { skeleton } = mesh;
  for (let b = 0; b < skeleton.bones.length; b++) {
    matrix
      .multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse)
      .multiply(skeleton.bones[b]!.matrixWorld)
      .multiply(skeleton.boneInverses[b]!)
      .multiply(mesh.bindMatrix);
    // The second row, from Three.js's column-major elements.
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

/**
 * A star-up's shell (docs/viewer-spec.md section 4, Star-up): a copy of a unit's model in one
 * material, its bones following the model's, so it closes round the unit as it stands.
 */
export interface Shell {
  /** What the scene adds next to the model: the copy, at the model's scale and facing. */
  readonly object: THREE.Object3D;
  /** Poses its bones as the model's are. */
  follow(): void;
  /** Frees what is its own: its skeleton's bone texture. Its material is the scene's. */
  dispose(): void;
}

/** One unit's copy of its model. */
export class ModelCopy {
  /** What the scene adds to the unit's group: the model. */
  readonly object = new THREE.Group();
  /** The model, standing on its tile and scaled for its star level, which turns to face; its clips play on it. */
  readonly model: THREE.Object3D;
  /** Its clips, shared with the other copies, without `cast` for a fighter with no ability; null for a static model. */
  readonly clips: ClipSet<THREE.AnimationClip> | null;
  readonly lengths: ClipLengths | null;
  /** How much bigger than built it is drawn, for its star level (stars.ts, starScale). */
  readonly scale: number;
  /** Where its label's bottom edge sits, above the ground (stars.ts, labelHeight). */
  readonly labelHeight: number;
  /** How much higher its label goes once `victory` has faded in (stars.ts, victoryRise). */
  readonly labelRise: number;
  /** The height of its chest as it stands, which projectiles leave from and strike. */
  readonly chest: number;
  /** How far to its left it shoots, in radians (aim.ts): what the scene takes off the way it faces. */
  readonly aim: number;
  /** Where its shot leaves, at its scale, for a rigged archer; null for any other model. */
  readonly bow: BowShot | null;
  /** Where its ranged attack's shot leaves, scaled, in its own frame facing +z; null to loose it from ahead of the chest. */
  readonly muzzle: Muzzle | null;
  /** Every material of the copy, all its own. */
  private readonly materials: readonly THREE.MeshStandardMaterial[];
  private readonly skeletons: readonly THREE.Skeleton[];
  private opacity = 1;
  /** Each material's own emissive colour, kept while a star-up's glow is laid over it; null until one is. */
  private emissives: THREE.Color[] | null = null;
  private glowing = { colour: 0, strength: 0 };

  constructor(model: Model, star: Star) {
    this.clips = model.clips;
    this.lengths = model.lengths;
    this.scale = starScale(star, model.standing);
    this.labelHeight = labelHeight(this.scale, model.top, model.large, model.strike);
    this.labelRise = victoryRise(this.scale, model.top, model.large, model.strike, model.raised);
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
        fadeable(copy);
        materials.set(material, copy);
      }
      return copy;
    };
    this.model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material);
      if (node instanceof THREE.SkinnedMesh) {
        skeletons.add(node.skeleton);
        // Three.js works out its bounds once, as it stands; a clip shouldn't make it vanish at the edge of the view.
        node.frustumCulled = false;
      }
    });
    this.object.add(this.model);
    this.materials = [...materials.values()];
    this.skeletons = [...skeletons];
  }

  /** Fades every material together, for untargetable and dying units. */
  fade(opacity: number): void {
    if (opacity === this.opacity) return;
    this.opacity = opacity;
    for (const material of this.materials) material.opacity = opacity;
  }

  /**
   * Lights every material from within in `colour` at `strength`, over its own emissive colour, as a
   * star-up's glow does; 0 puts it back as it was. Only uniforms change, so no shader is built.
   */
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

  /** A star-up's shell: a copy of the model in `material`, with bones of its own that follow the model's. */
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

  /** Frees what is the copy's own: its materials and its skeleton's bone texture. */
  dispose(): void {
    for (const material of this.materials) material.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
  }
}

/**
 * Makes a material able to fade without a new shader: drawn as transparent all along, as the pawns
 * are, which looks the same at full opacity. Three.js would draw a transparent double-sided part
 * twice a frame, setting its shader up again each time; once is enough for a see-through unit.
 */
function fadeable(material: THREE.Material): void {
  material.transparent = true;
  material.forceSinglePass = true;
}

/**
 * A copy of a rigged model, with its own bones. SkeletonUtils gives each skinned part a skeleton
 * of its own; the parts of one model share one again, so its bones are worked out and sent to the
 * GPU once a frame rather than once for each part.
 */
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

/** Visits a tree and its copy together. */
function pair(a: THREE.Object3D, b: THREE.Object3D, visit: (a: THREE.Object3D, b: THREE.Object3D) => void): void {
  visit(a, b);
  for (let i = 0; i < a.children.length; i++) pair(a.children[i]!, b.children[i]!, visit);
}
