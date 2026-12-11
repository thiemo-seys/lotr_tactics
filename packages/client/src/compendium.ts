// What the Compendium says (docs/game-spec.md section 12, The Compendium): the play page's book of the
// game's units, traits, items, statuses and rules, built from the sim's data through the same
// formatters as the tooltips, so its numbers are always the sim's. No Three.js or DOM, so it can be
// tested; ui/compendium.ts draws it.

import {
  ABILITIES,
  COMPONENTS,
  COPIES_PER_STAR,
  INCOME,
  ITEMS,
  MANA,
  MELEE_TEMPLATES,
  OVERTIME,
  PLAYER,
  POOL_COPIES,
  SCHEDULE,
  SHOP,
  STAGE_DAMAGE,
  STAR_PCT,
  STREAK_GOLD,
  SURVIVOR_DAMAGE,
  TIMING,
  TRAITS,
  UNITS,
  UNIT_IDS,
  XP,
  baseStats,
  type AbilityStep,
  type ComponentId,
  type Cost,
  type ItemId,
  type RoundType,
  type Star,
  type TraitId,
  type UnitId,
} from '@lotr-tactics/sim';
import type { AbilityPart } from './abilities.js';
import { STATUS_ICONS, type IconName } from './icons.js';
import { itemInfo, type ItemInfo } from './items.js';
import { ROLES, unitTip } from './tips.js';
import { TRAIT_IDS, traitInfo, type TraitInfo } from './traits.js';
import { isRosterUnit } from './units.js';

/** The Compendium's two looks, chosen in the play page's menu: the dark codex, or Lórien's light pages. */
export const BOOK_LOOKS = ['codex', 'lorien'] as const;
export type BookLook = (typeof BOOK_LOOKS)[number];

/** A saved look, or the codex for anything else, as before the person chooses. */
export function bookLookOf(saved: string | null | undefined): BookLook {
  return (BOOK_LOOKS as readonly (string | null | undefined)[]).includes(saved) ? (saved as BookLook) : 'codex';
}

export const BOOK_TABS = ['units', 'traits', 'items', 'statuses', 'rules'] as const;
export type BookTab = (typeof BOOK_TABS)[number];

export const TAB_NAMES: Readonly<Record<BookTab, string>> = { units: 'Units', traits: 'Traits', items: 'Items', statuses: 'Statuses', rules: 'Rules' };

export interface BookStat {
  readonly label: string;
  readonly value: string;
}

export interface BookUnit {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: Cost;
  readonly role: string;
  readonly traits: readonly TraitId[];
  readonly ability: { readonly name: string; readonly mana: string | null; readonly lines: readonly (readonly AbilityPart[])[] };
  /** Its stats at 1★, 2★ and 3★. */
  readonly stats: readonly [readonly BookStat[], readonly BookStat[], readonly BookStat[]];
}

/** Every roster unit, cheapest first, then by name. */
export function bookUnits(): BookUnit[] {
  return UNIT_IDS.filter(isRosterUnit)
    .map((id): BookUnit => {
      const def = UNITS[id];
      const ability = unitTip(id).unit!.ability!;
      return {
        id,
        name: def.name,
        cost: def.cost,
        role: ROLES[def.template],
        traits: [def.origin, ...def.classes],
        ability: { name: ability.name, mana: ability.mana === null ? null : `${ability.mana.now}/${ability.mana.max}`, lines: ability.lines },
        stats: [unitStats(id, 1), unitStats(id, 2), unitStats(id, 3)],
      };
    })
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
}

function unitStats(id: UnitId, star: Star): BookStat[] {
  const s = baseStats(UNITS[id], star);
  const melee = MELEE_TEMPLATES.has(UNITS[id].template);
  return [
    { label: 'Health', value: s.maxHealth.toLocaleString('en-US') },
    { label: 'Attack', value: String(Math.round(s.attackDamage)) },
    { label: 'Atk speed', value: s.attackSpeed.toFixed(2) },
    { label: 'Range', value: melee ? (s.range <= 1 ? 'Melee' : `Melee ${s.range}`) : String(s.range) },
    { label: 'Armor', value: String(Math.round(s.armor)) },
    { label: 'MR', value: String(Math.round(s.magicResist)) },
    { label: 'Crit', value: `${Math.round(s.critChancePct)}%` },
    ...(s.dodgePct > 0 ? [{ label: 'Dodge', value: `${Math.round(s.dodgePct)}%` }] : []),
  ];
}

