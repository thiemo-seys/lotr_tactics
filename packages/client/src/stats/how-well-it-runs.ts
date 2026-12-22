import type { HealthRow } from '@lotr-tactics/server/stats';
import { el } from '../ui/dom.js';
import { card, columns, nothing, table } from './parts.js';
import { FPS_LABELS, LOAD_LABELS, percent, shareWithin } from './rows.js';

const LOADED_FAST = 4;
const SMOOTH_FROM = 5;

export function howWellItRuns(rows: readonly HealthRow[]): HTMLElement[] {
  if (rows.length === 0) return [nothing('No games or visits with these filters.')];
  const versions = table(
    ['Version', 'Games', 'Broken games', 'Server errors', 'Page errors', 'Disconnects', 'Came back', 'Fights replayed differently', 'Loaded within 5 s', 'Over 55 fps'],
    rows.map((row) => [
      row.version,
      ...[row.games, row.brokenGames, row.serverErrors, row.pageErrors, row.disconnects, row.rejoins, row.mismatches].map((n) => n.toLocaleString('en')),
      percent(shareWithin(row.loads, 0, LOADED_FAST)),
      percent(shareWithin(row.fps, SMOOTH_FROM, row.fps.length)),
    ]),
  );
  const newest = rows[0]!;
  const buckets = (labels: readonly string[], values: readonly number[]) => labels.map((label, i) => ({ label, value: values[i]! }));
  const chart = (title: string, labels: readonly string[], values: readonly number[], of: string, unit: readonly [string, string]) =>
    card(title, `Version ${newest.version}`, values.every((value) => value === 0) ? nothing('Nothing measured yet.') : columns(buckets(labels, values), { of, unit }));
  return [
    versions,
    el(
      'div',
      'grid',
      chart('Loading before a first game', LOAD_LABELS, newest.loads, 'Time', ['visit', 'visits']),
      chart('Frame rate', FPS_LABELS, newest.fps, 'Frame rate', ['minute of play', 'minutes of play']),
    ),
  ];
}
