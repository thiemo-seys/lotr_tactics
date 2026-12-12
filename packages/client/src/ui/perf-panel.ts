// The performance stats panel (docs/viewer-spec.md section 6, Performance stats), on both pages
// while the person has switched it on: the frame rate and frame times, what the renderer draws and
// how long the GPU takes, where each frame's CPU time goes, the connection to the game server, and
// what the page shows. Copy stats puts all of it on the clipboard as JSON, for a bug report. Its
// counting is in perf-stats.ts, net-stats.ts and gpu-timer.ts.

import { PROTOCOL_VERSION } from '@lotr-tactics/server';
import type { WebGLRenderer } from 'three';
import { CAPPED_FPS, type FrameCap } from '../frame-cap.js';
import { GpuTimer } from '../gpu-timer.js';
import type { NetStats } from '../net-stats.js';
import { FrameProbe, formatBytes, formatCount, formatMs, pace, targetFps, type FrameSummary, type Pace, type StatRow } from '../perf-stats.js';
import { el, icon, rebuild, setText, show, toggle } from './dom.js';
import { drawGraph } from './perf-graph.js';
import '../styles/perf-panel.css';

/** The scene the panel times and counts: its renderer, its ambience, and its draw. */
export interface PerfScene {
  readonly renderer: WebGLRenderer;
  readonly arena: { readonly ambience: unknown };
  render(): void;
}

/** What the page tells the panel. */
export interface PerfSource {
  /** Which page: the viewer or the play page. */
  readonly page: 'viewer' | 'play';
  /** The fight or game on screen, as rows. */
  game(): readonly StatRow[];
  /** More for Copy stats than the rows give, such as a fight link. */
  extra?(): Record<string, unknown>;
  /** The connection to the game server, if the page has one now. */
  net?(): { readonly net?: NetStats; ping?(): void } | null;
}

/** How often the panel's numbers change, in milliseconds: often enough to follow, slowly enough to read. */
const SHOW_MS = 250;
/** How often the round trip to the server is timed while the panel is on. */
const PING_MS = 2000;
const OPEN_KEY = 'lotr-tactics-perf-stats-open';
/** A mark for each pace, so it isn't told by colour alone. */
const PACE_MARK: Record<Pace, string> = { smooth: '●', uneven: '◆', slow: '▲' };

interface Memory {
  readonly usedJSHeapSize: number;
  readonly jsHeapSizeLimit: number;
}

/**
 * Times a page's frames and shows the stats. The page's frame loop calls `begin`, `lap` after each
 * part of its work, `draw` around the scene's draw, and `end`; while it is off, each is a check.
 */
export class PerfPanel {
  readonly root: HTMLElement;
  private readonly probe = new FrameProbe(() => performance.now());
  private readonly gpu: GpuTimer;
  private readonly summary: HTMLElement;
  private readonly graph: HTMLCanvasElement;
  private readonly details: HTMLElement;
  private readonly openButton: HTMLButtonElement;
  private readonly copyButton: HTMLButtonElement;
  private readonly sections: Record<'frames' | 'renderer' | 'cpu' | 'network' | 'game', HTMLElement>;
  private open = readOpen();
  private shownAt = -Infinity;
  private pingedAt = -Infinity;
  /** What the renderer drew in the last frame it drew. */
  private drawn = { calls: 0, triangles: 0 };
  private copied: ReturnType<typeof setTimeout> | undefined;

  private readonly renderer: WebGLRenderer;

  constructor(
    parent: HTMLElement,
    private readonly scene: PerfScene,
    private readonly frameCap: FrameCap,
    private readonly source: PerfSource,
  ) {
    this.renderer = scene.renderer;
    this.gpu = new GpuTimer(this.renderer.getContext() as WebGL2RenderingContext);
    this.summary = el('span', 'perf-summary');
    this.graph = el('canvas', 'perf-graph');
    this.graph.setAttribute('aria-hidden', 'true');
    this.openButton = el('button', 'perf-open', icon('chevron'));
    this.openButton.setAttribute('aria-controls', 'perf-details');
    this.copyButton = el('button', 'perf-copy', icon('link'), el('span', 'label', 'Copy stats'));
    this.sections = {
      frames: el('dl', 'perf-section'),
      renderer: el('dl', 'perf-section'),
      cpu: el('dl', 'perf-section'),
      network: el('dl', 'perf-section'),
      game: el('dl', 'perf-section'),
    };
    const titled = (title: string, section: HTMLElement) => el('section', '', el('h3', '', title), section);
    this.details = el(
      'div',
      'perf-details',
      titled('Frames', this.sections.frames),
      titled('Renderer', this.sections.renderer),
      titled('CPU per frame', this.sections.cpu),
      titled('Network', this.sections.network),
      titled(source.page === 'viewer' ? 'Fight' : 'Game', this.sections.game),
      this.copyButton,
    );
    this.details.id = 'perf-details';
    this.root = el('aside', 'perf-panel', el('div', 'perf-head', this.summary, this.graph, this.openButton), this.details);
    this.root.setAttribute('aria-label', 'Performance stats');
    this.root.hidden = true;
    parent.append(this.root);
    this.showOpen();
    this.openButton.addEventListener('click', (event) => {
      this.open = !this.open;
      saveOpen(this.open);
      this.showOpen();
      this.shownAt = -Infinity;
      if (event.detail > 0) this.openButton.blur();
    });
    // A hidden tab runs no frames: the first one back isn't counted as one frame as long as it was away.
    document.addEventListener('visibilitychange', () => this.probe.skipGap());
    this.copyButton.addEventListener('click', (event) => {
      this.copy();
      if (event.detail > 0) this.copyButton.blur();
    });
  }

