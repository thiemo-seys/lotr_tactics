import type { Panel, UseStats } from '@lotr-tactics/server/stats';
import { el } from '../ui/dom.js';
import { daysAfter } from './filter.js';
import { bars, card, columns, heatmap, nothing, tile, tiles } from './parts.js';
import { WEEKDAYS, gameDays, gameLengths, hourGrid, percent, share } from './rows.js';

const GAMES = ['game', 'games'] as const;
const KIND_NAMES = { friends: 'With friends', bots: 'Bots only', first: 'First games' } as const;
const PANEL_NAMES: Record<Panel, string> = {
  compendium: 'Compendium',
  recipes: 'Recipes',
  settings: 'Settings',
  about: 'About',
  'other-board': 'Another player’s board',
  performance: 'Performance stats',
};

export function howTheyUse(stats: UseStats, everyKind: boolean): HTMLElement[] {
  const of = (part: number) => `${part} of ${stats.games}`;
  const summary = tiles(
    tile('Games', stats.games.toLocaleString('en')),
    tile('Played to the end', percent(share(stats.finished, stats.games)), of(stats.finished)),
    tile('Abandoned', percent(share(stats.abandoned, stats.games)), of(stats.abandoned)),
    tile('Ended by the server', String(stats.cutShort), 'errors and restarts'),
    tile('Median length', stats.medianSeconds === null ? '–' : `${Math.round(stats.medianSeconds / 60)} min`, 'games played to the end'),
    tile('Rounds ended with Ready', percent(stats.readyPct)),
    ...(everyKind ? [tile('Visits', stats.visits.toLocaleString('en')), tile('Visits without a game', percent(share(Math.max(0, stats.visits - stats.visitsPlayed), stats.visits)))] : []),
  );
  const panels = card('Panels opened', '', bars(stats.panels.map(({ panel, opened }) => ({ label: PANEL_NAMES[panel], value: opened })), { of: 'Panel', unit: ['time', 'times'] }));
  if (stats.games === 0) return [summary, nothing('No games with these filters.'), el('div', 'grid', panels)];
  const { by, columns: days } = gameDays(stats.days, daysAfter);
  const { leavers } = stats;
  return [
    summary,
    el(
      'div',
      'grid',
      card(by === 'day' ? 'Games a day' : 'Games a week', '', columns(days, { of: by === 'day' ? 'Day' : 'Week from', unit: GAMES })),
      card('When people play', 'In your time zone', heatmap(WEEKDAYS, hourGrid(stats.hours), { of: 'Games by weekday and hour', unit: GAMES })),
      card('Kinds of game', '', bars(stats.kinds.map(({ kind, games }) => ({ label: KIND_NAMES[kind], value: games })), { of: 'Kind', unit: GAMES })),
      card('People in a game', '', columns(stats.people.map(({ people, games }) => ({ label: String(people), value: games })), { of: 'People', unit: GAMES })),
      card('Length', 'Minutes, of games played to the end', columns(gameLengths(stats.lengths), { of: 'Minutes', unit: GAMES })),
      card(
        'Round people leave in',
        `${leavers.left} of ${leavers.seats} left early`,
        leavers.left === 0 ? nothing('Nobody left early.') : columns(leavers.rounds.map(({ stage, round, seats }) => ({ label: `${stage}-${round}`, value: seats })), { of: 'Round', unit: ['person', 'people'] }),
      ),
      panels,
    ),
  ];
}
