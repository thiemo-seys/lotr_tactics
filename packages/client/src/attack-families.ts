import type { UnitState } from '@lotr-tactics/sim';
import { SHOT_LOOKS, type ShotKind } from './look.js';

export type MeleeFamily = 'blade' | 'heavy' | 'spear' | 'beast' | 'wood';

export type AttackFamily = MeleeFamily | ShotKind;

export const ATTACK_FAMILIES: readonly AttackFamily[] = ['blade', 'heavy', 'spear', 'beast', 'wood', 'arrow', 'stone', 'bolt'];

export const MELEE_FAMILIES: Readonly<Record<string, MeleeFamily>> = {
  sam: 'blade',
  merry: 'blade',
  frodo: 'blade',
  bilbo: 'blade',
  grishnakh: 'blade',
  ringwraith: 'blade',
  khamul: 'blade',
  aragorn: 'blade',
  arwen: 'blade',
  boromir: 'blade',
  eowyn: 'blade',
  gamling: 'blade',
  theoden: 'blade',
  gothmog: 'blade',
  shagrat: 'blade',
  goblin: 'blade',
  'eye-nazgul': 'blade',
  gimli: 'heavy',
  gloin: 'heavy',
  balin: 'heavy',
  dain: 'heavy',
  'olog-hai': 'heavy',
  'witch-king': 'heavy',
  sauron: 'heavy',
  bandobras: 'heavy',
  'cave-troll': 'heavy',
  'orc-grunt': 'heavy',
  mumak: 'heavy',
  hama: 'spear',
  eomer: 'spear',
  beregond: 'spear',
  sharku: 'beast',
  warg: 'beast',
  shelob: 'beast',
  gollum: 'beast',
  treebeard: 'wood',
};

export function attackFamily(unitId: UnitState['unitId']): AttackFamily {
  return SHOT_LOOKS[unitId]?.kind ?? MELEE_FAMILIES[unitId] ?? 'blade';
}

export function byFamily<T>(of: (family: AttackFamily) => T): Record<AttackFamily, T> {
  const out = {} as Record<AttackFamily, T>;
  for (const family of ATTACK_FAMILIES) out[family] = of(family);
  return out;
}
