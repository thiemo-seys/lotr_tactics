// A fight as a link to the fight viewer (docs/viewer-spec.md section 6, Fight links): the play
// page copies one for the person's fight, so a bug report can carry the fight, and the viewer
// plays it again. The link holds the fight's input, which the sim replays exactly, and the game's
// version, since a later version's numbers can play it differently. No DOM, so it can be tested.

import { createCombat, type CombatInput, type PlacedUnit } from '@lotr-tactics/sim';

export interface LinkedFight {
  readonly input: CombatInput;
  /** The game's version the fight was played in. */
  readonly version: string;
}

/** The viewer's hash for a fight, without the `#`. */
export function fightHash(input: CombatInput, version: string): string {
  return new URLSearchParams({ fight: toBase64Url(JSON.stringify(input)), v: version }).toString();
}

/** A link to the viewer at `viewerUrl`, such as `https://host/index.html`, that plays the fight. */
export function fightLink(viewerUrl: string, input: CombatInput, version: string): string {
  return `${viewerUrl}#${fightHash(input, version)}`;
}

/**
 * The fight in the viewer's hash: null if it has none, or why it can't be played. Anyone can make a
 * link, so its input is checked as the sim checks a fight's.
 */
export function readFightLink(params: URLSearchParams): LinkedFight | { readonly error: string } | null {
  const text = params.get('fight');
  if (text === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(fromBase64Url(text));
  } catch {
    return { error: "The link's fight can't be read. It may have been cut short when it was copied." };
  }
  const input = toInput(data);
  if (input === null) return { error: "The link's fight can't be read. It may have been cut short when it was copied." };
  try {
    createCombat(input);
  } catch (error) {
    return { error: `The link's fight can't be played: ${error instanceof Error ? error.message : String(error)}` };
  }
  return { input, version: params.get('v') ?? '' };
}

/** A fight's input with only the fields the sim reads, or null if anything has the wrong type. */
function toInput(data: unknown): CombatInput | null {
  if (!isRecord(data) || typeof data.seed !== 'number' || typeof data.stage !== 'number' || !isRecord(data.teams)) return null;
  const a = toUnits(data.teams.A);
  const b = toUnits(data.teams.B);
  if (a === null || b === null) return null;
  const input: { -readonly [K in keyof CombatInput]: CombatInput[K] } = { seed: data.seed, stage: data.stage, teams: { A: a, B: b } };
  if (data.gifts !== undefined) {
    if (!isRecord(data.gifts) || !isTexts(data.gifts.A) || !isTexts(data.gifts.B)) return null;
    input.gifts = { A: data.gifts.A, B: data.gifts.B } as CombatInput['gifts'];
  }
  if (data.oneRingCorruption !== undefined) {
    if (typeof data.oneRingCorruption !== 'number') return null;
    input.oneRingCorruption = data.oneRingCorruption;
  }
  if (data.pits !== undefined) {
    if (!isRecord(data.pits) || typeof data.pits.A !== 'number' || typeof data.pits.B !== 'number') return null;
    input.pits = { A: data.pits.A, B: data.pits.B };
  }
  return input;
}

function toUnits(data: unknown): PlacedUnit[] | null {
  if (!Array.isArray(data)) return null;
  const units: PlacedUnit[] = [];
  for (const u of data as unknown[]) {
    if (!isRecord(u) || typeof u.unitId !== 'string' || typeof u.star !== 'number' || typeof u.col !== 'number' || typeof u.row !== 'number') return null;
    if (!isTexts(u.items) || (u.ring !== undefined && typeof u.ring !== 'number')) return null;
    // The sim checks the ids, star, hex and items themselves.
    const unit = { unitId: u.unitId, star: u.star, col: u.col, row: u.row, items: u.items } as unknown as PlacedUnit;
    units.push(u.ring === undefined ? unit : { ...unit, ring: u.ring });
  }
  return units;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTexts(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

/** Text as URL-safe base64 of its UTF-8, without padding. */
function toBase64Url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws on text that isn't URL-safe base64 of UTF-8. */
function fromBase64Url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** What the viewer says about a fight from a link: a short note, and a tip only where there is more to say. */
export interface LinkNote {
  readonly text: string;
  /** The link's fight can't be played, or may play differently in this version. */
  readonly tone: 'broken' | 'older' | null;
  readonly tip: { readonly title: string; readonly text: string } | null;
}

/** The note for a fight link, in a viewer of `version`; null with no link. */
export function linkNote(link: ReturnType<typeof readFightLink>, version: string): LinkNote | null {
  if (link === null) return null;
  if ('error' in link) return { text: 'Broken fight link', tone: 'broken', tip: { title: 'Broken fight link', text: link.error } };
  if (link.version === version) return { text: 'Fight from a game', tone: null, tip: null };
  const played = link.version === '' ? 'an unknown version' : `v${link.version}`;
  return {
    text: link.version === '' ? 'Fight from a game' : `Fight from v${link.version}`,
    tone: 'older',
    tip: { title: `Played in ${played}`, text: `This is v${version}. Numbers change between versions, so the fight may play out differently.` },
  };
}
