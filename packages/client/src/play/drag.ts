// Dragging while planning (docs/game-spec.md section 12): units between the bench and the board,
// onto the shop bar to sell them, the person's items and the One Ring onto units, Smith's Tongs onto
// a unit to take its items off, and a component onto another of the person's components to combine
// them. While the fights play, the same on the bench, since the board is fighting: a chip dragged
// onto one of the person's units on the board, as it fights or on the hex where it stands in the
// game, is refused there with the rules' reason. While dragging, the scene marks where the drop
// would go, in gold if the game's rules allow it and in red with the reason if not; the rules are the
// sim's own `checkAction`. From the moment a unit that can be sold is picked up, the shop bar offers
// the sale with its price. A component that would combine, with another component or with one the
// unit holds, shows the item it would make.

import { placeOf, unitAt, type ItemId, type OwnedUnit, type Place, type PlayerView } from '@lotr-tactics/sim';
import { isCaptain } from '../captain-file.js';
import type { PlayFlow } from '../flow.js';
import { giftRows } from '../gifts.js';
import { combinesInto } from '../items.js';
import { placeAtPoint } from '../layout.js';
import { SentAction, type DroppedAction } from '../moves.js';
import { saleOffer, type SaleOffer } from '../shop.js';
import { cue } from '../sound.js';
import type { FightScene } from '../scene.js';
import { itemTip } from '../tips.js';
import { yourTeam } from '../fights.js';
import { canPickUp, combinesWith, fighterPlace, trayAction, trayTarget, type TrayItem } from '../tray.js';
import { itemChip, ringChip, tongsChip } from '../ui/chips.js';
import { el, setText, show, toggle } from '../ui/dom.js';
import { tipCard } from '../ui/tip-card.js';
import { suppressTips } from '../ui/tooltip.js';
import type { ShopBar } from './shop-bar.js';

/** How far the hint sits from the pointer. */
const HINT_OFFSET = { x: 16, y: 18 };
/** Space between the pointer and the card of the item a drop would make, and the window's edges. */
const PREVIEW_GAP = { pointer: 30, edge: 8 };

/** When a drag started: in planning, or while the fights play, when only the bench can be used. */
type DragTime = 'planning' | 'fights';

/** One of the person's units, with where it was picked up. */
interface Picked {
  readonly unit: OwnedUnit;
  readonly from: Place;
}

export class DragAndDrop {
  /** When the drag under way started; a drag ends when that time does. */
  private time: DragTime = 'planning';
  private unit: Picked | null = null;
  /** The pointer the drag under way follows. */
  private pointer = -1;
  /** The sale the shop bar offers for the dragged unit, or null if it can't be sold now. */
  private sale: SaleOffer | null = null;
  private item: { readonly item: TrayItem; readonly ghost: HTMLElement; readonly caption: HTMLElement } | null = null;
  /** The card of the item a dragged component would make where it is now, and which item it shows. */
  private readonly preview: HTMLElement = el('div', 'tip-card combine-preview');
  private previewing: ItemId | null = null;
  /** The move the dragged unit would make where it is now, in planning, if the rules allow it. */
  private moving: { readonly from: Place; readonly to: Place } | null = null;
  /** The last move or sale dropped, drawn made until the game has made it. */
  private sent: SentAction | null = null;

  constructor(
    private readonly flow: PlayFlow,
    private readonly scene: FightScene,
    private readonly view: HTMLElement,
    private readonly shop: ShopBar,
    private readonly hint: HTMLElement,
  ) {
    // Capturing on the view runs before the camera controls see the press.
    view.addEventListener('pointerdown', (event) => this.pressUnit(event), { capture: true });
    window.addEventListener('pointermove', (event) => this.move(event));
    window.addEventListener('pointerup', (event) => this.drop(event));
    window.addEventListener('pointercancel', () => this.cancel());
    this.preview.hidden = true;
    document.body.append(this.preview);
  }

  /** Whether a unit that can be sold is being dragged, which the shop's strip offers to sell. */
  get selling(): boolean {
    return this.unit !== null && this.sale !== null;
  }

  /** The move a unit dragged in planning would make if dropped now, when the rules allow it, for The Fellowship's chip. */
  get planned(): { readonly from: Place; readonly to: Place } | null {
    return this.moving;
  }

