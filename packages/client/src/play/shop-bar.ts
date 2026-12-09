// The shop bar while planning and while the fights play (docs/game-spec.md section 12): Buy XP, Reroll and Lock, the shop
// cards with their portraits, the person's items and the One Ring in the tray to drag onto units, with the Recipes button, and beside it, apart from
// them since they aren't an item, their Smith's Tongs on a rack of their own. Ready is on the timer
// above the bar, which this draws too, since it changes with the same state. While a unit that
// can be sold is dragged, the bar is framed in gold and offers the sale with its price; dropping the
// unit on the bar sells it. Buying with the bench full says so over the bench.

import { SHOP, TRAITS, UNITS, XP, completesMerge, ownedUnits, type ActionResult, type PlayerView, type Star, type UnitId } from '@lotr-tactics/sim';
import type { PlayFlow } from '../flow.js';
import { shopOddsView } from '../hud.js';
import { TRAIT_ICONS } from '../icons.js';
import { actionTip, shopperOf, unitTip, type Shopper } from '../tips.js';
import { cardReason, shopBuy, shopMark, syllableBreaks, type SaleOffer, type ShopBuy } from '../shop.js';
import { portraitUrl } from '../portraits.js';
import { RecipePanel } from './recipe-panel.js';
import { trayContents, type TrayItem } from '../tray.js';
import { goldCost, itemChip, ringChip, tongsChip, traitBadge } from '../ui/chips.js';
import { el, icon, rebuild, setEnabled, setText, starBadge, toggle } from '../ui/dom.js';
import { dismissTip, setTip } from '../ui/tooltip.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class ShopBar {
  readonly bar = element('shop-bar');
  private readonly shop = element('shop');
  private readonly items = element('items');
  private readonly tongs = element('tongs');
  /** The Recipes button in the tray's header and its grid of what each pair of components makes. */
  private readonly recipes = new RecipePanel();
  private readonly buyXp = element('buy-xp');
  private readonly reroll = element('reroll');
  private readonly lock = element('lock');
  /** The timer above the bar, which is the Ready button in planning (the HUD draws its time). */
  private readonly ready = element('timer');
  private readonly sellText = this.bar.querySelector('.sell-text') as HTMLElement;
  private readonly sellPrice = this.bar.querySelector('.sell-price .value') as HTMLElement;
  private readonly xpCost = this.buyXp.querySelector('.cost') as HTMLElement;
  private readonly rerollCost = this.reroll.querySelector('.cost') as HTMLElement;
  private readonly lockLabel = this.lock.querySelector('.label') as HTMLElement;
  private readonly readyLabel = this.ready.querySelector('.ready-part .label') as HTMLElement;
  /** The state, lobby and step last drawn, and whether the person's bench was on screen: the bar changes only when one of them does. */
  private drawn: { state: unknown; lobby: unknown; step: string; ownBench: boolean } = { state: null, lobby: null, step: '', ownBench: true };

  constructor(
    private readonly flow: PlayFlow,
    private readonly drag: (item: TrayItem, event: PointerEvent) => void,
    private readonly benchFull: () => void,
  ) {
    const reason = (result: ActionResult) => (result.ok ? null : result.reason);
    setTip(this.buyXp, () => {
      const odds = shopOddsView(flow.me());
      const tip = actionTip('Buy XP', `Gain ${XP.buyAmount} XP for ${XP.buyCost} gold.`, reason(flow.check({ type: 'buyXp' })), 'F');
      return { ...tip, body: [...tip.body!, ...(odds.note === null ? [] : [{ text: odds.note }])], odds: odds.rows };
    });
    setTip(this.reroll, () => {
      const free = flow.me().freeRerolls;
      const what =
        free > 0 ? `A new shop, for free: ${free === 1 ? 'one free reroll' : `${free} free rerolls`} left this round.` : `A new shop for ${SHOP.rerollCost} gold.`;
      return actionTip('Reroll', what, reason(flow.check({ type: 'reroll' })), 'D');
    });
    setTip(this.lock, () =>
      flow.me().shopLocked
        ? actionTip('Unlock the shop', 'The shop stays the same next round.', null)
        : actionTip('Lock the shop', 'Keep these units in the shop for the next round.', null),
    );
    setTip(this.ready, () => {
      if (flow.show.kind !== 'planning') return null;
      const isReady = flow.state!.ready.includes(flow.you);
      return actionTip('Ready', isReady ? 'You are Ready. Planning ends once everyone is.' : 'End your planning now, before the timer runs out.', null, 'Space');
    });
  }

  /**
   * Draws the bar for the person. `ownBench` is false while another player's bench is on screen,
   * as when the person looks at their board in planning: a full bench is then shown on the cards,
   * since a note over the bench would be over theirs.
   */
  render(p: PlayerView, ownBench: boolean): void {
    const { flow } = this;
    const { drawn } = this;
    if (drawn.state === flow.state && drawn.lobby === flow.lobby && drawn.step === flow.show.kind && drawn.ownBench === ownBench) return;
    this.drawn = { state: flow.state, lobby: flow.lobby, step: flow.show.kind, ownBench };
    const buys = p.shop.map((_, slot) => flow.check({ type: 'buy', slot }));
    const kinds = buys.map((buy) => shopBuy(buy, ownBench));
    const mine = ownedUnits(p);
    const owned = p.shop.map((id) => mine.flatMap(({ unit }) => (unit.unitId === id ? [unit.star] : [])));
    // While the fights play, copies on the board merge only once they end.
    const fighting = flow.state!.phase === 'fight';
    const merges = p.shop.map((id) => id !== null && completesMerge(p, id, fighting));
    rebuild(this.shop, JSON.stringify([p.shop, buys, kinds, owned, merges]), () =>
      p.shop.map((id, slot) => {
        if (id === null) return el('div', 'unit-card empty', icon('board'));
        return unitCard(id, owned[slot]!, merges[slot]!, buys[slot]!, kinds[slot]!, (card) => this.buy(slot, card), () => shopperOf(flow.me(), id));
      }),
    );

    setEnabled(this.buyXp, flow.check({ type: 'buyXp' }).ok);
    rebuild(this.xpCost, 'xp', () => [goldCost(XP.buyCost)]);
    setEnabled(this.reroll, flow.check({ type: 'reroll' }).ok);
    const free = p.freeRerolls;
    rebuild(this.rerollCost, `${free}`, () => [
      free > 0 ? el('span', 'free', free > 1 ? `Free ×${free}` : 'Free') : goldCost(SHOP.rerollCost),
    ]);
    const locked = p.shopLocked;
    toggle(this.lock, 'on', locked);
    if (this.lock.getAttribute('aria-pressed') !== String(locked)) this.lock.setAttribute('aria-pressed', String(locked));
    setText(this.lockLabel, locked ? 'Locked' : 'Lock');

    const ring = flow.planningRing();
    rebuild(this.items, JSON.stringify([p.items, ring]), () => {
      const chips = trayContents(p, ring !== null).map((item) =>
        this.trayChip(item === 'ring' ? ringChip(ring!.corruption, 'xl') : itemChip(p.items[item]!, 'xl'), item),
      );
      return chips.length > 0 ? chips : [el('span', 'tray-empty', 'None yet')];
    });
    // With none, the rack keeps their empty place, so the bar doesn't shift.
    rebuild(this.tongs, String(p.tongs), () => [p.tongs > 0 ? this.trayChip(tongsChip(p.tongs, 'xl'), 'tongs') : tongsChip(0, 'xl')]);
    this.recipes.render(p.items);

    // Ready ends planning; while the fights play, a Ready means having watched them, which the page sends itself.
    const planning = flow.show.kind === 'planning';
    const isReady = planning && flow.state!.ready.includes(flow.you);
    setEnabled(this.ready, planning && !isReady);
    toggle(this.ready, 'planning', planning);
    toggle(this.ready, 'is-ready', isReady);
    const others = flow.planners().filter((seat) => seat !== flow.you && !flow.state!.ready.includes(seat)).length;
    setText(this.readyLabel, isReady ? (others > 0 ? `Waiting for ${others}` : 'Ready') : 'Ready');
  }

  /** Buys a shop slot, or, if the bench is full, says so over the bench. */
  private buy(slot: number, card: HTMLElement): void {
    const kind = shopBuy(this.flow.check({ type: 'buy', slot }), this.drawn.ownBench);
    if (kind === 'bench-full') {
      // The card's tip would cover the note over the bench.
      dismissTip(card);
      this.benchFull();
    } else if (kind === 'buy') this.flow.act({ type: 'buy', slot });
  }

  /**
   * While a unit that can be sold is dragged, frames the bar in gold and offers the sale with its
   * price, brighter while the pointer is over the bar (`over`); null when no such unit is dragged.
   */
  offerSale(offer: SaleOffer | null, over = false): void {
    toggle(this.bar, 'offering', offer !== null);
    toggle(this.bar, 'offer-over', offer !== null && over);
    if (offer === null) return;
    setText(this.sellText, `Sell ${offer.name}`);
    setText(this.sellPrice, `+${offer.price}`);
  }

  /** The index of the person's item whose chip is under a point, for dropping a dragged item on it. */
  itemAt(x: number, y: number): number | null {
    const chip = document.elementFromPoint(x, y)?.closest<HTMLElement>('#items [data-item]');
    return chip === null || chip === undefined ? null : Number(chip.dataset.item);
  }

  /** Marks the item chip a dragged item would combine with, in gold if it can and red if not, or none. */
  markItem(index: number | null, ok = true): void {
    for (const chip of this.items.querySelectorAll<HTMLElement>('[data-item]')) {
      const marked = index !== null && chip.dataset.item === String(index);
      toggle(chip, 'combine-target', marked && ok);
      toggle(chip, 'combine-refused', marked && !ok);
    }
  }

  private trayChip(chip: HTMLElement, item: TrayItem): HTMLElement {
    if (typeof item === 'number') chip.dataset.item = String(item);
    chip.classList.add('draggable');
    chip.tabIndex = 0;
    chip.addEventListener('pointerdown', (event) => this.drag(item, event));
    return chip;
  }
}