export interface BookTrait extends TraitInfo {
  readonly id: TraitId;
  /** Its roster units, cheapest first. */
  readonly units: readonly { readonly id: UnitId; readonly name: string; readonly cost: Cost }[];
}

/** Every trait, origins first, each with what it does and its units. */
export function bookTraits(): BookTrait[] {
  return TRAIT_IDS.map((id) => ({
    id,
    ...traitInfo(id),
    units: UNIT_IDS.filter((u) => isRosterUnit(u) && (UNITS[u].origin === id || (UNITS[u].classes as readonly TraitId[]).includes(id)))
      .map((u) => ({ id: u, name: UNITS[u].name, cost: UNITS[u].cost }))
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name)),
  })).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'Origin' ? -1 : 1));
}

export interface BookItem extends ItemInfo {
  readonly id: ItemId;
}

/**
 * The recipe grid: a row and a column for each component, and in each cell the item those two
 * make, so the grid is symmetric.
 */
export function recipeGrid(): { readonly components: readonly ComponentId[]; readonly cells: readonly (readonly (ItemId | null)[])[] } {
  const made = new Map<string, ItemId>();
  for (const id of Object.keys(ITEMS) as ItemId[]) {
    const recipe = ITEMS[id].recipe;
    if (recipe !== null) made.set([...recipe].sort().join('+'), id);
  }
  return {
    components: COMPONENTS,
    cells: COMPONENTS.map((a) => COMPONENTS.map((b) => made.get([a, b].sort().join('+')) ?? null)),
  };
}

/** Every item: the components, the combined items and the Rings of Power, in the data's order. */
export function bookItems(): BookItem[] {
  return (Object.keys(ITEMS) as ItemId[]).map((id) => ({ id, ...itemInfo(id) }));
}

export type BookStatusId = keyof typeof STATUS_ICONS | 'poison';

export interface BookStatus {
  readonly id: BookStatusId;
  readonly icon: IconName;
  readonly name: string;
  readonly text: string;
  /** The roster units whose ability puts it on a unit. */
  readonly from: readonly UnitId[];
}

const STATUSES: readonly Omit<BookStatus, 'from' | 'icon'>[] = [
  { id: 'stun', name: 'Stunned', text: "Can't move, attack or cast. A stun in a cast's wind-up interrupts it, and its mana goes back to full." },
  { id: 'stunImmune', name: "Can't be stunned", text: 'New stuns are ignored; a stun already in place runs its course.' },
  { id: 'silence', name: 'Silenced', text: "Can't start a cast: it attacks instead, its mana held at full, and casts once the silence ends." },
  { id: 'taunt', name: 'Taunted', text: 'Must target its taunter while the taunt holds.' },
  { id: 'despair', name: 'Despair', text: 'Deals less damage by its percent. Only the strongest Despair counts.' },
  { id: 'poison', name: 'Poisoned', text: 'Takes damage once a second while the poison lasts, and is Wounded. Several poisons add up.' },
  { id: 'wounded', name: 'Wounded', text: 'Receives less healing by its percent. Shields are untouched.' },
  { id: 'grace', name: 'Grace', text: 'The next damage that would bring it to 0 Health leaves it at 1 instead, and it heals.' },
  { id: 'untargetable', name: 'Untargetable', text: "Can't be chosen as a target; attacks and abilities aimed at it miss." },
];

/** The statuses a unit's label can show, each with its icon, what it does and whose abilities give it. */
export function bookStatuses(): BookStatus[] {
  return STATUSES.map((s) => ({
    ...s,
    icon: s.id === 'poison' ? 'poison' : STATUS_ICONS[s.id],
    from: UNIT_IDS.filter((u) => isRosterUnit(u) && appliesStatus(UNITS[u].ability.steps, s.id)).sort((a, b) => UNITS[a].cost - UNITS[b].cost || UNITS[a].name.localeCompare(UNITS[b].name)),
  }));
}

