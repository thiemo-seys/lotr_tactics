// The fight viewer page: controls, URL state and the frame loop (docs/viewer-spec.md section 6).

import { LAST_TICK, OVERTIME_START_TICK, TICKS_PER_SECOND, createCombat, type CombatEvent, type CombatInput } from '@lotr-tactics/sim';
import { TIMERS } from '@lotr-tactics/server';
import { BOARD_GROUPS, boardLabel, fightBoards, isBoardChoice, type BoardChoice } from './boards.js';
import { linkNote, readFightLink, type LinkedFight } from './fight-link.js';
import { describe, logClass } from './log.js';
import { Playback } from './playback.js';
import { FightScene } from './scene.js';
import { ambienceButton } from './ui/ambience-choice.js';
import { arenaSelect, savedArena } from './ui/arena-choice.js';
import { el, fillIcons, icon, rebuild, setText, show, toggle } from './ui/dom.js';
import { fighterTip } from './tips.js';
import { frameCapButton } from './ui/frame-cap.js';
import { fightRows } from './perf-rows.js';
import { MeterPanel } from './ui/meter.js';
import { PerfPanel } from './ui/perf-panel.js';
import { perfSwitch } from './ui/perf-switch.js';
import { tipCard } from './ui/tip-card.js';
import { hoverUnits } from './ui/unit-hover.js';
import { displayName } from './units.js';
import { initTooltips, setTip, updateTip } from './ui/tooltip.js';
import { installErrorReports } from './ui/error-panel.js';
import { pageReport } from './report.js';
import './style.css';

interface Settings {
  readonly a: BoardChoice;
  readonly b: BoardChoice;
  readonly seed: number;
  readonly stage: number;
  /** Each team's breeding pits stacks (section 6, Pits). */
  readonly pitsA: number;
  readonly pitsB: number;
}

const DEFAULTS: Settings = { a: 'full', b: 'traits', seed: 1, stage: 2, pitsA: 0, pitsB: 0 };

/** Lines kept in the event log. */
const LOG_LIMIT = 1000;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// Errors the page doesn't catch become reports, with the fight on screen (section 6, Errors).
installErrorReports((error, page) =>
  pageReport({
    source: 'viewer',
    version: __APP_VERSION__,
    page,
    error,
    // A fight from a link is in the page's URL already.
    known: { fight: linked === null ? settings : { link: linked.version }, tick: playback.combat.tick },
  }),
);
fillIcons(document);
initTooltips(tipCard);
const boardA = element<HTMLSelectElement>('board-a');
const boardB = element<HTMLSelectElement>('board-b');
const seedInput = element<HTMLInputElement>('seed');
const stageInput = element<HTMLInputElement>('stage');
const pitsInputs = { A: element<HTMLInputElement>('pits-a'), B: element<HTMLInputElement>('pits-b') };
const playButton = element<HTMLButtonElement>('play');
const speedControl = element<HTMLFieldSetElement>('speed');
const clock = element('clock');
const tickText = clock.querySelector('.tick .value') as HTMLElement;
const timeText = clock.querySelector('.time') as HTMLElement;
const overtime = clock.querySelector('.overtime') as HTMLElement;
const banner = element('banner');
const log = element('log');
const logButton = element('toggle-log');
// The viewer takes no side, so the meter has its own switch between the teams.
const meter = new MeterPanel(element('meter'), element('toggle-meter'), true);
const frameCap = frameCapButton(element('frame-cap'));

for (const select of [boardA, boardB]) {
  for (const { label, choices } of BOARD_GROUPS) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const choice of choices) group.append(new Option(boardLabel(choice), choice));
    select.append(group);
  }
}
const scene = new FightScene(element('view'), 'board', savedArena());
arenaSelect(element<HTMLSelectElement>('arena'), scene);
ambienceButton(element('ambience'), scene);
// The performance stats, while the person has them on (section 6, Performance stats).
const perf = new PerfPanel(document.querySelector('main')!, scene, frameCap, {
  page: 'viewer',
  game: () => fightRows(playback, false),
  extra: () => ({ fight: linked === null ? settings : { link: linked.version } }),
});
perfSwitch(element('perf-stats'), perf);
let settings = readSettings();
// A fight from a link the play page copied, played instead of the boards chosen above until New
// fight (section 6, Fight links).
const link = readFightLink(new URLSearchParams(location.hash.slice(1)));
let linked: LinkedFight | null = link !== null && 'input' in link ? link : null;
showLink(link);
/** The fight's input, for its units' cards. */
let input: CombatInput = { seed: 0, stage: 1, teams: { A: [], B: [] } };
showSettings(settings);
let playback = start();
hoverUnits(element('view'), scene, (pick) => {
  const unit = pick.kind === 'fight' ? playback.combat.state.units[pick.id] : undefined;
  return unit?.alive === true ? fighterTip(unit, displayName(unit.unitId), playback.combat.events, playback.starts.get(unit.id), input) : null;
});