  /** Starts dragging one of the person's items, the Ring or Smith's Tongs from the tray. */
  startItem(item: TrayItem, event: PointerEvent): void {
    if (!this.canDrag() || event.button !== 0 || this.unit !== null || this.item !== null) return;
    event.preventDefault();
    this.beginItem(item, event);
  }

  private beginItem(item: TrayItem, event: PointerEvent): void {
    const p = this.flow.me();
    const chip =
      item === 'tongs' ? tongsChip(p.tongs, 'xl', false) : item === 'ring' ? ringChip(this.flow.state!.ring.corruption, 'xl', false) : itemChip(p.items[item]!, 'xl', false);
    const caption = el('span', 'ghost-caption');
    const ghost = el('div', 'drag-ghost', chip, caption);
    document.body.append(ghost);
    this.item = { item, ghost, caption };
    this.begin(event);
    this.move(event);
  }

  /** Stops any drag without doing anything, such as when planning ends. */
  cancel(): void {
    // A move or sale still drawn ahead of the game gives way to how the game has things.
    this.sent = null;
    if (this.unit === null && this.item === null) return;
    this.item?.ghost.remove();
    const wasUnit = this.unit !== null;
    this.unit = null;
    this.item = null;
    this.end();
    // A dragged unit goes back to its place.
    if (wasUnit && this.flow.inGame) this.redrawOwn();
  }

  /**
   * Draws the person's units again where the game has them: the planning board and bench, or the
   * bench while a fight is on screen, whose board drawing it again would hide.
   */
  private redrawOwn(): void {
    const p = this.own(this.flow.me());
    if (this.scene.showsFight) this.scene.showBench(p, true, this.flow.planningRing());
    else if (this.flow.show.kind === 'planning') this.scene.showPlanning(p, true, this.flow.planningRing());
  }

  /**
   * The person's units to draw for their view `me`: with the move or sale they last dropped already
   * made, until the game has made it, so the unit stays where it was dropped instead of going back for
   * a moment; otherwise `me` itself.
   */
  own(me: PlayerView): PlayerView {
    if (this.sent === null) return me;
    const shown = this.sent.show(me, this.flow.refusals);
    if (shown === null) this.sent = null;
    return shown ?? me;
  }

  /** When it is now, for a drag: planning, or while the fights play. */
  private now(): DragTime {
    return this.flow.show.kind === 'planning' ? 'planning' : 'fights';
  }

  /**
   * Each frame: cancels a drag whose time has ended, such as one from planning as the fights start,
   * so the rows its Gifts lit and the move it would make go with it.
   */
  frame(): void {
    this.cutOff();
  }

  /**
   * Cancels a drag whose time has ended, planning or the fights, which the next frame would cancel
   * too: the pointer can move or be released between the game's message that ends it and that
   * frame. Whether it did.
   */
  private cutOff(): boolean {
    if ((this.unit === null && this.item === null) || (this.flow.canShop && this.now() === this.time)) return false;
    this.cancel();
    return true;
  }

  /**
   * Dragging is for planning and while the fights play, on the person's own board, not while they
   * look at another player's.
   */
  private canDrag(): boolean {
    return this.flow.canShop && this.flow.viewed() === null;
  }

  private pressUnit(event: PointerEvent): void {
    if (!event.isTrusted || !event.isPrimary) return;
    if (!this.canDrag() || event.button !== 0 || this.item !== null || this.unit !== null) return;
    const place = this.unitPlaceAt(event.clientX, event.clientY);
    const unit = place === null ? null : unitAt(this.flow.me(), place);
    if (place === null || unit === null) return;
    // No text selection while dragging.
    event.preventDefault();
    this.beginUnit({ unit, from: place }, event);
  }

  private beginUnit(picked: Picked, event: PointerEvent): void {
    this.unit = picked;
    this.begin(event);
    this.sale = saleOffer(picked.unit, this.flow.check({ type: 'sell', from: picked.from }));
    this.offerSale(false);
    // In planning, the rows the person's row Gifts reach glow, so the drop shows whether it gets them.
    if (this.time === 'planning') this.scene.markGiftRows(giftRows(this.flow.me().gifts));
  }

  /** Shows the sale for the dragged unit on the shop bar, `over` while the pointer is over the bar. */
  private offerSale(over: boolean): void {
    this.shop.offerSale(this.sale, over);
  }

  private begin(event: PointerEvent): void {
    this.pointer = event.pointerId;
    cue('pickup');
    this.time = this.now();
    this.scene.cameraHold.dragging = true;
    suppressTips(true);
    toggle(document.body, 'grabbing', true);
  }

