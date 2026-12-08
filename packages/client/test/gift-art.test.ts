import { existsSync } from 'node:fs';
import { GIFTS, type GiftId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { GIFT_ART, giftEffectParts, giftTag } from '../src/gift-art.js';
import { giftEffects } from '../src/gifts.js';
import { ICONS } from '../src/icons.js';

const GIFT_IDS = Object.keys(GIFTS) as GiftId[];

describe('Gift art (game-spec section 12, Gifts)', () => {
  it('gives every Gift a scene and at most two units, each with a portrait', () => {
    expect(Object.keys(GIFT_ART).sort()).toEqual([...GIFT_IDS].sort());
    for (const id of GIFT_IDS) {
      const { units } = GIFT_ART[id];
      expect(units.length, id).toBeLessThanOrEqual(2);
      expect(new Set(units).size, id).toBe(units.length);
      for (const unit of units) expect(existsSync(new URL(`../public/portraits/${unit}.webp`, import.meta.url)), `${id}: ${unit}`).toBe(true);
    }
  });
});

describe('giftTag', () => {
  it('says what kind of Gift it is and when it acts', () => {
    expect(giftTag('smaugs-hoard')).toEqual({ kind: 'Gold', when: 'At once', icon: 'gold' });
    expect(giftTag('pocketses')).toMatchObject({ kind: 'Items', when: 'At once' });
    expect(giftTag('celebrimbors-forge')).toMatchObject({ kind: 'Items', when: 'At once' });
    expect(giftTag('muster-of-rohan')).toMatchObject({ kind: 'Units', when: 'At once' });
    expect(giftTag('road-goes-ever-on')).toMatchObject({ kind: 'XP', when: 'Every round' });
    expect(giftTag('second-breakfast')).toMatchObject({ kind: 'Rerolls', when: 'Every round' });
    expect(giftTag('treasure-of-erebor')).toMatchObject({ kind: 'Interest', when: 'Every round' });
    expect(giftTag('mirror-of-galadriel')).toMatchObject({ kind: 'Shop', when: 'Always' });
    expect(giftTag('last-alliance')).toMatchObject({ kind: 'Combat', when: 'Every fight' });
    expect(giftTag('wisdom-of-the-istari')).toMatchObject({ kind: 'Combat', when: 'Every fight' });
    expect(giftTag('horn-of-helm')).toMatchObject({ kind: 'Combat', when: 'Fight start' });
    expect(giftTag('gandalfs-fireworks')).toMatchObject({ kind: 'Combat', when: 'Fight start' });
    expect(giftTag('elven-kinship')).toEqual({ kind: 'Crest · Elf', when: 'Always', icon: 'elf' });
  });

  it('has an icon in the set for every Gift', () => {
    for (const id of GIFT_IDS) expect(ICONS[giftTag(id).icon], id).toBeDefined();
  });
});

describe('giftEffectParts', () => {
  it('keeps each sentence whole and marks out its numbers', () => {
    for (const id of GIFT_IDS) {
      expect(giftEffectParts(id).map((parts) => parts.map((p) => p.text).join(''))).toEqual(giftEffects(id));
    }
    expect(giftEffectParts('last-alliance')).toEqual([
      [
        { text: 'Your units deal ', number: false },
        { text: '8%', number: true },
        { text: ' more damage.', number: false },
      ],
    ]);
    expect(giftEffectParts('horn-of-helm')[0]!.filter((p) => p.number).map((p) => p.text)).toEqual(['1.5']);
  });
});
