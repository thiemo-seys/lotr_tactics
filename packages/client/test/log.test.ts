import { createCombat, type CombatEvent, type PlacedUnit } from '@lotr-tactics/sim';
import { describe as group, expect, it } from 'vitest';
import { PRESETS, fightBoards } from '../src/boards.js';
import { describe, logClass, unitName } from '../src/log.js';

const sam: PlacedUnit = { unitId: 'sam', star: 2, col: 3, row: 3, items: [] };
const combat = createCombat({ seed: 1, stage: 2, teams: { A: [sam], B: PRESETS.duel } });
const units = combat.state.units;

group('event log', () => {
  it('names units with their team', () => {
    expect(unitName(units[0]!)).toBe('Sam (A)');
    expect(unitName(units[1]!)).toBe('Sam (B)');
  });

  it('describes events with the tick and unit names', () => {
    const lines: [CombatEvent, string | null][] = [
      [{ type: 'spawn', tick: 0, unit: 0, unitId: 'sam', team: 'A', hex: units[0]!.hex, star: 2, summon: false, owner: null }, '[0] Sam (A) ★2 starts at (3, 3)'],
      [{ type: 'move', tick: 3, unit: 0, from: units[0]!.hex, to: units[0]!.hex, arriveTick: 18 }, null],
      [{ type: 'attack', tick: 1, unit: 0, target: 1, ranged: false, hitTick: 1 }, '[1] Sam (A) attacks Sam (B)'],
      [
        { type: 'damage', tick: 1, source: 0, target: 1, amount: 42, absorbed: 10, damageType: 'physical', crit: true, kind: 'attack', savedBy: null, poison: false },
        '[1] Sam (A) deals 42 physical damage to Sam (B), crit, 10 absorbed',
      ],
      [
        { type: 'damage', tick: 5, source: 0, target: 1, amount: 120, absorbed: 0, damageType: 'magic', crit: false, kind: 'ability', savedBy: null, poison: false },
        '[5] Sam (A) deals 120 magic damage to Sam (B) (ability)',
      ],
      [{ type: 'cast', tick: 5, unit: 0, ability: 'Loyal', releaseTick: 17, readyTick: 20, aims: [] }, '[5] Sam (A) casts Loyal'],
      [
        { type: 'dash', tick: 5, unit: 0, from: units[0]!.hex, to: units[1]!.hex, departTick: 17, arriveTick: 37, kind: 'ability' },
        '[5] Sam (A) dashes to (3, 4)',
      ],
      [{ type: 'shield', tick: 5, source: 0, target: 0, amount: 150, expiresTick: 125, gift: null }, '[5] Sam (A) shields Sam (A) for 150 until tick 125'],
      [
        { type: 'status', tick: 6, source: 1, target: 0, status: 'stun', stat: null, value: null, expiresTick: 36, trait: null },
        '[6] Sam (A) is stunned until tick 36',
      ],
      [
        { type: 'status', tick: 7, source: 0, target: 0, status: 'buff', stat: 'attackSpeedPct', value: 10, expiresTick: null, trait: null },
        '[7] Sam (A) gains 10% Attack Speed for the rest of the fight',
      ],
      [
        { type: 'status', tick: 8, source: 1, target: 0, status: 'reduce', stat: 'armor', value: 30, expiresTick: 128, trait: null },
        '[8] Sam (A) loses 30% Armor until tick 128',
      ],
      [{ type: 'death', tick: 9, unit: 1, executedBy: null }, '[9] Sam (B) dies'],
      [{ type: 'end', tick: 9, outcome: 'A' }, '[9] Team A wins'],
      [{ type: 'end', tick: 1349, outcome: 'draw' }, '[1349] The fight is a draw'],
    ];
    for (const [event, line] of lines) expect(describe(event, units)).toBe(line);
  });

  it('names an interrupted caster, its ability from the cast it interrupts, and the unit whose stun interrupted it', () => {
    // The items preset against the stars preset, seed 4: team B's Éomer casts Spear thrust on 139, and team A's
    // Beregond stuns him on 149, interrupting it.
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('items', 'stars', 4) });
    while (fight.tick < 149) fight.step();
    const interrupt = fight.events.find((e) => e.type === 'interrupt')!;
    expect(interrupt).toEqual({ type: 'interrupt', tick: 149, unit: 9, source: 2, castTick: 139 });
    expect(describe(interrupt, fight.state.units, fight.events)).toBe("[149] Éomer (B)'s Spear thrust is interrupted by Beregond (A)");
    // Without the events, the cast it interrupts can't be named.
    expect(describe(interrupt, fight.state.units)).toBe("[149] Éomer (B)'s cast is interrupted by Beregond (A)");
  });

  it('names a shrugging Hobbit, the unit whose control effect it shrugged off, the effect and the shrugs it has left', () => {
    expect(describe({ type: 'shrug', tick: 40, unit: 0, source: 1, status: 'stun', left: 1 }, units)).toBe("[40] Sam (A) shrugs off Sam (B)'s stun (1 shrug left)");
    expect(describe({ type: 'shrug', tick: 41, unit: 0, source: 1, status: 'stun', left: 0 }, units)).toBe("[41] Sam (A) shrugs off Sam (B)'s stun (0 shrugs left)");
    expect(describe({ type: 'shrug', tick: 42, unit: 0, source: 1, status: 'knockback', left: 2 }, units)).toBe("[42] Sam (A) shrugs off Sam (B)'s knockback (2 shrugs left)");
  });

  it('describes slice A2’s displacements, silences, taunts and executes', () => {
    // The control preset against the rohirrim preset, seed 4, and seed 5 for the execute.
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('control', 'rohirrim', 4) });
    while (fight.tick < 300) fight.step();
    const lines = fight.events.filter((e) => e.type === 'displace' || (e.type === 'status' && (e.status === 'silence' || e.status === 'taunt'))).map((e) => describe(e, fight.state.units, fight.events));
    expect(lines).toEqual([
      '[123] Legolas (B) is silenced until tick 213',
      '[155] Háma (B) is taunted by Boromir (A) until tick 215',
      '[155] Théoden (B) is taunted by Boromir (A) until tick 215',
      '[155] Aragorn (B) is taunted by Boromir (A) until tick 215',
      // One line for a swap's pair.
      '[212] Sam (B) swaps places with Merry (B)',
      null,
      '[237] Théoden (B) knocks Grishnákh (A) back 1 hex',
      '[267] Treebeard (A) throws Háma (B) to (2, 2)',
      '[284] Sam (A) swaps places with Grishnákh (A)',
      null,
      '[299] Sauron (A) knocks Théoden (B) back 2 hexes',
    ]);
    const execute = createCombat({ seed: 5, stage: 2, teams: fightBoards('control', 'rohirrim', 5) });
    while (execute.tick < 159) execute.step();
    const death = execute.events.find((e) => e.type === 'death' && e.executedBy !== null)!;
    expect(death).toEqual({ type: 'death', tick: 159, unit: 9, executedBy: 5 });
    expect(describe(death, execute.state.units, execute.events)).toBe('[159] Grishnákh (A) executes Merry (B)');
  });

  it('names a swap from the ally’s event when the caster had no move of its own', () => {
    const ally: CombatEvent = { type: 'displace', tick: 30, unit: 1, source: 0, kind: 'swap', path: [units[1]!.hex, units[0]!.hex], departTick: 30, arriveTick: 35 };
    expect(describe(ally, units, [ally])).toBe('[30] Sam (A) swaps places with Sam (B)');
  });

  it('names the prey and the side hunting it, a flank charge and the enemy it goes for, and a leap', () => {
    expect(describe({ type: 'prey', tick: 0, team: 'B', unit: 0 }, units)).toBe("[0] Team B's Nazgûl hunt Sam (A)");
    // The mixed preset against the traits preset, seed 1: team B's Sharku charges Boromir 2 seconds in.
    const fight = createCombat({ seed: 1, stage: 2, teams: fightBoards('mixed', 'traits', 1) });
    while (fight.tick < 60) fight.step();
    const charge = fight.events.find((e) => e.type === 'dash' && e.kind === 'flank')!;
    // As the log is written, on the charge's tick, the Rider's target names the enemy it goes for.
    expect(describe(charge, fight.state.units, fight.events)).toBe('[60] Sharku (B) makes a flank charge to (3, 2) at Boromir (A)');
    while (!fight.isOver()) fight.step();
    // Later, the charge's damage on arrival names it.
    expect(describe(charge, fight.state.units, fight.events)).toBe('[60] Sharku (B) makes a flank charge to (3, 2) at Boromir (A)');
    const leap = { type: 'dash', tick: 0, unit: 0, from: units[0]!.hex, to: units[1]!.hex, departTick: 0, arriveTick: 20, kind: 'leap' } as const;
    expect(describe(leap, units)).toBe('[0] Sam (A) leaps to (3, 4)');
  });

  it("says whose stack a trait's buff is", () => {
    const stack = (trait: 'istari' | 'rohan', stat: 'abilityPower' | 'attackSpeedPct', value: number): CombatEvent => ({
      type: 'status', tick: 90, source: 0, target: 0, status: 'buff', stat, value, expiresTick: null, trait,
    });
    expect(describe(stack('istari', 'abilityPower', 12), units)).toBe('[90] Sam (A) gains 12 Ability Power from growing power for the rest of the fight');
    expect(describe(stack('rohan', 'attackSpeedPct', 5), units)).toBe('[90] Sam (A) gains 5% Attack Speed from the tide of battle for the rest of the fight');
  });
});

