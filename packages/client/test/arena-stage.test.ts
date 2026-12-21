import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { backLightOf } from './back-light-stub.js';
import { ARENAS } from '../src/look.js';
import type { Post } from '../src/post.js';

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync = () => Promise.resolve({ scene: new THREE.Group() });
  },
}));

const { ArenaStage, loadArena } = await import('../src/arena.js');

const post = { setGrade: () => undefined } as unknown as Post;

async function staged(moves: boolean) {
  const scene = new THREE.Scene();
  const changed = vi.fn();
  const stage = new ArenaStage(scene, post, changed, 'mordor');
  stage.setMoving(moves);
  await loadArena('mordor');
  await Promise.resolve();
  return { scene, stage, changed };
}

const ambienceIn = (scene: THREE.Scene) => scene.getObjectByName('ambience');

describe("the arena's ambience, switched on and off", () => {
  it('moves until the person switches it off', async () => {
    const { scene, stage } = await staged(true);
    expect(stage.settled).toBe(true);
    expect(stage.ambience).not.toBeNull();
    expect(ambienceIn(scene)).toBe(stage.ambience!.group);
  });

  it('switched off, draws nothing of it and asks for no frame each moment', async () => {
    const { scene, stage, changed } = await staged(false);
    expect(stage.ambience).toBeNull();
    expect(ambienceIn(scene)).toBeUndefined();
    changed.mockClear();
    stage.setMoving(true);
    const ambience = stage.ambience!;
    expect(ambienceIn(scene)).toBe(ambience.group);
    stage.setMoving(false);
    expect(stage.ambience).toBeNull();
    expect(ambienceIn(scene)).toBeUndefined();
    expect(changed).toHaveBeenCalledTimes(2);
    stage.setMoving(true);
    expect(stage.ambience).toBe(ambience);
  });

  it('stays off in an arena chosen while it is off', async () => {
    const { scene, stage } = await staged(false);
    stage.choose('ruins');
    await loadArena('ruins');
    await Promise.resolve();
    stage.choose('mordor');
    await Promise.resolve();
    await Promise.resolve();
    expect(stage.ambience).toBeNull();
    expect(ambienceIn(scene)).toBeUndefined();
  });
});

describe("the arena's lights", () => {
  it('shine at the strengths of the arena drawn, and of the next one once it has loaded', async () => {
    const { scene, stage } = await staged(false);
    const sky = scene.children.find((c) => c instanceof THREE.HemisphereLight)!;
    const sun = scene.children.find((c) => c instanceof THREE.DirectionalLight)!;
    expect(sky.intensity).toBe(ARENAS.mordor.lights.ambient);
    expect(sun.intensity).toBe(ARENAS.mordor.lights.sunIntensity);
    expect(backLightOf()).toEqual(new THREE.Color(ARENAS.mordor.lights.back).multiplyScalar(ARENAS.mordor.lights.backStrength));
    stage.choose('ruins');
    await loadArena('ruins');
    await Promise.resolve();
    expect(sky.intensity).toBe(ARENAS.ruins.lights.ambient);
    expect(sun.intensity).toBe(ARENAS.ruins.lights.sunIntensity);
    expect(backLightOf()).toEqual(new THREE.Color(ARENAS.ruins.lights.back).multiplyScalar(ARENAS.ruins.lights.backStrength));
  });
});

it('restores the 3D arena and sky colour when leaving painted scenery', async () => {
  const { scene, stage } = await staged(false);
  const model = scene.getObjectByName('arena:mordor')!;
  const sky = scene.background;
  const painting = new THREE.Texture();
  stage.backdrop(painting);
  expect(scene.background).toBe(painting);
  expect(model.visible).toBe(false);
  stage.backdrop(null);
  expect(scene.background).toBe(sky);
  expect(model.visible).toBe(true);
});
