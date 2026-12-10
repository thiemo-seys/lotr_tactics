// The trait highlight in the scene (docs/game-spec.md section 12, The trait highlight): the sigils
// under the units with the trait.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ItemId, Team, TraitId } from '@lotr-tactics/sim';
import { SIGILS } from '../src/look.js';
import { Sigils, type SigilView, type TraitLit } from '../src/sigils.js';
import { countsTowards } from '../src/traits.js';

/** A unit's view, standing `at`. */
function view(unitId: string, { look = 'A' as Team, items = [] as ItemId[], at = [0, 0, 0] as [number, number, number] } = {}): SigilView {
  const group = new THREE.Group();
  group.position.set(...at);
  return { group, unitId, look, overlay: { items } };
}

const lit = (trait: TraitId): TraitLit => ({ trait, match: (unit) => countsTowards(trait, unit) });
const shown = (sigils: Sigils) => sigils.group.children.filter((disc) => disc.visible);
/** Draws no canvas: a texture named for its trait. */
const texture = vi.fn((trait: TraitId) => Object.assign(new THREE.Texture(), { name: trait }));

describe('the sigils', () => {
  it('lie under the units that count towards the trait, on the bench and board and the near side in a fight, never the far side', () => {
    const sigils = new Sigils(() => undefined, texture);
    const merry = view('merry', { at: [2, 0, 3] });
    const gimli = view('gimli');
    const frodo = view('frodo', { at: [-1, 0, 5] });
    const enemy = view('bilbo', { look: 'B' });
    sigils.show(lit('burglar'));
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
    sigils.show(lit('burglar'));
    sigils.update([view('merry')], [], 2, false);
    expect(shown(sigils)[0]!.rotation.z).toBeCloseTo(2 * SIGILS.turn);
    sigils.update([view('merry')], [], 2, true);
    expect(shown(sigils)[0]!.rotation.z).toBe(0);
  });

  it('draw each trait’s sigil once, and go when the trait does', () => {
    texture.mockClear();
    const sigils = new Sigils(() => undefined, texture);
    sigils.show(lit('burglar'));
    sigils.show(lit('gondor'));
    sigils.show(lit('burglar'));
    expect(texture.mock.calls.map(([trait]) => trait)).toEqual(['burglar', 'gondor']);
    sigils.update([view('merry')], [], 0, false);
    expect(shown(sigils)).toHaveLength(1);
    sigils.show(null);
    sigils.update([view('merry')], [], 0, false);
    expect(shown(sigils)).toHaveLength(0);
  });

  it('ask for a frame only when the trait shown changes', () => {
    const changed = vi.fn();
    const sigils = new Sigils(changed, texture);
    const burglar = lit('burglar');
    sigils.show(burglar);
    sigils.show(burglar);
    expect(changed).toHaveBeenCalledTimes(1);
    sigils.show(null);
    sigils.show(null);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