function appliesStatus(steps: readonly AbilityStep[], status: BookStatusId): boolean {
  return steps.some((step) =>
    'steps' in step ? appliesStatus(step.steps, status) : step.effects.some((e) => e.kind === status || (status === 'wounded' && e.kind === 'poison')),
  );
}

export interface BookRule {
  readonly title: string;
  readonly icon: IconName;
  readonly lines: readonly string[];
  /** A table of numbers, such as the shop's odds by level. */
  readonly table?: { readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] };
}

const ROUND_NAMES: Readonly<Record<RoundType, string>> = { pve: 'PvE', pvp: 'PvP', council: 'Council' };

/** The game's rules, short, from the data: rounds, gold, levels and the shop, units, and fights. */
export function bookRules(): BookRule[] {
  const streak = STREAK_GOLD.map((s) => `${s.from}+: ${s.gold}`).join(', ');
  const levels = Object.entries(XP.toLevel).map(([level, xp]) => `${level}: ${xp}`).join(', ');
  const auto = XP.automatic.map((a) => `level ${a.level} at ${a.stage}-${a.round}`).join(' and ');
  const special = Object.entries(INCOME.base).map(([round, gold]) => `${gold} in ${round}`).join(', ');
  return [
    {
      title: 'Rounds',
      icon: 'pvp',
      lines: [
        `Stage 1 is ${SCHEDULE.firstStage.map((r) => ROUND_NAMES[r]).join(', ')}. Each later stage is ${SCHEDULE.laterStages.map((r) => ROUND_NAMES[r]).join(', ')}.`,
        `Everyone starts with ${PLAYER.startingHp} HP. Losing a fight costs the stage's damage, plus ${SURVIVOR_DAMAGE.join(', ')} for each enemy unit left standing at 1★, 2★ and 3★. A fight with both sides standing at the end is lost by both.`,
        'In a Council, players pick a unit and the item it brings, lowest HP first.',
      ],
      table: { head: ['Stage', ...STAGE_DAMAGE.map((_, i) => (i === STAGE_DAMAGE.length - 1 ? `${i + 1}+` : String(i + 1)))], rows: [['Damage', ...STAGE_DAMAGE.map(String)]] },
    },
    {
      title: 'Gold',
      icon: 'gold',
      lines: [
        `Each PvP and PvE round pays ${INCOME.standard} gold (${special}), plus 1 interest for every ${INCOME.goldPerInterest} gold held, up to ${INCOME.maxInterest}.`,
        `A PvP win pays ${INCOME.pvpWin} more. A streak of wins or losses pays more again, by its length: ${streak}.`,
        'A unit sells for the cost of every copy in it.',
      ],
    },
    {
      title: 'Levels and the shop',
      icon: 'level-up',
      lines: [
        `Your level is how many units fight on your board. ${capital(auto)} come by themselves; from level ${XP.buyFromLevel}, Buy XP gives ${XP.buyAmount} XP for ${XP.buyCost} gold, and from stage ${XP.perRoundFromStage} each PvP and PvE round gives ${XP.perRound} XP.`,
        `XP to reach each level: ${levels}.`,
        `The shop shows ${SHOP.size} units; a reroll costs ${SHOP.rerollCost} gold. Your level sets the odds of each cost:`,
      ],
      table: {
        head: ['Level', ...([1, 2, 3, 4, 5] as const).map((c) => `${c} gold`)],
        rows: SHOP.odds.map((odds, i) => [String(i + 1), ...odds.map((p) => `${p}%`)]),
      },
    },
    {
      title: 'Units',
      icon: 'board',
      lines: [
        `${COPIES_PER_STAR[1]} copies of a unit merge into a 2★, and ${COPIES_PER_STAR[2]} into a 3★. Each star level gives ${times(STAR_PCT[1])} the Health and Attack, and ${times(ABILITIES.starPct[1])} its ability's damage, shields and heals.`,
        `Players share one pool of copies: ${([1, 2, 3, 4, 5] as const).map((c) => POOL_COPIES[c]).join(', ')} of each unit costing 1 to 5. Your bench holds ${PLAYER.benchSize}.`,
        'A trait counts each different unit on the board once; its highest level reached is active.',
      ],
    },
    {
      title: 'Fights',
      icon: 'pve',
      lines: [
        `Units gain ${MANA.perAttack} mana an attack, and some from damage they take; at full mana they cast their ability.`,
        'Armor cuts physical damage, Magic Resist magic damage: damage × 100 / (100 + resist). True damage isn\'t cut.',
        'A basic attack can crit or be dodged. An ability can\'t be dodged, and can\'t crit unless an item or trait says so.',
        `A fight lasts ${TIMING.fightSeconds} seconds, then up to ${TIMING.overtimeSeconds} of overtime, each second of which adds ${OVERTIME.damagePctPerSecond}% damage and Attack Speed, and cuts healing and shields.`,
      ],
    },
  ];
}