element('new-fight').addEventListener('click', () => {
  settings = {
    a: isBoardChoice(boardA.value) ? boardA.value : DEFAULTS.a,
    b: isBoardChoice(boardB.value) ? boardB.value : DEFAULTS.b,
    seed: toInteger(seedInput.value, DEFAULTS.seed),
    stage: Math.max(1, toInteger(stageInput.value, DEFAULTS.stage)),
    pitsA: Math.max(0, toInteger(pitsInputs.A.value, 0)),
    pitsB: Math.max(0, toInteger(pitsInputs.B.value, 0)),
  };
  linked = null;
  showLink(null);
  showSettings(settings);
  history.replaceState(null, '', `#${settingsHash(settings)}`);
  playback = start();
});
element('restart').addEventListener('click', () => (playback = start()));
playButton.addEventListener('click', togglePlay);
element('step').addEventListener('click', stepOnce);
speedControl.addEventListener('change', () => (playback.speed = speed()));
// A speed picked with the mouse doesn't keep the keyboard, so Space and ArrowRight still pause and
// step; from the keyboard (a click with no detail), the arrows go on choosing the speed.
speedControl.addEventListener('click', (event) => {
  if (event.detail > 0 && event.target instanceof HTMLInputElement) event.target.blur();
});
logButton.addEventListener('click', () => {
  log.hidden = !log.hidden;
  logButton.setAttribute('aria-pressed', String(!log.hidden));
});
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.key === ' ') {
    event.preventDefault();
    togglePlay();
  } else if (event.key === 'ArrowRight' || event.key === '.') {
    stepOnce();
  }
});

let last = performance.now();
requestAnimationFrame(function frame(now) {
  // With the cap on, the frames in between are skipped, and the next one run counts their time.
  if (!frameCap.due(now)) {
    requestAnimationFrame(frame);
    return;
  }
  perf.begin(now);
  // A long pause, such as a background tab, shouldn't fast-forward the fight.
  const seconds = Math.min((now - last) / 1000, 0.1);
  last = now;
  const events = playback.advance(seconds);
  perf.lap('Fight');
  appendLog(playback, events);
  showClock();
  meter.render({ events: playback.combat.events, team: 'A' });
  perf.lap('Page');
  perf.draw('Scene');
  updateTip();
  perf.lap('Tooltip');
  perf.end(now);
  requestAnimationFrame(frame);
});

function start(): Playback {
  input = linked?.input ?? { seed: settings.seed, stage: settings.stage, teams: fightBoards(settings.a, settings.b, settings.seed), pits: { A: settings.pitsA, B: settings.pitsB } };
  // The same lead-in as the play page's, so a fight starts as it would in a game.
  const next = new Playback(createCombat(input), TIMERS.fightLead);
  next.speed = speed();
  showPlaying(true);
  scene.show(next);
  log.replaceChildren();
  appendLog(next, next.combat.events);
  return next;
}

function togglePlay(): void {
  playback.playing = !playback.playing;
  showPlaying(playback.playing);
}

function stepOnce(): void {
  playback.playing = false;
  showPlaying(false);
  appendLog(playback, playback.step());
  showClock();
}

/** The play button shows pause while playing, and play while paused. */
function showPlaying(playing: boolean): void {
  toggle(playButton, 'playing', playing);
  playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play');
}

/** The speed picked in the speed control. */
function speed(): number {
  const checked = speedControl.querySelector<HTMLInputElement>('input:checked');
  return checked === null ? 1 : Number(checked.value);
}

/** The fight and tick the clock and banner last showed, so a frame without a new tick writes nothing. */
let clockFight: Playback | null = null;
let clockTick = -1;

