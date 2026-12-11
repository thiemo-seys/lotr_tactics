// The overlay above each unit (docs/viewer-spec.md section 4): a medallion with its star badge, and
// in fights its health and mana bars in a frame of the same metal, bronze, silver or gold, with more
// ornament at each star level; ticks for chunks of health and the shield after it; status icons; and
// the unit's items and the One Ring; in fights the Nazgûl's mark on their prey, a Hobbit's pips for
// the shrugs it has left, and the stacks of growing power and the tide of battle (section 4, Overlay;
// section 5, The prey). `update` runs every frame, so it only writes to the DOM when a
// value has changed, and allocates nothing otherwise; so does `turn`, the medallion's turn in a
// star-up (section 4, Star-up), with the burst of rays behind it.

import type { ItemId, Star, Team, UnitState } from '@lotr-tactics/sim';
import { castSpent, type GiftMana } from '../callouts.js';
import { STATUS_ICONS, TRAIT_ICONS } from '../icons.js';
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

/** What a fighting unit's label marks besides its bars, from effects.ts, as of the frame drawn. */
export interface LabelMarks {
  /** The side whose Nazgûl hunt it as their prey, as drawn (`look`: A near, B far), or null. */
  prey: Team | null;
  /** The shrugs a Hobbit's stout heart has left. */
  shrugs: number;
  /** Its stacks of growing power and of the tide of battle. */
  istari: number;
  rohan: number;
  /** The mana a drain just took, which a pale chunk after its mana bar shows (tethers.ts, manaLost). */
  manaLost: number;
  /** The mana a Sage just fed it, which glows on its mana bar, and how strongly, from 0 to 1 (tethers.ts, fedInto). */
  fed: number;
  fedGlow: number;
  /**
   * The part of its heals its health bar doesn't show yet: a Grace's, filling from the sliver a save
   * left (graces.ts, healHeld), and an ability's, filling as it lands (heals.ts, healHeld).
   */
  healHeld: number;
  /** The Health an ability just healed, which glows on its health bar as the bar fills, and how strongly, from 0 to 1 (heals.ts, healedInto). */
  healed: number;
  healedGlow: number;
}

/** No marks, for a label updated without any. */
const NO_MARKS: LabelMarks = { prey: null, shrugs: 0, istari: 0, rohan: 0, manaLost: 0, fed: 0, fedGlow: 0, healHeld: 0, healed: 0, healedGlow: 0 };

const STACKS = ['istari', 'rohan'] as const;

/** The least of the health bar, in percent, a save's 1 Health shows as while its Grace's heal fills it. */
const SLIVER = 2;
const STACK_NAMES = { istari: 'Growing power', rohan: 'The tide of battle' } as const;

/** The statuses the label marks with an icon, in the order of the row (docs/viewer-spec.md section 4, Overlay). */
export const STATUSES = ['stun', 'stunImmune', 'untargetable', 'silence', 'taunt', 'despair', 'grace', 'wounded'] as const;
const STATUS_NAMES = { stun: 'Stunned', stunImmune: "Can't be stunned", untargetable: 'Untargetable', silence: 'Silenced', taunt: 'Taunted', despair: 'In Despair', grace: 'Grace', wounded: 'Wounded' } as const;

/**
 * Whether a unit has a status the label marks, from `combat.state`: a taunt while it names a
 * taunter, Despair while any lasts, Grace until a save spends it or it expires, Wounded until it
 * expires or the unit dies, kept through a renewal.
 */
export function hasStatus(unit: UnitState, status: (typeof STATUSES)[number]): boolean {
  if (status === 'taunt') return unit.taunter !== null;
  if (status === 'despair') return unit.statuses.despairPct() > 0;
  if (status === 'grace') return unit.statuses.grace() !== null;
  if (status === 'wounded') return unit.alive && unit.statuses.wounded() !== null;
  return unit.statuses.has(status);
}

