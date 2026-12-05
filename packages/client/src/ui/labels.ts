// The overlay above each unit (docs/viewer-spec.md section 4): a medallion with its star badge, and
// in fights its health and mana bars in a frame of the same metal, bronze, silver or gold, with more
// ornament at each star level; ticks for chunks of health and the shield after it; status icons; and
// the unit's items and the One Ring. `update` runs every frame, so it only writes to the DOM when a
// value has changed, and allocates nothing otherwise; so does `turn`, the medallion's turn in a
// star-up (section 4, Star-up), with the burst of rays behind it.

import type { ItemId, Star, Team, UnitState } from '@lotr-tactics/sim';
import { castSpent, type GiftMana } from '../callouts.js';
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
  /** The part of the mana bar a Gift gave, tinted in its tier's colour until the unit's first cast. */
  private giftTint: HTMLElement | null = null;
  private readonly statusIcons: HTMLElement[] = [];
  private readonly gauge: HTMLElement;
  private readonly medal: HTMLElement | null = null;
  /** The burst of rays behind the medallion in a star-up, made on its first. */
  private rays: HTMLElement | null = null;
  /** The star level the medallion and frame show. */
  private star: Star | null;
  /** What the DOM shows now. */
  private shown = { health: -1, shield: -1, total: -1, mana: -1, statuses: -1, drain: -1 };
  /** The medallion's turn and size, and its rays' opacity, size and turn, as the DOM shows them. */
  private readonly turned = { turn: 0, pop: 1, rays: 0, raysScale: 1, raysTurn: 0 };

  constructor(options: LabelOptions) {
    this.element = el('div', `unit-label team-${options.look}`);
    this.star = options.star;
    // The medallion and the bars' frame, in the star level's metal; a summon's is plain, without one.
    const gauge = el('div', options.star === null ? 'gauge' : `gauge star-${options.star}`);
    this.gauge = gauge;
    // No name: a unit is known by its model.
    if (options.star !== null) {
      const medal = el('span', 'medal', starBadge(options.star));
      medal.setAttribute('role', 'img');
      medal.setAttribute('aria-label', `${options.star} star`);
      gauge.append(medal);
      this.medal = medal;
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
      if (options.ring !== null) row.append(ringChip(options.ring));
      for (const id of options.items) row.append(itemChip(id));
      this.element.append(row);
    }
  }

  /**
   * Tints the part of the mana bar a Gift gave, from the unit's own starting mana to what it starts
   * with, in the tier's colour, until its first cast (docs/viewer-spec.md section 5, Effects, Gifts).
   */
  tintGiftMana(part: GiftMana): void {
    const bar = this.manaFill?.parentElement;
    if (bar === undefined || bar === null) return;
    this.giftTint?.remove();
    const tint = el('i', `gift-mana tier-${part.tier}`);
    tint.style.left = `${(100 * part.from) / part.max}%`;
    tint.style.width = `${(100 * (part.to - part.from)) / part.max}%`;
    bar.append(tint);
    this.giftTint = tint;
  }

  /** Shows another star level: the medallion's badge and the metal of the medallion and frame. */
  setStar(star: Star): void {
    const medal = this.medal;
    if (medal === null || star === this.star) return;
    this.gauge.classList.replace(`star-${this.star}`, `star-${star}`);
    this.star = star;
    medal.querySelector('.star-badge')?.replaceWith(starBadge(star));
    medal.setAttribute('aria-label', `${star} star`);
  }

  /**
   * Turns the medallion `turn` degrees about its upright, `pop` times its size, with its rays behind
   * it at `rays` opacity, `raysScale` times their size and turned `raysTurn` degrees, as a star-up
   * has it (starup.ts); 0, 1, 0 puts it back as it was.
   */
  turn(turn: number, pop: number, rays: number, raysScale = 1, raysTurn = 0): void {
    const medal = this.medal;
    if (medal === null) return;
    const shown = this.turned;
    if (turn !== shown.turn || pop !== shown.pop) {
      shown.turn = turn;
      shown.pop = pop;
      medal.style.transform = turn === 0 && pop === 1 ? '' : `perspective(60px) rotateY(${turn.toFixed(1)}deg) scale(${pop.toFixed(3)})`;
    }
    if (rays === shown.rays && raysScale === shown.raysScale && raysTurn === shown.raysTurn) return;
    shown.rays = rays;
    shown.raysScale = raysScale;
    shown.raysTurn = raysTurn;
    if (this.rays === null) {
      if (rays <= 0) return;
      this.rays = el('i', 'medal-rays');
      this.gauge.prepend(this.rays);
    }
    this.rays.style.opacity = rays > 0 ? rays.toFixed(3) : '0';
    this.rays.style.transform = `scale(${raysScale.toFixed(3)}) rotate(${raysTurn.toFixed(1)}deg)`;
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
      // A cast spends the mana, and the Gift's part with it.
      if (this.giftTint !== null && shown.mana >= 0 && castSpent(shown.mana, unit.mana)) {
        this.giftTint.remove();
        this.giftTint = null;
      }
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
