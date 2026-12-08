// The arenas the board stands in (docs/viewer-spec.md section 3, Arena): each one static .glb from
// public/arenas, built in Blender from packages/client/art/arenas, its faces shaded flat and darkened
// by the occlusion baked into its vertex colours, and the stage that stands one in a scene with its
// lights, grade and ambience. An arena only sets the scene, so a missing or broken file leaves the
// board on the background colour.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ambienceOf } from './ambient-looks.js';
import { ambienceFor, type Ambience } from './ambient.js';
import { assetUrl } from './assets.js';
import { OPENING, loads } from './load-queue.js';
import { ARENAS, type ArenaId, type ArenaLook } from './look.js';
import type { Post } from './post.js';

/** Each arena as it loads, or once it has. */
const loading = new Map<ArenaId, Promise<THREE.Object3D | null>>();
/** How many times an arena has been asked for, so each try is a load of its own in the queue. */
let tries = 0;

/** Loads an arena, once, ready to add to the scene; null if it didn't load, and then the next call tries again. */
export function loadArena(id: ArenaId): Promise<THREE.Object3D | null> {
  let arena = loading.get(id);
  if (arena === undefined) {
    arena = load(id).then((loaded) => {
      // A failure isn't remembered, so picking the arena again tries again.
      if (loaded === null) loading.delete(id);
      return loaded;
    });
    loading.set(id, arena);
  }
  return arena;
}

async function load(id: ArenaId): Promise<THREE.Object3D | null> {
  try {
    // With the opening's files, ahead of what loads behind them (load-queue.ts).
    const url = assetUrl('arenas', id);
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => loads.add(`${url}#${++tries}`, OPENING, () => new GLTFLoader().loadAsync(url).then(resolve, reject)));
    const arena = gltf.scene;
    arena.name = `arena:${id}`;
    arena.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      // Exported without normals: every face is shaded flat, as the models are.
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial) material.flatShading = true;
      }
    });
    // It never moves.
    arena.updateMatrixWorld(true);
    arena.traverse((object) => {
      object.matrixAutoUpdate = false;
    });
    return arena;
  } catch (error: unknown) {
    console.warn(`The arena ${id} didn't load, so the board stands on the background.`, error);
    return null;
  }
}

/**
 * The arena the board stands in, in a scene: the one chosen, drawn once it has loaded, with its
 * background, fog, lights and grade, and its ambience (ambient.ts), which moves on its own clock,
 * held still under reduced motion.
 */
export class ArenaStage {
  /** Whether the arena has loaded, or failed to. */
  settled = false;
  /** What moves in the arena drawn, or null if nothing does or the person has switched it off. */
  ambience: Ambience | null = null;
  private chosen: ArenaId;
  /** The arena drawn, with its id, or null before one has loaded. */
  private drawn: { id: ArenaId; arena: THREE.Object3D | null } | null = null;
  /** Whether the person lets arenas move (ui/ambience-choice.ts); an arena's ambience is built only once it may. */
  private moves = true;
  /** The arena's sky over its ground, and its sun (look.ts, ArenaLook). */
  private readonly sky = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  /** The ambience's own time, in seconds, and when it was last moved on, in seconds of the page's clock. */
  private clock = 0;
  private last: number | null = null;
  private readonly size = new THREE.Vector2();
  /** The lights of the arena drawn, and the share of their strength they shine at (`dim`). */
  private lights: ArenaLook['lights'];
  private share = 1;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly post: Post,
    /** Called when the arena drawn changes, so the next frame is drawn. */
    private readonly changed: () => void,
    id: ArenaId,
  ) {
    scene.background = new THREE.Color();
    scene.fog = new THREE.Fog(0, 1, 2);
    scene.add(this.sky, this.sun);
    this.chosen = id;
    this.lights = ARENAS[id].lights;
    this.light(ARENAS[id]);
    this.choose(id);
  }

  /**
   * Stands the board in another arena (docs/viewer-spec.md section 3, Arena). The one drawn stays
   * until the new one has loaded, then the arena, its background, fog, lights, grade and ambience
   * change together. It changes nothing in a fight.
   */
  choose(id: ArenaId): void {
    this.chosen = id;
    void loadArena(id).then((arena) => {
      // Another chosen while this one loaded.
      if (this.chosen !== id) return;
      this.settled = true;
      if (this.drawn?.arena) this.scene.remove(this.drawn.arena);
      this.drawn = { id, arena };
      if (arena !== null) this.scene.add(arena);
      this.place();
      this.light(ARENAS[id]);
      this.changed();
    });
  }

  /**
   * Lets the arenas move, or holds them still with nothing of their ambience drawn and the fire
   * glowing as it was built (docs/viewer-spec.md section 3, Ambience).
   */
  setMoving(moves: boolean): void {
    if (moves === this.moves) return;
    this.moves = moves;
    this.place();
    this.changed();
  }

  /** Puts the drawn arena's ambience in the scene, if it has one and arenas may move, and takes out the one before. */
  private place(): void {
    if (this.ambience !== null) {
      this.scene.remove(this.ambience.group);
      this.ambience.on = false;
    }
    const { id, arena } = this.drawn ?? { id: this.chosen, arena: null };
    this.ambience = this.moves && arena !== null ? ambienceFor(arena, ambienceOf(id), ARENAS[id]) : null;
    if (this.ambience !== null) {
      this.ambience.on = true;
      this.scene.add(this.ambience.group);
    }
  }

  /** Moves the ambience on to `now`, in seconds, unless `still`, and turns it to `camera` as `renderer` draws. */
  update(now: number, still: boolean, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    if (this.last !== null && !still) this.clock += Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    this.ambience?.update(this.clock, camera, renderer.getDrawingBufferSize(this.size).y);
  }

  /**
   * Sets the sky and the sun to a share of their strength, 1 for their own, as the play page's trait
   * highlight's spotlight does (docs/game-spec.md section 12, The trait highlight). Only uniforms change.
   */
  dim(share: number): void {
    if (share === this.share) return;
    this.share = share;
    this.shine();
    this.changed();
  }

  private shine(): void {
    this.sky.intensity = this.lights.ambient * this.share;
    this.sun.intensity = this.lights.sunIntensity * this.share;
  }

  /** The background, fog, lights and grade of an arena. */
  private light({ atmosphere, lights, grade }: ArenaLook): void {
    (this.scene.background as THREE.Color).setHex(atmosphere.colour);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(atmosphere.colour);
    fog.near = atmosphere.fogNear;
    fog.far = atmosphere.fogFar;
    this.lights = lights;
    this.sky.color.setHex(lights.sky);
    this.sky.groundColor.setHex(lights.ground);
    this.sun.color.setHex(lights.sun);
    this.sun.position.set(...lights.sunFrom);
    this.shine();
    this.post.setGrade(grade);
  }
}