  private end(): void {
    this.pointer = -1;
    this.scene.cameraHold.dragging = false;
    this.scene.markPlace(null);
    this.scene.markUnit(null);
    this.scene.markGiftRows([]);
    this.scene.markFile(null);
    this.moving = null;
    this.sale = null;
    this.offerSale(false);
    this.shop.markItem(null);
    show(this.hint, false);
    this.showPreview(null, 0, 0);
    suppressTips(false);
    toggle(document.body, 'grabbing', false);
  }

  private move(event: PointerEvent): void {
    if (this.cutOff()) return;
    if ((this.unit !== null || this.item !== null) && event.pointerId !== this.pointer) return;
    const { clientX: x, clientY: y } = event;
    if (this.item !== null) {
      this.item.ghost.style.transform = `translate(${x}px, ${y}px)`;
      // Onto another of the person's items: the two combine.
      const other = this.combineWith(this.item.item, x, y);
      if (other !== null) {
        const result = this.flow.check({ type: 'combine', item: this.item.item as number, with: other });
        const items = this.flow.me().items;
        const made = result.ok ? combinesInto(items[this.item.item as number]!, items[other]!) : null;
        this.scene.markPlace(null);
        this.scene.markUnit(null);
        this.shop.markItem(other, result.ok);
        setText(this.item.caption, result.ok ? '' : result.reason);
        toggle(this.item.ghost, 'refused', !result.ok);
        this.showPreview(made, x, y);
        return;
      }
      this.shop.markItem(null);
      const to = this.overView(x, y) ? this.trayPlaceAt(x, y) : null;
      const target = to === null ? null : unitAt(this.flow.me(), to);
      const result = to === null ? null : this.flow.check(trayAction(this.item.item, to));
      // A component given to a unit that holds a lone component combines with it.
      const made = result?.ok === true && target !== null && typeof this.item.item === 'number' ? combinesInto(this.flow.me().items[this.item.item]!, target.items) : null;
      this.scene.markPlace(to, result?.ok ?? true);
      this.scene.markUnit(result?.ok === true && target !== null ? target.id : null);
      // Only a refusal is spelled out: the marked unit and the preview card show the rest.
      setText(this.item.caption, result !== null && !result.ok ? result.reason : '');
      toggle(this.item.ghost, 'refused', result !== null && !result.ok);
      this.showPreview(made, x, y);
      return;
    }
    if (this.unit === null) {
      this.hover(x, y);
      return;
    }
    const point = this.scene.groundPoint(x, y);
    if (point !== null) this.scene.drag(this.unit.unit.id, point);
    // The shop's bar, where a unit is sold.
    const overShop = this.overShop(x, y);
    this.offerSale(overShop);
    if (overShop) {
      this.scene.markPlace(null);
      this.moving = null;
      this.scene.markFile(null);
      show(this.hint, false);
      return;
    }
    const to = point === null ? null : placeAtPoint(point);
    const result = to === null ? null : this.flow.check({ type: 'move', from: this.unit.from, to });
    this.moving = to !== null && result?.ok === true && this.time === 'planning' ? { from: this.unit.from, to } : null;
    this.scene.markPlace(to, result?.ok ?? true);
    // A Captain dragged over the board lights the file it would lead (viewer-spec section 5, The Captain's file).
    this.scene.markFile(to !== null && !('bench' in to) && isCaptain(this.unit.unit.unitId) ? to : null);
    this.showHint(result !== null && !result.ok ? result.reason : null, x, y);
  }

  private drop(event: PointerEvent): void {
    if (this.cutOff()) return;
    if ((this.unit !== null || this.item !== null) && event.pointerId !== this.pointer) return;
    const { clientX: x, clientY: y } = event;
    if (this.item !== null) {
      const { item, ghost } = this.item;
      this.item = null;
      ghost.remove();
      this.end();
      const other = this.combineWith(item, x, y);
      if (other !== null) {
        this.flow.act({ type: 'combine', item: item as number, with: other });
        return;
      }
      const to = this.overView(x, y) ? this.trayPlaceAt(x, y) : null;
      if (to !== null) this.flow.act(trayAction(item, to));
      return;
    }
    if (this.unit === null) return;
    const { from, unit } = this.unit;
    const sellable = this.sale !== null;
    this.unit = null;
    this.end();
    // An action the rules allow is drawn made at once, without waiting for the game: a sold unit gone,
    // a moved one where it goes. Anything else goes back where it was until the game says where it is now.
    let action: DroppedAction | null = null;
    if (this.overShop(x, y)) {
      if (sellable) action = { type: 'sell', from };
    } else {
      const point = this.scene.groundPoint(x, y);
      const to = point === null ? null : placeAtPoint(point);
      if (to !== null) action = { type: 'move', from, to };
    }
    this.sent = null;
    if (action !== null) {
      if (this.flow.check(action).ok) this.sent = new SentAction(action, unit.id, this.flow.refusals);
      this.flow.act(action);
    }
    this.redrawOwn();
  }

