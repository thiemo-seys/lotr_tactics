import { describe, expect, it } from 'vitest';
import { FrameProbe, FrameStats, GRAPH_FRAMES, PartTimes, formatBytes, formatCount, formatMs, lowFps, pace, targetFps } from '../src/perf-stats.js';

describe('FrameStats', () => {
  it('counts the frames of the last second, the ones drawn, and their average and worst time', () => {
    const stats = new FrameStats();
    // 60 frames 1000/60 ms apart over a second, every other one drawn, then one 50 ms hitch.
    let at = 0;
    for (let i = 0; i < 60; i++) stats.add((at += 1000 / 60), 1000 / 60, i % 2 === 0);
    stats.add((at += 50), 50, true);
    const summary = stats.summary(at);
    // The first frame, a whole second before the hitch, is out of the window.
    expect(summary.fps).toBe(59);
    expect(summary.drawn).toBe(30);
    expect(summary.worstMs).toBe(50);
    expect(summary.averageMs).toBeCloseTo((58 * (1000 / 60) + 50) / 59, 6);
  });

  it('forgets frames older than 5 seconds, and keeps the last 96 for the graph', () => {
    const stats = new FrameStats();
    for (let i = 1; i <= 400; i++) stats.add(i * 20, 20, true);
    expect(stats.graph()).toHaveLength(GRAPH_FRAMES);
    // 20 ms frames: a second holds 50, and a minute later nothing is left.
    expect(stats.summary(8000).fps).toBe(50);
    expect(stats.summary(60_000)).toEqual({ fps: 0, drawn: 0, averageMs: 0, worstMs: 0, low: 1000 / 20 });
    stats.clear();
    expect(stats.summary(8000).low).toBeNull();
  });
});

describe('lowFps', () => {
  it('gives the frame rate of the slowest 1% of frames, at least one, from their average time', () => {
    // 99 smooth frames and one slow one: the slowest 1% is that frame.
    expect(lowFps([...Array<number>(99).fill(10), 100])).toBe(10);
    // 199 smooth frames and one slow one: the slowest 1% is it and a smooth one, 55 ms on average.
    expect(lowFps([...Array<number>(199).fill(10), 100])).toBeCloseTo(1000 / 55, 6);
    // Fewer than 100 frames: the slowest alone.
    expect(lowFps([10, 40, 20])).toBe(25);
    expect(lowFps([])).toBeNull();
  });
});

describe('PartTimes', () => {
  it('keeps a running average of each part, in the order they were first timed', () => {
    const parts = new PartTimes();
    parts.add('update', 2);
    parts.add('draw', 10);
    expect(parts.list()).toEqual([
      { name: 'update', ms: 2 },
      { name: 'draw', ms: 10 },
    ]);
    // One slow frame moves the average a tenth of the way.
    parts.add('draw', 20);
    expect(parts.get('draw')).toBeCloseTo(11, 6);
    for (let i = 0; i < 200; i++) parts.add('draw', 20);
    expect(parts.get('draw')).toBeCloseTo(20, 3);
  });
});

describe('FrameProbe', () => {
  it("times each part with the page's clock, and counts frames from the browser's times", () => {
    let clock = 0;
    const probe = new FrameProbe(() => clock);
    probe.on = true;
    for (let frame = 0; frame < 3; frame++) {
      probe.begin(frame * 16);
      clock += 1;
      probe.lap('update');
      clock += 4;
      if (frame !== 1) probe.drew();
      probe.lap('draw');
      probe.end();
    }
    expect(probe.parts.list()).toEqual([
      { name: 'update', ms: 1 },
      { name: 'draw', ms: 4 },
    ]);
    // The first frame starts the count; the next two are 16 ms apart, the second of them drawn.
    expect(probe.frames.summary(32)).toMatchObject({ fps: 2, drawn: 1, averageMs: 16 });
  });

  it('does nothing while off, and starts afresh, so a gap while off is no frame', () => {
    let clock = 0;
    const probe = new FrameProbe(() => clock++);
    probe.begin(0);
    probe.lap('update');
    probe.end();
    expect(probe.parts.list()).toEqual([]);
    probe.on = true;
    probe.begin(100);
    probe.end();
    probe.on = false;
    probe.reset();
    probe.on = true;
    probe.begin(10_000);
    probe.end();
    probe.begin(10_016);
    probe.end();
    expect(probe.frames.summary(10_016)).toMatchObject({ fps: 1, worstMs: 16 });
  });
});

describe('FrameProbe across a hidden tab', () => {
  it("doesn't count the time a tab was hidden as one long frame", () => {
    const probe = new FrameProbe(() => 0);
    probe.on = true;
    probe.begin(0);
    probe.end();
    probe.begin(16);
    probe.end();
    // Hidden for 30 seconds: no frames, then the page is shown again.
    probe.skipGap();
    probe.begin(30_016);
    probe.end();
    probe.begin(30_032);
    probe.end();
    expect(probe.frames.summary(30_032)).toMatchObject({ fps: 1, worstMs: 16 });
    expect(Math.max(...probe.frames.graph())).toBe(16);
  });
});

describe('pace', () => {
  it('compares the frame rate with the cap, or 60 without one', () => {
    expect(targetFps(null)).toBe(60);
    expect(targetFps(30)).toBe(30);
    expect([pace(60, 60), pace(54, 60), pace(53, 60), pace(36, 60), pace(35, 60)]).toEqual(['smooth', 'smooth', 'uneven', 'uneven', 'slow']);
    expect(pace(29, 30)).toBe('smooth');
  });
});

describe('formatting', () => {
  it('shows milliseconds, counts and bytes short', () => {
    expect([formatMs(16.666), formatMs(250.4)]).toEqual(['16.7 ms', '250 ms']);
    expect([formatCount(999), formatCount(1234), formatCount(56_789), formatCount(4_500_000)]).toEqual(['999', '1.23k', '56.8k', '4.5M']);
    expect([formatBytes(512), formatBytes(2048), formatBytes(3 * 1024 * 1024)]).toEqual(['512 B', '2.0 KB', '3.0 MB']);
  });
});
