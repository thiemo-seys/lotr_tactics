import type { UnitId } from '@lotr-tactics/sim';
import { LOBBY } from './config.js';

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly picture: string;
}

export interface AccountAnswer {
  readonly name: string | null;
  readonly picture: string | null;
  readonly choosing: string | null;
}

export interface ServerInfo {
  readonly collects: boolean;
  readonly signIn: boolean;
}

export type SeatOwner = { readonly account: string } | { readonly token: string } | null;

export const GUEST = 'Guest';
export const DELETED_PLAYER = 'Deleted player';

export const PICTURES = [
  'frodo', 'sam', 'merry', 'pippin', 'bilbo', 'gandalf',
  'aragorn', 'legolas', 'gimli', 'boromir', 'eowyn', 'arwen',
  'galadriel', 'elrond', 'faramir', 'theoden', 'eomer', 'treebeard',
  'gollum', 'saruman', 'sauron', 'witch-king', 'ringwraith', 'gothmog',
] as const satisfies readonly UnitId[];
export type Picture = (typeof PICTURES)[number];

const RESERVED = /^(?:(?:bot|player) ?\d+|guest|deleted player|empty)$/;

export function nameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase();
}

export function accountName(text: string): string {
  const clean = text.normalize('NFC').replace(/\s+/gu, ' ').replace(/\p{C}/gu, '').replace(/ +/g, ' ').trim();
  return [...clean].slice(0, LOBBY.nameLength).join('').trim();
}

export function nameRefusal(name: string): string | null {
  if (!/[\p{L}\p{N}]/u.test(name)) return 'A name needs a letter or a number.';
  if (RESERVED.test(nameKey(name))) return 'The game uses that name itself.';
  return null;
}
