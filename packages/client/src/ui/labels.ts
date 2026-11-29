// The overlay above each unit (docs/viewer-spec.md section 4): a medallion with its star badge, and
// in fights its health and mana bars in a frame of the same metal, bronze, silver or gold, with more
// ornament at each star level; ticks for chunks of health and the shield after it; status icons; and
// the unit's items and the One Ring. `update` runs every frame, so it only writes to the DOM when a
// value has changed, and allocates nothing otherwise.

import type { ItemId, Star, Team, UnitState } from '@lotr-tactics/sim';
import { STATUS_ICONS } from '../icons.js';
import { itemChip, ringChip } from './chips.js';
import { el, icon, starBadge } from './dom.js';

/** Health per tick mark on a health bar, and per heavier mark. */
export const HEALTH_CHUNK = 250;
const HEALTH_BLOCK = 1000;

export interface LabelOptions {
  /** Null for summons, which have no star level. */
  readonly star: Star | null;
  /** The near team (A) or the far one. */
  readonly look: Team;
  readonly items: readonly ItemId[];
  /** The One Ring's Corruption on its bearer. */
  readonly ring: number | null;
  /** Health, mana and statuses, shown in fights. */
  readonly bars: boolean;
  readonly mana: boolean;
}

const STATUSES = ['stun', 'stunImmune', 'untargetable'] as const;
const STATUS_NAMES = { stun: 'Stunned', stunImmune: "Can't be stunned", untargetable: 'Untargetable' } as const;

export class UnitLabel {
  readonly element: HTMLElement;
  private readonly bar: HTMLElement | null = null;
  private readonly health: HTMLElement | null = null;
  private readonly shield: HTMLElement | null = null;
  /** The pale chunk after the bar for health just lost, which holds and drains (viewer-spec section 5, Effects). */
  private readonly drain: HTMLElement | null = null;
  private readonly manaFill: HTMLElement | null = null;
  private readonly statusIcons: HTMLElement[] = [];
  /** What the DOM shows now. */
  private shown = { health: -1, shield: -1, total: -1, mana: -1, statuses: -1, drain: -1 };

  constructor(options: LabelOptions) {
    this.element = el('div', `unit-label team-${options.look}`);
    // The medallion and the bars' frame, in the star level's metal; a summon's is plain, without one.
    const gauge = el('div', options.star === null ? 'gauge' : `gauge star-${options.star}`);
    // No name: a unit is known by its model.
    if (options.star !== null) {
      const medal = el('span', 'medal', starBadge(options.star));
      medal.setAttribute('role', 'img');
      medal.setAttribute('aria-label', `${options.star} star`);
      gauge.append(medal);
    }
    if (options.bars) {
      this.health = el('i', 'fill');
      this.shield = el('i', 'shield');
      this.drain = el('i', 'drain');
      this.bar = el('div', 'bar health', this.health, this.shield, this.drain);
      const bars = el('div', 'bars', this.bar);
      if (options.mana) {
        this.manaFill = el('i', 'fill');
        bars.append(el('div', 'bar mana', this.manaFill));
      }
      gauge.append(el('div', 'frame', bars));
    }
    if (gauge.childElementCount > 0) this.element.append(gauge);
    if (options.bars) {
      const statuses = el('div', 'statuses');
      for (const status of STATUSES) {
        const badge = el('span', `status ${status}`, icon(STATUS_ICONS[status]));
        badge.setAttribute('role', 'img');
        badge.setAttribute('aria-label', STATUS_NAMES[status]);
        badge.hidden = true;
        statuses.append(badge);
        this.statusIcons.push(badge);
      }
      this.element.append(statuses);
    }
    if (options.items.length > 0 || options.ring !== null) {
      const row = el('div', 'items');
      if (options.ring !== null) row.append(ringChip(options.ring, 'sm'));
      for (const id of options.items) row.append(itemChip(id, 'sm'));
      this.element.append(row);
    }
  }

  /**
   * Shows a fighting unit's health, shield, mana and statuses, and `drain`, the health it has just
   * lost that its draining chunk shows (effects.ts).
   */
  update(unit: UnitState, drain = 0): void {
    if (this.bar === null) return;
    const shield = unit.statuses.shield;
    const total = Math.max(unit.stats.maxHealth, unit.health + shield);
    const shown = this.shown;
    if (total !== shown.total) {
      // Tick marks every chunk of health, heavier every block, as a share of the bar.
      this.bar.style.setProperty('--chunk', `${(100 * HEALTH_CHUNK) / total}%`);
      this.bar.style.setProperty('--block', `${(100 * HEALTH_BLOCK) / total}%`);
    }
    if (unit.health !== shown.health || total !== shown.total) this.health!.style.width = `${(100 * unit.health) / total}%`;
    if (shield !== shown.shield || total !== shown.total) this.shield!.style.width = `${(100 * shield) / total}%`;
    // The chunk fits in what is left of the bar, in steps of a tenth of a percent, so a draining
    // chunk writes to the page only as often as it visibly changes.
    const chunk = Math.round((1000 * Math.min(drain, total - unit.health - shield)) / total) / 10;
    if (chunk !== shown.drain) {
      shown.drain = chunk;
      this.drain!.style.width = `${Math.max(0, chunk)}%`;
    }
    shown.health = unit.health;
    shown.shield = shield;
    shown.total = total;
    if (this.manaFill !== null && unit.mana !== shown.mana) {
      shown.mana = unit.mana;
      this.manaFill.style.width = `${(100 * unit.mana) / unit.base.maxMana}%`;
    }
    let statuses = 0;
    for (let i = 0; i < STATUSES.length; i++) if (unit.statuses.has(STATUSES[i]!)) statuses |= 1 << i;
    if (statuses !== shown.statuses) {
      shown.statuses = statuses;
      for (let i = 0; i < STATUSES.length; i++) this.statusIcons[i]!.hidden = (statuses & (1 << i)) === 0;
    }
  }
}
