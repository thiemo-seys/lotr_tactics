import { PLAYER, UNITS, type PlayerView, type UnitId } from '@lotr-tactics/sim';
import { GIFT_TIER_ICONS } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { REWARD, arcPoints, flightDelay, pickedReward, type GiftReward, type RewardFlight, type ScreenPoint } from '../rewards.js';
import type { FightScene } from '../scene.js';
import { itemChip } from '../ui/chips.js';
import { el, icon } from '../ui/dom.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

interface Landing {
  readonly at: ScreenPoint;
  readonly element: HTMLElement | null;
}

export class RewardFlights {
  private last: PlayerView | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly scene: FightScene) {}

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

  private fold(reward: GiftReward): ScreenPoint {
    const card = reward.option === null ? null : document.querySelector<HTMLElement>(`#gift-options .gift-card:nth-child(${reward.option + 1})`);
    const source = [card, element('gift-options'), element('show-gifts')].find((e) => e !== null && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0) ?? null;
    const rect = source?.getBoundingClientRect() ?? null;
    const at = rect === null ? { x: window.innerWidth / 2, y: window.innerHeight * 0.3 } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const still = this.reducedMotion.matches;
    if (source !== null && rect !== null && source === card) {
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

  private landing(flight: RewardFlight): Landing {
    if (flight.kind === 'gold') return onElement(element('stat-gold'));
    if (flight.kind === 'item') {
      const list = element('items');
      const chip = list.querySelector<HTMLElement>(`[data-item="${flight.index}"]`);
      if (chip !== null && within(chip, list)) return onElement(chip);
      return onElement(list);
    }
    return { at: this.scene.placeOnScreen(flight.place ?? { bench: PLAYER.benchSize - 1 }), element: null };
  }
}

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

function within(target: HTMLElement, list: HTMLElement): boolean {
  const rect = target.getBoundingClientRect();
  if (rect.width === 0) return false;
  const box = list.getBoundingClientRect();
  return inside({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, box);
}

function inside(point: ScreenPoint, rect: DOMRect): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}