export class UnitLabel {
  readonly element: HTMLElement;
  /** The unit's items, which its label shows and the trait highlight asks about. */
  readonly items: readonly ItemId[];
  private readonly bar: HTMLElement | null = null;
  private readonly health: HTMLElement | null = null;
  private readonly shield: HTMLElement | null = null;
  /** The pale chunk after the bar for health just lost, which holds and drains (viewer-spec section 5, Effects). */
  private readonly drain: HTMLElement | null = null;
  private readonly manaFill: HTMLElement | null = null;
  /** The mana bar, greyed while the unit is silenced. */
  private readonly manaBar: HTMLElement | null = null;
  /** The pale chunk after the mana bar for mana a drain took, and the glow over mana a Sage fed it. */
  private readonly manaDrain: HTMLElement | null = null;
  private fedMark: HTMLElement | null = null;
  /** The glow over the part of the health bar an ability just healed, made on its first heal. */
  private healedMark: HTMLElement | null = null;
  /** For an executed unit, the health its bar showed as it died, which its chunk drains (`executed`); null until then. */
  private executedFrom: number | null = null;
  /** The part of the mana bar a Gift gave, tinted in its tier's colour until the unit's first cast. */
  private giftTint: HTMLElement | null = null;
  private readonly statusIcons: HTMLElement[] = [];
  private readonly statusRow: HTMLElement | null = null;
  private readonly bars: HTMLElement | null = null;
  /** The Nazgûl's mark beside the health bar while the unit is their prey. */
  private readonly preyMark: HTMLElement | null = null;
  /** A Hobbit's pips under its health bar, made on its first update with a shrug left. */
  private pips: HTMLElement[] | null = null;
  /** The stacks' counts, each made on its first stack: its badge and its number. */
  private readonly stackBadges: Record<(typeof STACKS)[number], { badge: HTMLElement; count: Text } | null> = { istari: null, rohan: null };
  private readonly gauge: HTMLElement;
  private readonly medal: HTMLElement | null = null;
  /** The burst of rays behind the medallion in a star-up, made on its first. */
  private rays: HTMLElement | null = null;
  /** The star level the medallion and frame show. */
  private star: Star | null;
  /** What the DOM shows now. */
  private shown = { health: -1, shield: -1, total: -1, mana: -1, statuses: -1, drain: -1, manaDrain: -1, fedWidth: 0, fedLeft: 0, fedGlow: 0, healedWidth: 0, healedLeft: 0, healedGlow: 0, prey: '' as Team | '', shrugs: -1, istari: 0, rohan: 0, silenced: false };
  /** The medallion's turn and size, and its rays' opacity, size and turn, as the DOM shows them. */
  private readonly turned = { turn: 0, pop: 1, rays: 0, raysScale: 1, raysTurn: 0 };

