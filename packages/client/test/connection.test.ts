import type { MatchView, ServerMessage } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { againstBots, linkSeed, linkTestStart } from '../src/connection.js';
import { yourFight, yourTeam } from '../src/fights.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

function lastState(inbox: ServerMessage[]): MatchView {
  for (let i = inbox.length - 1; i >= 0; i--) {
    const m = inbox[i]!;
    if (m.type === 'state') return m.state;
  }
  throw new Error('No state yet.');
}

describe('a game against bots', () => {
  it('starts on the server with the person in seat 0 and bots in the other seats', async () => {
    const inbox: ServerMessage[] = [];
    new ServerGame(1, { message: (m) => inbox.push(m), closed: () => {} });
    expect(inbox).toEqual([]);
    await flush();
    expect(inbox.map((m) => m.type)).toEqual(['joined', 'lobby', 'lobby', 'state']);
    const started = inbox[2]!;
    const lobby = started.type === 'lobby' ? started.lobby : null;
    expect(lobby!.started).toBe(true);
    expect(lobby!.seats.map((s) => s.name)).toEqual(['You', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7']);
    expect(lastState(inbox).step.kind).toBe('planning');
    expect(lastState(inbox).type).toBe('pve');
  });

  it('plays to the end, finding the person\'s fight each round', async () => {
    const host = fakeHost();
    const inbox: ServerMessage[] = [];
    const connection = new ServerGame(5, { message: (m) => inbox.push(m), closed: () => {} }, host);
    await flush();
    let fights = 0;
    for (let i = 0; i < 500 && lastState(inbox).step.kind !== 'over'; i++) {
      const state = lastState(inbox);
      const last = inbox.at(-2);
      if (state.step.kind === 'fight' && last?.type === 'round') {
        fights++;
        const fight = yourFight(last.round, 0);
        if (fight !== null) expect(fight.home === 0 ? 'A' : 'B').toBe(yourTeam(fight, 0));
      }
      // The person never buys anything: Ready in planning and after fights, and the timer in Councils.
      if (state.step.kind !== 'council' && state.me.placement === null) connection.send({ type: 'ready' });
      else {
        host.time += state.step.ms!;
        connection.update();
      }
      await flush();
    }
    const over = lastState(inbox);
    expect(over.step.kind).toBe('over');
    expect(over.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(fights).toBeGreaterThan(5);
  });
});

describe('a game against bots from a link', () => {
  it('asks for a seed only when the link gives one that can be a seed', () => {
    expect(againstBots('Ann')).toEqual([{ type: 'create', name: 'Ann' }, { type: 'start' }]);
    expect(againstBots('Ann', 7)).toEqual([{ type: 'create', name: 'Ann', seed: 7 }, { type: 'start' }]);
    expect([null, '', '7', '0', '4294967295', '4294967296', '-1', '1.5', '7x', ' 7'].map(linkSeed)).toEqual([null, null, 7, 0, 4294967295, null, null, null, null, null]);
  });
});

describe('a test start from a link', () => {
  const parse = (hash: string) => linkTestStart(new URLSearchParams(hash));

  it('reads the round and the gold, each optional', () => {
    expect(parse('bots&round=3-2&gold=50')).toEqual({ stage: 3, round: 2, gold: 50 });
    expect(parse('bots&round=4-1')).toEqual({ stage: 4, round: 1, gold: 0 });
    expect(parse('bots&gold=30')).toEqual({ stage: 1, round: 1, gold: 30 });
    expect(againstBots('Ann', 7, { stage: 3, round: 2, gold: 50 })[0]).toEqual({ type: 'create', name: 'Ann', seed: 7, testStart: { stage: 3, round: 2, gold: 50 } });
  });

  it('is null without either, or when one is malformed', () => {
    for (const hash of ['bots&seed=7', 'bots&round=3', 'bots&round=0-2', 'bots&round=3-2&gold=-5', 'bots&gold=lots', 'bots&gold=1.5', 'bots&gold=10000', 'bots&round=100-1']) {
      expect(parse(hash)).toBeNull();
    }
  });
});
