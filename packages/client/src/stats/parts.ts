import { el } from '../ui/dom.js';
import { stepOf, type Column } from './rows.js';

type Content = Node | string;

export function tile(label: string, value: string, note = ''): HTMLElement {
  return el('div', 'tile', el('span', 'tile-label', label), el('b', 'tile-value', value), note === '' ? null : el('span', 'tile-note', note));
}

export const tiles = (...children: HTMLElement[]) => el('section', 'tiles', ...children);

export function card(title: string, note: string, ...children: Content[]): HTMLElement {
  return el('section', 'card', el('h2', '', title), note === '' ? null : el('p', 'card-note', note), ...children);
}

export const nothing = (text: string) => el('p', 'nothing', text);

export function table(headings: readonly string[], rows: readonly (readonly Content[])[]): HTMLElement {
  const heading = (text: string) => {
    const cell = el('th', '', text);
    cell.scope = 'col';
    return cell;
  };
  const body = rows.map(([first, ...rest]) => {
    const name = el('th', '', first);
    name.scope = 'row';
    return el('tr', '', name, ...rest.map((value) => el('td', '', value)));
  });
  return el('div', 'table-scroll', el('table', '', el('thead', '', el('tr', '', ...headings.map(heading))), el('tbody', '', ...body)));
}

function asTable(headings: readonly string[], rows: readonly (readonly Content[])[]): HTMLElement {
  return el('details', 'as-table', el('summary', '', 'As a table'), table(headings, rows));
}

const tip = el('div', 'chart-tip');
tip.hidden = true;

export function withTip(mark: HTMLElement | SVGElement, value: string, label: string): void {
  mark.addEventListener('pointerenter', () => {
    tip.replaceChildren(el('b', '', value), ` ${label}`);
    tip.hidden = false;
    if (!tip.isConnected) document.body.append(tip);
    const box = mark.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const middle = Math.min(Math.max(box.left + box.width / 2, half + 8), document.documentElement.clientWidth - half - 8);
    tip.style.left = `${middle - half}px`;
    tip.style.top = `${box.top < 60 ? box.bottom + 8 : box.top - tip.offsetHeight - 8}px`;
  });
  mark.addEventListener('pointerleave', () => (tip.hidden = true));
}

export function hideTip(): void {
  tip.hidden = true;
}

export interface ChartWords {
  readonly of: string;
  readonly unit: readonly [one: string, more: string];
}

const counted = (value: number, [one, more]: ChartWords['unit']) => (value === 1 ? one : more);

export function columns(data: readonly Column[], { of, unit }: ChartWords): HTMLElement {
  const most = Math.max(1, ...data.map(({ value }) => value));
  const labelEvery = data.length <= 12 ? 1 : Math.ceil(data.length / 5);
  const plot = el('div', 'columns');
  plot.setAttribute('aria-hidden', 'true');
  data.forEach(({ label, value }, i) => {
    const bar = el('i');
    bar.style.height = `${(100 * value) / most}%`;
    const shown = data.length <= 12 && value > 0;
    const slot = el('div', 'column', el('div', 'column-plot', shown ? el('span', 'column-value', String(value)) : null, bar), el('span', 'column-label', i % labelEvery === 0 ? label : ''));
    withTip(slot, String(value), `${counted(value, unit)}, ${label}`);
    plot.append(slot);
  });
  const top = data.length > 12 ? el('span', 'columns-top', String(most)) : null;
  return el('div', 'chart', top, plot, asTable([of, capital(unit[1])], data.map(({ label, value }) => [label, String(value)])));
}

export function bars(data: readonly Column[], { of, unit }: ChartWords): HTMLElement {
  const most = Math.max(1, ...data.map(({ value }) => value));
  const rows = data.map(({ label, value }) => {
    const bar = el('i');
    bar.style.width = `${(100 * value) / most}%`;
    const name = el('th', '', label);
    name.scope = 'row';
    return el('tr', '', name, el('td', 'bar-cell', el('span', 'bar', bar), el('span', 'bar-value', String(value))));
  });
  const caption = el('caption', 'hidden-label', `${capital(unit[1])} by ${of.toLowerCase()}`);
  return el('table', 'bars', caption, el('tbody', '', ...rows));
}

const HEAT_STEPS = 5;

