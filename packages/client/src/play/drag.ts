// Dragging while planning (docs/game-spec.md section 12): units between the bench and the board,
// onto the shop bar to sell them, the person's items and the One Ring onto units, Smith's Tongs onto
// a unit to take its items off, and a component onto another of the person's components to combine
// them. While the fights play, the same on the bench, since the board is fighting: a chip dragged
// onto one of the person's units on the board, as it fights or on the hex where it stands in the
// game, is refused there with the rules' reason. While dragging, the scene marks where the drop
// would go, in gold if the game's rules allow it and in red with the reason if not; the rules are the
// sim's own `checkAction`. From the moment a unit that can be sold is picked up, the shop bar offers
// the sale with its price. A component that would combine, with another component or with one the
// unit holds, shows the item it would make. By touch (docs/game-spec.md section 12, Phones and
// tablets), a finger that presses a unit or an item drags it once it moves far enough (gestures.ts),
// and the dragged unit or chip, and what it says, are drawn above the finger; a second finger
// instead hands the touch to the camera.

import { placeOf, unitAt, type ItemId, type OwnedUnit, type Place, type PlayerView } from '@lotr-tactics/sim';
import { isCaptain } from '../captain-file.js';
import type { PlayFlow } from '../flow.js';
import { giftRows } from '../gifts.js';
import { combinesInto } from '../items.js';
import { placeAtPoint } from '../layout.js';
import { afterMove, afterSale } from '../moves.js';
import { saleOffer, type SaleOffer } from '../shop.js';
import { cue } from '../sound.js';
import { TOUCH_LIFT, TOUCH_REACH, type GestureEvent } from '../gestures.js';
import type { FightScene } from '../scene.js';
import { itemTip } from '../tips.js';
import { yourTeam } from '../fights.js';
import { canPickUp, combinesWith, fighterPlace, trayAction, trayTarget, type TrayItem } from '../tray.js';
import { itemChip, ringChip, tongsChip } from '../ui/chips.js';
import { el, setText, show, toggle } from '../ui/dom.js';
import { tipCard } from '../ui/tip-card.js';
import { suppressTips } from '../ui/tooltip.js';
import { currentPress, onTouch } from '../ui/touch.js';
import type { ShopBar } from './shop-bar.js';

