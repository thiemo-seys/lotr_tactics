// How loud each unit's ability sound plays, in whole percents: each chosen take moved half the way to
// the median take's loudness, so a quiet take isn't lost under the music and a loud one doesn't drown
// the rest (docs/game-spec.md section 12, Sound, Ability sounds). Written by
// art/sound-study/levels.mjs from the takes in ability-sounds.ts; run it again after a take changes.

import type { UnitId } from '@lotr-tactics/sim';

export const ABILITY_LEVELS: Readonly<Record<UnitId, number>> = {
  gandalf: 54,
  legolas: 111,
  elrond: 73,
  frodo: 58,
  saruman: 54,
  boromir: 71,
  theoden: 99,
  gothmog: 54,
  galadriel: 69,
  'witch-king': 62,
  pippin: 195,
  lurtz: 119,
  gollum: 269,
  aragorn: 99,
  sauron: 61,
  haldir: 257,
  gimli: 110,
  treebeard: 51,
  khamul: 70,
  bilbo: 174,
  faramir: 118,
  radagast: 129,
  ringwraith: 56,
  grishnakh: 218,
  merry: 191,
  sam: 137,
  hama: 112,
  balin: 106,
  eowyn: 111,
  ugluk: 73,
  beregond: 129,
  dain: 93,
  gamling: 81,
  sharku: 93,
  gorbag: 257,
  eomer: 101,
  grima: 114,
  shagrat: 109,
  'olog-hai': 70,
  'mouth-of-sauron': 87,
  // Roster slice C's stand-ins: the level of the take each borrows (ability-sounds.ts).
  gloin: 110,
  bandobras: 129,
  arwen: 73,
  alatar: 129,
  // Roster slice D's stand-in: the level of the take she borrows (ability-sounds.ts).
  shelob: 93,
};
