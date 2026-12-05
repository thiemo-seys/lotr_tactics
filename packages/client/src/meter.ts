// The damage meter (docs/viewer-spec.md section 8): what each unit of a team has dealt, taken, or
// healed and shielded so far in a fight, added up from its events. No DOM, so it can be tested.

import { GIFT_IDS, type CombatEvent, type DamageType, type GiftId, type SpawnEvent, type Team } from '@lotr-tactics/sim';

export type MeterTab = 'dealt' | 'taken' | 'healing';

export const METER_TABS: readonly { readonly tab: MeterTab; readonly label: string }[] = [
  { tab: 'dealt', label: 'Dealt' },
  { tab: 'taken', label: 'Taken' },
  { tab: 'healing', label: 'Healing' },
];

/** A share of a bar: a damage type, healing or shielding, or what a Gift gave (heals and shields with their `gift` set). */
export type MeterPart = DamageType | 'heal' | 'shield' | 'gift';

/** One part of a row: its share, and for a Gift's part, which Gift. */
export interface MeterShare {
  readonly part: MeterPart;
  readonly amount: number;
  readonly gift?: GiftId;
}

export interface MeterRow {
  /** The unit the row is for. Its summons' numbers are in its row. */
  readonly unit: number;
  readonly unitId: SpawnEvent['unitId'];
  readonly star: SpawnEvent['star'];
  readonly dead: boolean;
  readonly total: number;
  /** The total split into parts, in a fixed order, leaving out parts that are 0; the Gifts' parts last, in the Gifts' order. */
  readonly parts: readonly MeterShare[];
}

const PART_ORDER: readonly MeterPart[] = ['physical', 'magic', 'true', 'heal', 'shield'];

/**
 * One row for each unit of a team that has spawned in the events, most first, ties by id. A
 * summon's numbers count for the unit that made it; a summon with no owner, the Eye's Nazgûl, has
 * its own row. Damage counts in full, including what shields absorbed and overkill.
 */
export function meterRows(events: readonly CombatEvent[], team: Team, tab: MeterTab): MeterRow[] {
  const credit = new Map<number, number>();
  const rows = new Map<number, { spawn: SpawnEvent; dead: boolean; parts: Map<MeterPart | GiftId, number> }>();
  const add = (unit: number, part: MeterPart | GiftId, amount: number) => {
    const row = rows.get(credit.get(unit) ?? -1);
    if (row !== undefined) row.parts.set(part, (row.parts.get(part) ?? 0) + amount);
  };
  for (const event of events) {
    switch (event.type) {
      case 'spawn':
        credit.set(event.unit, event.owner ?? event.unit);
        if (event.owner === null && event.team === team) rows.set(event.unit, { spawn: event, dead: false, parts: new Map() });
        break;
      case 'death': {
        const row = rows.get(event.unit);
        if (row !== undefined) row.dead = true;
        break;
      }
      case 'damage':
        if (tab !== 'healing') add(tab === 'dealt' ? event.source : event.target, event.damageType, event.amount);
        break;
      case 'heal':
        if (tab === 'healing') add(event.source, event.gift ?? 'heal', event.amount);
        break;
      case 'shield':
        if (tab === 'healing') add(event.source, event.gift ?? 'shield', event.amount);
        break;
    }
  }
  return [...rows.values()]
    .map(({ spawn, dead, parts }) => {
      const list: MeterShare[] = [
        ...PART_ORDER.filter((part) => (parts.get(part) ?? 0) > 0).map((part) => ({ part, amount: parts.get(part)! })),
        ...GIFT_IDS.filter((gift) => (parts.get(gift) ?? 0) > 0).map((gift) => ({ part: 'gift' as const, amount: parts.get(gift)!, gift })),
      ];
      return { unit: spawn.unit, unitId: spawn.unitId, star: spawn.star, dead, total: list.reduce((sum, p) => sum + p.amount, 0), parts: list };
    })
    .sort((a, b) => b.total - a.total || a.unit - b.unit);
}

/** What a team's rows add up to: on the Dealt tab, all the damage the team has dealt so far. */
export function meterTotal(rows: readonly MeterRow[]): number {
  return rows.reduce((sum, row) => sum + row.total, 0);
}
