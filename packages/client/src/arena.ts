// The arenas the board stands in (docs/viewer-spec.md section 3, Arena): each one static .glb from
// public/arenas, built in Blender from packages/client/art/arenas, its faces shaded flat and darkened
// by the occlusion baked into its vertex colours. An arena only sets the scene, so a missing or broken
// file leaves the board on the background colour.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ArenaId } from './look.js';

/** Each arena as it loads, or once it has. */
const loading = new Map<ArenaId, Promise<THREE.Object3D | null>>();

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
    // Relative to the page, so the built client works from any folder.
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}arenas/${id}.glb`);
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
