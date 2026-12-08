// The arenas the board stands in (docs/viewer-spec.md section 3, Arena): each one static .glb from
// public/arenas, built in Blender from packages/client/art/arenas, its faces shaded flat and darkened
// by the occlusion baked into its vertex colours. An arena only sets the scene, so a missing or broken
// file leaves the board on the background colour.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './assets.js';
import { OPENING, loads } from './load-queue.js';
import type { ArenaId } from './look.js';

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
