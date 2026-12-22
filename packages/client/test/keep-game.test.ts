import type { LobbyView } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { claimStep, keepOffer, type Keeper, type Keeping } from '../src/keep-game.js';

const lobby = (more: Partial<LobbyView> = {}, account = false): LobbyView => ({
  code: 'ABCDE', host: 0, started: true, open: false, practice: false, gameId: null,
  seats: [{ kind: 'person', name: 'Ann', account, connected: true }],
  ...more,
});
const guest: Keeper = { signIn: true, signedIn: false, token: 't', states: new Map() };
const after = (state: Keeping): Keeper => ({ ...guest, signedIn: true, states: new Map([['t', state]]) });

describe('keeping a game from the end screen (accounts-spec section 5)', () => {
  it('offers a guest to sign in, and someone already signed in to add it', () => {
    expect(keepOffer(guest, lobby(), 0)).toEqual({ state: 'offered', label: 'Sign in to keep this game' });
    expect(keepOffer({ ...guest, signedIn: true }, lobby(), 0)).toEqual({ state: 'offered', label: 'Add this game to your account' });
  });

  it('offers nothing without sign-in, for a practice game, or for a seat that has its account', () => {
    expect(keepOffer({ ...guest, signIn: false }, lobby(), 0)).toBeNull();
    expect(keepOffer(guest, lobby({ practice: true }), 0)).toBeNull();
    expect(keepOffer(guest, lobby({}, true), 0)).toBeNull();
    expect(keepOffer({ ...guest, token: null }, lobby(), 0)).toBeNull();
  });

  it('gives up the game once back from Discord only on a clear answer, not on a failed request', () => {
    const [on, off] = [{ collects: true, signIn: true }, { collects: true, signIn: false }];
    expect(claimStep(on, { name: 'Ann', picture: 'frodo', choosing: null })).toBe('add');
    expect(claimStep(on, { name: null, picture: null, choosing: 'ann' })).toBe('choose-name');
    expect(claimStep(on, { name: null, picture: null, choosing: null })).toBe('drop');
    expect(claimStep(off, null)).toBe('drop');
    expect(claimStep(null, null)).toBe('later');
    expect(claimStep(on, null)).toBe('later');
  });

  it('says how it went, also once the seat shows the account', () => {
    expect(keepOffer(after('kept'), lobby({}, true), 0)).toMatchObject({ state: 'kept' });
    expect(keepOffer(after('refused'), lobby(), 0)).toMatchObject({ state: 'refused' });
    expect(keepOffer(after('offered'), lobby(), 0)).toMatchObject({ state: 'offered' });
  });
});
