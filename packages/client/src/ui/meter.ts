// The damage meter's panel (docs/viewer-spec.md section 8), on both pages. On the fight viewer a
// button in the top bar opens and closes it; on the play page it is a drawer whose head, showing the
// team's damage so far, opens and closes it. It remembers whether it was open and which tab was
// picked. What it shows comes from meter.ts.

import { GIFTS, type CombatEvent, type Team } from '@lotr-tactics/sim';
import { METER_TABS, meterRows, meterTotal, type MeterPart, type MeterRow, type MeterShare, type MeterTab } from '../meter.js';
import { textTip } from '../tips.js';
import { displayName } from '../units.js';
import { el, icon, rebuild, setText, show, toggle } from './dom.js';
import { setTip } from './tooltip.js';

const SAVED_KEY = 'lotr-tactics-meter';

const PART_NAMES: Record<MeterPart, string> = {
  physical: 'Physical',
  magic: 'Magic',
  true: 'True',
  heal: 'Healing',
  shield: 'Shielding',
  gift: 'Gifts',
};

/** What the meter shows: a fight's events so far, and the team whose units are listed. */
export interface MeterSource {
  readonly events: readonly CombatEvent[];
  readonly team: Team;
}

export class MeterPanel {
  private open: boolean;
  private tab: MeterTab;
  private readonly rows = el('div', 'meter-rows');
  /** The drawer's head, which opens and closes it, and its total; null with a button in the top bar. */
  private readonly handle: HTMLButtonElement | null = null;
  private readonly total = el('span', 'meter-sum');
  /** What the panel was last drawn from, to do it again only when something changed. */
  private shown: { events: readonly CombatEvent[] | null; count: number; tab: MeterTab; team: Team | null; open: boolean } = {
    events: null,
    count: 0,
    tab: 'dealt',
    team: null,
    open: false,
  };

  /**
   * With a `button`, it opens and closes the panel, which has a close button of its own, and
   * `teamChoice` gives the panel its own switch between teams A and B, which `render` uses instead of
   * the source's team. Without one, the panel is a drawer: it shows whenever there is a fight, and
   * its head opens and closes it.
   */
  constructor(
    private readonly panel: HTMLElement,
    private readonly button: HTMLElement | null,
    private readonly teamChoice: boolean,
  ) {
    const saved = readSaved();
    this.open = saved.open;
    this.tab = saved.tab;
    const tabs = this.segmented(
      'meter-tab',
      'Show',
      METER_TABS.map(({ tab, label }) => [tab, label]),
      this.tab,
      (value) => {
        this.tab = value as MeterTab;
        this.save();
      },
    );
    tabs.classList.add('meter-tabs');
    if (button === null) {
      const body = el('div', 'meter-body', tabs, this.rows);
      body.id = `${panel.id}-body`;
      const handle = el('button', 'meter-handle', el('span', 'side-title', icon('blade'), 'Damage'), this.total, icon('chevron', 'meter-chevron'));
      handle.type = 'button';
      handle.setAttribute('aria-controls', body.id);
      handle.addEventListener('click', () => this.setOpen(!this.open));
      setTip(handle, textTip('Damage dealt', 'What your units have dealt so far this fight.'));
      this.handle = handle;
      panel.classList.add('meter-drawer');
      panel.replaceChildren(handle, body);
    } else {
      const close = el('button', 'btn btn-ghost btn-sm btn-icon meter-close', icon('cross'));
      close.setAttribute('aria-label', 'Close the damage meter');
      close.addEventListener('click', () => this.setOpen(false));
      const team = teamChoice ? this.segmented('meter-team', 'Team', [['A', 'A'], ['B', 'B']], 'A', () => undefined) : null;
      const head = el('div', 'meter-head', el('h3', 'side-title', icon('blade'), 'Damage'), team, close);
      panel.replaceChildren(head, tabs, this.rows);
      button.addEventListener('click', () => this.setOpen(!this.open));
    }
    this.setOpen(this.open);
  }

