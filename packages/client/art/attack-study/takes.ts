import type { PlacedUnit } from '@lotr-tactics/sim';
import type { AttackFamily } from '../../src/attack-families.js';
import type { AttackCue } from '../../src/attack-watch.js';
import type { Tone } from '../../src/sound.js';
import { N, T, crackle } from '../sound-study/tones.js';

export interface FamilyTake {
  readonly name: string;
  readonly idea: string;
  readonly release?: (k: number) => readonly Tone[];
  readonly impact: (k: number) => readonly Tone[];
}

export interface CueTake {
  readonly name: string;
  readonly idea: string;
  readonly play: (k: number, impact: readonly Tone[]) => readonly Tone[];
}

export interface Staging {
  readonly teams: {
    readonly A: readonly PlacedUnit[];
    readonly B: readonly PlacedUnit[];
  };
  readonly critPct?: number;
  readonly dodgePct?: number;
  readonly shield?: number;
}

interface Tab {
  readonly name: string;
  readonly colour: string;
  readonly does: string;
  readonly staging: Staging;
  readonly chosen?: number;
}

export interface FamilyTab extends Tab {
  readonly kind: 'family';
  readonly id: AttackFamily;
  readonly takes: readonly FamilyTake[];
}

export interface CueTab extends Tab {
  readonly kind: 'cue';
  readonly id: AttackCue;
  readonly takes: readonly CueTake[];
}

export type StudyTab = FamilyTab | CueTab;

const at = (unitId: PlacedUnit['unitId'], col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });

const vary = (k: number) => [1, 1.06, 0.95, 1.03][k % 4]!;

const louder = (tones: readonly Tone[], by: number) => tones.map((t) => ({ ...t, gain: t.gain * by }));
const later = (tones: readonly Tone[], by: number, pitch = 1) =>
  tones.map((t) => ({
    ...t,
    at: (t.at ?? 0) + by,
    hz: t.hz * pitch,
    ...(t.to === undefined ? {} : { to: t.to * pitch }),
  }));
const muffled = (tones: readonly Tone[], by: number, lowpass: number) =>
  tones.flatMap((t) =>
    t.wave === 'noise'
      ? t.hz > lowpass
        ? []
        : [{ ...t, gain: t.gain * by }]
      : [
          {
            ...t,
            gain: t.gain * by,
            lowpass: Math.min(t.lowpass ?? lowpass, lowpass),
          },
        ],
  );

const ARMY_B = [at('cave-troll', 3, 3), at('warg', 2, 3), at('warg', 4, 3)];
const MIXED_A = [at('aragorn', 2, 3), at('gimli', 3, 3), at('eomer', 4, 2), at('legolas', 2, 0), at('gandalf', 4, 0)];

