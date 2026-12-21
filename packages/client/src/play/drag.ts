import { placeOf, unitAt, type ItemId, type OwnedUnit, type Place, type PlayerView } from '@lotr-tactics/sim';
import { isCaptain } from '../captain-file.js';
import type { PlayFlow } from '../flow.js';
import { giftRows } from '../gifts.js';
import { combinesInto } from '../items.js';
import { overFarHalf, placeAtPoint } from '../layout.js';
import { SentAction, type DroppedAction } from '../moves.js';
import { isClick } from '../press.js';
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

const HINT_OFFSET = { x: 16, y: 18 };
const FAR_HALF = 'Your units start on your own half.';
const PREVIEW_GAP = { pointer: 30, edge: 8 };

type DragTime = 'planning' | 'fights';

interface Picked {
  readonly unit: OwnedUnit;
  readonly from: Place;
}

export class DragAndDrop {
  private time: DragTime = 'planning';
  private unit: Picked | null = null;
  private pointer = -1;
  private readonly pressed = { x: 0, y: 0 };
  private inHand = false;
  private sale: SaleOffer | null = null;
  private item: { readonly item: TrayItem; readonly ghost: HTMLElement; readonly caption: HTMLElement } | null = null;
  private readonly preview: HTMLElement = el('div', 'tip-card combine-preview');
  private previewing: ItemId | null = null;
  private moving: { readonly from: Place; readonly to: Place } | null = null;
  private sent: SentAction | null = null;

  constructor(
    private readonly flow: PlayFlow,
    private readonly scene: FightScene,
    private readonly view: HTMLElement,
    private readonly shop: ShopBar,
    private readonly hint: HTMLElement,
  ) {
    view.addEventListener('pointerdown', (event) => this.pressUnit(event), { capture: true });
    window.addEventListener('pointermove', (event) => this.move(event));
    window.addEventListener('pointerup', (event) => this.drop(event));
    window.addEventListener('pointercancel', () => this.cancel());
    window.addEventListener('pointerdown', (event) => this.pressInHand(event), { capture: true });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.inHand) this.cancel();
    });
    this.preview.hidden = true;
    document.body.append(this.preview);
  }

  get selling(): boolean {
    return this.unit !== null && this.sale !== null;
  }

  get dragging(): boolean {
    return this.unit !== null || this.item !== null;
  }

  get planned(): { readonly from: Place; readonly to: Place } | null {
    return this.moving;
  }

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

  cancel(): void {
    this.sent = null;
    if (this.unit === null && this.item === null) return;
    this.item?.ghost.remove();
    const wasUnit = this.unit !== null;
    this.unit = null;
    this.item = null;
    this.end();
    if (wasUnit && this.flow.inGame) this.redrawOwn();
  }

  private redrawOwn(): void {
    const p = this.own(this.flow.me());
    if (this.scene.showsFight) this.scene.showBench(p, true, this.flow.planningRing());
    else if (this.flow.show.kind === 'planning') this.scene.showPlanning(p, true, this.flow.planningRing());
  }

  own(me: PlayerView): PlayerView {
    if (this.sent === null) return me;
    const shown = this.sent.show(me, this.flow.refusals);
    if (shown === null) this.sent = null;
    return shown ?? me;
  }

  private now(): DragTime {
    return this.flow.show.kind === 'planning' ? 'planning' : 'fights';
  }

  frame(): void {
    this.cutOff();
  }

  private cutOff(): boolean {
    if ((this.unit === null && this.item === null) || (this.flow.canShop && this.now() === this.time)) return false;
    this.cancel();
    return true;
  }

  private canDrag(): boolean {
    return this.flow.canShop && this.flow.viewed() === null;
  }

  private pressUnit(event: PointerEvent): void {
    if (!event.isTrusted || !event.isPrimary) return;
    if (!this.canDrag() || event.button !== 0 || this.item !== null || this.unit !== null) return;
    const place = this.unitPlaceAt(event.clientX, event.clientY);
    const unit = place === null ? null : unitAt(this.flow.me(), place);
    if (place === null || unit === null) return;
    event.preventDefault();
    this.beginUnit({ unit, from: place }, event);
  }

  private pressInHand(event: PointerEvent): void {
    if (this.inHand && (event.button !== 0 || !(event.target instanceof Node && this.view.contains(event.target)))) this.cancel();
  }

  private takeInHand(): void {
    this.inHand = true;
    this.sale = null;
    this.offerSale(false);
  }

  private beginUnit(picked: Picked, event: PointerEvent): void {
    this.unit = picked;
    this.pressed.x = event.clientX;
    this.pressed.y = event.clientY;
    this.begin(event);
    this.sale = saleOffer(picked.unit, this.flow.check({ type: 'sell', from: picked.from }));
    this.offerSale(false);
    if (this.time === 'planning') this.scene.markGiftRows(giftRows(this.flow.me().gifts));
  }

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
    this.inHand = false;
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
      const made = result?.ok === true && target !== null && typeof this.item.item === 'number' ? combinesInto(this.flow.me().items[this.item.item]!, target.items) : null;
      this.scene.markPlace(to, result?.ok ?? true);
      this.scene.markUnit(result?.ok === true && target !== null ? target.id : null);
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
    this.scene.markFile(to !== null && !('bench' in to) && isCaptain(this.unit.unit.unitId) ? to : null);
    const farHalf = to === null && point !== null && overFarHalf(point);
    this.showHint(farHalf ? FAR_HALF : result !== null && !result.ok ? result.reason : null, x, y);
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
    if (!this.inHand && isClick(this.pressed, { x, y })) {
      this.takeInHand();
      return;
    }
    const { from, unit } = this.unit;
    const sellable = this.sale !== null;
    this.unit = null;
    this.end();
    let action: DroppedAction | null = null;
    if (this.overShop(x, y)) {
      if (sellable) action = { type: 'sell', from };
    } else {
      const point = this.scene.groundPoint(x, y);
      const to = point === null ? null : placeAtPoint(point);
      if (to !== null) action = { type: 'move', from, to };
      else if (point !== null && overFarHalf(point)) cue('denied');
    }
    this.sent = null;
    if (action !== null) {
      if (this.flow.check(action).ok) this.sent = new SentAction(action, unit.id, this.flow.refusals);
      this.flow.act(action);
    }
    this.redrawOwn();
  }

  private hover(x: number, y: number): void {
    const canGrab = this.canDrag() && this.overView(x, y) && this.unitPlaceAt(x, y) !== null;
    toggle(this.view, 'can-grab', canGrab);
  }

  private combineWith(item: TrayItem, x: number, y: number): number | null {
    return typeof item === 'number' ? combinesWith(item, this.shop.itemAt(x, y)) : null;
  }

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

  private unitPlaceAt(clientX: number, clientY: number): Place | null {
    const id = this.scene.planningUnitAt(clientX, clientY);
    const p = this.flow.me();
    const pawn = id === null ? null : placeOf(p, id);
    const point = pawn !== null ? null : this.scene.groundPoint(clientX, clientY);
    const place = pawn ?? (point === null ? null : placeAtPoint(point));
    if (place === null || unitAt(p, place) === null) return null;
    return canPickUp(place, this.now() === 'planning') ? place : null;
  }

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