  constructor(options: LabelOptions) {
    this.element = el('div', `unit-label team-${options.look}`);
    this.items = options.items;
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
        this.manaDrain = el('i', 'drain');
        this.manaBar = el('div', 'bar mana', this.manaFill, this.manaDrain);
        bars.append(this.manaBar);
      }
      this.bars = bars;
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
      this.statusRow = statuses;
      // Beside the health bar, so it shows wherever the bar does, rather than above the label.
      const prey = el('div', 'prey', icon(TRAIT_ICONS.nazgul));
      prey.setAttribute('role', 'img');
      prey.setAttribute('aria-label', 'Prey of the Nazgûl');
      prey.hidden = true;
      this.preyMark = prey;
      gauge.append(prey);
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
   * lost that its draining chunk shows (effects.ts). A save's bar stops at its sliver and fills as
   * the Grace's heal comes in (`marks.healHeld`).
   */
  update(unit: UnitState, drain = 0, marks: LabelMarks = NO_MARKS): void {
    if (this.bar === null) return;
    this.mark(marks);
    const shield = unit.statuses.shield;
    const total = Math.max(unit.stats.maxHealth, unit.health + shield);
    const health = marks.healHeld > 0 ? Math.max(Math.min(unit.health, 1), unit.health - marks.healHeld) : unit.health;
    const shown = this.shown;
    if (total !== shown.total) {
      // Tick marks every chunk of health, heavier every block, as a share of the bar.
      this.bar.style.setProperty('--chunk', `${(100 * HEALTH_CHUNK) / total}%`);
      this.bar.style.setProperty('--block', `${(100 * HEALTH_BLOCK) / total}%`);
    }
    // While a save's heal fills it, the 1 Health left shows as a sliver that can be seen.
    if (health !== shown.health || total !== shown.total) this.health!.style.width = `${Math.max(marks.healHeld > 0 ? SLIVER : 0, (100 * health) / total)}%`;
    if (shield !== shown.shield || total !== shown.total) this.shield!.style.width = `${(100 * shield) / total}%`;
    // The chunk fits in what is left of the bar, in steps of a tenth of a percent, so a draining
    // chunk writes to the page only as often as it visibly changes.
    const chunk = Math.round((1000 * Math.min(drain, total - health - shield)) / total) / 10;
    if (chunk !== shown.drain) {
      shown.drain = chunk;
      this.drain!.style.width = `${Math.max(0, chunk)}%`;
    }
    shown.health = health;
    shown.shield = shield;
    shown.total = total;
    this.markHealed(unit.health, health, total, marks);
    if (this.manaFill !== null && unit.mana !== shown.mana) {
      // A cast spends the mana, and the Gift's part with it.
      if (this.giftTint !== null && shown.mana >= 0 && castSpent(shown.mana, unit.mana)) {
        this.giftTint.remove();
        this.giftTint = null;
      }
      shown.mana = unit.mana;
      this.manaFill.style.width = `${(100 * unit.mana) / unit.base.maxMana}%`;
    }
    this.markMana(unit, marks);
    let statuses = 0;
    for (let i = 0; i < STATUSES.length; i++) if (hasStatus(unit, STATUSES[i]!)) statuses |= 1 << i;
    if (statuses !== shown.statuses) {
      shown.statuses = statuses;
      for (let i = 0; i < STATUSES.length; i++) this.statusIcons[i]!.hidden = (statuses & (1 << i)) === 0;
      // A silenced unit's mana bar is greyed, so a full bar that doesn't cast reads at a glance.
      const silenced = unit.statuses.has('silence');
      if (silenced !== shown.silenced) {
        shown.silenced = silenced;
        this.manaBar?.classList.toggle('silenced', silenced);
      }
    }
  }

  /**
   * An executed unit's bar (docs/viewer-spec.md section 5, Execute): empty at once, with the chunk
   * for the health it showed as it died, `share` of it left as it holds and drains.
   */
  executed(share: number): void {
    if (this.bar === null) return;
    const shown = this.shown;
    if (this.executedFrom === null) {
      this.executedFrom = Math.max(0, shown.health);
      shown.health = 0;
      shown.shield = 0;
      this.health!.style.width = '0%';
      this.shield!.style.width = '0%';
    }
    const total = Math.max(1, shown.total);
    const chunk = Math.round((1000 * this.executedFrom * share) / total) / 10;
    if (chunk === shown.drain) return;
    shown.drain = chunk;
    this.drain!.style.width = `${Math.max(0, chunk)}%`;
  }

  /**
   * The mana bar's marks (docs/viewer-spec.md section 5, Mana drain and Feeding the carry): the chunk
   * after it for mana a drain took, in what is left of the bar, and the glow over the mana a Sage
   * just fed it, the part of the bar up to its mana now. Written only when they change.
   */
  private markMana(unit: UnitState, marks: LabelMarks): void {
    const max = unit.base.maxMana;
    if (this.manaDrain === null || max <= 0) return;
    const shown = this.shown;
    const chunk = Math.round((1000 * Math.max(0, Math.min(marks.manaLost, max - unit.mana))) / max) / 10;
    if (chunk !== shown.manaDrain) {
      shown.manaDrain = chunk;
      this.manaDrain.style.width = `${chunk}%`;
    }
    // In steps of a tenth of a percent and a twentieth of its strength, so it writes only as it changes.
    const gained = marks.fedGlow > 0 ? Math.max(0, Math.min(marks.fed, unit.mana)) : 0;
    const width = Math.round((1000 * gained) / max) / 10;
    const left = width > 0 ? Math.round((1000 * (unit.mana - gained)) / max) / 10 : 0;
    const glow = width > 0 ? Math.round(20 * marks.fedGlow) / 20 : 0;
    if (width === shown.fedWidth && left === shown.fedLeft && glow === shown.fedGlow) return;
    shown.fedWidth = width;
    shown.fedLeft = left;
    shown.fedGlow = glow;
    if (this.fedMark === null) {
      if (width <= 0) return;
      this.fedMark = el('i', 'fed');
      this.manaBar!.append(this.fedMark);
    }
    this.fedMark.hidden = width <= 0;
    this.fedMark.style.left = `${left}%`;
    this.fedMark.style.width = `${width}%`;
    this.fedMark.style.opacity = String(glow);
  }

