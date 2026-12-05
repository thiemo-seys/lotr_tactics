// Loading an arena by its id (docs/viewer-spec.md section 3, Arena): each file loads once, and one
// that failed is tried again the next time it is picked.

import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadAsync = vi.fn<(url: string) => Promise<{ scene: THREE.Object3D }>>();
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync = loadAsync;
  },
}));

const { loadArena } = await import('../src/arena.js');

describe('loading an arena', () => {
  beforeEach(() => {
    loadAsync.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('loads each arena once', async () => {
    loadAsync.mockResolvedValue({ scene: new THREE.Group() });
    const first = await loadArena('edoras');
    expect(await loadArena('edoras')).toBe(first);
    expect(first?.name).toBe('arena:edoras');
    expect(loadAsync).toHaveBeenCalledTimes(1);
    expect(loadAsync.mock.calls[0]?.[0]).toMatch(/arenas\/edoras\.glb$/);
  });

  it('tries an arena that failed to load again', async () => {
    loadAsync.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ scene: new THREE.Group() });
    expect(await loadArena('moria')).toBeNull();
    const again = await loadArena('moria');
    expect(again).not.toBeNull();
    expect(await loadArena('moria')).toBe(again);
    expect(loadAsync).toHaveBeenCalledTimes(2);
  });
});