group("the event log's Gift lines", () => {
  it('names the Gift, its team and the units it acts on, and a Gift heal or shield', () => {
    const fight = createCombat({ seed: 1, stage: 2, teams: { A: [sam, { ...sam, unitId: 'frodo', col: 2 }], B: PRESETS.duel }, gifts: { A: ['beorns-honey'], B: ['horn-of-helm'] } });
    const lines = fight.events.flatMap((e) => (e.type === 'gift' ? [describe(e, fight.state.units)] : []));
    // Units in action-slot order.
    expect(lines).toEqual(["[0] Team A's Beorn's Honey acts on Frodo (A), Sam (A)", "[0] Team B's Horn of Helm Hammerhand acts on Frodo (A), Sam (A)"]);
    expect(describe({ type: 'heal', tick: 30, source: 0, target: 0, amount: 12, gift: 'hands-of-the-king' }, units)).toBe('[30] Sam (A) heals Sam (A) for 12 (Hands of the King)');
    expect(describe({ type: 'shield', tick: 0, source: 0, target: 0, amount: 200, expiresTick: 240, gift: 'light-of-valinor' }, units)).toBe(
      '[0] Sam (A) shields Sam (A) for 200 until tick 240 (Light of Valinor)',
    );
  });

  it('reads roster slice B’s pull, shrug of a pull, drain, Despair and feed', () => {
    const pull: CombatEvent = { type: 'displace', tick: 40, unit: 1, source: 0, kind: 'pull', path: [{ q: 3, r: 4 }, units[0]!.hex], departTick: 40, arriveTick: 50 };
    expect(describe(pull, units)).toMatch(/^\[40\] Sam \(A\) drags Sam \(B\) next to it, to \(\d, \d\)$/);
    expect(describe({ type: 'shrug', tick: 40, unit: 1, source: 0, status: 'pull', left: 1 }, units)).toBe("[40] Sam (B) shrugs off Sam (A)'s pull (1 shrug left)");
    expect(describe({ type: 'drain', tick: 41, source: 0, target: 1, amount: 40 }, units)).toBe('[41] Sam (A) drains 40 mana from Sam (B)');
    expect(describe({ type: 'status', tick: 42, source: 0, target: 1, status: 'despair', stat: null, value: 25, expiresTick: 162, trait: null }, units)).toBe(
      '[42] Sam (B) falls into Despair, dealing 25% less damage, until tick 162',
    );
    expect(describe({ type: 'feed', tick: 43, unit: 0, target: 1, amount: 10 }, units)).toBe('[43] Sam (A) feeds Sam (B) 10 mana');
    expect(describe({ type: 'feed', tick: 43, unit: 0, target: 1, amount: 0 }, units)).toBe('[43] Sam (A) feeds Sam (B) no mana, as it was casting or full');
  });
});

