import { ITEMS, PLAYER, type UnitId } from '@lotr-tactics/sim';
import type { RoundRecord } from '@lotr-tactics/server';
import { coinValues } from '../coins.js';
import type { PlayFlow, RoundResults } from '../flow.js';
import { ordinal } from '../standings.js';
import type { IncomeLine, IncomeSource, RoundChange } from '../round-change.js';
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

const OUTCOME_ICONS: Readonly<Record<RoundResults['outcome'], IconName>> = { Victory: 'trophy', Defeat: 'knockout', Draw: 'pvp' };
const SOURCE_ICONS: Readonly<Record<IncomeSource, IconName>> = {
  win: 'trophy',
  winStreak: 'streak-win',
  lossStreak: 'streak-loss',
  loot: 'pve',
  rings: 'ring-of-power',
  interest: 'level-up',
  base: 'coin',
};

const TAUNTS = ['Ha!', 'Too slow!', 'Is that all?', 'Begone!', 'Run along!', 'Next!', 'Flee, fool!'] as const;

const TITLE_LANDS = { victory: 380, defeat: 340, other: 300 } as const;
const HIT_AT = 650;
const COINS_AT = { hurt: 1350, unhurt: 1050 } as const;
const COIN_STREAM_MS = 1200;
const COIN_FLIGHT_MS = 520;
const FADE_AT = 4500;
const FADE_MS = 1000;
const FADED: Keyframe = { opacity: 0, visibility: 'hidden' };

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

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
  const key = JSON.stringify(['results', { ...r, waiting: undefined }]);
  rebuild(panel, key, () => {
    const outcome = r.outcome.toLowerCase();
    panel.className = `panel results outcome-${outcome}`;
    const { stage, notes, parts } = build(r, flow);
    if (waiting) {
      stage.classList.add('settled');
      stage.style.opacity = '0';
      stage.style.visibility = 'hidden';
    } else {
      stage.animate([{ opacity: 1, visibility: 'visible' }, FADED], { delay: FADE_AT, duration: FADE_MS, easing: 'ease-in-out', fill: 'forwards' });
      if (!reducedMotion.matches) {
        prepare(parts, r.change);
        requestAnimationFrame(() => animate(panel, key, stage, parts, r));
      }
    }
    return [stage, ...notes];
  });
  const waitingNote = panel.querySelector<HTMLElement>('.waiting');
  if (waitingNote !== null) show(waitingNote, r.waiting);
}

function build(r: RoundResults, flow: PlayFlow): { stage: HTMLElement; notes: HTMLElement[]; parts: Parts } {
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
  );
  const notes = [
    r.unshown ? el('p', 'result-unshown', icon('alert'), "This page played your fight out differently from the server, so it wasn't shown. Reload the page to update it.") : null,
    el('p', 'waiting', icon('timer'), 'Waiting for the others…'),
  ].filter((note) => note !== null);
  return { stage, notes, parts: { title, emblem, ring, flash, hp: hpNumber, float, sources, bag, purse, gained } };
}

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

function prepare(parts: Parts, { hp, gold }: RoundChange): void {
  parts.hp.textContent = String(hp.before);
  parts.ring.style.setProperty('--hp', String(hpPercent(hp.before)));
  if (parts.float !== null) parts.float.style.opacity = '0';
  for (const source of parts.sources) source.style.opacity = '0';
  if (parts.purse !== null) parts.purse.textContent = String(gold?.from ?? 0);
  if (parts.gained !== null) parts.gained.textContent = '+0 gold';
}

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

function pointIn(stage: HTMLElement, of: HTMLElement, fx: number, fy: number): { x: number; y: number } {
  const box = stage.getBoundingClientRect();
  const r = of.getBoundingClientRect();
  return { x: r.left - box.left + r.width * fx, y: r.top - box.top + r.height * fy };
}

function particle(stage: HTMLElement, className: string, keyframes: Keyframe[], options: KeyframeAnimationOptions): void {
  const bit = el('span', className);
  stage.append(bit);
  bit.animate(keyframes, { fill: 'both', ...options }).finished.then(
    () => bit.remove(),
    () => bit.remove(),
  );
}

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