  /** The grab cursor over the person's own units they can move now. */
  private hover(x: number, y: number): void {
    const canGrab = this.canDrag() && this.overView(x, y) && this.unitPlaceAt(x, y) !== null;
    toggle(this.view, 'can-grab', canGrab);
  }

  /** Another of the person's items under the pointer, that a dragged item would combine with; the Ring and Smith's Tongs combine with nothing. */
  private combineWith(item: TrayItem, x: number, y: number): number | null {
    return typeof item === 'number' ? combinesWith(item, this.shop.itemAt(x, y)) : null;
  }

  /**
   * Shows the card of the item a drop would make, above the pointer, or below it if there is no
   * room, and within the window; null hides it.
   */
  private showPreview(made: ItemId | null, x: number, y: number): void {
    const card = this.preview;
    card.hidden = made === null;
    if (made === null) {
      this.previewing = null;
      return;
    }
    if (made !== this.previewing) {
      this.previewing = made;
      const tip = itemTip(made);
      card.className = `tip-card combine-preview tone-${tip.tone ?? 'combined'}`;
      card.replaceChildren(el('div', 'combine-preview-label', 'Makes'), ...tipCard(tip));
    }
    const { width, height } = card.getBoundingClientRect();
    const left = Math.min(Math.max(x - width / 2, PREVIEW_GAP.edge), window.innerWidth - width - PREVIEW_GAP.edge);
    const above = y - PREVIEW_GAP.pointer - height;
    const top = above >= PREVIEW_GAP.edge ? above : Math.min(y + PREVIEW_GAP.pointer + 24, window.innerHeight - height - PREVIEW_GAP.edge);
    card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  private showHint(text: string | null, x: number, y: number): void {
    show(this.hint, text !== null);
    if (text === null) return;
    setText(this.hint, text);
    this.hint.style.transform = `translate(${x + HINT_OFFSET.x}px, ${y + HINT_OFFSET.y}px)`;
  }

  private overView(x: number, y: number): boolean {
    return this.view.contains(document.elementFromPoint(x, y));
  }

  private overShop(x: number, y: number): boolean {
    return this.shop.bar.contains(document.elementFromPoint(x, y));
  }

  /**
   * The place of the person's unit under the mouse that a press picks up: its pawn, or else the hex or
   * bench tile. Only the bench while the fights play: the units on the board are fighting.
   */
  private unitPlaceAt(clientX: number, clientY: number): Place | null {
    const id = this.scene.planningUnitAt(clientX, clientY);
    const p = this.flow.me();
    const pawn = id === null ? null : placeOf(p, id);
    const point = pawn !== null ? null : this.scene.groundPoint(clientX, clientY);
    const place = pawn ?? (point === null ? null : placeAtPoint(point));
    if (place === null || unitAt(p, place) === null) return null;
    return canPickUp(place, this.now() === 'planning') ? place : null;
  }

  /**
   * The place of the person's unit a chip dragged from the tray is over: its pawn, one of their
   * fighters, or else the hex or bench tile, on the board while the fights play too, so the rules can
   * refuse a drop there and say why.
   */
  private trayPlaceAt(clientX: number, clientY: number): Place | null {
    const p = this.flow.me();
    const pick = this.scene.unitAt(clientX, clientY);
    const show = this.flow.show;
    const own = pick?.kind === 'planning' ? placeOf(p, pick.id) : null;
    const fighter = pick?.kind === 'fight' && show.kind === 'fight' ? fighterPlace(show.playback.spawns.get(pick.id), yourTeam(show.fight, this.flow.you)) : null;
    const point = own !== null || fighter !== null ? null : this.scene.groundPoint(clientX, clientY);
    const ground = point === null ? null : placeAtPoint(point);
    return trayTarget({ own, fighter, ground }, (place) => unitAt(p, place) !== null);
  }
}
