import { describe, expect, it } from 'vitest';
import { baseStats } from '../src/combat/stats.js';
import { POOL_COPIES } from '../src/data/economy.js';
import { TEMPLATES } from '../src/data/templates.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import { UNIT_IDS } from '../src/game/pool.js';

const ROSTER = Object.values(UNITS);

const TABLE: Readonly<Record<UnitId, readonly [cost: number, template: string, range: number]>> = {
  sam: [1, 'tank', 1],
  pippin: [1, 'archer', 3],
  beregond: [1, 'tank', 1],
  hama: [1, 'tank', 1],
  grishnakh: [1, 'skirmisher', 1],
  gorbag: [1, 'archer', 4],
  haldir: [1, 'archer', 4],
  merry: [2, 'skirmisher', 1],
  gamling: [2, 'fighter', 1],
  balin: [2, 'bruiser', 1],
  lurtz: [2, 'archer', 4],
  sharku: [2, 'fighter', 1],
  radagast: [2, 'caster', 3],
  ringwraith: [2, 'skirmisher', 1],
  bilbo: [3, 'skirmisher', 1],
  gollum: [3, 'skirmisher', 1],
  gimli: [3, 'bruiser', 1],
  boromir: [3, 'bruiser', 1],
  eomer: [3, 'fighter', 2],
  ugluk: [3, 'archer', 3],
  faramir: [3, 'archer', 4],
  elrond: [4, 'support', 3],
  theoden: [4, 'fighter', 1],
  dain: [4, 'tank', 1],
  gothmog: [4, 'bruiser', 1],
  frodo: [4, 'skirmisher', 1],
  eowyn: [4, 'fighter', 1],
  khamul: [4, 'fighter', 1],
  legolas: [5, 'archer', 4],
  gandalf: [5, 'caster', 4],
  galadriel: [5, 'support', 3],
  'witch-king': [5, 'fighter', 1],
  treebeard: [5, 'tank', 2],
  sauron: [5, 'bruiser', 2],
  aragorn: [5, 'fighter', 1],
  saruman: [5, 'caster', 4],
  grima: [1, 'support', 3],
  shagrat: [2, 'tank', 1],
  'olog-hai': [4, 'bruiser', 1],
  'mouth-of-sauron': [4, 'support', 3],
  gloin: [1, 'bruiser', 1],
  bandobras: [2, 'bruiser', 1],
  arwen: [3, 'fighter', 1],
  alatar: [3, 'caster', 4],
  shelob: [5, 'bruiser', 1],
};

