import { TRAITS, UNITS, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { BotNumbers, PlayStats } from '@lotr-tactics/server/stats';
import { itemArtUrl } from '../item-art.js';
import { TRAIT_ICONS } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { el, icon } from '../ui/dom.js';
import { comparedDamage } from './damage.js';
import { card, lines, nothing } from './parts.js';
import { FEW_SEATS, boardKey, boardName, compared, giftName, itemName, stageSeries, traitKey, traitName, unitName } from './rows.js';
import { damageTable, placingTable } from './tables.js';

const picture = (src: string | null) => {
  if (src === null) return null;
  const image = el('img', 'face');
  image.src = src;
  image.alt = '';
  image.loading = 'lazy';
  return image;
};
const unitFace = (id: string) => (id in UNITS ? picture(portraitUrl(id as UnitId)) : null);
const itemFace = (id: string) => picture(itemArtUrl(id as Parameters<typeof itemArtUrl>[0]));
const traitFace = (key: string) => {
  const id = key.split('/')[0]!;
  return id in TRAITS ? icon(TRAIT_ICONS[id as TraitId], 'face') : null;
};
const idOf = (row: { readonly id: string }) => row.id;

type Draw = (people: PlayStats, bots: PlayStats) => HTMLElement[];

const SECTIONS: readonly { readonly id: string; readonly name: string; readonly draw: Draw }[] = [
  { id: '', name: 'Units', draw: (p, b) => [placingTable({ what: 'Unit', rows: compared(p.units, b.units, idOf), nameOf: unitName, face: unitFace })] },
  {
    id: 'damage',
    name: 'Damage',
    draw: (p, b) => [
      el('p', 'legend', '1× is what bots’ units of the same cost and ★ average in the same stage.'),
      damageTable({ what: 'Unit', rows: comparedDamage(p, b), nameOf: unitName, face: unitFace }),
    ],
  },
  { id: 'traits', name: 'Traits', draw: (p, b) => [placingTable({ what: 'Trait', rows: compared(p.traits, b.traits, traitKey), nameOf: traitName, face: traitFace })] },
  { id: 'items', name: 'Items', draw: (p, b) => [placingTable({ what: 'Item', rows: compared(p.items, b.items, idOf), nameOf: itemName, face: itemFace })] },
  { id: 'rings', name: 'Rings of Power', draw: (p, b) => [placingTable({ what: 'Ring', rows: compared(p.rings, b.rings, idOf), nameOf: itemName, face: itemFace })] },
  { id: 'gifts', name: 'Gifts', draw: (p, b) => [placingTable({ what: 'Gift', rows: compared(p.gifts, b.gifts, idOf), nameOf: giftName })] },
  {
    id: 'council',
    name: 'Council',
    draw: (p, b) => [
      placingTable({ what: 'Unit picked', rows: compared(p.councilUnits, b.councilUnits, idOf), nameOf: unitName, face: unitFace }),
      placingTable({ what: 'Item picked', rows: compared(p.councilItems, b.councilItems, idOf), nameOf: itemName, face: itemFace }),
    ],
  },
  { id: 'stages', name: 'Stages', draw: stages },
  { id: 'boards', name: 'Final boards', draw: (p, b) => [boards(p, b)] },
];

export function howTheyPlay(people: PlayStats, bots: BotNumbers, section: string, choose: (section: string) => void): HTMLElement[] {
  const chosen = SECTIONS.find(({ id }) => id === section) ?? SECTIONS[0]!;
  const tabs = el(
    'nav',
    'sections',
    ...SECTIONS.map(({ id, name }) => {
      const button = el('button', '', name);
      button.type = 'button';
      if (id === chosen.id) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => choose(id));
      return button;
    }),
  );
  tabs.setAttribute('aria-label', 'How they play');
  const legend = el(
    'p',
    'legend',
    el('span', 'key people', 'People'),
    ` ${people.seats.toLocaleString('en')} seats played to the end`,
    el('span', 'key bots', 'Bots'),
    ` ${bots.games.toLocaleString('en')} games between bots, version ${bots.version}`,
    chosen.id === 'stages' ? null : el('span', 'legend-few', `few: under ${FEW_SEATS} seats, so mostly chance`),
  );
  return [tabs, legend, ...chosen.draw(people, bots.stats)];
}

function stages(people: PlayStats, bots: PlayStats): HTMLElement[] {
  if (people.stages.length === 0) return [nothing('Nobody has played a game to the end with these filters.')];
  const chart = (title: string, note: string, field: Parameters<typeof stageSeries>[2], digits: number) => {
    const series = stageSeries(people.stages, bots.stages, field);
    return card(title, note, lines(series.stages.map(String), [{ name: 'People', look: 'people', values: series.people }, { name: 'Bots', look: 'bots', values: series.bots }], digits));
  };
  return [
    el(
      'div',
      'grid',
      chart('Level', 'At the first fight of each stage', 'level', 1),
      chart('Gold', 'Unspent, at the first fight of each stage', 'gold', 1),
      chart('HP', 'At the first fight of each stage', 'hp', 0),
      chart('Rerolls', 'In the whole stage', 'rerolls', 1),
    ),
  ];
}

function boards(people: PlayStats, bots: PlayStats): HTMLElement {
  const units = new Map([...bots.boards, ...people.boards].map((group) => [boardKey(group), group.units]));
  const face = (key: string) => el('span', 'faces', ...(units.get(key) ?? []).map((id) => {
    const image = unitFace(id);
    if (image !== null) image.title = unitName(id);
    return image;
  }));
  return placingTable({ what: 'Two highest traits, with the units seen most', rows: compared(people.boards, bots.boards, boardKey), nameOf: boardName, face });
}