  get on(): boolean {
    return this.probe.on;
  }

  /** Switches the stats on or off. While off, nothing is counted and the renderer counts as it did. */
  set on(on: boolean) {
    if (on === this.probe.on) return;
    this.probe.on = on;
    this.probe.reset();
    this.gpu.reset();
    this.shownAt = -Infinity;
    this.pingedAt = -Infinity;
    // The scene draws in several passes; the counts are of all of them, so they are reset once a frame here.
    this.renderer.info.autoReset = !on;
    this.renderer.info.reset();
    if (!on) this.source.net?.()?.net?.stop();
    show(this.root, on);
  }

  begin(now: number): void {
    this.probe.begin(now);
  }

  lap(part: string): void {
    this.probe.lap(part);
  }

  /** Draws the scene, timing it on the CPU as `part` and on the GPU, and counting what it drew. */
  draw(part: string): void {
    if (!this.probe.on) {
      this.scene.render();
      return;
    }
    const { info } = this.renderer;
    const before = info.render.frame;
    this.gpu.begin();
    this.scene.render();
    // The scene skips a frame where nothing on screen moves.
    const drawn = info.render.frame !== before;
    this.gpu.end(drawn);
    if (drawn) {
      this.drawn = { calls: info.render.calls, triangles: info.render.triangles };
      info.reset();
      this.probe.drew();
    }
    this.probe.lap(part);
  }

  end(now: number): void {
    if (!this.probe.on) return;
    this.probe.end();
    // A connection is counted from the first frame the stats see it, a new one after a game ends too.
    const link = this.source.net?.() ?? null;
    if (link?.net !== undefined && !link.net.counting) link.net.start();
    if (now - this.pingedAt >= PING_MS) {
      this.pingedAt = now;
      link?.ping?.();
    }
    if (now - this.shownAt < SHOW_MS) return;
    this.shownAt = now;
    this.render(now);
  }

  private render(now: number): void {
    const frames = this.probe.frames.summary(now);
    const target = targetFps(this.cap());
    const paced = pace(frames.fps, target);
    rebuild(this.summary, `${frames.fps}-${paced}-${frames.averageMs.toFixed(1)}`, () => [
      el('span', `perf-pace pace-${paced}`, el('span', 'mark', PACE_MARK[paced]), `${frames.fps} fps`, el('span', 'word', paced)),
      el('span', 'perf-ms', formatMs(frames.averageMs)),
    ]);
    drawGraph(this.graph, this.probe.frames.graph(), 1000 / target);
    if (!this.open) return;
    fill(this.sections.frames, this.frameRows(frames));
    fill(this.sections.renderer, this.rendererRows());
    fill(this.sections.cpu, this.cpuRows());
    const net = this.netRows(now);
    show(this.sections.network.parentElement!, net.length > 0);
    fill(this.sections.network, net);
    fill(this.sections.game, this.source.game());
  }

  private frameRows(frames: FrameSummary): StatRow[] {
    const cap = this.cap();
    // The frame rate and the average frame time are on the panel's first line.
    return [
      ['Drawn', `${frames.drawn} a second`],
      ['Worst frame', formatMs(frames.worstMs)],
      ['1% low', frames.low === null ? '–' : `${Math.round(frames.low)} fps`],
      ['Cap', cap === null ? 'off' : `${cap} fps`],
    ];
  }

  private rendererRows(): StatRow[] {
    const { info } = this.renderer;
    const canvas = this.renderer.domElement;
    const gpu = this.gpu.ms;
    return [
      ['GPU time', !this.gpu.available ? 'not offered by this browser' : gpu === null ? '–' : formatMs(gpu)],
      ['Draw calls', formatCount(this.drawn.calls)],
      ['Triangles', formatCount(this.drawn.triangles)],
      ['Geometries', formatCount(info.memory.geometries)],
      ['Textures', formatCount(info.memory.textures)],
      ['Shaders', formatCount(info.programs?.length ?? 0)],
      ['Resolution', `${canvas.width}×${canvas.height} at ${this.renderer.getPixelRatio()}×`],
      ['Ambience', this.scene.arena.ambience !== null ? 'moving' : 'still'],
    ];
  }