/** How far the hint sits from the pointer. */
const HINT_OFFSET = { x: 16, y: 18 };
/** How far above a unit dragged by touch its hint sits, clear of the unit. */
const TOUCH_HINT_ABOVE = 64;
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
  /** A unit or item a finger presses, which it drags once it moves far enough. */
  private pending: { readonly unit: Picked } | { readonly item: TrayItem } | null = null;
  /** Whether the drag under way is by touch, so it is drawn above the finger, and by which pointer. */
  private touch = false;
  private pointer = -1;
  /**
   * In the compact layout, a finger that presses an item and moves steeply up or down scrolls the
   * column of items instead of dragging it: the list, and where the finger and the list started.
   */
  private scrolling: { readonly list: HTMLElement; readonly y: number; readonly top: number } | null = null;
  /** The sale the shop bar offers for the dragged unit, or null if it can't be sold now. */
  private sale: SaleOffer | null = null;
  private item: { readonly item: TrayItem; readonly ghost: HTMLElement; readonly caption: HTMLElement } | null = null;
  /** The card of the item a dragged component would make where it is now, and which item it shows. */
  private readonly preview: HTMLElement = el('div', 'tip-card combine-preview');
  private previewing: ItemId | null = null;
  /** The move the dragged unit would make where it is now, in planning, if the rules allow it. */
  private moving: { readonly from: Place; readonly to: Place } | null = null;
  /** The last move or sale dropped, as the person's units will be once the game has made it, until the view it was sent from is replaced. */
  private sent: { readonly view: PlayerView; readonly shown: PlayerView } | null = null;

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
    onTouch((kind, _press, event) => this.touched(kind, event));
    // A new touch starts afresh. A press from an earlier one can still be waiting: a tap that another
    // part of the page acted on, such as one that only closed a tooltip, never reaches touched().
    // Capturing on the document runs before the board and the tray take the new press.
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'touch' && event.isPrimary && event.isTrusted) this.dropPending();
      },
      { capture: true },
    );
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

  /** Starts dragging one of the person's items, the Ring or Smith's Tongs from the tray: at once with the mouse, and once a finger moves far enough by touch. */
  startItem(item: TrayItem, event: PointerEvent): void {
    if (!this.canDrag() || event.button !== 0 || this.unit !== null || this.item !== null) return;
    if (event.pointerType === 'touch') {
      if (event.isPrimary && this.pending === null) this.pending = { item };
      return;
    }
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
    this.dropPending();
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
   * The person's units to draw for their view `me`: with the move or sale they last dropped already made,
   * until the game's next view, so the unit stays where it was dropped instead of going back for a
   * moment; otherwise `me` itself.
   */
  own(me: PlayerView): PlayerView {
    if (this.sent === null) return me;
    if (this.sent.view === me) return this.sent.shown;
    this.sent = null;
    return me;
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
    // A press the page hands on to the camera passes by, and so does a second finger.
    if (!event.isTrusted || !event.isPrimary) return;
    if (!this.canDrag() || event.button !== 0 || this.item !== null || this.unit !== null) return;
    const touch = event.pointerType === 'touch';
    const place = this.unitPlaceAt(event.clientX, event.clientY, touch);
    const unit = place === null ? null : unitAt(this.flow.me(), place);
    if (place === null || unit === null) return;
    if (touch) {
      // Not a drag yet, but not the camera's either: one finger on a unit doesn't turn it.
      this.pending = { unit: { unit, from: place } };
      this.scene.cameraControls = false;
      return;
    }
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

  /** What a touch does to a press on a unit or item: a drag once it moves, the camera's with a second finger, otherwise nothing. */
  private touched(kind: GestureEvent, event: PointerEvent | null): void {
    const pending = this.pending;
    if (pending === null || kind === 'long') return;
    if (kind === 'drag' && event !== null && 'item' in pending && this.scrollsItems(event)) {
      const list = document.getElementById('items')!;
      this.pending = null;
      this.scrolling = { list, y: event.clientY, top: list.scrollTop };
      return;
    }
    if (kind === 'drag' && event !== null && this.canDrag()) {
      this.pending = null;
      if ('item' in pending) this.beginItem(pending.item, event);
      else {
        this.beginUnit(pending.unit, event);
        this.move(event);
      }
      return;
    }
    this.dropPending();
    // The first finger, which the camera didn't see go down, is handed to it now, before the second.
    const press = currentPress();
    if (kind === 'camera' && 'unit' in pending && press !== null) {
      const replay = { pointerId: press.pointerId, pointerType: 'touch', isPrimary: true, clientX: press.x, clientY: press.y, button: 0, buttons: 1, bubbles: true, cancelable: true };
      this.scene.pointerTarget.dispatchEvent(new PointerEvent('pointerdown', replay));
    }
  }

  /** Whether a finger's move from an item scrolls the compact layout's column of items: steeply up or down, while it has more than it shows. */
  private scrollsItems(event: PointerEvent): boolean {
    const list = document.getElementById('items');
    const press = currentPress();
    if (list === null || press === null || !document.body.classList.contains('compact') || list.scrollHeight <= list.clientHeight) return false;
    return Math.abs(event.clientY - press.y) > 2 * Math.abs(event.clientX - press.x);
  }

  /** Forgets a finger's press that hasn't become a drag, giving the camera back. */
  private dropPending(): void {
    this.scrolling = null;
    if (this.pending === null) return;
    if ('unit' in this.pending) this.scene.cameraControls = true;
    this.pending = null;
  }

  /** Shows the sale for the dragged unit on the shop bar, `over` while the pointer is over the bar. */
  private offerSale(over: boolean): void {
    this.shop.offerSale(this.sale, over);
  }

  private begin(event: PointerEvent): void {
    this.pointer = event.pointerId;
    this.touch = event.pointerType === 'touch';
    cue('pickup');
    this.time = this.now();
    this.scene.cameraControls = false;
    suppressTips(true);
    toggle(document.body, 'grabbing', true);
  }

  private end(): void {
    this.touch = false;
    this.pointer = -1;
    this.scene.cameraControls = true;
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
    if (this.scrolling !== null && event.pointerType === 'touch') {
      this.scrolling.list.scrollTop = this.scrolling.top - (event.clientY - this.scrolling.y);
      return;
    }
    if (this.cutOff()) return;
    if ((this.unit !== null || this.item !== null) && event.pointerId !== this.pointer) return;
    // By touch, what is dragged, and where it would go, are above the finger.
    const { clientX: x, clientY: finger } = event;
    const y = this.touch ? finger - TOUCH_LIFT : finger;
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
      if (event.pointerType !== 'touch') this.hover(x, y);
      return;
    }
    const point = this.scene.groundPoint(x, y);
    if (point !== null) this.scene.drag(this.unit.unit.id, point);
    // The shop's bar or strip, where a unit is sold, is under the finger itself.
    const overShop = this.overShop(x, finger);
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
    if (this.scrolling !== null && event.pointerType === 'touch') {
      this.scrolling = null;
      return;
    }
    if (this.cutOff()) return;
    if ((this.unit !== null || this.item !== null) && event.pointerId !== this.pointer) return;
    const { clientX: x, clientY: finger } = event;
    const y = this.touch ? finger - TOUCH_LIFT : finger;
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
    const { from } = this.unit;
    const sellable = this.sale !== null;
    this.unit = null;
    this.end();
    const me = this.flow.me();
    // An action the rules allow is drawn made at once, without waiting for the game's next view:
    // a sold unit gone, a moved one where it goes. Anything else goes back where it was until the
    // game says where it is now.
    let shown: PlayerView | null = null;
    if (this.overShop(x, finger)) {
      if (sellable) {
        if (this.flow.check({ type: 'sell', from }).ok) shown = afterSale(me, from);
        this.flow.act({ type: 'sell', from });
      }
    } else {
      const point = this.scene.groundPoint(x, y);
      const to = point === null ? null : placeAtPoint(point);
      if (to !== null) {
        if (this.flow.check({ type: 'move', from, to }).ok) shown = afterMove(me, from, to);
        this.flow.act({ type: 'move', from, to });
      }
    }
    this.sent = shown === null ? null : { view: me, shown };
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
    // By touch, above the unit, which is above the finger, centred on it.
    if (this.touch) this.hint.style.transform = `translate(calc(${x}px - 50%), ${y - TOUCH_HINT_ABOVE}px)`;
    else this.hint.style.transform = `translate(${x + HINT_OFFSET.x}px, ${y + HINT_OFFSET.y}px)`;
  }

  private overView(x: number, y: number): boolean {
    return this.view.contains(document.elementFromPoint(x, y));
  }

  private overShop(x: number, y: number): boolean {
    return this.shop.bar.contains(document.elementFromPoint(x, y));
  }

  /**
   * The place of the person's unit under the mouse that a press picks up: its pawn, or else the hex or
   * bench tile. Only the bench while the fights play: the units on the board are fighting. A finger
   * also hits a unit within its reach (`touch`).
   */
  private unitPlaceAt(clientX: number, clientY: number, touch = false): Place | null {
    const near = touch ? this.scene.unitNear(clientX, clientY, null, TOUCH_REACH) : null;
    const id = near?.kind === 'planning' ? near.id : this.scene.planningUnitAt(clientX, clientY);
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
