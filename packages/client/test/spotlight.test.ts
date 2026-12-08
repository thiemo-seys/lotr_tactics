// The trait spotlight in the scene (docs/game-spec.md section 12, The trait highlight): the arena dims,
// the units with the trait keep their light, each with a pool of light under it, the others' labels
// fade, and all of it goes back as the spotlight goes.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ItemId, Team } from '@lotr-tactics/sim';
import { ARENAS, SPOTLIGHT } from '../src/look.js';
import { Spotlight, type SpotView } from '../src/spotlight.js';
import { countsTowards } from '../src/traits.js';
import type { Post } from '../src/post.js';

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync = () => Promise.resolve({ scene: new THREE.Group() });
  },
}));

const { ArenaStage, loadArena } = await import('../src/arena.js');

/** A label's classes, as the spotlight changes them. */
function label() {
  const classes = new Set<string>();
  return { classes, element: { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) } } as unknown as HTMLElement };
}

/** A unit's view: a body of two meshes, sharing one material, and its own label. */
function view(unitId: string, { look = 'A' as Team, items = [] as ItemId[], at = [0, 0, 0] as [number, number, number] } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0x806040 });
  const object = new THREE.Group();
  object.add(new THREE.Mesh(new THREE.BoxGeometry(), material), new THREE.Mesh(new THREE.BoxGeometry(), [material]));
  const group = new THREE.Group();
  group.position.set(...at);
  group.add(object);
  const { classes, element } = label();
  const spot: SpotView = { group, body: { object }, unitId, look, label: { element }, overlay: { items } };
  return { spot, material, classes, colour: material.color.clone() };
}

const burglars = (unit: { unitId: string; items: readonly ItemId[] }) => countsTowards('burglar', unit);
const pools = (spotlight: Spotlight) => spotlight.group.children.filter((pool) => pool.visible);

describe('the trait spotlight in the scene', () => {
  it('dims the arena while it is on, and puts it back after', () => {
    const dim = vi.fn();
    const spotlight = new Spotlight(dim);
    expect(spotlight.set(burglars)).toBe(true);
    expect(dim).toHaveBeenLastCalledWith(SPOTLIGHT.dim);
    // The same match again changes nothing, so the scene draws no frame for it.
    expect(spotlight.set(burglars)).toBe(false);
    expect(spotlight.set(null)).toBe(true);
    expect(dim).toHaveBeenLastCalledWith(1);
  });

  it('raises the colours of the units it lights by as much as the arena dims, so they look as they did, and fades the labels of the rest', () => {
    const spotlight = new Spotlight(() => undefined);
    const merry = view('merry', { at: [2, 0, 3] });
    const gimli = view('gimli');
    spotlight.set(burglars);
    spotlight.update([merry.spot, gimli.spot], []);
    expect(merry.material.color.r).toBeCloseTo(merry.colour.r / SPOTLIGHT.dim);
    expect(merry.material.color.g).toBeCloseTo(merry.colour.g / SPOTLIGHT.dim);
    expect(gimli.material.color.equals(gimli.colour)).toBe(true);
    expect(merry.classes.has('unlit')).toBe(false);
    expect(gimli.classes.has('unlit')).toBe(true);
    // One pool of light, under Merry.
    expect(pools(spotlight)).toHaveLength(1);
    expect(pools(spotlight)[0]!.position.x).toBe(2);
    expect(pools(spotlight)[0]!.position.z).toBe(3);
    // Frame after frame, a material is raised once, not again each frame.
    spotlight.update([merry.spot, gimli.spot], []);
    expect(merry.material.color.r).toBeCloseTo(merry.colour.r / SPOTLIGHT.dim);
  });

  it('puts every colour and label back once it goes', () => {
    const spotlight = new Spotlight(() => undefined);
    const merry = view('merry');
    const gimli = view('gimli');
    spotlight.set(burglars);
    spotlight.update([merry.spot, gimli.spot], []);
    spotlight.set(null);
    spotlight.update([merry.spot, gimli.spot], []);
    expect(merry.material.color.equals(merry.colour)).toBe(true);
    expect(gimli.classes.has('unlit')).toBe(false);
    expect(pools(spotlight)).toHaveLength(0);
  });

  it('puts back a unit that leaves the screen while lit, as a body taken off for another unit would be', () => {
    const spotlight = new Spotlight(() => undefined);
    const merry = view('merry');
    spotlight.set(burglars);
    spotlight.update([merry.spot], []);
    spotlight.update([], []);
    expect(merry.material.color.equals(merry.colour)).toBe(true);
  });

  it('lights the person\'s side in a fight, never the far side, and a Ring of the Nine\'s wearer for the Nazgûl', () => {
    const spotlight = new Spotlight(() => undefined);
    const near = view('ringwraith');
    const far = view('ringwraith', { look: 'B' });
    const boromir = view('boromir', { items: ['ring-of-the-nine'] });
    spotlight.set((unit) => countsTowards('nazgul', unit));
    spotlight.update([], [near.spot, far.spot, boromir.spot]);
    expect(near.material.color.equals(near.colour)).toBe(false);
    expect(boromir.material.color.equals(boromir.colour)).toBe(false);
    expect(far.material.color.equals(far.colour)).toBe(true);
    expect(far.classes.has('unlit')).toBe(true);
  });
});

describe("the arena's lights under the spotlight", () => {
  it('shine at a share of their strength, in any arena chosen meanwhile, and at their own once it goes', async () => {
    const scene = new THREE.Scene();
    const stage = new ArenaStage(scene, { setGrade: () => undefined } as unknown as Post, () => undefined, 'ruins');
    const sky = scene.children.find((c) => c instanceof THREE.HemisphereLight)!;
    const sun = scene.children.find((c) => c instanceof THREE.DirectionalLight)!;
    const own = { sky: sky.intensity, sun: sun.intensity };
    stage.dim(0.5);
    expect(sky.intensity).toBeCloseTo(own.sky * 0.5);
    expect(sun.intensity).toBeCloseTo(own.sun * 0.5);
    // Another arena chosen while dimmed comes up dimmed too, and at its own lights after.
    stage.choose('mordor');
    await loadArena('mordor');
    await Promise.resolve();
    const { lights } = ARENAS.mordor;
    expect(sky.intensity).toBeCloseTo(lights.ambient * 0.5);
    expect(sun.intensity).toBeCloseTo(lights.sunIntensity * 0.5);
    stage.dim(1);
    expect(sky.intensity).toBeCloseTo(lights.ambient);
    expect(sun.intensity).toBeCloseTo(lights.sunIntensity);
  });
});
