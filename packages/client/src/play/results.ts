// A round's results on the play page (docs/game-spec.md section 12): the person's outcome, then
// what the round did to them, the hit their HP took and the gold coming in, played out once as the
// results open, over the board with no panel behind them, and then faded so the board shows through.
// Each outcome comes in its own way: a Victory in gold that bursts into sparks, a Defeat in red that
// slams down and sheds embers, a Draw in steel. The numbers come from PlayFlow.results; this module
// only draws and animates them.

import { ITEMS, PLAYER, type UnitId } from '@lotr-tactics/sim';
import type { RoundRecord } from '@lotr-tactics/server';
import { coinValues, ordinal, type IncomeLine, type IncomeSource, type PlayFlow, type RoundChange, type RoundResults } from '../flow.js';
import type { Victor } from '../fights.js';
import { ROUND_NAMES } from '../hud.js';
import { ROUND_ICONS, type IconName } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { cue } from '../sound.js';
import { textTip } from '../tips.js';
import { itemChip } from '../ui/chips.js';
import { el, icon, rebuild, show } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';
import { displayName, isRosterUnit } from '../units.js';

const OUTCOME_ICONS: Readonly<Record<RoundResults['outcome'], IconName>> = { Victory: 'trophy', Defeat: 'knockout', Draw: 'pvp', 'No fight': 'council' };
const SOURCE_ICONS: Readonly<Record<IncomeSource, IconName>> = {
  win: 'trophy',
  winStreak: 'streak-win',
  lossStreak: 'streak-loss',
  loot: 'pve',
  rings: 'ring-of-power',
  interest: 'level-up',
  base: 'coin',
};

/** What the unit that beat the person says, one for each round in turn. */
const TAUNTS = ['Ha!', 'Too slow!', 'Is that all?', 'Begone!', 'Run along!', 'Next!', 'Flee, fool!'] as const;

/** When the outcome's title lands, in milliseconds after the results open (the CSS entrances' timing). */
const TITLE_LANDS = { victory: 380, defeat: 340, other: 300 } as const;
/** When the HP's hit lands, and when the coins start, in milliseconds after the results open. */
const HIT_AT = 650;
const COINS_AT = { hurt: 1350, unhurt: 1050 } as const;
/** How long the coins take to leave, all of them, and how long each flies for. */
const COIN_STREAM_MS = 1200;
const COIN_FLIGHT_MS = 520;
/** When the results start to fade, how long they take, and how much of them stays: they stay on screen until the next step. */
const FADE_AT = 3000;
const FADE_MS = 800;
const FADED = 0.4;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** The parts of the panel the animation moves. */
interface Parts {
  readonly title: HTMLElement;
  readonly emblem: HTMLElement;
  readonly ring: HTMLElement;
  readonly flash: HTMLElement;
  readonly hp: HTMLElement;
  readonly float: HTMLElement | null;
  readonly sources: readonly HTMLElement[];
  readonly bag: HTMLElement | null;
  readonly purse: HTMLElement | null;
  readonly gained: HTMLElement | null;
}

export function renderResults(panel: HTMLElement, flow: PlayFlow, round: RoundRecord, waiting: boolean): void {
  const r = flow.results(round, waiting);
  // Waiting doesn't build the panel again, so the animation plays once.
  const key = JSON.stringify(['results', { ...r, waiting: undefined }]);
  rebuild(panel, key, () => {
    const outcome = r.outcome.toLowerCase().replace(' ', '-');
    panel.className = `panel results outcome-${outcome}`;
    const { stage, parts } = build(r, flow);
    if (waiting) {
      // A page that comes to the results later sees how they end, already faded.
      stage.classList.add('settled');
      stage.style.opacity = String(FADED);
    } else {
      // Opaque while they play in, then faded, so the board shows through while the person shops.
      stage.animate([{ opacity: 1 }, { opacity: FADED }], { delay: FADE_AT, duration: FADE_MS, easing: 'ease-in-out', fill: 'forwards' });
      // With reduced motion they show how they end, without the entrance, the sparks or the coins.
      if (!reducedMotion.matches) {
        prepare(parts, r.change);
        requestAnimationFrame(() => animate(panel, key, stage, parts, r));
      }
    }
    return [stage];
  });
  const waitingNote = panel.querySelector<HTMLElement>('.waiting');
  if (waitingNote !== null) show(waitingNote, r.waiting);
}

