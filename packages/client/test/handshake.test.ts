import { DEV_BUILD } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { checkVersions } from '../src/handshake.js';

const page = { protocol: 2, build: '0.2.0-a' };

describe("the handshake's check", () => {
  it('plays when the protocol and the build are the same, or either build is the dev build', () => {
    expect(checkVersions(page, { protocol: 2, build: '0.2.0-a' }, null)).toEqual({ kind: 'play' });
    expect(checkVersions({ protocol: 2, build: DEV_BUILD }, { protocol: 2, build: '0.2.0-b' }, null)).toEqual({ kind: 'play' });
    expect(checkVersions(page, { protocol: 2, build: DEV_BUILD }, null)).toEqual({ kind: 'play' });
  });

  it('reloads a built page once for each server build it disagrees with', () => {
    expect(checkVersions(page, { protocol: 2, build: '0.2.0-b' }, null)).toEqual({ kind: 'reload' });
    expect(checkVersions(page, { protocol: 3, build: '0.3.0-c' }, '0.2.0-b')).toEqual({ kind: 'reload' });
    // After a reload that didn't bring the server's build: the same protocol plays on.
    expect(checkVersions(page, { protocol: 2, build: '0.2.0-b' }, '0.2.0-b')).toEqual({ kind: 'play' });
  });

  it("refuses when the protocols differ and a reload can't help or has been tried, saying which side is out of date", () => {
    expect(checkVersions(page, { protocol: 3, build: '0.3.0-c' }, '0.3.0-c')).toEqual({ kind: 'refused', reason: 'This page is out of date. Reload it to play.' });
    expect(checkVersions(page, { protocol: 1, build: '0.1.0-z' }, '0.1.0-z')).toEqual({
      kind: 'refused',
      reason: 'The game server runs an older version of the game. Try again later.',
    });
    // The dev server's page never reloads itself.
    expect(checkVersions({ protocol: 2, build: DEV_BUILD }, { protocol: 3, build: '0.3.0-c' }, null).kind).toBe('refused');
    expect(checkVersions({ protocol: 2, build: DEV_BUILD }, { protocol: 3, build: DEV_BUILD }, null).kind).toBe('refused');
  });
});
