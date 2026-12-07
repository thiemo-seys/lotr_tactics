// Each unit's and monster's look in a fight, by its id (docs/viewer-spec.md section 5, Effects):
// its ability's colour and projectile, and a ranged unit's basic-attack shot. Colours are sRGB hex
// *(placeholders)*; the rest of the effects' look is in look.ts.

/** What an ability's projectile is, when it has one. */
export type ProjectileKind = 'arrow' | 'bolt' | 'stone' | 'fireball';

/** How an ability looks: its colour, and its projectile's kind if it looses or lobs one. */
export interface AbilityLook {
  readonly colour: number;
  readonly projectile?: ProjectileKind;
}

/**
 * Each ability's look, by the id of the unit or monster whose ability it is, so that renaming an
 * ability keeps its look (docs/ip-swap.md): every unit's and every monster's (a test checks there is
 * one for each, with a projectile for those delivered by `projectile` or `lob`). An ability missing
 * from the table takes its damage type's default (`EFFECTS.abilityDefault`).
 */
export const ABILITY_LOOKS: Readonly<Record<string, AbilityLook>> = {
  // 1-cost
  sam: { colour: 0xffd98a },
  merry: { colour: 0xbfe0ff },
  pippin: { colour: 0xe8c890, projectile: 'stone' },
  beregond: { colour: 0xdfe6f0 },
  hama: { colour: 0xffc94d },
  grishnakh: { colour: 0xa6c75a },
  sharku: { colour: 0xe0573e },
  gorbag: { colour: 0xe08a3c, projectile: 'arrow' },
  grima: { colour: 0x9a8fb8 },
  // Cleaving blow: true damage, so an axe's edge in a pale white-gold.
  gloin: { colour: 0xfff0c8 },
  // 2-cost
  frodo: { colour: 0xd8e4ff },
  haldir: { colour: 0xd4ecb0, projectile: 'arrow' },
  faramir: { colour: 0xffd56a, projectile: 'arrow' },
  gamling: { colour: 0xffd34d },
  balin: { colour: 0x9fc0ff },
  lurtz: { colour: 0xff7a3c, projectile: 'arrow' },
  radagast: { colour: 0xb6d97a, projectile: 'bolt' },
  ringwraith: { colour: 0x9fe6c0, projectile: 'bolt' },
  shagrat: { colour: 0xc0b050 },
  // Bullroarer: a club's swing, in a warm wood gold.
  bandobras: { colour: 0xe0a85a },
  // 3-cost
  bilbo: { colour: 0xc8a8ff },
  gollum: { colour: 0xf0c040 },
  gimli: { colour: 0xffa040 },
  boromir: { colour: 0xffc94d },
  eomer: { colour: 0xd8e070 },
  eowyn: { colour: 0xfff0c0 },
  ugluk: { colour: 0xd04a2a },
  khamul: { colour: 0x8fdcb0 },
  // Evenstar: the light of the gem, in silver-white; its fall of light as Grace lands takes it (graces.ts).
  arwen: { colour: 0xe4ecff },
  // Blue fire: a sea-blue bolt, apart from Gandalf's pale blue.
  alatar: { colour: 0x3cc4d8, projectile: 'bolt' },
  // 4-cost
  legolas: { colour: 0xe8f0ff, projectile: 'arrow' },
  elrond: { colour: 0x9cf0b0 },
  aragorn: { colour: 0xcfe6ff },
  theoden: { colour: 0xffd34d },
  dain: { colour: 0xff8a3c },
  saruman: { colour: 0xff7a2a, projectile: 'fireball' },
  gothmog: { colour: 0xe06a2a },
  'olog-hai': { colour: 0xb08a50 },
  'mouth-of-sauron': { colour: 0xc04040 },
  // 5-cost
  gandalf: { colour: 0x9fd0ff },
  galadriel: { colour: 0xe8f4ff },
  'witch-king': { colour: 0x9ae06a },
  treebeard: { colour: 0xb8a070, projectile: 'stone' },
  sauron: { colour: 0xff5a1e },
  // Sting of Shelob: a sickly venom yellow-green, apart from the Witch-king's green and brighter than
  // her poison's drops (poison-looks.ts), so the sting's gather and impact read as hers.
  shelob: { colour: 0xc8d040 },
  // Monsters
  'cave-troll': { colour: 0xd09050 },
  watcher: { colour: 0x6ad0c0 },
  mumak: { colour: 0xe0b070 },
  balrog: { colour: 0xff6a1a },
};

/** What a ranged basic attack looses: an arrow, a thrown stone, or a bolt of light. */
export type ShotKind = 'arrow' | 'stone' | 'bolt';

/**
 * How a ranged basic attack looks: what it looses, and its colour, which its streak or glow takes.
 * An arrow's `shaft`, when given, tints the arrow itself, dark for the Orcs' black-fletched arrows.
 */
export interface ShotLook {
  readonly kind: ShotKind;
  readonly colour: number;
  readonly shaft?: number;
}

/**
 * Each ranged unit's and monster's basic attack, by its id (a test checks there is one for each with
 * a range of 2 or more). A unit missing from the table, such as one an item gave range, takes
 * `EFFECTS.shot.default`.
 */
export const SHOT_LOOKS: Readonly<Record<string, ShotLook>> = {
  // Archers
  pippin: { kind: 'stone', colour: 0xe8c890 },
  gorbag: { kind: 'arrow', colour: 0xe0703a, shaft: 0x5a4a44 },
  haldir: { kind: 'arrow', colour: 0xd4ecb0 },
  faramir: { kind: 'arrow', colour: 0xffd56a },
  lurtz: { kind: 'arrow', colour: 0xff6a3c, shaft: 0x5a4a44 },
  ugluk: { kind: 'arrow', colour: 0xd04a2a, shaft: 0x5a4a44 },
  legolas: { kind: 'arrow', colour: 0xe8f0ff },
  // Sorcerers
  grima: { kind: 'bolt', colour: 0x9a8fb8 },
  radagast: { kind: 'bolt', colour: 0xb6d97a },
  elrond: { kind: 'bolt', colour: 0x9cf0b0 },
  saruman: { kind: 'bolt', colour: 0xffb060 },
  gandalf: { kind: 'bolt', colour: 0x9fd0ff },
  galadriel: { kind: 'bolt', colour: 0xe8f4ff },
  'mouth-of-sauron': { kind: 'bolt', colour: 0xc04040 },
  alatar: { kind: 'bolt', colour: 0x3cc4d8 },
  // Monsters
  'goblin-archer': { kind: 'arrow', colour: 0xc8783a, shaft: 0x5a4a44 },
  watcher: { kind: 'bolt', colour: 0x6ad0c0 },
  balrog: { kind: 'bolt', colour: 0xff6a1a },
};
