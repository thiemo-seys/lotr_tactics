import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import BRAND from '../src/brand.json';

// The game's name, tagline, notice and source, written once in src/brand.json (docs/ip-swap.md):
// the pages take them from there when they are built, and the web app manifest repeats two of them.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('brand', () => {
  it('leaves the pages naming the game only through brand.json', () => {
    for (const page of ['../index.html', '../play.html']) {
      const html = read(page);
      expect(html, page).toContain('%GAME_NAME%');
      expect(html, page).not.toContain(BRAND.name);
      expect(html, page).not.toContain(BRAND.tagline);
    }
  });

  it('gives the play page the notice, and its links to the source, licence and credits', () => {
    const html = read('../play.html');
    expect(html).toContain('<p class="about-notice">%GAME_NOTICE%</p>');
    for (const path of ['', '/blob/main/LICENSE', '/blob/main/CREDITS.md']) expect(html).toContain(`href="%GAME_SOURCE%${path}"`);
  });

  it('has the web app manifest give the same name and tagline', () => {
    const manifest = JSON.parse(read('../public/manifest.webmanifest')) as { name: string; short_name: string; description: string };
    expect(manifest.name).toBe(BRAND.name);
    expect(manifest.short_name).toBe(BRAND.name);
    expect(manifest.description).toBe(`${BRAND.tagline}.`);
  });
});
