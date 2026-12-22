import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNITS } from '@lotr-tactics/sim';
import { NEWS, NEWS_SHOWN, menuNews, newUnits, newsDate, newsKey, versionAfter, versionTag } from '../src/news.js';

const CHANGELOG = readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8');
const GAME_VERSION = (JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

const VERSIONS = [...CHANGELOG.matchAll(/^## (\d+\.\d+\.\d+) \(([^)]*)\)$/gm)].map((match, i, all) => ({
  version: match[1]!,
  released: match[2] !== 'unreleased',
  lines: CHANGELOG.slice(match.index, all[i + 1]?.index ?? CHANGELOG.length).split('\n'),
}));

describe('news', () => {
  it('lists posts newest first, with real dates', () => {
    expect(NEWS.length).toBeGreaterThan(0);
    for (const post of NEWS) {
      expect(post.date, post.title).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(post.date).toISOString().slice(0, 10), post.date).toBe(post.date);
    }
    const dates = NEWS.map((post) => post.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('has a post for each released version in CHANGELOG.md, and at most one for the unreleased version', () => {
    expect(VERSIONS.some((v) => v.released)).toBe(true);
    for (const { version, released } of VERSIONS) {
      const posts = NEWS.filter((post) => post.version === version).length;
      if (released) expect(posts, `v${version} is released without a post in NEWS (CHANGELOG.md, Versions)`).toBe(1);
      else expect(posts, `v${version}'s posts`).toBeLessThanOrEqual(1);
    }
  });

  it('has posts only for versions CHANGELOG.md lists', () => {
    const versions = new Set(VERSIONS.map((v) => v.version));
    for (const post of NEWS) if (post.version !== undefined) expect(versions.has(post.version), `v${post.version}`).toBe(true);
  });

  it('shows units each post’s version adds, at most 3, each once, in the order CHANGELOG.md lists them', () => {
    for (const post of NEWS) {
      if (post.units === undefined) continue;
      expect(post.units.length, post.title).toBeLessThanOrEqual(3);
      expect(new Set(post.units).size, post.title).toBe(post.units.length);
      expect(post.version, `${post.title}: units come with a version`).toBeDefined();
      const lines = VERSIONS.find((v) => v.version === post.version)!.lines;
      const at = post.units.map((id) => {
        const name = UNITS[id].name.replace(/^The /i, '');
        const line = lines.findIndex((text) => text.startsWith('- **New**') && text.includes(`${name} (`));
        expect(line, `${UNITS[id].name} is new in v${post.version}`).toBeGreaterThanOrEqual(0);
        return line;
      });
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
  });

  it('shows the newest few on the menu', () => {
    expect(menuNews()).toEqual(NEWS.slice(0, NEWS_SHOWN));
    const many = Array.from({ length: NEWS_SHOWN + 2 }, (_, i) => ({ date: '2026-12-01', title: `Post ${i}`, text: '' }));
    expect(menuNews(many).map((post) => post.title)).toEqual(many.slice(0, NEWS_SHOWN).map((post) => post.title));
  });

  it('tells posts apart by version, or by day and title, and keeps a version’s post the same through its release', () => {
    expect(new Set(NEWS.map(newsKey)).size).toBe(NEWS.length);
    const post = { date: '2026-12-01', title: 'Soon', version: '9.0.0', text: '' };
    expect(newsKey({ ...post, date: '2027-01-01', title: 'Out now' })).toBe(newsKey(post));
    expect(newsKey({ date: '2026-12-01', title: 'a', text: '' })).not.toBe(newsKey({ date: '2026-12-01', title: 'b', text: '' }));
  });

  it('writes dates the same in every locale', () => {
    expect(newsDate('2026-12-09')).toBe('9 Dec 2026');
    expect(newsDate('2027-01-15')).toBe('15 Jan 2027');
  });

  it('tags a version after the one being played as in development', () => {
    expect(versionAfter('0.2.0', '0.1.0')).toBe(true);
    expect(versionAfter('0.10.0', '0.9.3')).toBe(true);
    expect(versionAfter('0.1.0', '0.1.0')).toBe(false);
    expect(versionAfter('0.1.0', '0.2.0')).toBe(false);
    expect(versionTag('0.2.0', '0.1.0')).toBe('v0.2.0 · in development');
    expect(versionTag('0.1.0', '0.1.0')).toBe('v0.1.0');
    for (const { version, released } of VERSIONS) expect(versionAfter(version, GAME_VERSION), `v${version}`).toBe(!released);
  });

  it('gives each unit its name, cost and traits, its origin first', () => {
    expect(newUnits(['olog-hai'])).toEqual([{ id: 'olog-hai', name: 'Olog-hai', cost: 4, traits: ['Mordor', 'Guardian'] }]);
    expect(newUnits(['arwen'])[0]!.traits).toEqual(['Elf', 'Rider', 'Sage']);
  });
});
