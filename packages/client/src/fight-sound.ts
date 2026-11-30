// The sounds of the person's fight (docs/game-spec.md section 12, Sound; docs/sound-plan.md): which
// of its events sound, with which sound, and when. No DOM and no Web Audio, so it can be tested;
// audio.ts plays what it gives.

import { MONSTERS, UNITS, type CombatEvent } from '@lotr-tactics/sim';
import type { Cue } from './sound.js';

// Synthesised sounds, for the heals, shields and statuses abilities give

/** The sounds of the heals, shields and statuses abilities give; stun immunity sounds like a buff. */
export const FIGHT_CUES = {
  heal: 'heal',
  shield: 'shield',
  stun: 'stun',
  stunImmune: 'buff',
  untargetable: 'untargetable',
  slow: 'slow',
  reduce: 'reduce',
  buff: 'buff',
} as const satisfies Record<string, Cue>;

/**
 * The synthesised sound of a fight's event, or null. Only what an ability gives sounds: heals,
 * shields and statuses from traits, items, Gifts and the One Ring are silent.
 */
export function fightCue(event: CombatEvent): Cue | null {
  switch (event.type) {
    case 'heal':
    case 'shield':
      return event.fromAbility ? FIGHT_CUES[event.type] : null;
    case 'status':
      return event.fromAbility ? FIGHT_CUES[event.status] : null;
    default:
      return null;
  }
}

// Sound files

/** The fight's sound files, in `public/sfx/` as `<id>.mp3`. A missing file is silent. */
export const SAMPLES = [
  'bow-windup',
  'bow-release',
  'bow-hit',
  'blade-hit',
  'fire-windup',
  'fire-release',
  'fire-hit',
  'shadow-release',
  'stone-hit',
  'troll-swing',
  'horn-call',
  'death-shatter',
] as const;

export type Sample = (typeof SAMPLES)[number];

/** How loud each file plays, in whole percents of the Effects volume; the files are levelled alike. */
export const SAMPLE_GAIN: Readonly<Record<Sample, number>> = {
  'bow-windup': 30,
  'bow-release': 40,
  'bow-hit': 45,
  'blade-hit': 45,
  'fire-windup': 30,
  'fire-release': 40,
  'fire-hit': 50,
  'shadow-release': 40,
  'stone-hit': 50,
  'troll-swing': 55,
  'horn-call': 40,
  'death-shatter': 35,
};

/** The families abilities sound like (docs/sound-plan.md, Sound families). */
export type Family = 'blade' | 'blunt' | 'bow' | 'stone' | 'fire' | 'shadow' | 'light' | 'wild' | 'rallying' | 'ward';

/** Each ability's family, by its name. Every ability has one, so none is silent by being left out. */
export const ABILITY_FAMILIES: Readonly<Record<string, Family>> = {
  'Barrow-blade': 'blade',
  Sneak: 'blade',
  'Slip away': 'blade',
  Andúril: 'blade',
  'Spear thrust': 'blade',
  Shieldmaiden: 'blade',
  'Shield bash': 'blunt',
  'Iron Hills': 'blunt',
  'Morgul mace': 'blunt',
  Sweep: 'blunt',
  Smash: 'blunt',
  Trample: 'blunt',
  Volley: 'bow',
  'Lórien volley': 'bow',
  "Ranger's shot": 'bow',
  'Piercing arrow': 'bow',
  Flurry: 'bow',
  'Stone toss': 'stone',
  Boulder: 'stone',
  'Fire of Orthanc': 'fire',
  'Whip of flame': 'fire',
  'Black Breath': 'shadow',
  'Shadow ride': 'shadow',
  'Riddles in the Dark': 'shadow',
  'My precious': 'shadow',
  'You shall not pass': 'light',
  'Light of the Eldar': 'light',
  'Healer of Rivendell': 'light',
  Flock: 'wild',
  Tentacles: 'wild',
  'Warg bite': 'wild',
  'Horn of the Hornburg': 'rallying',
  'Horn of Gondor': 'rallying',
  'Forth Eorlingas!': 'rallying',
  'Unleash the Orcs': 'rallying',
  Loyal: 'ward',
  Doorward: 'ward',
  'Lord of Moria': 'ward',
  'Bred for war': 'ward',
  'And my axe!': 'ward',
};

/**
 * A family's files for the wind-up, the release, and each hit where it lands. A family without a
 * file for a moment is silent then, until its own sounds are made; Blunt borrows the troll's thud.
 */
export const FAMILY_SAMPLES: Readonly<Record<Family, { readonly windup?: Sample; readonly release?: Sample; readonly land?: Sample }>> = {
  blade: { land: 'blade-hit' },
  blunt: { land: 'troll-swing' },
  bow: { windup: 'bow-windup', release: 'bow-release', land: 'bow-hit' },
  stone: { land: 'stone-hit' },
  fire: { windup: 'fire-windup', release: 'fire-release', land: 'fire-hit' },
  shadow: { release: 'shadow-release' },
  light: {},
  wild: {},
  rallying: { release: 'horn-call' },
  ward: {},
};

