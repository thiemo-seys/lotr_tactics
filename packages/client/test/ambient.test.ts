// What moves in each arena (docs/viewer-spec.md section 3, Ambience; ambient-looks.ts).

import { BOARD_HEXES, PLAYER } from '@lotr-tactics/sim';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIENCE, ambienceOf, boardArea, firelightClearance, fromBoard, seeded, type AmbientLook } from '../src/ambient-looks.js';
import { benchToWorld, hexToWorld } from '../src/layout.js';
import { ARENA_IDS, type ArenaId } from '../src/look.js';

/** The names of an arena's materials, from its .glb's JSON chunk. */
function materials(id: ArenaId): string[] {
  const file = readFileSync(new URL(`../public/arenas/${id}.glb`, import.meta.url));
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + length).toString('utf8')) as { materials: { name: string }[] };
  return json.materials.map((m) => m.name);
}

const looks = Object.entries(AMBIENCE) as [ArenaId, AmbientLook][];

describe("the arenas' ambience", () => {
  it('moves in Mordor, the default arena, and in no other arena yet', () => {
    expect(ambienceOf('mordor')).not.toBeNull();
    for (const id of ARENA_IDS) if (id !== 'mordor') expect(ambienceOf(id)).toBeNull();
  });

  it("names only materials its arena's file has, so its fire, cracks and glow are found", () => {
    for (const [id, look] of looks) {
      const names = materials(id);
      for (const name of [...Object.keys(look.glowing), ...look.fire, ...look.cracks]) expect(names, `${id}: ${name}`).toContain(name);
      expect(look.fire.length).toBeGreaterThan(0);
    }
  });

  it('keeps its percents whole and within 0 to 100, and draws something of each layer', () => {
    for (const [id, look] of looks) {
      for (const percent of [look.ash.opacity, look.ash.overBoard, look.smoke.opacity, look.lava.glow, look.lava.firelight]) {
        expect(Number.isInteger(percent), id).toBe(true);
        expect(percent).toBeGreaterThanOrEqual(0);
      }
      for (const percent of [look.ash.opacity, look.ash.overBoard, look.smoke.opacity]) expect(percent).toBeLessThanOrEqual(100);
      expect(Number.isInteger(look.embers.bright)).toBe(true);
      for (const count of [look.embers.count, look.ash.count, look.smoke.count]) expect(count).toBeGreaterThan(0);
      expect(look.embers.crackShare).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps clear of the board and bench: the area it keeps clear covers every hex and bench tile', () => {
    const area = boardArea();
    for (const hex of BOARD_HEXES) {
      const { x, z } = hexToWorld(hex);
      expect(fromBoard(area, x, z)).toBe(0);
    }
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      const { x, z } = benchToWorld(slot);
      expect(fromBoard(area, x, z)).toBe(0);
    }
    const [, , maxX] = area;
    expect(fromBoard(area, maxX + 3, 0)).toBeCloseTo(3);
  });

  it("starts its firelight far enough from the board that the light stops short of it", () => {
    for (const [, look] of looks) expect(firelightClearance(look.lava)).toBeGreaterThan(look.lava.firelightReach);
  });

  it('is the same every time it is built', () => {
    const a = seeded(7);
    const b = seeded(7);
    const draws = Array.from({ length: 5 }, () => [a(), b()]);
    for (const [x, y] of draws) {
      expect(x).toBe(y);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