function showClock(): void {
  const { tick } = playback.combat;
  if (playback === clockFight && tick === clockTick) return;
  clockFight = playback;
  clockTick = tick;
  setText(tickText, `Tick ${tick} / ${LAST_TICK}`);
  setText(timeText, `${(tick / TICKS_PER_SECOND).toFixed(1)} s`);
  show(overtime, tick >= OVERTIME_START_TICK);
  const over = playback.combat.isOver();
  show(banner, over);
  if (over) {
    const { outcome, finalTick } = playback.combat.result();
    rebuild(banner, `${outcome}-${finalTick}`, () => {
      // The viewer takes no side: either team's win is a win.
      banner.className = `outcome-banner ${outcome === 'draw' ? 'draw' : 'victory'}`;
      return [
        el('span', 'banner-line'),
        icon(outcome === 'draw' ? 'pvp' : 'trophy'),
        el('span', 'banner-text', outcome === 'draw' ? 'Draw' : `Team ${outcome} wins`),
        el('span', 'sub', `tick ${finalTick}`),
        el('span', 'banner-line'),
      ];
    });
  }
}

function appendLog(from: Playback, events: readonly CombatEvent[]): void {
  if (events.length === 0) return;
  const units = from.combat.state.units;
  for (const event of events) {
    const text = describe(event, units, from.combat.events);
    if (text === null) continue;
    const line = document.createElement('div');
    line.className = logClass(event);
    line.textContent = text;
    log.append(line);
  }
  while (log.childElementCount > LOG_LIMIT) log.firstElementChild!.remove();
  log.scrollTop = log.scrollHeight;
}

function readSettings(): Settings {
  const params = new URLSearchParams(location.hash.slice(1));
  const a = params.get('a') ?? '';
  const b = params.get('b') ?? '';
  return {
    a: isBoardChoice(a) ? a : DEFAULTS.a,
    b: isBoardChoice(b) ? b : DEFAULTS.b,
    seed: toInteger(params.get('seed'), DEFAULTS.seed),
    stage: Math.max(1, toInteger(params.get('stage'), DEFAULTS.stage)),
    pitsA: Math.max(0, toInteger(params.get('pitsA'), 0)),
    pitsB: Math.max(0, toInteger(params.get('pitsB'), 0)),
  };
}

/** The settings as the page's hash, the Pits fields only when they aren't 0. */
function settingsHash({ a, b, seed, stage, pitsA, pitsB }: Settings): URLSearchParams {
  const params = new URLSearchParams({ a, b, seed: String(seed), stage: String(stage) });
  if (pitsA > 0) params.set('pitsA', String(pitsA));
  if (pitsB > 0) params.set('pitsB', String(pitsB));
  return params;
}

function showSettings({ a, b, seed, stage, pitsA, pitsB }: Settings): void {
  boardA.value = a;
  boardB.value = b;
  // A linked fight's seed and stage, so New fight can play the chosen boards in its conditions.
  seedInput.value = String(linked?.input.seed ?? seed);
  stageInput.value = String(linked?.input.stage ?? stage);
  pitsInputs.A.value = String(linked?.input.pits?.A ?? pitsA);
  pitsInputs.B.value = String(linked?.input.pits?.B ?? pitsB);
}

/** Where the fight on screen came from, if a link: a game, an older version's game, or a link that is broken. */
function showLink(from: ReturnType<typeof readFightLink>): void {
  const note = element('linked');
  const shown = linkNote(from, __APP_VERSION__);
  show(note, shown !== null);
  if (shown === null) return;
  setText(note.querySelector('.label')!, shown.text);
  toggle(note, 'broken', shown.tone === 'broken');
  toggle(note, 'older', shown.tone === 'older');
  note.setAttribute('aria-label', shown.text);
  // Where the top bar is too narrow for the note's label, as for the brand's, the tip says it.
  const narrow = matchMedia('(max-width: 1500px)');
  setTip(note, () => {
    const body = shown.tip === null ? undefined : [{ text: shown.tip.text, bad: shown.tone === 'broken' }];
    if (narrow.matches) return { title: shown.tip?.title ?? shown.text, body };
    return shown.tip === null ? null : { title: shown.tip.title, body };
  });
}

/** A 32-bit integer from user input, or the fallback. */
function toInteger(value: string | null, fallback: number): number {
  const number = Number(value);
  return value !== null && value.trim() !== '' && Number.isFinite(number) ? Math.trunc(number) | 0 : fallback;
}
