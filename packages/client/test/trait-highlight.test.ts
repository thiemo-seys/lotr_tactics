// The trait highlight in the scene (docs/game-spec.md section 12, The trait highlight): the look the
// menu chooses, the spotlight, sigils or none, and the sigils under the units with the trait.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ItemId, Team, TraitId } from '@lotr-tactics/sim';
import { HIGHLIGHTS, SIGILS, SPOTLIGHT, highlightOf } from '../src/look.js';
import { Sigils } from '../src/sigils.js';
import type { SpotView, TraitLit } from '../src/spotlight.js';
import { TraitHighlight } from '../src/trait-highlight.js';
import { countsTowards } from '../src/traits.js';

/** A unit's view, with a label whose classes are kept. */
function view(unitId: string, { look = 'A' as Team, items = [] as ItemId[], at = [0, 0, 0] as [number, number, number] } = {}): SpotView {
  const object = new THREE.Group();
  object.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  const group = new THREE.Group();
  group.position.set(...at);
  group.add(object);
  const classes = new Set<string>();
  const element = { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) } } as unknown as HTMLElement;
  return { group, body: { object }, unitId, look, label: { element }, overlay: { items } };
}

const lit = (trait: TraitId): TraitLit => ({ trait, match: (unit) => countsTowards(trait, unit) });
const shown = (sigils: Sigils) => sigils.group.children.filter((disc) => disc.visible);
/** Draws no canvas: a texture named for its trait. */
const texture = vi.fn((trait: TraitId) => Object.assign(new THREE.Texture(), { name: trait }));

describe('the trait highlight’s setting', () => {
  it('keeps a saved look and takes the spotlight for anything else', () => {
    for (const style of HIGHLIGHTS) expect(highlightOf(style)).toBe(style);
    expect(highlightOf(null)).toBe('spotlight');
    expect(highlightOf('lanterns')).toBe('spotlight');
  });
});

describe('the sigils', () => {
  it('lie under the units that count towards the trait, on the bench and board and the near side in a fight, never the far side', () => {
    const sigils = new Sigils(() => undefined, texture);
    const merry = view('merry', { at: [2, 0, 3] });
    const gimli = view('gimli');
    const frodo = view('frodo', { at: [-1, 0, 5] });
    const enemy = view('bilbo', { look: 'B' });
    expect(sigils.set(lit('burglar'))).toBe(true);
    sigils.update([merry, gimli], [frodo, enemy], 0, false);
    const discs = shown(sigils);
    expect(discs.map((disc) => [disc.position.x, disc.position.z])).toEqual([
      [2, 3],
      [-1, 5],
    ]);
    expect(discs[0]!.position.y).toBeCloseTo(SIGILS.lift);
  });

  it('turn with time, unless reduced motion holds them still', () => {
    const sigils = new Sigils(() => undefined, texture);
    sigils.set(lit('burglar'));
    sigils.update([view('merry')], [], 2, false);
    expect(shown(sigils)[0]!.rotation.z).toBeCloseTo(2 * SIGILS.turn);
    sigils.update([view('merry')], [], 2, true);
    expect(shown(sigils)[0]!.rotation.z).toBe(0);
  });

  it('draw each trait’s sigil once, and go when the trait does', () => {
    texture.mockClear();
    const sigils = new Sigils(() => undefined, texture);
    const burglar = lit('burglar');
    sigils.set(burglar);
    expect(sigils.set(burglar)).toBe(false);
    sigils.set(lit('gondor'));
    sigils.set(lit('burglar'));
    expect(texture.mock.calls.map(([trait]) => trait)).toEqual(['burglar', 'gondor']);
    sigils.update([view('merry')], [], 0, false);
    expect(shown(sigils)).toHaveLength(1);
    sigils.set(null);
    sigils.update([view('merry')], [], 0, false);
    expect(shown(sigils)).toHaveLength(0);
  });
});

describe('the trait highlight’s looks', () => {
  function highlight() {
    const dim = vi.fn();
    const changed = vi.fn();
    const it = new TraitHighlight(dim, changed, texture);
    const [pools, sigils] = it.objects as [THREE.Group, THREE.Group];
    const merry = view('merry');
    const draw = () => it.update(new Map([[0, merry]]), [], 0, false);
    const visible = (group: THREE.Group) => group.children.filter((child) => child.visible).length;
    return { it, dim, changed, draw, pools: () => visible(pools), sigils: () => visible(sigils) };
  }

  it('shows a trait in the spotlight until another look is chosen', () => {
    const { it, dim, draw, pools, sigils } = highlight();
    it.show(lit('burglar'));
    draw();
    expect(dim).toHaveBeenLastCalledWith(SPOTLIGHT.dim);
    expect([pools(), sigils()]).toEqual([1, 0]);
  });

  it('moves the trait hovered to sigils when they are chosen, and puts the arena’s light back', () => {
    const { it, dim, changed, draw, pools, sigils } = highlight();
    it.show(lit('burglar'));
    changed.mockClear();
    it.setStyle('sigils');
    draw();
    expect(dim).toHaveBeenLastCalledWith(1);
    expect(changed).toHaveBeenCalled();
    expect([pools(), sigils()]).toEqual([0, 1]);
  });

  it('shows nothing while it is off', () => {
    const { it, dim, changed, draw, pools, sigils } = highlight();
    it.setStyle('off');
    changed.mockClear();
    it.show(lit('burglar'));
    draw();
    expect(dim).not.toHaveBeenCalledWith(SPOTLIGHT.dim);
    expect(changed).not.toHaveBeenCalled();
    expect([pools(), sigils()]).toEqual([0, 0]);
  });
});