function build(r: RoundResults, flow: PlayFlow): { stage: HTMLElement; parts: Parts } {
  const { hp, gold } = r.change;
  const ring = el('span', 'hp-ring');
  ring.style.setProperty('--hp', String(hpPercent(hp.after)));
  const flash = el('span', 'hp-flash');
  const emblem = el('div', 'hp-emblem', ring, icon('hp'), flash);
  const hpNumber = el('span', 'hp-number', String(hp.after));
  const lost = hp.before - hp.after;
  const float = lost > 0 ? el('span', 'hp-change', `−${lost}`) : null;
  const hero = el('div', 'result-hp', float, emblem, el('div', 'hp-text', el('span', 'label', 'Health'), hpNumber));

  let bottom: HTMLElement;
  let sources: HTMLElement[] = [];
  let bag: HTMLElement | null = null;
  let purse: HTMLElement | null = null;
  let gained: HTMLElement | null = null;
  if (gold === null) {
    const place = r.knockedOut ?? flow.state?.me.placement ?? null;
    bottom = el('p', 'result-out', icon('knockout'), place === null ? 'You are out of the game.' : `You are out, in ${ordinal(place)} place.`);
  } else {
    const total = gold.lines.reduce((sum, line) => sum + line.amount, 0);
    sources = gold.lines.map(sourceChip);
    bag = el('span', 'bag', icon('gold'));
    purse = el('span', 'purse-gold', String(gold.from + total));
    gained = el('span', 'purse-gained', `+${total} gold`);
    // The components the forge of Erebor made, paid with the gold: its anvil, and each component's chip and name.
    const forged =
      gold.forged.length === 0
        ? null
        : el('div', 'source source-forge', icon('forge'), el('span', 'name', 'Forged'), ...gold.forged.map((id) => el('span', 'forged-item', itemChip(id, 'sm'), ITEMS[id].name)));
    bottom = el(
      'div',
      'result-gold',
      sources.length === 0 ? el('div', 'sources', el('p', 'result-none', 'No gold this round.'), forged) : el('div', 'sources', ...sources, forged),
      el('div', 'purse', bag, el('span', 'purse-text', purse, gained)),
    );
  }

  const title = el('h2', 'outcome', r.outcome);
  title.dataset.text = r.outcome;
  const stage = el(
    'div',
    'result-stage',
    el('span', 'result-aura'),
    r.outcome === 'Victory' ? el('span', 'result-rays') : null,
    el(
      'div',
      'result-head',
      el('p', 'eyebrow', icon(ROUND_ICONS[r.type]), `Round ${r.stage}-${r.round} · ${ROUND_NAMES[r.type]}`),
      title,
      el('div', 'result-rule', el('span', 'line'), el('span', 'outcome-icon', icon(OUTCOME_ICONS[r.outcome])), el('span', 'line')),
    ),
    el('div', 'result-body', r.victor === null ? null : victorBlock(r.victor, r, flow), hero, bottom),
    r.unshown ? el('p', 'result-unshown', icon('alert'), "This page played your fight out differently from the server, so it wasn't shown. Reload the page to update it.") : null,
    el('p', 'waiting', icon('timer'), 'Waiting for the others…'),
  );
  return { stage, parts: { title, emblem, ring, flash, hp: hpNumber, float, sources, bag, purse, gained } };
}

/** Who beat the person: their strongest unit left standing over a dark vortex, taunting, with the opponent's name under it. */
function victorBlock(victor: Victor, r: RoundResults, flow: PlayFlow): HTMLElement {
  const { unit } = victor;
  const url = unit !== null && isRosterUnit(unit.unitId) ? portraitUrl(unit.unitId as UnitId) : null;
  let face: HTMLElement;
  if (url !== null) {
    const image = el('img', 'victor-art');
    image.src = url;
    image.alt = '';
    face = image;
  } else face = el('span', 'victor-art victor-icon', icon(ROUND_ICONS[r.type]));
  const name = victor.seat !== null ? flow.seatName(victor.seat) : unit !== null ? displayName(unit.unitId) : 'Monsters';
  return el(
    'div',
    'result-victor',
    el('span', 'victor-vortex'),
    el('span', 'victor-portrait', face, unit === null ? null : el('span', 'victor-stars', '★'.repeat(unit.star))),
    el('span', 'victor-taunt', TAUNTS[(r.stage * 7 + r.round) % TAUNTS.length]!),
    el('span', 'victor-name', name),
  );
}

function sourceChip(line: IncomeLine): HTMLElement {
  const chip = el('div', `source source-${line.source}`, icon(SOURCE_ICONS[line.source]), el('span', 'name', line.label), el('span', 'amount', `+${line.amount}`));
  setTip(chip, textTip(`${line.label} · +${line.amount} gold`, ...(line.detail === null ? [] : [line.detail])));
  return chip;
}

