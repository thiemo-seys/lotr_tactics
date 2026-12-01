// The item chips' art (docs/viewer-spec.md section 2, Item art): an SVG per item in public/items,
// written by art/items/ from the design picked for it, framed for its kind, one per Corruption tier
// for the One Ring, and Smith's Tongs' own. No Three.js or DOM, so it can be tested.

import { ITEMS, type ItemId } from '@lotr-tactics/sim';
import type { RingTier } from './ring.js';

const RING_TIERS: readonly RingTier[] = ['Boon', 'Burden', 'Grip', 'Betrayal'];

/** The URL of an item's art. */
export function itemArtUrl(id: ItemId): string {
  return `${import.meta.env.BASE_URL}items/${id}.svg`;
}

/** The URL of the One Ring's art at a Corruption tier: it burns hotter at each. */
export function oneRingArtUrl(tier: RingTier): string {
  return `${import.meta.env.BASE_URL}items/one-ring-${tier.toLowerCase()}.svg`;
}

/** The URL of Smith's Tongs' art, which aren't an item but have a chip of their own. */
export function tongsArtUrl(): string {
  return `${import.meta.env.BASE_URL}items/smiths-tongs.svg`;
}

/** The URLs of every item's art, the One Ring's at each tier and Smith's Tongs', for the play page to load before a game. */
export function allItemArtUrls(): string[] {
  return [...(Object.keys(ITEMS) as ItemId[]).map(itemArtUrl), ...RING_TIERS.map(oneRingArtUrl), tongsArtUrl()];
}
