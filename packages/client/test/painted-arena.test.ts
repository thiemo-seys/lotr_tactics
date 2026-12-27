import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movePainted, paint } from '../src/painted-arena.js';

const PUBLIC = new URL('../public/', import.meta.url);
const HIDDEN = ['lava'];

async function mordor(): Promise<THREE.Object3D> {
  const file = readFileSync(new URL('arenas/mordor.glb', PUBLIC));
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => new GLTFLoader().parse(buffer, '', resolve, reject));
  return gltf.scene;
}

const meshes = (arena: THREE.Object3D) => {
  const found: THREE.Mesh[] = [];
  arena.traverse((object) => {
    if (object instanceof THREE.Mesh) found.push(object);
  });
  return found;
};

const nameOf = (mesh: THREE.Mesh) => (mesh.material as THREE.Material).name;

function shaderOf(mesh: THREE.Mesh) {
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
  (mesh.material as THREE.Material).onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
}

afterEach(() => vi.restoreAllMocks());

describe("Mordor's painted arena (viewer-spec section 3, Arena)", () => {
  it('dresses every surface in its file, on both sides of the board, and hides only the lava that the embers and heat rise from', async () => {
    const asked: string[] = [];
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation((url) => {
      asked.push(url);
      return Promise.resolve(new THREE.Texture<HTMLImageElement>());
    });
    const arena = await mordor();
    await paint(arena, 'mordor');
    const all = meshes(arena);
    expect(new Set(all.filter((mesh) => !mesh.visible).map(nameOf))).toEqual(new Set(HIDDEN));
    const dressed = all.filter((mesh) => mesh.visible);
    expect(new Set(dressed.map(nameOf))).toEqual(new Set(['land', 'far', 'crags', 'thin', 'tower']));
    for (const mesh of dressed) expect(mesh.material, mesh.name).toBeInstanceOf(THREE.MeshBasicMaterial);
    const behind = meshes(arena.getObjectByName('behind-you')!).filter((mesh) => mesh.visible);
    expect(new Set(behind.map(nameOf))).toEqual(new Set(['land', 'crags', 'thin', 'tower']));
    expect(asked).toHaveLength(4);
    for (const url of asked) expect(existsSync(new URL(`arena-skins/${url.split('/').at(-1)!}`, PUBLIC)), url).toBe(true);
  });

  it('fails as a whole when one of its pictures does, so the arena counts as missing', async () => {
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation((url) => (url.includes('crags') ? Promise.reject(new Error('offline')) : Promise.resolve(new THREE.Texture<HTMLImageElement>())));
    await expect(paint(await mordor(), 'mordor')).rejects.toThrow('offline');
  });
});

describe("Mordor's motion (viewer-spec section 3, Ambience, Switching it off)", () => {
  it('scales every movement by the switch, so with it off the arena rests as it was built', async () => {
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(() => Promise.resolve(new THREE.Texture<HTMLImageElement>()));
    const arena = await mordor();
    await paint(arena, 'mordor');
    const shaders = meshes(arena).filter((mesh) => mesh.visible).map(shaderOf);
    const moving = shaders.flatMap(({ vertexShader, fragmentShader }) => `${vertexShader}\n${fragmentShader}`.split('\n').filter((line) => line.includes('uTime') && !line.includes('uniform')));
    expect(moving.length).toBeGreaterThan(0);
    for (const line of moving) expect(line.includes('uOn') || line.includes('float slow'), line).toBe(true);
    movePainted(arena, 7, true);
    for (const { uniforms } of shaders) expect([uniforms.uTime!.value, uniforms.uOn!.value]).toEqual([7, 1]);
    movePainted(arena, 8, false);
    for (const { uniforms } of shaders) expect(uniforms.uOn!.value).toBe(0);
  });
});