export const STUDY: readonly StudyTab[] = [
  {
    kind: 'family',
    id: 'blade',
    name: 'Blade',
    colour: '#d8e4ff',
    does: 'Swords and knives: Aragorn, Arwen, Boromir, Éowyn, Théoden, Gamling, Khamûl, the Ringwraith, Gothmog, Shagrat, Grishnákh, the Hobbits with blades, goblins and the Eye’s Nazgûl.',
    staging: {
      teams: {
        A: [at('grishnakh', 1, 3), at('aragorn', 2, 3), at('boromir', 3, 3), at('eowyn', 4, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Steel bite',
        idea: 'A bright slice with a short ring of steel over a small body thud.',
        impact: (k) => [
          N(3600 * vary(k), 2200, 1.5, 0, 0.002, 0.06, 16),
          T('sine', 2900 * vary(k), null, 0, 0.002, 0.12, 5),
          T('sine', 4350 * vary(k), null, 0, 0.002, 0.07, 3),
          T('sine', 180, 90, 0, 0.003, 0.06, 14),
        ],
      },
      {
        name: 'Swish and cut',
        idea: 'Air rushing in the last instant before the edge bites.',
        impact: (k) => [N(900, 2600 * vary(k), 1.2, 0, 0.03, 0.03, 10), N(2800 * vary(k), null, 2, 0.03, 0.001, 0.04, 15), T('sine', 140, 70, 0.03, 0.003, 0.07, 15)],
      },
      {
        name: 'Clash',
        idea: 'Blade on mail: two close metal partials that beat against each other.',
        impact: (k) => [
          T('square', 1250 * vary(k), null, 0, 0.001, 0.09, 4, 4000),
          T('square', 1330 * vary(k), null, 0, 0.001, 0.08, 4, 4000),
          N(5000, null, 3, 0, 0.001, 0.03, 10),
          T('sine', 200, 110, 0, 0.003, 0.05, 12),
        ],
      },
      {
        name: 'Soft cut',
        idea: 'Understated, with no ring, so a busy fight stays a texture.',
        impact: (k) => [N(1800 * vary(k), null, 1, 0, 0.002, 0.05, 14), T('sine', 160 * vary(k), 80, 0, 0.003, 0.06, 12)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'heavy',
    name: 'Heavy',
    colour: '#ffb070',
    does: 'Axes, hammers, maces and clubs: the Dwarves, the Witch-king, Sauron, the Olog-hai, Bandobras, the Cave Troll, the Mûmak and the Orc grunts.',
    staging: {
      teams: {
        A: [at('olog-hai', 1, 3), at('gimli', 2, 3), at('dain', 3, 3), at('witch-king', 4, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Axe bites deep',
        idea: 'A low thud with splinters crackling off it.',
        impact: (k) => [T('sine', 110 * vary(k), 50, 0, 0.003, 0.16, 28), N(900, null, 0.8, 0, 0.002, 0.08, 16), ...crackle(3 + k, 0, 0.05, 5, 6, 1800)],
      },
      {
        name: 'Mace on mail',
        idea: 'The thud with a dull clank of iron rings in it.',
        impact: (k) => [
          T('sine', 90 * vary(k), 45, 0, 0.003, 0.2, 28),
          T('square', 420 * vary(k), null, 0, 0.002, 0.1, 5, 1500),
          T('square', 455 * vary(k), null, 0, 0.002, 0.09, 4, 1500),
          N(2500, null, 2, 0, 0.001, 0.05, 9),
        ],
      },
      {
        name: 'Hammer ring',
        idea: 'A blow that rings briefly, the smithy in it.',
        impact: (k) => [
          T('sine', 120 * vary(k), 60, 0, 0.003, 0.12, 24),
          T('sine', 1500 * vary(k), null, 0, 0.002, 0.15, 5),
          T('sine', 2280 * vary(k), null, 0, 0.002, 0.08, 2),
          N(600, null, 1, 0, 0.002, 0.06, 13),
        ],
      },
      {
        name: 'Dull crunch',
        idea: 'Weight and nothing else: a crunch in the low end.',
        impact: (k) => [N(400 * vary(k), 200, 0.7, 0, 0.003, 0.12, 20), T('sine', 80 * vary(k), 40, 0, 0.004, 0.18, 26)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'spear',
    name: 'Spear',
    colour: '#e0e070',
    does: 'Spears: Éomer, Háma and Beregond.',
    staging: {
      teams: {
        A: [at('hama', 2, 3), at('beregond', 4, 3), at('eomer', 3, 2)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Thrust',
        idea: 'A quick push of air, then the point goes home with a wooden knock.',
        impact: (k) => [N(1200, 3000 * vary(k), 2, 0, 0.015, 0.03, 11), T('sine', 260 * vary(k), 130, 0.02, 0.003, 0.05, 17), T('triangle', 520 * vary(k), 400, 0.02, 0.002, 0.04, 7)],
      },
      {
        name: 'Ash shaft',
        idea: 'The shaft knocks as it strikes; a hollow, woody sound.',
        impact: (k) => [T('triangle', 700 * vary(k), 500, 0, 0.002, 0.05, 12), N(2200, null, 3, 0, 0.001, 0.03, 10), T('sine', 150 * vary(k), 90, 0, 0.003, 0.06, 14)],
      },
      {
        name: 'Point on shield',
        idea: 'A small metal tick where the point lands, over the knock.',
        impact: (k) => [T('sine', 1800 * vary(k), null, 0, 0.001, 0.06, 6), T('triangle', 600 * vary(k), 420, 0, 0.002, 0.05, 10), N(3000, null, 1.5, 0, 0.001, 0.025, 11)],
      },
      {
        name: 'Low jab',
        idea: 'Short and low, close to a blade’s soft cut but blunter.',
        impact: (k) => [N(700, 1600 * vary(k), 1, 0, 0.01, 0.04, 13), T('sine', 130 * vary(k), 70, 0.01, 0.003, 0.08, 19)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'beast',
    name: 'Beast',
    colour: '#c0e070',
    does: 'Jaws, claws and stings: Sharku, the Wargs, Shelob and Gollum.',
    staging: {
      teams: {
        A: [at('warg', 1, 3), at('sharku', 2, 3), at('shelob', 3, 3), at('gollum', 4, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Snap',
        idea: 'Two quick clicks of a jaw closing, then a body knock.',
        impact: (k) => [N(3000 * vary(k), null, 4, 0, 0.001, 0.015, 18), N(2400 * vary(k), null, 4, 0.035, 0.001, 0.02, 18), T('sine', 220 * vary(k), 120, 0.035, 0.003, 0.06, 13)],
      },
      {
        name: 'Snarl and bite',
        idea: 'A short growl under the bite.',
        impact: (k) => [T('sawtooth', 110 * vary(k), 90, 0, 0.02, 0.1, 7, 700), N(1600 * vary(k), null, 2, 0.04, 0.001, 0.04, 15), T('sine', 180, 90, 0.04, 0.003, 0.05, 13)],
      },
      {
        name: 'Claw rake',
        idea: 'Three scratches in a row, as claws drag across.',
        impact: (k) => [0, 0.025, 0.05].flatMap((t, i) => [N((3500 - i * 400) * vary(k), 2000, 3, t, 0.001, 0.03, 10)]).concat([T('sine', 160 * vary(k), 90, 0, 0.003, 0.06, 12)]),
      },
      {
        name: 'Wet tear',
        idea: 'A ragged, fleshy tear: darker than a blade.',
        impact: (k) => [N(800 * vary(k), 400, 1.5, 0, 0.003, 0.09, 16), N(2600, null, 5, 0.01, 0.001, 0.02, 10), T('sine', 140 * vary(k), 70, 0, 0.003, 0.06, 12)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'wood',
    name: 'Wood',
    colour: '#9ad070',
    does: 'Treebeard’s blows. Large units sound lower in every family; this one is his own.',
    staging: {
      teams: { A: [at('treebeard', 3, 3), at('beregond', 2, 3)], B: ARMY_B },
    },
    takes: [
      {
        name: 'Branch blow',
        idea: 'A deep thump with a short creak of bending wood.',
        impact: (k) => [T('sine', 70 * vary(k), 40, 0, 0.004, 0.25, 30), T('sawtooth', 180 * vary(k), 140, 0, 0.01, 0.15, 6, 900), N(500, null, 0.6, 0, 0.002, 0.1, 15)],
      },
      {
        name: 'Knot and bark',
        idea: 'A hollow log knock over the thump.',
        impact: (k) => [T('triangle', 420 * vary(k), 300, 0, 0.002, 0.07, 12), T('triangle', 610 * vary(k), 460, 0, 0.002, 0.05, 8), T('sine', 90, 45, 0, 0.004, 0.2, 25)],
      },
      {
        name: 'Creaking swing',
        idea: 'The creak first, as the limb swings, and the blow on its tail.',
        impact: (k) => [T('sawtooth', 150 * vary(k), 110, 0, 0.03, 0.14, 7, 800), T('sine', 75, 40, 0.03, 0.004, 0.22, 28), N(300, null, 0.7, 0.03, 0.003, 0.12, 13)],
      },
      {
        name: 'Rootfall',
        idea: 'Earth shaken loose: all low end.',
        impact: (k) => [N(250 * vary(k), 120, 0.7, 0, 0.004, 0.2, 21), T('sine', 60 * vary(k), 35, 0, 0.005, 0.3, 28)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'arrow',
    name: 'Arrow',
    colour: '#e8f0ff',
    does: 'Bows: Legolas, Haldir, Faramir, Lurtz, Uglúk, Gorbag and the goblin archers. Each shot sounds as it leaves and as it lands.',
    staging: {
      teams: {
        A: [at('legolas', 1, 0), at('haldir', 3, 0), at('lurtz', 5, 0), at('beregond', 3, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Bowstring',
        idea: 'Built on Legolas’s Bowstring rhythm, smaller: a twang out, a thunk in.',
        release: (k) => [T('triangle', 240 * vary(k), 190, 0, 0.002, 0.07, 10), N(3000, null, 3, 0, 0.001, 0.03, 7)],
        impact: (k) => [T('sine', 300 * vary(k), 120, 0, 0.002, 0.06, 14), N(1400, null, 2, 0, 0.001, 0.035, 9)],
      },
      {
        name: 'Whistle and thunk',
        idea: 'A thin whistle in flight, and the shaft quivering where it lands.',
        release: (k) => [T('sine', 180 * vary(k), 150, 0, 0.002, 0.05, 8), N(2000, 4500, 6, 0, 0.02, 0.12, 5)],
        impact: (k) => [T('triangle', 420 * vary(k), 260, 0, 0.002, 0.05, 10), T('sine', 200 * vary(k), 100, 0, 0.003, 0.05, 14)],
      },
      {
        name: 'Thwip',
        idea: 'A quick puff of air as it leaves, and a dull hit.',
        release: (k) => [N(1500, 3500 * vary(k), 2, 0, 0.005, 0.04, 12)],
        impact: (k) => [N(900 * vary(k), null, 1.5, 0, 0.002, 0.04, 14), T('sine', 260 * vary(k), 130, 0, 0.003, 0.04, 10)],
      },
      {
        name: 'Loose only',
        idea: 'The twang carries it; the landing is barely there.',
        release: (k) => [T('triangle', 250 * vary(k), 185, 0, 0.002, 0.08, 13), N(3200, null, 3, 0, 0.001, 0.035, 9)],
        impact: (k) => [N(2000 * vary(k), null, 2, 0, 0.001, 0.02, 6)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'stone',
    name: 'Stone',
    colour: '#e8c890',
    does: 'Pippin’s sling. Two of him here, so it repeats as often as a family would.',
    staging: {
      teams: {
        A: [at('pippin', 2, 0), at('pippin', 4, 0), at('sam', 3, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Sling and thud',
        idea: 'A short whirr out, a round thud in.',
        release: (k) => [N(600, 900 * vary(k), 3, 0, 0.04, 0.05, 8)],
        impact: (k) => [T('sine', 150 * vary(k), 70, 0, 0.003, 0.07, 18), N(700, null, 1, 0, 0.002, 0.04, 12)],
      },
      {
        name: 'Pebble clack',
        idea: 'Stone on something hard: a bright clack.',
        release: (k) => [T('triangle', 300 * vary(k), 420, 0, 0.004, 0.04, 6)],
        impact: (k) => [T('triangle', 1100 * vary(k), 900, 0, 0.001, 0.03, 10), N(2500, null, 3, 0, 0.001, 0.02, 10), T('sine', 180, 90, 0, 0.003, 0.04, 10)],
      },
      {
        name: 'Whirr',
        idea: 'The sling’s spin is heard, and the stone lands low.',
        release: (k) => [T('sawtooth', 90 * vary(k), 140, 0, 0.05, 0.06, 6, 600)],
        impact: (k) => [T('sine', 130 * vary(k), 60, 0, 0.003, 0.1, 20), N(400, null, 0.8, 0, 0.002, 0.06, 10)],
      },
      {
        name: 'Toss',
        idea: 'A flick of air and a soft hit.',
        release: (k) => [N(1200, 2400 * vary(k), 1.5, 0, 0.01, 0.03, 8)],
        impact: (k) => [N(1000 * vary(k), null, 1, 0, 0.002, 0.05, 14), T('sine', 160, 80, 0, 0.003, 0.05, 12)],
      },
    ],
  },
  {
    kind: 'family',
    id: 'bolt',
    name: 'Bolt',
    colour: '#9fd0ff',
    does: 'Magic shots: the Istari, Elrond, Galadriel, Gríma, the Mouth of Sauron, the Watcher and the Balrog.',
    staging: {
      teams: {
        A: [at('gandalf', 1, 0), at('saruman', 3, 0), at('radagast', 5, 0), at('dain', 3, 3)],
        B: ARMY_B,
      },
    },
    takes: [
      {
        name: 'Spark',
        idea: 'A rising spark out, a crackle where it lands.',
        release: (k) => [T('sine', 900 * vary(k), 1400, 0, 0.005, 0.06, 7), N(4000, null, 4, 0, 0.001, 0.03, 5)],
        impact: (k) => [T('sine', 700 * vary(k), 350, 0, 0.002, 0.08, 10), N(3000, null, 2, 0, 0.001, 0.05, 9), ...crackle(5 + k, 0, 0.06, 4, 5)],
      },
      {
        name: 'Hum and pop',
        idea: 'A soft hum swells out of the staff and pops on the target.',
        release: (k) => [T('triangle', 330 * vary(k), 520, 0, 0.02, 0.07, 8)],
        impact: (k) => [T('sine', 220 * vary(k), 110, 0, 0.002, 0.06, 14), T('sine', 1320 * vary(k), null, 0, 0.002, 0.05, 4), N(1800, null, 2, 0, 0.001, 0.03, 8)],
      },
      {
        name: 'Glass chime',
        idea: 'Light and clean, a chime out and a brief bell in.',
        release: (k) => [T('sine', 1760 * vary(k), null, 0, 0.002, 0.05, 4), T('sine', 2640 * vary(k), null, 0, 0.002, 0.04, 2)],
        impact: (k) => [
          T('sine', 1320 * vary(k), null, 0, 0.002, 0.12, 6),
          T('sine', 2640 * vary(k), null, 0, 0.002, 0.07, 3),
          N(5000, null, 3, 0, 0.001, 0.03, 6),
          T('sine', 300, 150, 0, 0.003, 0.05, 8),
        ],
      },
      {
        name: 'Ember fizz',
        idea: 'Fire more than light: a whoosh out, a fizzing burst in.',
        release: (k) => [N(600, 1800 * vary(k), 1, 0, 0.02, 0.05, 8)],
        impact: (k) => [N(2500 * vary(k), 800, 1.5, 0, 0.002, 0.09, 12), ...crackle(9 + k, 0, 0.08, 4, 5)],
      },
    ],
  },
  {
    kind: 'cue',
    id: 'crit',
    name: 'Crit',
    colour: '#ffd56a',
    does: 'A critical hit: the family’s impact with something added. Here every unit on the left has a 60% crit chance.',
    staging: { teams: { A: MIXED_A, B: ARMY_B }, critPct: 60 },
    takes: [
      {
        name: 'Crack',
        idea: 'A sharp crack on top of the hit.',
        play: (_k, impact) => [...impact, N(5000, null, 2, 0, 0.001, 0.03, 18), T('sine', 1200, 600, 0, 0.002, 0.04, 9)],
      },
      {
        name: 'Weight',
        idea: 'The hit louder, with a low thump under it.',
        play: (_k, impact) => [...louder(impact, 1.3), T('sine', 70, 35, 0, 0.004, 0.2, 28), N(300, null, 0.8, 0, 0.003, 0.08, 12)],
      },
      {
        name: 'Ring out',
        idea: 'The hit rings on after it lands.',
        play: (k, impact) => [...impact, T('sine', 2100 * vary(k), null, 0, 0.002, 0.25, 7), T('sine', 3150 * vary(k), null, 0, 0.002, 0.15, 4), N(4000, null, 3, 0, 0.001, 0.03, 11)],
      },
      {
        name: 'Doubled',
        idea: 'The hit lands twice, the second lower, as if it bit deeper.',
        play: (_k, impact) => [...impact, ...later(louder(impact, 0.8), 0.045, 0.85)],
      },
    ],
  },
  {
    kind: 'cue',
    id: 'dodge',
    name: 'Dodge',
    colour: '#bfe0ff',
    does: 'A dodged attack: this plays in place of the impact. Here every unit on the right has a 50% dodge chance.',
    staging: { teams: { A: MIXED_A, B: ARMY_B }, dodgePct: 50 },
    takes: [
      {
        name: 'Whiff',
        idea: 'Air, rising: the blow cuts nothing.',
        play: (k) => [N(1200, 3000 * vary(k), 1.2, 0, 0.03, 0.08, 10)],
      },
      {
        name: 'Swoosh past',
        idea: 'Air falling away as the blow goes by.',
        play: (k) => [N(2500 * vary(k), 700, 1.5, 0, 0.02, 0.12, 10)],
      },
      {
        name: 'Light step',
        idea: 'A deft little flick, as the target slips aside.',
        play: (k) => [T('triangle', 900 * vary(k), 1300, 0, 0.004, 0.04, 5), N(3000, null, 3, 0, 0.001, 0.03, 5)],
      },
      {
        name: 'Air and scuff',
        idea: 'A whiff and a foot scuffing the ground.',
        play: (k) => [N(1800 * vary(k), null, 1, 0, 0.02, 0.06, 8), N(400, null, 1, 0.05, 0.003, 0.05, 6)],
      },
    ],
  },
  {
    kind: 'cue',
    id: 'block',
    name: 'Shield',
    colour: '#e4ecff',
    does: 'A hit a shield takes all of: this plays in place of the impact. Here every unit on the right starts with a 160 shield, so its first hits are blocked and the rest land.',
    staging: { teams: { A: MIXED_A, B: ARMY_B }, shield: 160 },
    takes: [
      {
        name: 'Tink',
        idea: 'A small bright tink, the ward holding.',
        play: (k) => [T('sine', 2400 * vary(k), null, 0, 0.001, 0.09, 8), T('sine', 3600 * vary(k), null, 0, 0.001, 0.05, 4), N(4000, null, 3, 0, 0.001, 0.02, 8)],
      },
      {
        name: 'Dull ring',
        idea: 'A low ring, as on a round shield.',
        play: (k) => [T('sine', 520 * vary(k), null, 0, 0.002, 0.18, 10), T('sine', 780 * vary(k), null, 0, 0.002, 0.12, 5), T('sine', 160, 120, 0, 0.003, 0.05, 10)],
      },
      {
        name: 'Glassy ward',
        idea: 'Light and glassy, as the shield’s look is.',
        play: (k) => [T('sine', 1568 * vary(k), null, 0, 0.002, 0.15, 6), T('sine', 2352 * vary(k), null, 0, 0.002, 0.1, 4), N(6000, null, 4, 0, 0.001, 0.03, 6)],
      },
      {
        name: 'Dampened',
        idea: 'The family’s own hit, muffled, with a faint tick on top.',
        play: (_k, impact) => [...muffled(impact, 0.45, 900), T('sine', 1800, null, 0, 0.001, 0.06, 4)],
      },
    ],
  },
];