/**
 * A shop card: the unit's portrait on a burst of its cost colour, framed in that colour, with its cost
 * on a gem, the copies owned, and on a stitched strip below its name and its traits as badges in their
 * own colours, icons only, which its tooltip names. If it can't be bought, the reason takes the strip's
 * place and the name goes over the portrait's foot, unless only the bench is full: that card looks
 * as usual, and a click says so over the bench. A unit the person already has on the bench or the
 * board gets a gold border, which glows when buying it would make a 2★ from two 1★ copies.
 */
function unitCard(
  id: UnitId,
  owned: readonly Star[],
  merges: boolean,
  result: ActionResult,
  kind: ShopBuy,
  onBuy: (card: HTMLElement) => void,
  shopper: () => Shopper,
): HTMLElement {
  const def = UNITS[id];
  // A full bench isn't shown on the card.
  const buy: ActionResult = kind === 'bench-full' ? { ok: true } : result;
  const mark = shopMark(owned, merges);
  const portrait = portraitUrl(id);
  const traits = [def.origin, ...def.classes];
  // Too long for the narrowest card, the name breaks between syllables.
  const name = el('span', 'name', syllableBreaks(def.name));
  const card = el(
    'button',
    `unit-card cost-${def.cost}${mark === 'none' ? '' : ' has-copy'}${mark === 'completes' ? ' completes-star' : ''}`,
    // Without a portrait, the unit's origin stands in.
    el('span', 'portrait', portrait === null ? icon(TRAIT_ICONS[def.origin], 'emblem') : portraitImage(portrait)),
    el('span', 'gem', String(def.cost)),
    owned.length === 0 ? null : ownedBadge(owned),
    ...(buy.ok
      ? [el('span', 'card-foot', name, el('span', 'badges', ...traits.map((trait) => traitBadge(trait, true))))]
      : [name, el('span', 'why', el('span', '', cardReason(buy.reason)))]),
  );
  const traitNames = traits.map((trait) => TRAITS[trait].name).join(', ');
  const ownedText = owned.length === 0 ? '' : `, you have ${owned.length}${mark === 'completes' ? ', buying it makes a 2★' : ''}`;
  card.setAttribute('aria-label', `${def.name}, ${def.cost} gold, ${traitNames}${ownedText}${buy.ok ? '' : `: ${buy.reason}`}`);
  // Which unit it offers, for the trait highlight (play/trait-highlight.ts).
  card.dataset.unit = id;
  setEnabled(card, buy.ok);
  // Asked for when shown, so its trait counts follow the board.
  setTip(card, () => unitTip(id, buy.ok ? undefined : { text: buy.reason, reason: true }, shopper()));
  card.addEventListener('click', () => onBuy(card));
  return card;
}

/** A unit's portrait, which the card names, so it says nothing to a screen reader. */
function portraitImage(src: string): HTMLElement {
  const image = document.createElement('img');
  image.className = 'art';
  image.src = src;
  image.alt = '';
  image.draggable = false;
  return image;
}

/** A star badge per copy of the unit the person owns, at its star level. */
function ownedBadge(stars: readonly Star[]): HTMLElement {
  const badge = el('span', 'owned', ...[...stars].sort((a, b) => b - a).map((star) => starBadge(star)));
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', `You own ${stars.length}`);
  return badge;
}