const hpPercent = (hp: number) => Math.max(0, Math.min(100, (hp / PLAYER.startingHp) * 100));

// The animation

/** Sets the panel to how the animation starts: HP before the hit, nothing earned yet. */
function prepare(parts: Parts, { hp, gold }: RoundChange): void {
  parts.hp.textContent = String(hp.before);
  parts.ring.style.setProperty('--hp', String(hpPercent(hp.before)));
  if (parts.float !== null) parts.float.style.opacity = '0';
  for (const source of parts.sources) source.style.opacity = '0';
  if (parts.purse !== null) parts.purse.textContent = String(gold?.from ?? 0);
  if (parts.gained !== null) parts.gained.textContent = '+0 gold';
}

/**
 * Plays the results in: the outcome's title lands (CSS) with its sparks or embers, the HP takes its
 * hit, shaking and shedding shards as its ring shrinks, then one coin per gold flies from where it
 * came from into the purse, which counts up as they land, each with its sound.
 * It stops if the panel is built again.
 */
function animate(panel: HTMLElement, key: string, stage: HTMLElement, parts: Parts, r: RoundResults): void {
  const alive = () => panel.isConnected && panel.dataset.key === key;
  const at = (ms: number, fn: () => void) => setTimeout(() => alive() && fn(), ms);
  const { hp, gold } = r.change;

  if (r.outcome === 'Victory') at(TITLE_LANDS.victory, () => sparks(stage, parts.title));
  else if (r.outcome === 'Defeat') at(TITLE_LANDS.defeat, () => embers(stage, parts.title));
  else at(TITLE_LANDS.other, () => parts.title.classList.add('landed'));

  const lost = hp.before - hp.after;
  let held = gold?.from ?? 0;

  at(HIT_AT, () => {
    if (lost > 0 && parts.float !== null) {
      cue('hurt');
      parts.flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
      parts.emblem.animate(
        [
          { transform: 'none' },
          { transform: 'translate(-6px, 2px) rotate(-6deg)' },
          { transform: 'translate(5px, -2px) rotate(5deg)' },
          { transform: 'translate(-2px, 0)' },
          { transform: 'none' },
        ],
        { duration: 360 },
      );
      shards(parts.emblem);
      // The HP lost, in big red figures beside the heart, slams in.
      parts.float.animate(
        [
          { opacity: 0, transform: 'scale(2.2) rotate(-8deg)' },
          { opacity: 1, transform: 'scale(0.9) rotate(2deg)', offset: 0.45 },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' },
      );
      tween(650, alive, (t) => {
        const now = hp.before - lost * t;
        parts.hp.textContent = String(Math.round(now));
        parts.ring.style.setProperty('--hp', String(hpPercent(now)));
      });
    } else {
      parts.emblem.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 500 });
    }
  });

  if (gold === null || parts.bag === null) return;
  const coins = coinValues(gold.lines.map((l) => l.amount));
  const every = Math.max(45, Math.min(110, COIN_STREAM_MS / Math.max(1, coins.flat().length)));
  let launched = 0;
  const start = lost > 0 ? COINS_AT.hurt : COINS_AT.unhurt;
  coins.forEach((values, i) => {
    const source = parts.sources[i]!;
    values.forEach((value, k) => {
      const last = k === values.length - 1;
      at(start + launched++ * every, () => {
        if (k === 0) {
          source.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'scale(1)' }], {
            duration: 260,
            easing: 'cubic-bezier(.2,.8,.2,1)',
            fill: 'forwards',
          });
          source.classList.add('giving');
        }
        fly(stage, source, parts.bag!, k, () => {
          if (!alive()) return;
          held += value;
          cue('coin');
          parts.purse!.textContent = String(held);
          parts.gained!.textContent = `+${held - gold.from} gold`;
          parts.bag!.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 160 });
          if (last) source.classList.remove('giving');
        });
      });
    });
  });
}

