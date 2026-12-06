import { simulateCombat, type CombatInput } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { fightHash, fightLink, linkNote, readFightLink } from '../src/fight-link.js';

/** A full fight with items, the One Ring, Gifts, the Nine's Corruption and breeding pits stacks, as a game's can have. */
function gameFight(): CombatInput {
  const teams = fightBoards('full', 'traits', 3);
  const [first, ...rest] = teams.A;
  return {
    seed: 0xdeadbeef,
    stage: 4,
    teams: { A: [{ ...first!, ring: 2 }, ...rest], B: teams.B },
    gifts: { A: [], B: [] },
    oneRingCorruption: 2,
    pits: { A: 3, B: 0 },
  };
}

const read = (hash: string) => readFightLink(new URLSearchParams(hash));

describe('fight links', () => {
  it('carry a fight to the viewer, which replays it to the same result', () => {
    const input = gameFight();
    const link = fightLink('https://example.test/index.html', input, '0.3.1');
    expect(link.startsWith('https://example.test/index.html#fight=')).toBe(true);
    const back = readFightLink(new URLSearchParams(new URL(link).hash.slice(1)));
    expect(back).toEqual({ input, version: '0.3.1' });
    expect(simulateCombat((back as { input: CombatInput }).input)).toEqual(simulateCombat(input));
  });

  it('use only characters that need no escaping in a URL', () => {
    expect(fightHash(gameFight(), '0.3.1')).toMatch(/^fight=[A-Za-z0-9_-]+&v=0\.3\.1$/);
  });

  it('leave out anything the sim does not read', () => {
    const input = { ...gameFight(), extra: 'x', teams: { A: [{ ...gameFight().teams.A[0]!, hp: 9999 }], B: [] } };
    const back = read(fightHash(input as CombatInput, '1'));
    expect(back !== null && 'input' in back && Object.keys(back.input)).toEqual(['seed', 'stage', 'teams', 'gifts', 'oneRingCorruption', 'pits']);
    expect(back !== null && 'input' in back && Object.keys(back.input.teams.A[0]!)).toEqual(['unitId', 'star', 'col', 'row', 'items', 'ring']);
  });

  it('are nothing without a fight, and broken when cut short, garbled or of the wrong shape', () => {
    expect(read('a=full&b=traits')).toBeNull();
    const whole = fightHash(gameFight(), '1');
    const unreadable = "The link's fight can't be read. It may have been cut short when it was copied.";
    expect(read(whole.slice(0, whole.indexOf('&') - 7))).toEqual({ error: unreadable });
    expect(read('fight=***')).toEqual({ error: unreadable });
    expect(read('fight=')).toEqual({ error: unreadable });
    const encode = (data: unknown) => fightHash(data as CombatInput, '1');
    for (const data of [null, [], { seed: '1', stage: 1, teams: { A: [], B: [] } }, { seed: 1, stage: 1, teams: { A: [{ unitId: 'gimli', star: 1, col: 0, row: 0 }], B: [] } }, { seed: 1, stage: 1, teams: { A: [], B: [] }, gifts: 'x' }]) {
      expect(read(encode(data))).toEqual({ error: unreadable });
    }
  });

  it("are broken when the sim won't play their fight, and say why", () => {
    const input: CombatInput = { seed: 1, stage: 1, teams: { A: [{ unitId: 'nobody' as never, star: 1, col: 0, row: 0, items: [] }], B: [] } };
    expect(read(fightHash(input, '1'))).toEqual({ error: `The link's fight can't be played: Team A (0, 0): unknown unit "nobody".` });
    const offBoard: CombatInput = { ...gameFight(), stage: 0 };
    expect(read(fightHash(offBoard, '1'))).toEqual({ error: "The link's fight can't be played: The stage must be a whole number from 1, not 0." });
  });

  it('get a note in the viewer, with a tip only for an older version or a broken link', () => {
    const input = gameFight();
    expect(linkNote(null, '1.0.0')).toBeNull();
    expect(linkNote({ input, version: '1.0.0' }, '1.0.0')).toEqual({ text: 'Fight from a game', tone: null, tip: null });
    expect(linkNote({ input, version: '0.9.0' }, '1.0.0')).toEqual({
      text: 'Fight from v0.9.0',
      tone: 'older',
      tip: { title: 'Played in v0.9.0', text: 'This is v1.0.0. Numbers change between versions, so the fight may play out differently.' },
    });
    expect(linkNote({ input, version: '' }, '1.0.0')?.tip?.title).toBe('Played in an unknown version');
    expect(linkNote({ error: 'Why.' }, '1.0.0')).toEqual({ text: 'Broken fight link', tone: 'broken', tip: { title: 'Broken fight link', text: 'Why.' } });
  });
});