describe('stat templates', () => {
  it('include the Bruiser and the Support, with the numbers of sim-spec 7.2', () => {
    expect(TEMPLATES.bruiser).toEqual({ health: 700, attackDamage: 55, attackSpeed: 0.65, range: 1, armor: 30, magicResist: 30, startMana: 10, maxMana: 80 });
    expect(TEMPLATES.support).toEqual({ health: 500, attackDamage: 35, attackSpeed: 0.6, range: 3, armor: 20, magicResist: 20, startMana: 40, maxMana: 80 });
  });

  it('are named by each unit, as design.md section 5 gives them, whatever its classes', () => {
    for (const [id, [, template]] of Object.entries(TABLE)) expect(UNITS[id as UnitId].template, id).toBe(template);
  });

  it('set a unit’s own Range only for Pippin, Radagast, Éomer, Uglúk, Treebeard and Sauron', () => {
    expect(Object.fromEntries(ROSTER.filter((u) => u.range !== undefined).map((u) => [u.id, u.range]))).toEqual({
      pippin: 3,
      ugluk: 3,
      radagast: 3,
      eomer: 2,
      treebeard: 2,
      sauron: 2,
    });
  });

  it('give every unit the Range of design.md section 5: its own, otherwise its template’s', () => {
    for (const [id, [, , range]] of Object.entries(TABLE)) expect(baseStats(UNITS[id as UnitId], 1).range, id).toBe(range);
  });

  it('derive a Bruiser’s stats: Balin at cost 2', () => {
    expect(baseStats(UNITS.balin, 1)).toEqual({
      maxHealth: 805,
      attackDamage: 63,
      attackSpeed: 0.65,
      range: 1,
      armor: 35,
      magicResist: 35,
      abilityPower: 100,
      critChancePct: 25,
      critDamagePct: 140,
      dodgePct: 0,
      startMana: 10,
      maxMana: 80,
    });
  });

  it('derive a Support’s stats: Elrond at cost 4 and Galadriel at cost 5', () => {
    expect(baseStats(UNITS.elrond, 1)).toMatchObject({ maxHealth: 725, attackDamage: 51, attackSpeed: 0.6, range: 3, armor: 35, magicResist: 35, startMana: 40, maxMana: 80 });
    expect(baseStats(UNITS.galadriel, 1)).toMatchObject({ maxHealth: 800, attackDamage: 56, attackSpeed: 0.6, range: 3, armor: 40, magicResist: 40, startMana: 40, maxMana: 80 });
  });

  it('take a unit’s own Range and everything else from its template', () => {
    expect(baseStats(UNITS.pippin, 1)).toMatchObject({ maxHealth: 450, attackDamage: 46, attackSpeed: 0.75, range: 3, armor: 15, startMana: 0, maxMana: 60 });
    expect(baseStats(UNITS.radagast, 1)).toMatchObject({ maxHealth: 518, attackDamage: 40, attackSpeed: 0.65, range: 3, armor: 20, startMana: 20, maxMana: 70 });
    expect(baseStats(UNITS.eomer, 1)).toMatchObject({ maxHealth: 780, attackDamage: 72, attackSpeed: 0.7, range: 2, armor: 40, startMana: 0, maxMana: 60 });
    expect(baseStats(UNITS.treebeard, 1)).toMatchObject({ maxHealth: 1040, attackDamage: 72, attackSpeed: 0.6, range: 2, armor: 60, startMana: 30, maxMana: 90 });
    expect(baseStats(UNITS.sauron, 1)).toMatchObject({ maxHealth: 1120, attackDamage: 88, attackSpeed: 0.65, range: 2, armor: 50, startMana: 10, maxMana: 80 });
  });

  it('don’t come from the first class: Éowyn, a Guardian, is a Fighter, and Gimli, a Guardian, a Bruiser', () => {
    expect(baseStats(UNITS.eowyn, 1)).toMatchObject({ maxHealth: 870, attackSpeed: 0.7, armor: 45, startMana: 0, maxMana: 60 });
    expect(baseStats(UNITS.gimli, 1)).toMatchObject({ maxHealth: 910, attackDamage: 72, attackSpeed: 0.65, armor: 40, startMana: 10, maxMana: 80 });
  });
});

describe('costs and classes', () => {
  it('give each unit the cost of design.md section 5', () => {
    for (const [id, [cost]] of Object.entries(TABLE)) expect(UNITS[id as UnitId].cost, id).toBe(cost);
  });

  it('hold 9 units at every cost', () => {
    expect([1, 2, 3, 4, 5].map((cost) => ROSTER.filter((u) => u.cost === cost).length)).toEqual([9, 9, 9, 9, 9]);
  });

  it('make Faramir a Captain and Boromir a Guardian', () => {
    expect([...UNITS.faramir.classes].sort()).toEqual(['archer', 'captain']);
    expect([...UNITS.boromir.classes].sort()).toEqual(['captain', 'guardian']);
  });

  it('put the copies of each cost in the pool, by the moved costs', () => {
    const perCost = [1, 2, 3, 4, 5].map((cost) => UNIT_IDS.filter((id) => UNITS[id].cost === cost).reduce((n, id) => n + POOL_COPIES[UNITS[id].cost], 0));
    expect(perCost).toEqual([9 * 22, 9 * 20, 9 * 17, 9 * 10, 9 * 9]);
  });
});