group("the event log's Grace and save lines", () => {
  it('reads a Grace as its giver giving it, and a save as the hit with whose Grace left the unit at 1 Health', () => {
    // The gaps preset against the control preset, seed 10: Arwen (4) graces Gimli (1) on 286, and on 308
    // Treebeard's (9) blow would have killed him: the save, then Arwen's heal.
    const fight = createCombat({ seed: 10, stage: 2, teams: fightBoards('gaps', 'control', 10) });
    while (fight.tick < 308) fight.step();
    const line = (e: CombatEvent | undefined) => describe(e!, fight.state.units, fight.events);
    const grace = fight.events.find((e) => e.type === 'status' && e.status === 'grace' && e.target === 1);
    expect(line(grace)).toBe('[286] Arwen (A) gives Gimli (A) Grace until tick 436');
    const save = fight.events.find((e) => e.type === 'damage' && e.savedBy !== null);
    expect(save).toEqual({ type: 'damage', tick: 308, source: 9, target: 1, amount: 8, absorbed: 0, damageType: 'physical', crit: false, kind: 'attack', savedBy: 4, poison: false });
    expect(line(save)).toBe("[308] Treebeard (B) deals 8 physical damage to Gimli (A), saved by Arwen's Grace at 1 Health");
    // The heal after it is a heal's line.
    const heal = fight.events[fight.events.indexOf(save!) + 1];
    expect(line(heal)).toBe('[308] Arwen (A) heals Gimli (A) for 345');
  });

  it('marks a save as a death is marked, and other lines by their type', () => {
    const hit = { type: 'damage', tick: 1, source: 0, target: 1, amount: 8, absorbed: 0, damageType: 'physical', crit: false, kind: 'attack', poison: false } as const;
    expect(logClass({ ...hit, savedBy: 0 })).toBe('line damage saved');
    expect(logClass({ ...hit, savedBy: null })).toBe('line damage');
    expect(logClass({ type: 'death', tick: 9, unit: 1, executedBy: null })).toBe('line death');
    expect(logClass({ type: 'dash', tick: 60, unit: 0, from: units[0]!.hex, to: units[1]!.hex, departTick: 60, arriveTick: 70, kind: 'flank' })).toBe('line dash flank');
  });
});