/** The swing of a Large fighter's basic attack, as it lands. */
export const LARGE_SWING: Sample = 'troll-swing';
/** A unit's death, as it breaks up into shards. */
export const DEATH: Sample = 'death-shatter';

/** Whether a unit or monster is Large, by its id, so its basic attacks sound. Summons are not. */
export function isLarge(id: string): boolean {
  const def = Object.hasOwn(UNITS, id) ? UNITS[id as keyof typeof UNITS] : Object.hasOwn(MONSTERS, id) ? MONSTERS[id as keyof typeof MONSTERS] : undefined;
  return def?.large === true;
}

// What to play

/** One thing to play: a synthesised sound, a file, or the end of a caster's wind-up. */
export type FightSound =
  | { readonly kind: 'cue'; readonly cue: Cue }
  /** `caster` marks a wind-up, which its release or the caster's death stops. */
  | { readonly kind: 'sample'; readonly sample: Sample; readonly caster?: number }
  | { readonly kind: 'stop'; readonly caster: number };

/**
 * The sounds of the person's fight on screen, as its events come. Abilities sound as they wind up,
 * as they release, unless the caster dies or is interrupted first, and as each hit lands; a Large fighter's basic attack as it lands or is dodged; a
 * unit as it dies; and what an ability gives, synthesised. Every other basic attack, and damage from
 * traits and items, is silent. Each sound plays at most once a frame, so an ability that reaches five
 * units sounds once.
 */
export class FightSounds {
  private events: readonly CombatEvent[] | null = null;
  private read = 0;
  /** Each unit's id from its spawn, for whether it is Large. */
  private readonly unitIds = new Map<number, string>();
  /** Each caster's family while its cast is under way, for its hits. */
  private readonly casting = new Map<number, Family>();
  /** Releases still to come, by caster. */
  private readonly releases = new Map<number, { readonly tick: number; readonly sample: Sample | undefined; readonly windup: boolean }>();

  /**
   * The fight's events so far, the same list while it plays, or null out of a fight, and the last
   * tick the fight has processed.
   */
  hear(events: readonly CombatEvent[] | null, tick: number): FightSound[] {
    if (events !== this.events) {
      this.events = events;
      this.read = 0;
      this.unitIds.clear();
      this.casting.clear();
      this.releases.clear();
    }
    if (events === null) return [];
    const sounds: FightSound[] = [];
    const add = (sound: FightSound) => {
      if (sound.kind === 'stop' || !sounds.some((s) => (s.kind === 'cue' && sound.kind === 'cue' && s.cue === sound.cue) || (s.kind === 'sample' && sound.kind === 'sample' && s.sample === sound.sample))) sounds.push(sound);
    };
    for (; this.read < events.length; this.read++) {
      const event = events[this.read]!;
      const cue = fightCue(event);
      if (cue !== null) add({ kind: 'cue', cue });
      switch (event.type) {
        case 'spawn':
          this.unitIds.set(event.unit, event.unitId);
          break;
        case 'cast': {
          const family = ABILITY_FAMILIES[event.ability];
          if (family === undefined) break;
          this.casting.set(event.unit, family);
          const { windup, release } = FAMILY_SAMPLES[family];
          if (windup !== undefined) add({ kind: 'sample', sample: windup, caster: event.unit });
          if (windup !== undefined || release !== undefined) this.releases.set(event.unit, { tick: event.releaseTick, sample: release, windup: windup !== undefined });
          break;
        }
        case 'damage': {
          if (event.kind === 'ability') {
            const land = FAMILY_SAMPLES[this.casting.get(event.source) ?? 'ward'].land;
            if (land !== undefined) add({ kind: 'sample', sample: land });
          } else if (event.kind === 'attack' && this.large(event.source)) {
            add({ kind: 'sample', sample: LARGE_SWING });
          }
          break;
        }
        case 'dodge':
          if (this.large(event.source)) add({ kind: 'sample', sample: LARGE_SWING });
          break;
        case 'death':
          add({ kind: 'sample', sample: DEATH });
          // Nothing in a cast lands if its caster dies before the release.
          this.cutShort(event.unit, add);
          break;
        case 'interrupt':
          // Nor if a stun interrupts its wind-up.
          this.cutShort(event.unit, add);
          break;
      }
    }
    for (const [caster, release] of this.releases) {
      if (release.tick > tick) continue;
      this.releases.delete(caster);
      if (release.windup) add({ kind: 'stop', caster });
      if (release.sample !== undefined) add({ kind: 'sample', sample: release.sample });
    }
    return sounds;
  }

  /** Stops a caster's wind-up and drops its release, for a cast that never releases. */
  private cutShort(caster: number, add: (sound: FightSound) => void): void {
    const release = this.releases.get(caster);
    if (release === undefined) return;
    this.releases.delete(caster);
    if (release.windup) add({ kind: 'stop', caster });
  }

  private large(unit: number): boolean {
    const id = this.unitIds.get(unit);
    return id !== undefined && isLarge(id);
  }
}