  /** Draws the meter for a fight, or hides it when there is none. Cheap when nothing changed. */
  render(source: MeterSource | null): void {
    const drawer = this.handle !== null;
    show(this.panel, source !== null && (this.open || drawer));
    if (source === null || !(this.open || drawer)) return;
    const team = this.teamChoice ? this.pickedTeam() : source.team;
    const { shown } = this;
    if (shown.events === source.events && shown.count === source.events.length && shown.tab === this.tab && shown.team === team && shown.open === this.open) return;
    this.shown = { events: source.events, count: source.events.length, tab: this.tab, team, open: this.open };
    const dealt = drawer || this.tab === 'dealt' ? meterRows(source.events, team, 'dealt') : [];
    if (this.handle !== null) {
      const total = amountText(meterTotal(dealt));
      setText(this.total, total);
      this.handle.setAttribute('aria-label', `Damage meter: ${total} damage dealt`);
    }
    if (!this.open) return;
    const rows = this.tab === 'dealt' ? dealt : meterRows(source.events, team, this.tab);
    rebuild(this.rows, JSON.stringify([rows, this.tab]), () =>
      rows.length === 0 ? [el('p', 'side-empty', 'No units in this fight.')] : rows.map((row) => meterRow(row, rows[0]!.total)),
    );
  }

  private setOpen(open: boolean): void {
    this.open = open;
    this.button?.setAttribute('aria-pressed', String(open));
    this.handle?.setAttribute('aria-expanded', String(open));
    toggle(this.panel, 'open', open);
    this.save();
  }

  private pickedTeam(): Team {
    return this.panel.querySelector<HTMLInputElement>('input[name="meter-team"]:checked')?.value === 'B' ? 'B' : 'A';
  }

  private segmented(name: string, legend: string, options: readonly (readonly [string, string])[], checked: string, change: (value: string) => void): HTMLFieldSetElement {
    const fieldset = el('fieldset', 'segmented', el('legend', '', legend));
    for (const [value, label] of options) {
      const input = el('input');
      input.type = 'radio';
      input.name = name;
      input.value = value;
      input.checked = value === checked;
      input.addEventListener('change', () => change(value));
      fieldset.append(el('label', '', input, el('span', '', label)));
    }
    return fieldset;
  }

  private save(): void {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ open: this.open, tab: this.tab }));
    } catch {
      // It just isn't remembered.
    }
  }
}

function meterRow(row: MeterRow, most: number): HTMLElement {
  const name = displayName(row.unitId);
  const bar = el('span', 'meter-bar');
  for (const { part, amount, gift } of row.parts) {
    // What a Gift gave is hatched in its tier's colour.
    const share = el('i', gift === undefined ? `part-${part}` : `part-gift tier-${GIFTS[gift].tier}`);
    share.style.width = `${(amount / most) * 100}%`;
    bar.append(share);
  }
  const item = el(
    'div',
    `meter-row${row.dead ? ' dead' : ''}`,
    el('span', 'meter-name', name, el('span', 'meter-star', '★'.repeat(row.star))),
    el('span', 'meter-total', amountText(row.total)),
    bar,
  );
  item.tabIndex = 0;
  item.setAttribute('aria-label', `${name}: ${amountText(row.total)}`);
  setTip(item, textTip(name, ...(row.parts.length === 0 ? ['Nothing yet.'] : row.parts.map((share) => `${partName(share)}: ${amountText(share.amount)}`))));
  return item;
}

/** A part's name: its kind, or the Gift that gave it. */
function partName({ part, gift }: MeterShare): string {
  return gift === undefined ? PART_NAMES[part] : GIFTS[gift].name;
}

function amountText(amount: number): string {
  return Math.round(amount).toLocaleString('en-US');
}

function readSaved(): { open: boolean; tab: MeterTab } {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '{}') as { open?: unknown; tab?: unknown };
    return { open: saved.open === true, tab: METER_TABS.some((t) => t.tab === saved.tab) ? (saved.tab as MeterTab) : 'dealt' };
  } catch {
    return { open: false, tab: 'dealt' };
  }
}
