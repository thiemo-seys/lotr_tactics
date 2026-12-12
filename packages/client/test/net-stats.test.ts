import { describe, expect, it } from 'vitest';
import { NetStats, PING_LOST_MS, TRAFFIC_MS, utf8Bytes } from '../src/net-stats.js';

describe('NetStats', () => {
  it('times round trips by id, and keeps the last 10 for their average, best and worst', () => {
    const net = new NetStats();
    net.start();
    expect(net.roundTrips(0)).toBeNull();
    for (let i = 0; i < 12; i++) {
      const id = net.ping(i * 1000);
      expect(net.pong(id, i * 1000 + 10 + i)).toBe(true);
    }
    // The first two, of 10 and 11 ms, are gone.
    expect(net.roundTrips(12_000)).toEqual({ last: 21, average: 16.5, best: 12, worst: 21 });
    expect(net.lostPings(12_000)).toBe(0);
    // An answer to no ping, or to one already answered, is ignored.
    expect(net.pong(1, 20_000)).toBe(false);
    expect(net.pong(99, 20_000)).toBe(false);
  });

  it('counts a ping lost after 10 seconds without an answer, but not one sent before the connection dropped', () => {
    const net = new NetStats();
    net.start();
    const lost = net.ping(0);
    net.pong(net.ping(0), 30);
    expect(net.lostPings(PING_LOST_MS)).toBe(1);
    expect(net.pong(lost, PING_LOST_MS + 1)).toBe(false);
    net.ping(PING_LOST_MS);
    net.dropped();
    expect(net.lostPings(PING_LOST_MS * 3)).toBe(1);
  });

  it('counts lost pings from a server that never answers, with no round trip yet', () => {
    const net = new NetStats();
    net.start();
    net.ping(0);
    net.ping(2000);
    expect(net.lostPings(PING_LOST_MS - 1)).toBe(0);
    expect(net.roundTrips(PING_LOST_MS + 2000)).toBeNull();
    expect(net.lostPings(PING_LOST_MS + 2000)).toBe(2);
  });

  it('counts nothing until started, and starts afresh, forgetting pings when stopped', () => {
    const net = new NetStats();
    net.sent(100, 0);
    net.received(100, 0);
    expect([net.sentMessages, net.receivedMessages, net.rates(0).sentBytes]).toEqual([0, 0, 0]);
    net.start();
    net.sent(100, 0);
    const id = net.ping(0);
    net.stop();
    net.sent(100, 0);
    expect(net.sentMessages).toBe(1);
    expect(net.pong(id, 10)).toBe(false);
    net.start();
    expect([net.sentMessages, net.rates(0).sentBytes]).toEqual([0, 0]);
  });

  it('gives messages and bytes a second each way over the last 5 seconds, and totals since the start', () => {
    const net = new NetStats();
    net.start();
    net.sent(100, 0);
    for (let i = 0; i < 10; i++) net.received(500, 1000 + i * 100);
    expect(net.rates(4000)).toEqual({ sentMessages: 0.2, sentBytes: 20, receivedMessages: 2, receivedBytes: 1000 });
    // Five seconds on, the send has dropped out of the window; the totals keep it.
    expect(net.rates(TRAFFIC_MS + 500).sentMessages).toBe(0);
    expect([net.sentMessages, net.sentBytes, net.receivedMessages, net.receivedBytes, net.lastReceivedAt]).toEqual([1, 100, 10, 5000, 1900]);
  });
});

describe('utf8Bytes', () => {
  it('counts as UTF-8 encodes', () => {
    for (const text of ['', 'abc', 'Théoden', 'Glóin', '€', '🜂 ring', 'lone \ud800 surrogate', '\udc00']) {
      expect(utf8Bytes(text)).toBe(new TextEncoder().encode(text).length);
    }
  });
});
