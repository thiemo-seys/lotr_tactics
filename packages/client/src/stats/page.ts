import { MAX_STATS_GAMES, type BotNumbers, type HealthRow, type PlayStats, type StatsAnswer, type UseStats } from '@lotr-tactics/server/stats';
import { el, setText, show } from '../ui/dom.js';
import BOTS from './bot-numbers.json';
import { hashOf, statsQuery, viewOf, type StatsPage, type View } from './filter.js';
import { howTheyPlay } from './how-they-play.js';
import { howTheyUse } from './how-they-use.js';
import { howWellItRuns } from './how-well-it-runs.js';
import { hideTip } from './parts.js';
import '../styles/stats.css';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const content = byId('content');
const status = byId('status');
const controls = {
  period: byId<HTMLSelectElement>('period'),
  from: byId<HTMLInputElement>('from'),
  to: byId<HTMLInputElement>('to'),
  version: byId<HTMLSelectElement>('version'),
  kind: byId<HTMLSelectElement>('kind'),
};
const pages = [...document.querySelectorAll<HTMLButtonElement>('#pages button')];

let view: View = viewOf(location.hash);
let asked = 0;

function change(changed: Partial<View>): void {
  view = { ...view, ...changed };
  history.replaceState(null, '', hashOf(view));
  void load();
}

async function load(): Promise<void> {
  const mine = ++asked;
  showControls();
  content.classList.add('loading');
  const answer = await ask(view).catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
  if (mine !== asked) return;
  content.classList.remove('loading');
  hideTip();
  if (typeof answer === 'string') {
    setText(status, answer);
    content.replaceChildren();
    return;
  }
  showVersions(answer.versions);
  const cut = answer.games > MAX_STATS_GAMES;
  setText(status, cut ? `The newest ${MAX_STATS_GAMES.toLocaleString('en')} of ${answer.games.toLocaleString('en')} games.` : '');
  content.replaceChildren(...draw(view.page, answer.stats));
}

function draw(page: StatsPage, stats: unknown): HTMLElement[] {
  if (page === 'play') return howTheyPlay(stats as PlayStats, BOTS as unknown as BotNumbers, view.section, (section) => change({ section }));
  if (page === 'use') return howTheyUse(stats as UseStats, view.kind === '');
  return howWellItRuns(stats as readonly HealthRow[]);
}

async function ask(of: View): Promise<StatsAnswer<unknown>> {
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const today = new Date().toLocaleDateString('sv');
  const response = await fetch(statsQuery(of, today, timeZone));
  if (response.ok) return (await response.json()) as StatsAnswer<unknown>;
  if (response.status === 401) throw new Error('Reload the page to give the password.');
  if (response.status === 503) throw new Error('The database can’t be reached. Games go on, and are stored once it is back.');
  if (response.status === 404) throw new Error('This server has no database or no password for the statistics (README.md, Deploying).');
  throw new Error('The server refused these filters.');
}

function showControls(): void {
  for (const button of pages) {
    if (button.dataset.page === view.page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  controls.period.value = view.period;
  controls.from.value = view.from;
  controls.to.value = view.to;
  controls.kind.value = view.kind;
  show(byId('dates'), view.period === 'custom');
}

function showVersions(versions: readonly string[]): void {
  const listed = view.version === '' || versions.includes(view.version) ? versions : [view.version, ...versions];
  const option = (value: string, text: string) => {
    const choice = el('option', '', text);
    choice.value = value;
    return choice;
  };
  controls.version.replaceChildren(option('', 'All versions'), ...listed.map((version) => option(version, version)));
  controls.version.value = view.version;
}

for (const button of pages) button.addEventListener('click', () => change({ page: button.dataset.page as StatsPage, section: '' }));
for (const [key, control] of Object.entries(controls)) control.addEventListener('change', () => change({ [key]: control.value }));
byId('filters').addEventListener('submit', (event) => event.preventDefault());
window.addEventListener('hashchange', () => {
  view = viewOf(location.hash);
  void load();
});

void load();