/** The play page's keys. */
export const BOOK_KEYS: readonly { readonly key: string; readonly what: string }[] = [
  { key: 'D', what: 'Reroll' },
  { key: 'F', what: 'Buy XP' },
  { key: 'Space', what: 'Ready' },
  { key: '1 2 3', what: 'Take a Gift' },
  { key: 'B', what: 'See the board behind a Council or Gift offer' },
  { key: 'H', what: 'Open or close the Compendium' },
  { key: 'Esc', what: 'Close the Compendium, or go back to your board' },
];

/** Text with its accents taken off and in lower case, so "eowyn" finds Éowyn. */
export function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export interface BookHit {
  readonly tab: BookTab;
  readonly id: string;
  readonly name: string;
  /** What it is: "Unit", "Origin", "Combined item" and so on. */
  readonly kind: string;
}

export interface BookIndex {
  readonly units: readonly BookUnit[];
  readonly traits: readonly BookTrait[];
  readonly items: readonly BookItem[];
  readonly statuses: readonly BookStatus[];
}

const ITEM_KINDS: Readonly<Record<ItemInfo['kind'], string>> = { component: 'Component', combined: 'Item', 'ring-of-power': 'Ring of Power' };

/**
 * What a search finds, names first, then what mentions it: a unit by its name, traits or ability, a
 * trait by its name or text, an item by its name, recipe or effect, a status by its name or text.
 */
export function search(book: BookIndex, query: string): BookHit[] {
  const q = folded(query.trim());
  if (q === '') return [];
  const hits: { hit: BookHit; named: boolean }[] = [];
  const add = (hit: BookHit, words: readonly string[]) => {
    if (folded(hit.name).includes(q)) hits.push({ hit, named: true });
    else if (words.some((w) => folded(w).includes(q))) hits.push({ hit, named: false });
  };
  for (const u of book.units) {
    const text = u.ability.lines.flat().map((p) => ('text' in p ? p.text : p.value));
    add({ tab: 'units', id: u.id, name: u.name, kind: `${u.cost}-cost unit` }, [...u.traits.map((t) => TRAITS[t].name), u.ability.name, text.join('')]);
  }
  for (const t of book.traits) add({ tab: 'traits', id: t.id, name: t.name, kind: t.kind }, [t.rule ?? '', t.effect ?? '', ...t.levels.map((l) => l.text)]);
  for (const i of book.items) add({ tab: 'items', id: i.id, name: i.name, kind: ITEM_KINDS[i.kind] }, [i.kindText, i.effect ?? '', ...i.stats]);
  for (const s of book.statuses) add({ tab: 'statuses', id: s.id, name: s.name, kind: 'Status' }, [s.text]);
  return [...hits.filter((h) => h.named), ...hits.filter((h) => !h.named)].map((h) => h.hit);
}

/** A whole-number percent as a multiplier, such as 180 as "1.8×". */
function times(pct: number): string {
  return `${pct / 100}×`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