  /**
   * The glow over the part of the health bar an ability just healed (docs/viewer-spec.md section 5,
   * Heals): from where its health was before the heal to where the bar has filled to, `shown`.
   * Written only when it changes, in steps of a tenth of a percent and a twentieth of its strength.
   */
  private markHealed(health: number, shown: number, total: number, marks: LabelMarks): void {
    const from = Math.max(0, health - marks.healed);
    const width = marks.healedGlow > 0 ? Math.round((1000 * Math.max(0, shown - from)) / total) / 10 : 0;
    const left = width > 0 ? Math.round((1000 * from) / total) / 10 : 0;
    const glow = width > 0 ? Math.round(20 * marks.healedGlow) / 20 : 0;
    const last = this.shown;
    if (width === last.healedWidth && left === last.healedLeft && glow === last.healedGlow) return;
    last.healedWidth = width;
    last.healedLeft = left;
    last.healedGlow = glow;
    if (this.healedMark === null) {
      if (width <= 0) return;
      this.healedMark = el('i', 'healed');
      this.bar!.append(this.healedMark);
    }
    this.healedMark.hidden = width <= 0;
    this.healedMark.style.left = `${left}%`;
    this.healedMark.style.width = `${width}%`;
    this.healedMark.style.opacity = String(glow);
  }

  /** Shows the prey's mark, a Hobbit's pips and the stacks' counts, writing only what has changed. */
  private mark(marks: LabelMarks): void {
    const shown = this.shown;
    const prey = marks.prey ?? '';
    if (prey !== shown.prey && this.preyMark !== null) {
      shown.prey = prey;
      this.preyMark.hidden = prey === '';
      // On the label, so its frame glows in the hunting side's colour too.
      this.element.classList.toggle('hunted-A', prey === 'A');
      this.element.classList.toggle('hunted-B', prey === 'B');
    }
    if (marks.shrugs !== shown.shrugs) {
      // As many pips as it started the fight with, each going out as a shrug spends it.
      if (this.pips === null && marks.shrugs > 0 && this.bars !== null) {
        const row = el('div', 'pips');
        row.setAttribute('role', 'img');
        this.pips = [];
        for (let i = 0; i < marks.shrugs; i++) {
          const pip = el('i', 'pip');
          row.append(pip);
          this.pips.push(pip);
        }
        this.bars.append(row);
      }
      shown.shrugs = marks.shrugs;
      if (this.pips !== null) {
        for (let i = 0; i < this.pips.length; i++) this.pips[i]!.classList.toggle('spent', i >= marks.shrugs);
        this.pips[0]!.parentElement!.setAttribute('aria-label', `${marks.shrugs} shrug${marks.shrugs === 1 ? '' : 's'} left`);
      }
    }
    for (const trait of STACKS) {
      const count = marks[trait];
      if (count === shown[trait] || this.statusRow === null) continue;
      shown[trait] = count;
      let stack = this.stackBadges[trait];
      if (stack === null) {
        if (count <= 0) continue;
        const number = document.createTextNode('');
        const badge = el('span', `stack ${trait}`, icon(TRAIT_ICONS[trait]));
        badge.append(number);
        badge.setAttribute('role', 'img');
        this.statusRow.append(badge);
        stack = { badge, count: number };
        this.stackBadges[trait] = stack;
      }
      stack.badge.hidden = count <= 0;
      stack.count.data = String(count);
      stack.badge.setAttribute('aria-label', `${STACK_NAMES[trait]}: ${count}`);
    }
  }
}
