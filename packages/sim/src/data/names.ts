// The display names of the game's content (docs/ip-swap.md): every unit's and its ability's, the
// summons', the PvE monsters' and their abilities', the traits', the items' and the Gifts'. The data
// files read their names from here, so renaming content is editing this file alone. Ids, which the
// protocol, the client's files and saved settings use, never change with a name.
//
// A name is only shown, except an ability's: its cast event carries it (sim-spec section 14), so
// renaming an ability changes the fights' event logs and their golden hashes, though no fight's
// outcome. Names, unlike numbers, aren't placeholders: they are the content's own.

import type { GiftId } from './gifts.js';
import type { ItemId } from './items.js';
import type { MonsterId } from './monsters.js';
import type { TraitId } from './traits.js';
import type { SummonId, UnitId } from './units.js';

/** A unit's name and its ability's, in the order of sim-spec section 7.1. */
export const UNIT_NAMES: { readonly [K in UnitId]: { readonly name: string; readonly ability: string } } = {
  sam: { name: 'Sam', ability: 'Loyal' },
  merry: { name: 'Merry', ability: 'Barrow-blade' },
  pippin: { name: 'Pippin', ability: 'Stone toss' },
  beregond: { name: 'Beregond', ability: 'Shield bash' },
  hama: { name: 'Háma', ability: 'Doorward' },
  grishnakh: { name: 'Grishnákh', ability: 'Sneak' },
  sharku: { name: 'Sharku', ability: 'Warg bite' },
  gorbag: { name: 'Gorbag', ability: 'Volley' },
  frodo: { name: 'Frodo', ability: 'Slip away' },
  haldir: { name: 'Haldir', ability: 'Lórien volley' },
  faramir: { name: 'Faramir', ability: "Ranger's shot" },
  gamling: { name: 'Gamling', ability: 'Horn of the Hornburg' },
  balin: { name: 'Balin', ability: 'Lord of Moria' },
  lurtz: { name: 'Lurtz', ability: 'Piercing arrow' },
  radagast: { name: 'Radagast', ability: 'Flock' },
  ringwraith: { name: 'Ringwraith', ability: 'Black Breath' },
  bilbo: { name: 'Bilbo', ability: 'Riddles in the Dark' },
  gollum: { name: 'Gollum', ability: 'My precious' },
  gimli: { name: 'Gimli', ability: 'And my axe!' },
  boromir: { name: 'Boromir', ability: 'Horn of Gondor' },
  eomer: { name: 'Éomer', ability: 'Spear thrust' },
  eowyn: { name: 'Éowyn', ability: 'Shieldmaiden' },
  ugluk: { name: 'Uglúk', ability: 'Bred for war' },
  khamul: { name: 'Khamûl', ability: 'Shadow ride' },
  legolas: { name: 'Legolas', ability: 'Flurry' },
  elrond: { name: 'Elrond', ability: 'Healer of Rivendell' },
  aragorn: { name: 'Aragorn', ability: 'Andúril' },
  theoden: { name: 'Théoden', ability: 'Forth Eorlingas!' },
  dain: { name: 'Dáin', ability: 'Iron Hills' },
  saruman: { name: 'Saruman', ability: 'Fire of Orthanc' },
  gothmog: { name: 'Gothmog', ability: 'Unleash the Orcs' },
  gandalf: { name: 'Gandalf', ability: 'You shall not pass' },
  galadriel: { name: 'Galadriel', ability: 'Light of the Eldar' },
  'witch-king': { name: 'Witch-king', ability: 'Morgul mace' },
  treebeard: { name: 'Treebeard', ability: 'Hoom, hom!' },
  sauron: { name: 'Sauron', ability: 'Sweep' },
  grima: { name: 'Gríma', ability: 'Wormtongue' },
  shagrat: { name: 'Shagrat', ability: 'Captain of the Tower' },
  'olog-hai': { name: 'Olog-hai', ability: "Troll's grip" },
  'mouth-of-sauron': { name: 'Mouth of Sauron', ability: "The Herald's tokens" },
  gloin: { name: 'Glóin', ability: 'Cleaving blow' },
  bandobras: { name: 'Bandobras', ability: 'Bullroarer' },
  arwen: { name: 'Arwen', ability: 'Evenstar' },
  alatar: { name: 'Alatar', ability: 'Blue fire' },
  // Sting of Shelob in full, so it isn't read as the Sting item (docs/glossary.md section 11).
  shelob: { name: 'Shelob', ability: 'Sting of Shelob' },
};

export const SUMMON_NAMES: { readonly [K in SummonId]: string } = {
  'orc-grunt': 'Orc grunt',
  'eye-nazgul': "Eye's Nazgûl",
};

