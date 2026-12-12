import { ITEMS, type ItemId } from '@lotr-tactics/sim';
import { assetUrl } from './assets.js';
import type { RingTier } from './ring.js';

const RING_TIERS: readonly RingTier[] = ['Boon', 'Burden', 'Grip', 'Betrayal'];

export function itemArtUrl(id: ItemId): string {
  return assetUrl('items', id);
}

export function oneRingArtUrl(tier: RingTier): string {
  return assetUrl('items', `one-ring-${tier.toLowerCase()}`);
}

export function tongsArtUrl(): string {
  return assetUrl('items', 'smiths-tongs');
}

export function allItemArtUrls(): string[] {
  return [...(Object.keys(ITEMS) as ItemId[]).map(itemArtUrl), ...RING_TIERS.map(oneRingArtUrl), tongsArtUrl()];
}
