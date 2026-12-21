import { Match, type Host, type MatchView, type TestStart } from '@lotr-tactics/server';
import { BOARD_COLS, TEAM_ROWS, TRAITS, UNITS, UNIT_IDS, checkAction, createRng, isComponent, type Action, type OwnedUnit, type PlayerView, type TraitId, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { isCaptain } from '../src/captain-file.js';
import { FRESH_MEMORY, LESSON_IDS, Lessons, lessonAt, restoredMemory, roundOf, type LessonId, type LessonMemory } from '../src/lessons.js';

function firstMatch(seed: number, firstGame = true, testStart?: TestStart): { match: Match; host: Host & { time: number } } {
  const rng = createRng(seed);
  let tokens = 0;
  const host: Host & { time: number } = { time: 0, now() { return this.time; }, random: () => rng(), token: () => `token-${++tokens}` };
  const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
  const match = new Match({ seed, people, connected: people, host, send: () => {}, firstGame, ...(testStart === undefined ? {} : { testStart }) });
  match.start();
  return { match, host };
}

function tryAct(match: Match, action: Action): boolean {
  return checkAction(match.view(0).me, match.view(0), action).ok && match.act(0, action).ok;
}

function plan(match: Match, seen: (view: MatchView) => void): void {
  const step = () => seen(match.view(0));
  const me = () => match.view(0).me;
  if (me().giftOffer !== null && tryAct(match, { type: 'gift', option: 0 })) step();
  for (let slot = 0; slot < me().shop.length; slot++) if (tryAct(match, { type: 'buy', slot })) step();
  for (let bench = 0; bench < me().bench.length; bench++) {
    for (let row = TEAM_ROWS - 1; row >= 0 && me().bench[bench] !== null; row--) {
      for (let col = 0; col < BOARD_COLS && me().bench[bench] !== null; col++) {
        if (me().board.some((u) => u !== null) && me().bench[bench] === null) break;
        if (tryAct(match, { type: 'move', from: { bench }, to: { col, row } })) step();
      }
    }
  }
  const carrier = me().board.findIndex((u) => u !== null);
  if (carrier >= 0 && me().items.length > 0 && tryAct(match, { type: 'equip', item: 0, to: { col: carrier % BOARD_COLS, row: Math.floor(carrier / BOARD_COLS) } })) step();
}

function playFirstGame(seed: number, lessons: Lessons, each: (view: MatchView) => void, gotIt: (id: LessonId) => boolean = () => false): void {
  const { match, host } = firstMatch(seed);
  const seen = (view: MatchView) => {
    lessons.see(view);
    each(view);
    const current = lessons.current;
    if (current !== null && gotIt(current.id)) {
      lessons.gotIt();
      each(view);
    }
  };
  for (let i = 0; i < 4000 && !match.isOver() && match.view(0).me.placement === null; i++) {
    seen(match.view(0));
    const view = match.view(0);
    const council = view.council;
    if (view.step.kind === 'planning') {
      plan(match, seen);
      match.ready(0);
    } else if (view.step.kind === 'council' && council !== null && council.groups[council.group]!.includes(0) && !council.options.some((o) => o.pickedBy === 0)) {
      match.act(0, { type: 'pick', option: council.options.findIndex((o) => o.pickedBy === null) });
    } else if (view.step.kind === 'fight') {
      match.ready(0);
    } else {
      host.time += view.step.ms ?? 1000;
      match.update();
    }
  }
}

function firstView(): MatchView {
  return firstMatch(7).match.view(0);
}

let ids = 1000;
const unit = (unitId: UnitId, star: 1 | 2 | 3 = 1): OwnedUnit => ({ id: ids++, unitId, star, items: [] });
const quiet = (view: MatchView): MatchView => ({ ...view, me: { ...view.me, bench: view.me.bench.map(() => null), board: view.me.board.map(() => null), items: [], gold: 0 } });
const withMe = (view: MatchView, me: Partial<PlayerView>): MatchView => ({ ...view, me: { ...view.me, ...me } });
const atStep = (view: MatchView, kind: MatchView['step']['kind'], stage = view.stage, round = view.round): MatchView => ({ ...view, stage, round, step: { kind, ms: null } });
const onBoard = (view: MatchView, ...units: OwnedUnit[]) => view.me.board.map((_, i) => units[i] ?? null);
const onBench = (view: MatchView, ...units: OwnedUnit[]) => view.me.bench.map((_, i) => units[i] ?? null);
const shownAll = (except: readonly LessonId[]): LessonMemory => ({ ...FRESH_MEMORY, firstPlanning: '0-0', shown: LESSON_IDS.filter((id) => !except.includes(id)) });

function activeTrait(): { trait: TraitId; units: UnitId[] } {
  for (const trait of Object.keys(TRAITS) as TraitId[]) {
    const need = TRAITS[trait].breakpoints[0]!;
    const units = UNIT_IDS.filter((id) => UNITS[id].origin === trait || (UNITS[id].classes as readonly TraitId[]).includes(trait)).slice(0, need);
    if (units.length === need && need <= 3) return { trait, units };
  }
  throw new Error('No trait can be made active with 3 units.');
}

describe('the first game: lessons from a run of views (game-spec 12.19, 13)', () => {
  it('teach the first planning in table order: the goal, buying, placing, then Ready last, each closing on its action, and leave items for the next planning', () => {
    const lessons = new Lessons();
    const { match } = firstMatch(7);
    const see = () => {
      lessons.see(match.view(0));
      return lessons.current?.id;
    };
    expect(match.view(0).firstGame).toBe(true);
    expect(see()).toBe('welcome');
    expect(lessons.current?.points).toEqual([{ kind: 'page', part: 'players' }]);
    lessons.gotIt();
    expect(see()).toBe('shop');
    expect(match.act(0, { type: 'buy', slot: 0 }).ok).toBe(true);
    expect(see()).toBe('board');
    const bench = match.view(0).me.bench;
    expect(lessons.current?.subject).toEqual({ unit: bench[0]!.unitId });
    for (const [from, to] of [[0, { col: 3, row: 3 }], [1, { col: 2, row: 3 }]] as const) expect(match.act(0, { type: 'move', from: { bench: from }, to }).ok).toBe(true);
    expect(see()).toBe('begin');
    expect(lessons.current?.points).toEqual([{ kind: 'page', part: 'ready' }]);
    expect(match.view(0).me.items.some(isComponent)).toBe(true);
    lessons.gotIt();
    expect(lessons.current).toBeNull();
    expect(lessonAt('items', match.view(0), { ...lessons.remembered, firstPlanning: '0-0' })?.id).toBe('items');
  });

  it('give way to an unanswered Gift offer, all but Gifts, so none opens over it', () => {
    const base = withMe(firstView(), { level: 3, gold: 50, giftOffer: ['shire-folk'] });
    const lessons = new Lessons({ ...FRESH_MEMORY, firstPlanning: '0-0' });
    lessons.see(base);
    expect(lessons.current?.id).toBe('gifts');
    lessons.gotIt();
    expect(lessons.current).toBeNull();
    lessons.see(withMe(base, { giftOffer: null }));
    expect(lessons.current).not.toBeNull();
  });

  it('show each lesson at its moment, as the table writes it', () => {
    const base = quiet(firstView());
    const show = (id: LessonId, view: MatchView, memory: LessonMemory = shownAll([id])) => {
      const lessons = new Lessons(memory);
      lessons.see(view);
      return lessons.current?.id === id ? lessons.current : null;
    };
    const free = withMe(base, { bench: onBench(base, unit('sam')), level: 1 });
    const sam = free.me.bench[0]!;
    expect(show('board', free)?.points).toEqual([{ kind: 'units', units: [{ id: sam.id, place: { bench: 0 } }] }, { kind: 'hex', place: { col: 3, row: TEAM_ROWS - 1 } }]);
    expect(show('board', withMe(free, { board: onBoard(base, unit('merry')) }))).toBeNull();

    const cheapest = base.me.shop.filter((u) => u !== null).map((u) => UNITS[u].cost).sort((a, b) => a - b)[0]!;
    expect(show('shop', withMe(base, { gold: cheapest }))?.points).toEqual([{ kind: 'page', part: 'shop' }]);
    expect(show('shop', withMe(base, { gold: cheapest - 1 }))).toBeNull();
    expect(show('shop', withMe(base, { gold: cheapest }), { ...shownAll(['shop']), boughtIn: '0-0' })).toBeNull();

    const opening = { firstPlanning: roundOf(base) };
    for (const id of ['welcome', 'begin'] as const) {
      expect(show(id, base, { ...shownAll([id]), ...opening })?.id).toBe(id);
      expect(show(id, base)).toBeNull();
    }
    const [near, far] = [unit('sam'), unit('haldir')];
    const mixed = withMe(base, { board: onBoard(base, far!, near!) });
    const ordered = withMe(base, { board: base.me.board.map((_, i) => (i === 0 ? far! : i === BOARD_COLS ? near! : null)) });
    expect(show('lines', ordered)).toBeNull();
    expect(show('lines', mixed)?.points).toEqual([{ kind: 'units', units: [{ id: near!.id, place: { col: 1, row: 0 } }, { id: far!.id, place: { col: 0, row: 0 } }] }]);
    expect(show('lines', mixed, { ...shownAll(['lines']), ...opening })).toBeNull();
    expect(show('lines', withMe(base, { board: onBoard(base, near!) }))).toBeNull();

    expect(show('items', withMe(base, { items: ['bow'] }))?.book).toEqual({ tab: 'items', id: 'bow' });
    expect(isComponent('bow')).toBe(true);
    expect(show('items', atStep(withMe(base, { items: ['bow'] }), 'council'))).toBeNull();
    expect(show('items', withMe(base, { items: ['bow'] }), { ...shownAll(['items']), ...opening })).toBeNull();

    const pair = [unit('sam'), unit('sam')];
    const merging = show('merging', withMe(base, { board: onBoard(base, pair[0]!), bench: onBench(base, pair[1]!) }));
    expect(merging?.points).toEqual([{ kind: 'units', units: [{ id: pair[0]!.id, place: { col: 0, row: 0 } }, { id: pair[1]!.id, place: { bench: 0 } }] }]);
    expect(merging?.subject).toEqual({ unit: 'sam' });
    expect(show('merging', withMe(base, { bench: onBench(base, unit('sam'), unit('sam', 2)) }))).toBeNull();
    expect(show('merging', withMe(base, { bench: onBench(base, unit('sam'), unit('sam')), giftOffer: ['shire-folk'] }))).toBeNull();

    const active = activeTrait();
    const traitBoard = withMe(base, { board: onBoard(base, ...active.units.map((u) => unit(u))) });
    const traits = show('traits', traitBoard);
    expect(traits?.points).toEqual([{ kind: 'trait', trait: active.trait }]);
    expect(traits?.book).toEqual({ tab: 'traits', id: active.trait });
    expect(show('traits', atStep(traitBoard, 'council'))).toBeNull();
    const lone = withMe(base, { board: onBoard(base, unit('sam')) });
    expect([1, 2, 3].map((round) => show('traits', atStep(lone, 'planning', 1, round)) !== null)).toEqual([false, false, true]);
    expect(show('traits', atStep(lone, 'planning', 2, 1))).not.toBeNull();
    expect(show('traits', atStep(base, 'planning', 2, 1))).toBeNull();
    expect(show('traits', withMe(traitBoard, { giftOffer: ['shire-folk'] }))).toBeNull();

    const hurt = { ...shownAll(['hp']), hurtIn: `${base.stage}-${base.round}` };
    expect(show('hp', base, hurt)?.book).toEqual({ tab: 'rules', id: 'Rounds' });
    expect(show('hp', base)).toBeNull();

    expect(show('gifts', withMe(base, { giftOffer: ['shire-folk', 'shire-folk', 'shire-folk'] }))?.points).toEqual([{ kind: 'page', part: 'gift-offer' }]);

    const levelled = withMe(base, { level: 3, gold: 50 });
    expect(checkAction(levelled.me, levelled, { type: 'buyXp' }).ok).toBe(true);
    expect(show('levels', levelled)?.points).toEqual([{ kind: 'page', part: 'buy-xp' }, { kind: 'page', part: 'gold' }]);
    expect(show('levels', withMe(levelled, { gold: 0 }))).toBeNull();
    expect(show('levels', levelled, { ...shownAll(['levels']), boughtXp: true })).toBeNull();

    const rich = withMe(base, { gold: 50 });
    const hurtAt = (stage: number): LessonMemory => ({ ...shownAll(['stakes']), hurtIn: `${stage}-1` });
    expect(show('stakes', atStep(rich, 'planning', 4, 1), hurtAt(4))?.points).toEqual([{ kind: 'page', part: 'buy-xp' }, { kind: 'page', part: 'reroll' }]);
    expect(show('stakes', atStep(rich, 'planning', 4, 1))).toBeNull();
    expect(show('stakes', atStep(rich, 'planning', 3, 1), hurtAt(3))).toBeNull();

    const archer = unit('haldir');
    const armed = withMe(base, { items: ['bow'], board: onBoard(base, unit('sam'), archer) });
    expect(show('carry', atStep(armed, 'planning', 3, 1))).toMatchObject({ subject: { unit: 'haldir' }, points: [{ kind: 'page', part: 'items' }, { kind: 'units', units: [{ id: archer.id, place: { col: 1, row: 0 } }] }] });
    expect(show('carry', atStep(armed, 'planning', 2, 6))).toBeNull();
    expect(show('carry', atStep(withMe(armed, { items: [] }), 'planning', 3, 1))).toBeNull();

    const paired = withMe(rich, { bench: onBench(base, unit('sam'), unit('sam')) });
    expect(show('rerolls', atStep(paired, 'planning', 3, 5))).toMatchObject({ subject: { unit: 'sam' }, points: [{ kind: 'page', part: 'reroll' }] });
    expect(show('rerolls', atStep(paired, 'planning', 3, 3))).toBeNull();
    expect(show('rerolls', atStep(withMe(paired, { gold: 0 }), 'planning', 3, 5))).toBeNull();
    expect(show('rerolls', atStep(rich, 'planning', 3, 5))).toBeNull();

    const full = withMe(base, { bench: base.me.bench.map(() => unit('sam', 2)) });
    expect(show('selling', full)?.points).toEqual([{ kind: 'page', part: 'shop-bar' }]);
    expect(show('selling', atStep(full, 'council'))).toBeNull();

    const council = atStep({ ...base, council: { options: [{ unitId: 'sam', item: 'bow', ring: false, pickedBy: null }, { unitId: 'bilbo', item: null, ring: true, pickedBy: null }], groups: [[0, 1]], group: 0 } }, 'council', 2, 4);
    const picked = (view: MatchView, option: number, seat: number): MatchView => ({ ...view, council: { ...view.council!, options: view.council!.options.map((o, i) => (i === option ? { ...o, pickedBy: seat } : o)) } });
    expect(show('council', council, { ...shownAll(['council']), firstCouncil: '2-4' })?.points).toEqual([{ kind: 'page', part: 'council-options' }]);
    expect(show('council', council, { ...shownAll(['council']), firstCouncil: '2-1' })).toBeNull();
    expect(show('council', picked(council, 1, 3), { ...shownAll(['council']), firstCouncil: '2-4' })?.id).toBe('council');
    expect(show('council', picked(council, 0, base.you), { ...shownAll(['council']), firstCouncil: '2-4' })).toBeNull();
    expect(show('one-ring', council)?.points).toEqual([{ kind: 'page', part: 'ring-option' }]);
    expect(show('one-ring', picked(council, 1, 3))?.points).toEqual([{ kind: 'seal', seat: 3 }]);
    expect(show('one-ring', { ...council, council: { ...council.council!, options: council.council!.options.filter((o) => !o.ring) } })).toBeNull();

    const captainId = UNIT_IDS.find(isCaptain)!;
    const captain = unit(captainId);
    expect(show('captains', withMe(base, { board: onBoard(base, captain) }))?.points).toEqual([{ kind: 'units', units: [{ id: captain.id, place: { col: 0, row: 0 } }] }]);
    expect(show('captains', withMe(base, { bench: onBench(base, captain) }))).toBeNull();
    expect(show('captains', atStep(withMe(base, { board: onBoard(base, captain) }), 'council'))).toBeNull();
    expect(show('captains', withMe(base, { board: onBoard(base, captain), giftOffer: ['shire-folk'] }))).toBeNull();
  });

  it('show one at a time, keeping the one shown while its moment holds, and close it for good when its moment ends', () => {
    const base = quiet(firstView());
    const lessons = new Lessons(shownAll(['items', 'board']));
    lessons.see(withMe(base, { items: ['bow'] }));
    expect(lessons.current?.id).toBe('items');
    lessons.see(withMe(base, { items: ['bow'], bench: onBench(base, unit('sam')), level: 1 }));
    expect(lessons.current?.id).toBe('items');
    lessons.see(withMe(base, { items: [], bench: onBench(base, unit('sam')), level: 1 }));
    expect(lessons.current?.id).toBe('board');
    lessons.see(withMe(base, { items: ['bow'] }));
    expect(lessons.current).toBeNull();
    expect(lessons.remembered.shown.filter((id) => id === 'items')).toHaveLength(1);
  });

  it('drop Shop for good once the person has bought a unit, even while another lesson is up', () => {
    const base = withMe(quiet(firstView()), { gold: 10 });
    const lessons = new Lessons({ ...shownAll(['welcome', 'shop']), firstPlanning: roundOf(base) });
    lessons.see(base);
    expect(lessons.current?.id).toBe('welcome');
    const slot = base.me.shop.findIndex((u) => u !== null);
    lessons.see(withMe(base, { gold: base.me.gold - UNITS[base.me.shop[slot]!].cost, shop: base.me.shop.map((u, i) => (i === slot ? null : u)) }));
    lessons.gotIt();
    expect([lessons.remembered.boughtIn, lessons.current]).toEqual([roundOf(base), null]);
    lessons.see(atStep(base, 'planning', base.stage, base.round + 1));
    expect(lessons.current).toBeNull();
  });

  it('close Levels and interest for good once the person buys XP, learned from the run of views', () => {
    const base = withMe(quiet(firstView()), { level: 3, gold: 50 });
    const lessons = new Lessons(shownAll(['levels']));
    lessons.see(base);
    expect(lessons.current?.id).toBe('levels');
    lessons.see(withMe(base, { gold: base.me.gold - 4, xp: base.me.xp + 4 }));
    expect([lessons.current, lessons.remembered.boughtXp]).toEqual([null, true]);
    const later = new Lessons({ ...shownAll(['levels']), boughtXp: true });
    later.see(atStep(base, 'planning', base.stage, base.round + 1));
    expect(later.current).toBeNull();
  });

  it("keep The Council up until the person's pick, then show The One Ring at the seal of the bot that took it before the person's turn", () => {
    const base = quiet(firstView());
    const options = [
      { unitId: 'sam', item: 'bow', ring: false, pickedBy: null },
      { unitId: 'bilbo', item: null, ring: true, pickedBy: null },
      { unitId: 'merry', item: 'cloak', ring: false, pickedBy: null },
    ] as const;
    const council = (pickedBy: readonly (number | null)[], group: number): MatchView =>
      atStep({ ...base, council: { options: options.map((o, i) => ({ ...o, pickedBy: pickedBy[i]! })), groups: [[3, 4], [base.you, 5]], group } }, 'council', 2, 4);
    const lessons = new Lessons(shownAll(['council', 'one-ring']));
    lessons.see(council([null, null, null], 0));
    expect(lessons.current?.id).toBe('council');
    expect(lessons.remembered.firstCouncil).toBe('2-4');
    lessons.see(council([null, 3, null], 0));
    expect(lessons.current?.id).toBe('council');
    lessons.see(council([null, 3, 4], 1));
    expect(lessons.current?.id).toBe('council');
    lessons.see(council([base.you, 3, 4], 1));
    expect(lessons.current?.id).toBe('one-ring');
    expect(lessons.current?.points).toEqual([{ kind: 'seal', seat: 3 }]);
    expect(lessons.remembered.shown).toEqual([...shownAll(['council', 'one-ring']).shown, 'council', 'one-ring']);

    const ringFirst = new Lessons(shownAll(['one-ring']));
    ringFirst.see(council([null, null, null], 0));
    expect(ringFirst.current?.points).toEqual([{ kind: 'page', part: 'ring-option' }]);
    ringFirst.see(council([null, 3, null], 0));
    expect([ringFirst.current?.id, ringFirst.current?.points]).toEqual(['one-ring', [{ kind: 'seal', seat: 3 }]]);
  });

  it('never show one in a fight step, and close one left open when planning ends', () => {
    const view = firstView();
    const lessons = new Lessons();
    lessons.see(atStep(view, 'fight'));
    expect(lessons.current).toBeNull();
    lessons.see(view);
    const first = lessons.current?.id;
    expect(first).toBe('welcome');
    lessons.see(atStep(view, 'fight'));
    expect(lessons.current).toBeNull();
    lessons.see(view);
    expect(lessons.current?.id).not.toBe(first);
  });

  it('show none after No more lessons, nor outside a first game', () => {
    const lessons = new Lessons();
    lessons.see(firstView());
    lessons.stop();
    expect(lessons.current).toBeNull();
    lessons.see(withMe(firstView(), { items: ['bow'] }));
    expect([lessons.current, lessons.remembered.off]).toEqual([null, true]);

    const other = new Lessons();
    const { match } = firstMatch(3, false);
    other.see(match.view(0));
    expect([match.view(0).firstGame, other.current]).toEqual([false, null]);
  });

  it('show none again after a reload, from the memory kept in session storage', () => {
    const view = firstView();
    const lessons = new Lessons();
    lessons.see(view);
    lessons.gotIt();
    const shown = lessons.remembered.shown;
    const kept = restoredMemory(JSON.parse(JSON.stringify(lessons.remembered)));
    expect(kept).toEqual(lessons.remembered);
    const reloaded = new Lessons(kept!);
    reloaded.see(view);
    expect(reloaded.current === null || !shown.includes(reloaded.current.id)).toBe(true);
    expect(restoredMemory({ ...lessons.remembered, shown: ['nope'] })).toBeNull();
    expect(restoredMemory('{}')).toBeNull();
    expect(kept!.recall?.id).toBe(shown.at(-1));
    for (const recall of [{ id: 'nope', subject: {}, book: null }, { id: 'board', subject: { unit: 'nope' }, book: null }, { id: 'board', subject: {}, book: 'Items' }]) {
      expect(restoredMemory({ ...lessons.remembered, recall })).toBeNull();
    }
  });

  it('call the last lesson back with the mentor\'s button, pointing while its moment holds, and turn lessons back on after Carry on alone', () => {
    const base = quiet(firstView());
    const lessons = new Lessons(shownAll(['board']));
    expect(lessons.canCallBack).toBe(false);
    const free = withMe(base, { bench: onBench(base, unit('sam')), level: 1 });
    lessons.see(free);
    expect(lessons.current?.id).toBe('board');
    lessons.gotIt();
    expect([lessons.current, lessons.card, lessons.canCallBack]).toEqual([null, null, true]);

    lessons.callBack();
    expect(lessons.card).toEqual({ id: 'board', subject: { unit: 'sam' }, book: null, points: lessonAt('board', free, shownAll([]))!.points });
    expect(lessons.current).toBeNull();
    lessons.see(withMe(free, { bench: base.me.bench }));
    expect(lessons.card).toEqual({ id: 'board', subject: { unit: 'sam' }, book: null, points: [] });
    lessons.callBack();
    expect(lessons.card).toBeNull();
    lessons.callBack();
    lessons.gotIt();
    expect(lessons.card).toBeNull();

    lessons.stop();
    expect([lessons.remembered.off, lessons.canCallBack]).toEqual([true, true]);
    lessons.see(free);
    expect(lessons.card).toBeNull();
    lessons.callBack();
    expect([lessons.remembered.off, lessons.card?.id]).toEqual([false, 'board']);
  });

  it('let a lesson whose moment comes take the place of one called back', () => {
    const base = quiet(firstView());
    const lessons = new Lessons(shownAll(['board', 'items']));
    const free = withMe(base, { bench: onBench(base, unit('sam')), level: 1 });
    lessons.see(free);
    lessons.gotIt();
    lessons.callBack();
    expect(lessons.card?.id).toBe('board');
    lessons.see(withMe(free, { items: ['bow'] }));
    expect([lessons.current?.id, lessons.card?.id]).toEqual(['items', 'items']);
    expect(lessons.remembered.recall?.id).toBe('items');
  });

  it('learn from the run of views that something was bought, and that a round cost HP', () => {
    const base = firstView();
    const slot = base.me.shop.findIndex((u) => u !== null);
    const lessons = new Lessons();
    lessons.see(base);
    lessons.see(atStep(withMe(base, { shop: base.me.shop.map(() => null) }), 'planning', base.stage, base.round + 1));
    expect(lessons.remembered.boughtIn).toBeNull();
    lessons.see(withMe(base, { gold: base.me.gold - 1, shop: base.me.shop.map((u, i) => (i === slot ? null : u)) }));
    expect(lessons.remembered.boughtIn).toBeNull();
    lessons.see(base);
    lessons.see(withMe(base, { gold: base.me.gold - 1, shop: base.me.shop.map((u, i) => (i === slot ? null : u)) }));
    expect(lessons.remembered.boughtIn).toBe(roundOf(base));
    expect(lessons.remembered.boughtXp).toBe(false);
    lessons.see(withMe(base, { gold: base.me.gold - 5, xp: base.me.xp + 4 }));
    expect(lessons.remembered.boughtXp).toBe(true);

    const hurt = new Lessons();
    hurt.see(base);
    hurt.see(atStep(withMe(base, { hp: base.me.hp - 5 }), 'fight'));
    expect(hurt.remembered.hurtIn).toBeNull();
    const next = atStep(withMe(base, { hp: base.me.hp - 5 }), 'planning', base.stage, base.round + 1);
    hurt.see(next);
    expect(hurt.remembered.hurtIn).toBe(`${next.stage}-${next.round}`);
  });

  it('through a whole first game: each lesson at its moment, in order, once, only in planning and Councils', () => {
    for (const seed of [1, 7]) {
      const lessons = new Lessons();
      const order: LessonId[] = [];
      let views = 0;
      playFirstGame(
        seed,
        lessons,
        (view) => {
          views++;
          const current = lessons.current;
          if (current === null) {
            for (const id of LESSON_IDS) if (!lessons.remembered.shown.includes(id)) expect(lessonAt(id, view, lessons.remembered)).toBeNull();
            return;
          }
          expect(['planning', 'council']).toContain(view.step.kind);
          expect(lessonAt(current.id, view, lessons.remembered)).toEqual(current);
          if (order.at(-1) !== current.id) {
            expect(order).not.toContain(current.id);
            order.push(current.id);
            const earlier = LESSON_IDS.slice(0, LESSON_IDS.indexOf(current.id));
            for (const id of earlier) if (lessonAt(id, view, lessons.remembered) !== null) expect(lessons.remembered.shown).toContain(id);
          }
        },
        (id) => id !== 'levels',
      );
      expect(views).toBeGreaterThan(50);
      expect(order.slice(0, 4)).toEqual(['welcome', 'shop', 'board', 'begin']);
      expect(order.indexOf('items')).toBeGreaterThan(order.indexOf('begin'));
      expect(order).toEqual(lessons.remembered.shown);
      expect(order.length).toBeGreaterThanOrEqual(10);
      expect(order).toEqual(expect.arrayContaining(['board', 'items', 'traits', 'council']));
    }
  });

  it("keep Welcome to the game's first planning, so a test start's first planning has it", () => {
    const { match } = firstMatch(7, true, { stage: 3, round: 2, gold: 10 });
    const lessons = new Lessons();
    const view = match.view(0);
    expect([view.step.kind, view.me.giftOffer !== null]).toEqual(['planning', true]);
    lessons.see(view);
    expect(lessons.current?.id).toBe('gifts');
    lessons.see(withMe(view, { giftOffer: null }));
    expect(lessons.current?.id).toBe('welcome');
  });
});