group("the event log's poison and Wounded lines", () => {
  it('reads a poison as its poisoner poisoning the unit, Wounded as its cut, a tick as from the poison, and a Wounded heal', () => {
    // The lair preset against the full preset, seed 53: Shelob (1) stings Aragorn (10) on 275, dies on 308, and
    // her poison ticks on to 395; on 391 Aragorn heals himself 120, Wounded, and Dáin (8) 240.
    const fight = createCombat({ seed: 53, stage: 2, teams: fightBoards('lair', 'full', 53) });
    while (fight.tick < 395) fight.step();
    const line = (e: CombatEvent | undefined) => describe(e!, fight.state.units, fight.events);
    const find = (test: (e: CombatEvent) => boolean) => fight.events.find(test);
    expect(line(find((e) => e.type === 'status' && e.status === 'poison'))).toBe('[275] Shelob (A) poisons Aragorn (B), 160 damage a second, until tick 395');
    expect(line(find((e) => e.type === 'status' && e.status === 'wounded'))).toBe('[275] Aragorn (B) is Wounded, receiving 50% less healing, until tick 395');
    const ticks = fight.events.filter((e) => e.type === 'damage' && e.poison);
    expect(ticks.map(line)).toEqual([305, 335, 365, 395].map((t) => `[${t}] Shelob (A) deals 160 true damage to Aragorn (B) from Shelob's poison`));
    expect(line(find((e) => e.type === 'heal' && e.tick === 391 && e.target === 10))).toBe('[391] Aragorn (B) heals Aragorn (B) for 120 (Wounded)');
    expect(line(find((e) => e.type === 'heal' && e.tick === 391 && e.target === 8))).toBe('[391] Aragorn (B) heals Dáin (B) for 240');
    expect(logClass(ticks[0]!)).toBe('line damage poison');
    expect(logClass(find((e) => e.type === 'status' && e.status === 'poison')!)).toBe('line status poison');
    expect(logClass(find((e) => e.type === 'status' && e.status === 'wounded')!)).toBe('line status');
  });

  it('reads a heal as whole once Wounded has expired, and on the tick its Wounded comes only after it', () => {
    const wounded = { type: 'status', tick: 10, source: 1, target: 0, status: 'wounded', stat: null, value: 50, expiresTick: 130, trait: null } as const;
    const heal = (tick: number) => ({ type: 'heal', tick, source: 0, target: 0, amount: 40, gift: null }) as const;
    const early = heal(10);
    const events: CombatEvent[] = [early, wounded, heal(10), heal(129), heal(130)];
    expect(events.map((e) => describe(e, units, events))).toEqual([
      '[10] Sam (A) heals Sam (A) for 40',
      '[10] Sam (A) is Wounded, receiving 50% less healing, until tick 130',
      '[10] Sam (A) heals Sam (A) for 40 (Wounded)',
      '[129] Sam (A) heals Sam (A) for 40 (Wounded)',
      '[130] Sam (A) heals Sam (A) for 40',
    ]);
  });
});