export function heatmap(names: readonly string[], grid: readonly (readonly number[])[], { of, unit }: ChartWords): HTMLElement {
  const most = Math.max(1, ...grid.flat());
  const hour = (at: number) => `${String(at).padStart(2, '0')}:00`;
  const head = el('tr', '', el('td'), ...grid[0]!.map((_, at) => {
    const cell = el('th', '', at % 3 === 0 ? String(at) : '');
    cell.scope = 'col';
    cell.setAttribute('aria-label', hour(at));
    return cell;
  }));
  const rows = grid.map((values, i) => {
    const name = el('th', '', names[i]!);
    name.scope = 'row';
    return el('tr', '', name, ...values.map((value, at) => {
      const cell = el('td', `heat heat-${stepOf(value, most, HEAT_STEPS)}`, el('span', '', value === 0 ? '' : String(value)));
      withTip(cell, String(value), `${counted(value, unit)}, ${names[i]!} ${hour(at)}`);
      return cell;
    }));
  });
  const caption = el('caption', 'hidden-label', of);
  return el('div', 'table-scroll', el('table', 'heatmap', caption, el('thead', '', head), el('tbody', '', ...rows)));
}

export interface Line {
  readonly name: string;
  readonly look: 'people' | 'bots';
  readonly values: readonly (number | null)[];
}

const WIDTH = 320;
const HEIGHT = 150;
const EDGE = { left: 34, right: 56, top: 12, bottom: 24 };

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, text = ''): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.textContent = text;
  return element;
}

export function lines(labels: readonly string[], all: readonly Line[], digits: number): HTMLElement {
  const drawn = all.filter(({ values }) => values.some((value) => value !== null));
  const most = niceTop(Math.max(1, ...drawn.flatMap(({ values }) => values.map((value) => value ?? 0))));
  const x = (i: number) => EDGE.left + (labels.length === 1 ? 0.5 : i / (labels.length - 1)) * (WIDTH - EDGE.left - EDGE.right);
  const y = (value: number) => HEIGHT - EDGE.bottom - (value / most) * (HEIGHT - EDGE.top - EDGE.bottom);
  const plot = svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: 'lines', 'aria-hidden': 'true' });
  for (const value of [0, most / 2, most]) {
    plot.append(svg('line', { x1: EDGE.left, x2: WIDTH - EDGE.right, y1: y(value), y2: y(value), class: 'grid' }));
    plot.append(svg('text', { x: EDGE.left - 6, y: y(value) + 4, class: 'tick', 'text-anchor': 'end' }, String(value)));
  }
  labels.forEach((label, i) => plot.append(svg('text', { x: x(i), y: HEIGHT - 6, class: 'tick', 'text-anchor': 'middle' }, label)));
  const ends: { at: number; text: SVGTextElement }[] = [];
  for (const { name, look, values } of [...drawn].reverse()) {
    const points = values.flatMap((value, i) => (value === null ? [] : [{ i, value }]));
    plot.append(svg('polyline', { points: points.map(({ i, value }) => `${x(i)},${y(value)}`).join(' '), class: `line ${look}` }));
    const last = points.at(-1)!;
    for (const { i, value } of points) plot.append(svg('circle', { cx: x(i), cy: y(value), r: 4, class: `dot ${look}` }));
    ends.push({ at: y(last.value), text: svg('text', { x: x(last.i) + 9, y: y(last.value) + 4, class: 'end' }, name) });
  }
  ends.sort((a, b) => a.at - b.at);
  ends.forEach((end, i) => {
    const above = ends[i - 1];
    if (above !== undefined && end.at - above.at < 13) end.at = above.at + 13;
    end.text.setAttribute('y', String(end.at + 4));
    plot.append(end.text);
  });
  labels.forEach((label, i) => {
    const half = labels.length === 1 ? 40 : (x(1) - x(0)) / 2;
    const area = svg('rect', { x: x(i) - half, y: 0, width: 2 * half, height: HEIGHT, class: 'hit' });
    const read = drawn.flatMap(({ name, values }) => (values[i] == null ? [] : [`${name.toLowerCase()} ${values[i].toFixed(digits)}`]));
    withTip(area, `Stage ${label}`, read.join(', '));
    plot.append(area);
  });
  const rows = labels.map((label, i) => [label, ...drawn.map(({ values }) => (values[i] == null ? '–' : values[i].toFixed(digits)))]);
  return el('div', 'chart', plot, asTable(['Stage', ...drawn.map(({ name }) => name)], rows));
}

function niceTop(value: number): number {
  return [2, 4, 6, 8, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200].find((top) => top >= value) ?? Math.ceil(value / 100) * 100;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
