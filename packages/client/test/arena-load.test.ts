import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loads, OPENING } from '../src/load-queue.js';
import type { Post } from '../src/post.js';

const loadAsync = vi.fn<(url: string) => Promise<{ scene: THREE.Object3D }>>();
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync = loadAsync;
  },
}));

const { ArenaStage, loadArena } = await import('../src/arena.js');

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

  it("holds its place in the queue until its pictures are in, so nothing else starts before them (game-spec section 12.15)", async () => {
    const order: string[] = [];
    const file = { scene: new THREE.Group().add(Object.assign(new THREE.Group(), { name: 'crags' })) };
    loadAsync.mockResolvedValue(file);
    const pictures: (() => void)[] = [];
    const picture = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(() => new Promise((resolve) => pictures.push(() => resolve(new THREE.Texture<HTMLImageElement>()))));
    const arena = loadArena('osgiliath').then(() => order.push('arena'));
    loads.add('something later', OPENING + 1, () => Promise.resolve(order.push('later')));
    await vi.waitFor(() => expect(pictures).toHaveLength(4));
    expect(order).toEqual([]);
    for (const arrive of pictures) arrive();
    await arena;
    await vi.waitFor(() => expect(order).toEqual(['arena', 'later']));
    picture.mockRestore();
  });

  it('says whether a painted arena is drawn, which goes without the blur, and whether the chosen one is missing, through a failed try and a switch (viewer-spec section 3)', async () => {
    const changed = vi.fn();
    const settle = async (calls: number) => vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(calls));
    loadAsync.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ scene: new THREE.Group() });
    const setGrade = vi.fn<Post['setGrade']>();
    const stage = new ArenaStage(new THREE.Scene(), { setGrade } as unknown as Post, changed, 'mordor');
    const says = () => ({ painted: stage.painted, missing: stage.missing, unblurred: setGrade.mock.lastCall?.[1] });
    expect(says()).toEqual({ painted: false, missing: false, unblurred: false });
    await settle(1);
    expect(says()).toEqual({ painted: false, missing: true, unblurred: false });
    stage.choose('mordor');
    await settle(2);
    expect(says()).toEqual({ painted: true, missing: false, unblurred: true });
    stage.choose('lothlorien');
    expect(says()).toEqual({ painted: true, missing: false, unblurred: true });
    await settle(3);
    expect(says()).toEqual({ painted: false, missing: false, unblurred: false });
  });
});