  private cpuRows(): StatRow[] {
    const parts = this.probe.parts.list();
    const rows: StatRow[] = parts.map(({ name, ms }) => [name, formatMs(ms)]);
    rows.push(['Total', formatMs(parts.reduce((sum, p) => sum + p.ms, 0))]);
    const memory = heap();
    if (memory !== null) rows.push(['JS heap', `${formatBytes(memory.usedJSHeapSize)} of ${formatBytes(memory.jsHeapSizeLimit)}`]);
    return rows;
  }

  private netRows(now: number): StatRow[] {
    const net = this.source.net?.()?.net;
    if (net === undefined) return [];
    const trips = net.roundTrips(now);
    const rates = net.rates(now);
    return [
      ['Connection', net.reconnects === 0 ? net.state : `${net.state}, ${net.reconnects} reconnect${net.reconnects === 1 ? '' : 's'}`],
      ['Round trip', trips === null ? '–' : `${Math.round(trips.last)} ms, from ${Math.round(trips.best)} to ${Math.round(trips.worst)}`],
      ['Lost pings', String(net.lostPings(now))],
      ['Sent', `${rates.sentMessages.toFixed(1)} messages, ${formatBytes(rates.sentBytes)} a second`],
      ['Received', `${rates.receivedMessages.toFixed(1)} messages, ${formatBytes(rates.receivedBytes)} a second`],
      ['Last message', net.lastReceivedAt === null ? '–' : `${((now - net.lastReceivedAt) / 1000).toFixed(1)} s ago`],
    ];
  }

  /** The frame rate cap, if it is on. */
  private cap(): number | null {
    return this.frameCap.on ? CAPPED_FPS : null;
  }

  private showOpen(): void {
    show(this.details, this.open);
    toggle(this.root, 'open', this.open);
    this.openButton.setAttribute('aria-expanded', String(this.open));
    this.openButton.setAttribute('aria-label', this.open ? 'Fewer stats' : 'More stats');
  }

  /** Everything the panel knows, as JSON, on the clipboard; where the page can't use it, shown to copy by hand. */
  private copy(): void {
    const text = JSON.stringify(this.report(performance.now()), null, 2);
    const byHand = () => void prompt('Copy the stats:', text);
    if (navigator.clipboard === undefined) return byHand();
    const label = this.copyButton.querySelector('.label')!;
    void navigator.clipboard.writeText(text).then(() => {
      setText(label, 'Stats copied');
      clearTimeout(this.copied);
      this.copied = setTimeout(() => setText(label, 'Copy stats'), 2000);
    }, byHand);
  }

  private report(now: number): Record<string, unknown> {
    const net = this.source.net?.()?.net;
    const rows = (list: readonly StatRow[]) => Object.fromEntries(list);
    return {
      page: this.source.page,
      version: __APP_VERSION__,
      build: __BUILD_ID__,
      protocol: PROTOCOL_VERSION,
      time: new Date().toISOString(),
      browser: navigator.userAgent,
      screen: { width: screen.width, height: screen.height, pixelRatio: devicePixelRatio },
      gpu: { name: gpuName(this.renderer.getContext()), timer: this.gpu.available },
      frames: { ...rounded(this.probe.frames.summary(now)), cap: this.cap(), times: this.probe.frames.graph().map(tenths) },
      renderer: rows(this.rendererRows()),
      cpu: rows(this.cpuRows()),
      network: net === undefined ? null : { ...rows(this.netRows(now)), roundTrips: net.roundTrips(now), lostPings: net.lostPings(now), totals: { sentMessages: net.sentMessages, sentBytes: net.sentBytes, receivedMessages: net.receivedMessages, receivedBytes: net.receivedBytes } },
      game: rows(this.source.game()),
      ...this.source.extra?.(),
    };
  }
}

/** A number to a tenth, for Copy stats. */
const tenths = (n: number) => Math.round(n * 10) / 10;

/** A frame summary's numbers to a tenth. */
function rounded(summary: FrameSummary): Record<string, number | null> {
  return Object.fromEntries(Object.entries(summary).map(([key, value]: [string, number | null]) => [key, value === null ? null : tenths(value)]));
}

/** Rows as a description list, rebuilt only when they change. */
function fill(section: HTMLElement, rows: readonly StatRow[]): void {
  rebuild(section, rows.map(([label, value]) => `${label}:${value}`).join('|'), () =>
    rows.map(([label, value]) => el('div', '', el('dt', '', label), el('dd', '', value))),
  );
}

/** The JS heap, which only Chromium tells. */
function heap(): Memory | null {
  return (performance as Performance & { memory?: Memory }).memory ?? null;
}

/** The graphics card, as the browser names it: some name it only through the debug extension. */
function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const named = String(gl.getParameter(gl.RENDERER));
  if (named !== 'WebKit WebGL') return named;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  return debug === null ? named : String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === 'open';
  } catch {
    return false;
  }
}

function saveOpen(open: boolean): void {
  try {
    localStorage.setItem(OPEN_KEY, open ? 'open' : 'closed');
  } catch {
    // The choice just isn't remembered.
  }
}
