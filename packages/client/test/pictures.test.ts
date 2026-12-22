import { PICTURES } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { HEADS, isPicture, pictureArt, pictureName } from '../src/pictures.js';

describe('profile pictures (accounts-spec section 3)', () => {
  it('are 24 different characters, each with a portrait and a head inside it', () => {
    expect(new Set(PICTURES).size).toBe(24);
    for (const id of PICTURES) {
      expect(pictureArt(id)!.url, id).toMatch(new RegExp(`portraits/${id}\\.webp$`));
      expect(pictureName(id), id).not.toBe('');
      const { x, y, size } = HEADS[id];
      for (const centre of [x, y]) {
        expect(centre - size / 2, id).toBeGreaterThanOrEqual(0);
        expect(centre + size / 2, id).toBeLessThanOrEqual(100);
      }
    }
  });

  it('show the head alone: scaled to fill the circle, and moved to its middle', () => {
    const { x, y, size } = HEADS.legolas;
    expect(pictureArt('legolas')).toMatchObject({
      size: `${Math.round((100 / size) * 1000) / 10}%`,
      position: [x, y].map((centre) => `${Math.round(((centre - size / 2) / (100 - size)) * 1000) / 10}%`).join(' '),
    });
  });

  it('are left empty for a guest, and for one this page does not know', () => {
    expect(pictureArt(null)).toBeNull();
    expect(pictureArt('tom-bombadil')).toBeNull();
    expect([isPicture('sam'), isPicture('balin'), isPicture(null)]).toEqual([true, false, false]);
  });
});
