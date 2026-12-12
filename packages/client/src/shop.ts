import { BENCH_FULL, UNITS, sellPrice, type ActionResult, type Star, type UnitId } from '@lotr-tactics/sim';

export function cardReason(reason: string): string {
  return reason.replace(/\.$/, '');
}

export type ShopMark = 'none' | 'owned' | 'completes';

export function shopMark(owned: readonly Star[], merges: boolean): ShopMark {
  if (owned.length === 0) return 'none';
  return merges ? 'completes' : 'owned';
}

export type ShopBuy = 'buy' | 'bench-full' | 'refused';

export function shopBuy(result: ActionResult, ownBench: boolean): ShopBuy {
  if (result.ok) return 'buy';
  return result.reason === BENCH_FULL && ownBench ? 'bench-full' : 'refused';
}

export interface SaleOffer {
  readonly name: string;
  readonly price: number;
}

export function saleOffer(unit: { readonly unitId: UnitId; readonly star: Star }, result: ActionResult): SaleOffer | null {
  if (!result.ok) return null;
  return { name: UNITS[unit.unitId].name, price: sellPrice(unit) };
}

const VOWELS = new Set('aeiouyáéíóúâêîôûäëïöü');

const ONSETS = new Set(['bl', 'br', 'ch', 'cl', 'cr', 'dr', 'dw', 'fl', 'fr', 'gl', 'gr', 'gw', 'kh', 'ph', 'pl', 'pr', 'sc', 'sh', 'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sw', 'th', 'tr', 'tw', 'wh', 'wr']);

export const SOFT_HYPHEN = '\u00ad';

export function syllableBreaks(name: string): string {
  return name.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase();
    const vowel = (i: number) => VOWELS.has(lower[i]!) && (i > 0 || lower[i] !== 'y');
    const breaks: number[] = [];
    let i = 0;
    while (i < lower.length && !vowel(i)) i++;
    while (i < lower.length) {
      while (i < lower.length && vowel(i)) i++;
      const start = i;
      while (i < lower.length && !vowel(i)) i++;
      if (i === lower.length || i === start) continue;
      const cluster = lower.slice(start, i);
      const at = cluster.length === 1 ? start : ONSETS.has(cluster.slice(-2)) ? i - 2 : i - 1;
      if (at >= 2 && word.length - at >= 2) breaks.push(at);
    }
    let out = '';
    let from = 0;
    for (const at of breaks) {
      out += word.slice(from, at) + SOFT_HYPHEN;
      from = at;
    }
    return out + word.slice(from);
  });
}
