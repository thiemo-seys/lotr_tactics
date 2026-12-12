import PORTRAIT_FILES from 'virtual:portraits';
import type { UnitId } from '@lotr-tactics/sim';
import { assetUrl } from './assets.js';

const AVAILABLE: ReadonlySet<string> = new Set(PORTRAIT_FILES);

export function portraitUrl(unitId: UnitId, available: ReadonlySet<string> = AVAILABLE): string | null {
  return available.has(unitId) ? assetUrl('portraits', unitId) : null;
}
