import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS, assetUrl, type AssetKind } from '../src/assets.js';

// Every file the client loads from public/, by kind (src/assets.ts, docs/ip-swap.md): replacing one is
// replacing its file, so each kind's folder holds its files under the names the client asks for.

const KINDS = Object.keys(ASSETS) as AssetKind[];
const SRC = new URL('../src/', import.meta.url);

describe('assets', () => {
  it.each(KINDS)('finds %s in its folder of public/, by name and extension', (kind) => {
    const { folder, extension } = ASSETS[kind];
    const dir = new URL(`../public/${folder}/`, import.meta.url);
    expect(existsSync(dir), `public/${folder}`).toBe(true);
    const files = readdirSync(dir).filter((file) => file.endsWith(extension));
    expect(files.length, `public/${folder}/*${extension}`).toBeGreaterThan(0);
    const name = files[0]!.slice(0, -extension.length);
    expect(assetUrl(kind, name)).toBe(`${import.meta.env.BASE_URL}${folder}/${files[0]}`);
  });

  it("ends a file's URL with its version in a build, and with nothing in the dev server", () => {
    expect(assetUrl('models', 'frodo', { 'models/frodo': 'Xy12_-ab' })).toBe(`${import.meta.env.BASE_URL}models/frodo.glb?v=Xy12_-ab`);
    expect(assetUrl('models', 'sam', { 'models/frodo': 'Xy12_-ab' })).toBe(`${import.meta.env.BASE_URL}models/sam.glb`);
    expect(assetUrl('portraits', 'frodo', { 'models/frodo': 'Xy12_-ab' })).toBe(`${import.meta.env.BASE_URL}portraits/frodo.webp`);
  });

  it('is the only module that builds a URL into public/', () => {
    const modules = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
    const building = modules.filter((file) => readFileSync(new URL(file, SRC), 'utf8').includes('import.meta.env.BASE_URL'));
    expect(building).toEqual(['assets.ts']);
  });
});