/** A coin from a source to the purse, on an arc; `k` varies the arc's height. */
function fly(stage: HTMLElement, from: HTMLElement, to: HTMLElement, k: number, landed: () => void): void {
  const box = stage.getBoundingClientRect();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2 - box.left - 9;
  const y0 = a.top + 6 - box.top;
  const x1 = b.left + b.width / 2 - box.left - 9;
  const y1 = b.top + b.height / 2 - box.top - 9;
  const lift = 50 + (k % 3) * 14;
  const coin = el('span', 'flying-coin', icon('coin'));
  stage.append(coin);
  coin
    .animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - lift}px) scale(1.1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x1}px, ${y1}px) scale(.8)`, opacity: 1 },
      ],
      { duration: COIN_FLIGHT_MS, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
    )
    .finished.then(
      () => {
        coin.remove();
        landed();
      },
      () => coin.remove(),
    );
}

/** Where a particle starts in the stage, from a point in an element's box given as fractions of its size. */
function pointIn(stage: HTMLElement, of: HTMLElement, fx: number, fy: number): { x: number; y: number } {
  const box = stage.getBoundingClientRect();
  const r = of.getBoundingClientRect();
  return { x: r.left - box.left + r.width * fx, y: r.top - box.top + r.height * fy };
}

/** A particle in the stage that plays its keyframes once and goes. */
function particle(stage: HTMLElement, className: string, keyframes: Keyframe[], options: KeyframeAnimationOptions): void {
  const bit = el('span', className);
  stage.append(bit);
  bit.animate(keyframes, { fill: 'both', ...options }).finished.then(
    () => bit.remove(),
    () => bit.remove(),
  );
}

/** A Victory's sparks: they burst from the title as it lands, while a glint runs across it. */
function sparks(stage: HTMLElement, title: HTMLElement): void {
  title.classList.add('landed');
  const count = 18;
  for (let i = 0; i < count; i++) {
    const from = pointIn(stage, title, 0.1 + (0.8 * i) / (count - 1), 0.5);
    const angle = -Math.PI / 2 + (i / (count - 1) - 0.5) * 2.6 + ((i * 7) % 5) * 0.05;
    const reach = 46 + ((i * 13) % 5) * 16;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    const size = 0.6 + ((i * 5) % 4) * 0.25;
    particle(
      stage,
      'result-spark',
      [
        { transform: `translate(${from.x}px, ${from.y}px) scale(${size}) rotate(0)`, opacity: 1 },
        { transform: `translate(${from.x + dx}px, ${from.y + dy}px) scale(${size * 0.9}) rotate(180deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${from.x + dx * 1.15}px, ${from.y + dy * 1.15 + 18}px) scale(0) rotate(240deg)`, opacity: 0 },
      ],
      { duration: 900 + (i % 4) * 120, easing: 'cubic-bezier(.15,.7,.3,1)', delay: (i % 3) * 30 },
    );
  }
}

/** A Defeat's embers: they scatter from under the title as it slams down, and drift away falling. */
function embers(stage: HTMLElement, title: HTMLElement): void {
  title.classList.add('landed');
  const count = 16;
  for (let i = 0; i < count; i++) {
    const from = pointIn(stage, title, 0.08 + (0.84 * i) / (count - 1), 0.85);
    const side = from.x < pointIn(stage, title, 0.5, 0).x ? -1 : 1;
    const dx = side * (20 + ((i * 11) % 6) * 9);
    const rise = -(14 + ((i * 7) % 4) * 8);
    const fall = 40 + ((i * 5) % 5) * 14;
    particle(
      stage,
      'result-ember',
      [
        { transform: `translate(${from.x}px, ${from.y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${from.x + dx * 0.6}px, ${from.y + rise}px) scale(.9)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${from.x + dx}px, ${from.y + fall}px) scale(.3)`, opacity: 0 },
      ],
      { duration: 1100 + (i % 4) * 150, easing: 'cubic-bezier(.2,.6,.4,1)', delay: (i % 4) * 25 },
    );
  }
}

/** Shards that burst from the HP's emblem as it takes the hit. */
function shards(emblem: HTMLElement): void {
  const count = 10;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const reach = 60 + (i % 3) * 18;
    const shard = el('span', 'hp-shard');
    emblem.append(shard);
    shard
      .animate(
        [
          { transform: 'translate(0, 0) rotate(0)', opacity: 1 },
          { transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach + 20}px) rotate(${200 + i * 40}deg)`, opacity: 0 },
        ],
        { duration: 650, easing: 'cubic-bezier(.15,.7,.3,1)' },
      )
      .finished.then(
        () => shard.remove(),
        () => shard.remove(),
      );
  }
}

/** Calls `step` each frame for `ms` milliseconds with eased progress from 0 to 1, while `alive`. */
function tween(ms: number, alive: () => boolean, step: (t: number) => void): void {
  const start = performance.now();
  const frame = (now: number) => {
    if (!alive()) return;
    const t = Math.min(1, (now - start) / ms);
    step(1 - (1 - t) ** 3);
    if (t < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