/** A PvE monster's name, and its ability's if it has one. */
export const MONSTER_NAMES: { readonly [K in MonsterId]: { readonly name: string; readonly ability?: string } } = {
  goblin: { name: 'Moria goblin' },
  'goblin-archer': { name: 'Goblin archer' },
  warg: { name: 'Warg' },
  'cave-troll': { name: 'Cave Troll', ability: 'Smash' },
  watcher: { name: 'Watcher in the Water', ability: 'Tentacles' },
  mumak: { name: 'Mûmak', ability: 'Trample' },
  balrog: { name: 'The Balrog', ability: 'Whip of flame' },
};

export const TRAIT_NAMES: { readonly [K in TraitId]: string } = {
  hobbit: 'Hobbit',
  elf: 'Elf',
  dwarf: 'Dwarf',
  gondor: 'Gondor',
  rohan: 'Rohan',
  istari: 'Istari',
  isengard: 'Isengard',
  mordor: 'Mordor',
  nazgul: 'Nazgûl',
  ent: 'Ent',
  'dark-lord': 'Dark Lord',
  guardian: 'Guardian',
  archer: 'Archer',
  rider: 'Rider',
  burglar: 'Burglar',
  captain: 'Captain',
  sorcerer: 'Sorcerer',
  sage: 'Sage',
};

/** Item components, combined items and the Rings of Power. */
export const ITEM_NAMES: { readonly [K in ItemId]: string } = {
  blade: 'Blade',
  bow: 'Bow',
  mail: 'Mail',
  cloak: 'Cloak',
  lembas: 'Lembas',
  staff: 'Staff',
  anduril: 'Andúril',
  'black-arrow': 'Black Arrow',
  orcrist: 'Orcrist',
  sting: 'Sting',
  herugrim: 'Herugrim',
  glamdring: 'Glamdring',
  'galadhrim-bow': 'Bow of the Galadhrim',
  grond: 'Grond',
  miruvor: 'Miruvor',
  'kings-banner': "King's Banner",
  palantir: 'Palantír',
  oakenshield: 'Oakenshield',
  'mithril-shirt': 'Mithril Shirt',
  'dragon-helm': 'Dragon-helm',
  'star-of-elendil': 'Star of Elendil',
  'elven-cloak': 'Elven Cloak',
  'elven-rope': 'Elven Rope',
  phial: 'Phial of Galadriel',
  'ent-draught': 'Ent-draught',
  athelas: 'Athelas',
  'wizards-staff': "Wizard's Staff",
  narya: 'Narya',
  nenya: 'Nenya',
  vilya: 'Vilya',
  'ring-of-the-seven': 'Ring of the Seven',
  'ring-of-the-nine': 'Ring of the Nine',
};

export const GIFT_NAMES: { readonly [K in GiftId]: string } = {
  'bilbos-purse': "Bilbo's Purse",
  'second-breakfast': 'Second Breakfast',
  pocketses: 'Pocketses',
  'road-goes-ever-on': 'The Road Goes Ever On',
  'beorns-honey': "Beorn's Honey",
  'swift-as-the-wind': 'Swift as the Wind',
  'shield-wall': 'Shield Wall',
  'high-ground': 'High Ground',
  'lore-of-the-wise': 'Lore of the Wise',
  'gandalfs-fireworks': "Gandalf's Fireworks",
  'smaugs-hoard': "Smaug's Hoard",
  'treasure-of-erebor': 'Treasure of Erebor',
  'elven-smiths': 'Elven-smiths',
  'muster-of-rohan': 'Muster of Rohan',
  'hands-of-the-king': 'Hands of the King',
  'last-alliance': 'The Last Alliance',
  'light-of-valinor': 'Light of Valinor',
  'guard-of-the-citadel': 'Guard of the Citadel',
  'quiver-of-lorien': 'Quiver of Lórien',
  'horse-lords': 'Horse-lords',
  'burglars-contract': "Burglar's Contract",
  'captains-horn': "Captain's Horn",
  'wizards-hat': "Wizard's Hat",
  'red-book': 'The Red Book',
  arkenstone: 'The Arkenstone',
  'celebrimbors-forge': "Celebrimbor's Forge",
  'mirror-of-galadriel': 'Mirror of Galadriel',
  fellowship: 'The Fellowship',
  'horn-of-helm': 'Horn of Helm Hammerhand',
  'march-of-the-ents': 'March of the Ents',
  'wisdom-of-the-istari': 'Wisdom of the Istari',
  'return-of-the-king': 'Return of the King',
  'shire-folk': 'Shire Folk',
  'elven-kinship': 'Elven Kinship',
  'sons-of-durin': 'Sons of Durin',
  'men-of-the-west': 'Men of the West',
  eorlingas: 'Eorlingas',
  'order-of-wizards': 'Order of Wizards',
  'pits-of-isengard': 'Pits of Isengard',
  'black-gate': 'The Black Gate',
  'ringwraiths-call': "Ringwraiths' Call",
};
