// A Gift's reward arriving on the play page (docs/game-spec.md section 12, Gifts, The reward
// arriving): when the person picks a Gift that gives something at once, or one is picked for them as
// planning ends, the picked card folds away into a spark in its tier's colour, and what it gave flies
// from there along an arc to where it went, one after another, and pulses as it lands. What flies and
// where is worked out in rewards.ts; this draws it, with the Web Animations API, so nothing runs in
// the frame loop. Under reduced motion nothing flies: the card closes and what it gave pulses where
// it landed.

import { PLAYER, UNITS, type PlayerView, type UnitId } from '@lotr-tactics/sim';
import { GIFT_TIER_ICONS } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { REWARD, arcPoints, flightDelay, pickedReward, type GiftReward, type RewardFlight, type ScreenPoint } from '../rewards.js';
import type { FightScene } from '../scene.js';
import { itemChip } from '../ui/chips.js';
import { el, icon } from '../ui/dom.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

/** A target on the page: an element that pulses as what flies lands on it, or a point on the board. */
interface Landing {
  readonly at: ScreenPoint;
  readonly element: HTMLElement | null;
}

export class RewardFlights {
  /** The person's view the last frame saw, to find a pick between views. */
  private last: PlayerView | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly scene: FightScene) {}

  /**
   * Each frame, before the Gift offer is hidden: with the person's view now, or null out of a game,
   * plays the reward of a Gift picked since the last.
   */
  watch(me: PlayerView | null): void {
    const before = this.last;
    this.last = me;
    if (me === null || before === null || me === before) return;
    const reward = pickedReward(before, me);
    if (reward !== null) this.play(reward);
  }

  private play(reward: GiftReward): void {
    const from = this.fold(reward);
    const still = this.reducedMotion.matches;
    // The places are read once the card has folded, when the page has drawn the view that brought them.
    window.setTimeout(
      () => {
        reward.flights.forEach((flight, i) => {
          const landing = this.landing(flight);
          if (still) pulse(landing);
          else this.fly(flight, from, landing, i);
        });
      },
      still ? 0 : REWARD.fold * 1000,
    );
  }

  /**
   * Folds the picked card, or the offer's button while it is hidden, into a spark in the tier's
   * colour, and gives where the flights leave from: the card's middle.
   */
  private fold(reward: GiftReward): ScreenPoint {
    const card = reward.option === null ? null : document.querySelector<HTMLElement>(`#gift-options .gift-card:nth-child(${reward.option + 1})`);
    const source = [card, element('gift-options'), element('show-gifts')].find((e) => e !== null && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0) ?? null;
    const rect = source?.getBoundingClientRect() ?? null;
    const at = rect === null ? { x: window.innerWidth / 2, y: window.innerHeight * 0.3 } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const still = this.reducedMotion.matches;
    if (source !== null && rect !== null && source === card) {
      // A copy of the card stays where it was as the panel goes, and folds away.
      const ghost = card.cloneNode(true) as HTMLElement;
      ghost.classList.add('reward-fold');
      Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      document.body.append(ghost);
      const folding = still
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0.9, transform: 'scale(0.55, 0.3)', offset: 0.6 },
            { opacity: 0, transform: 'scale(0.05)' },
          ];
      ghost.animate(folding, { duration: (still ? 0.2 : REWARD.fold) * 1000, easing: 'ease-in', fill: 'forwards' }).onfinish = () => ghost.remove();
    }
    if (!still) {
      const spark = el('div', `reward-spark tier-${reward.tier}`, icon(GIFT_TIER_ICONS[reward.tier]));
      spark.style.left = `${at.x}px`;
      spark.style.top = `${at.y}px`;
      document.body.append(spark);
      // It glows from the fold until the last flight has left.
      const seconds = flightDelay(reward.flights.length - 1) + REWARD.flight / 2;
      spark.animate(
        [
          { opacity: 0, transform: 'translate(-50%, -50%) scale(0.2)' },
          { opacity: 1, transform: 'translate(-50%, -50%) scale(1.2)', offset: REWARD.fold / seconds },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(0.6)' },
        ],
        { duration: seconds * 1000, easing: 'ease-out', fill: 'forwards' },
      ).onfinish = () => spark.remove();
    }
    return at;
  }

  /** Flies what a flight carries from `from` to where it lands, leaving `index` flights after the first, and pulses it there. */
  private fly(flight: RewardFlight, from: ScreenPoint, landing: Landing, index: number): void {
    const piece = flightPiece(flight);
    piece.classList.add('reward-flight');
    document.body.append(piece);
    const points = arcPoints(from, landing.at);
    const last = points.length - 1;
    const frames = points.map((p, i) => ({
      transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${(0.6 + 0.6 * Math.sin((Math.PI * i) / last)).toFixed(3)})`,
      opacity: i === last ? 0.6 : 1,
    }));
    const animation = piece.animate(frames, {
      duration: REWARD.flight * 1000,
      delay: (flightDelay(index) - REWARD.fold) * 1000,
      easing: 'cubic-bezier(0.45, 0, 0.35, 1)',
      fill: 'both',
    });
    animation.onfinish = () => {
      piece.remove();
      pulse(landing);
    };
  }

  /**
   * Where a flight lands: the gold tile; an item's chip in the tray, or the tray's list where the
   * chip is scrolled out of sight; a unit's bench slot or board hex, or the bench's right end while it
   * waits for room. A place the compact layout's drawer covers gives way to the button that opens it.
   */
  private landing(flight: RewardFlight): Landing {
    if (flight.kind === 'gold') return onElement(element('stat-gold'));
    if (flight.kind === 'item') {
      const list = element('items');
      const chip = list.querySelector<HTMLElement>(`[data-item="${flight.index}"]`);
      if (chip !== null && within(chip, list)) return onElement(chip);
      return visible(list) ? onElement(list) : onElement(element('shop-toggle'));
    }
    const at = this.scene.placeOnScreen(flight.place ?? { bench: PLAYER.benchSize - 1 });
    const drawer = element('shop-drawer');
    const bar = element('shop-bar');
    if (bar.classList.contains('drawer-open') && document.body.classList.contains('compact') && inside(at, drawer.getBoundingClientRect())) {
      return onElement(element('shop-toggle'));
    }
    return { at, element: null };
  }
}

/** What flies: coins with the gold, an item's chip, or a unit's portrait framed by its cost. */
function flightPiece(flight: RewardFlight): HTMLElement {
  if (flight.kind === 'gold') return el('div', 'reward-gold', icon('gold'), el('b', '', `+${flight.amount}`));
  if (flight.kind === 'item') return el('div', 'reward-item', itemChip(flight.item, 'md', false));
  return el('div', `reward-unit cost-${UNITS[flight.unitId].cost}`, face(flight.unitId));
}

function face(id: UnitId): Element {
  const url = portraitUrl(id);
  if (url === null) return icon('board');
  const image = document.createElement('img');
  image.src = url;
  image.alt = '';
  return image;
}

/** What lands pulses once: an element in place, or a ring on the board. */
function pulse(landing: Landing): void {
  const duration = REWARD.pulse * 1000;
  if (landing.element !== null) {
    landing.element.animate(
      [
        { transform: 'scale(1)', filter: 'brightness(1)' },
        { transform: 'scale(1.18)', filter: 'brightness(1.6)', offset: 0.35 },
        { transform: 'scale(1)', filter: 'brightness(1)' },
      ],
      { duration, easing: 'ease-out' },
    );
    return;
  }
  const ring = el('div', 'reward-ring');
  ring.style.left = `${landing.at.x}px`;
  ring.style.top = `${landing.at.y}px`;
  document.body.append(ring);
  ring.animate(
    [
      { opacity: 1, transform: 'translate(-50%, -50%) scale(0.3)' },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1.6)' },
    ],
    { duration, easing: 'ease-out' },
  ).onfinish = () => ring.remove();
}

function onElement(target: HTMLElement): Landing {
  const rect = target.getBoundingClientRect();
  return { at: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, element: target };
}

function visible(target: HTMLElement): boolean {
  const rect = target.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** Whether an element shows within the list that scrolls it. */
function within(target: HTMLElement, list: HTMLElement): boolean {
  const rect = target.getBoundingClientRect();
  if (rect.width === 0) return false;
  const box = list.getBoundingClientRect();
  return inside({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, box);
}

function inside(point: ScreenPoint, rect: DOMRect): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}
