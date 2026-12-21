import type { Tone } from '../../src/sound.js';

export interface Built {
  readonly tones: readonly Tone[];
  readonly marks: readonly { readonly at: number; readonly label: string }[];
  readonly length: number;
}

export const toneEnd = (t: Tone) => (t.at ?? 0) + t.attack + t.decay;
export const shift = (tones: readonly Tone[], by: number) => tones.map((t) => ({ ...t, at: (t.at ?? 0) + by }));

const LO = Math.log(30);
const HI = Math.log(14000);

function shape(t: Tone, x: (s: number) => number, y: (hz: number) => number, amp: number): string {
  const s = t.at ?? 0;
  const e = toneEnd(t);
  const noise = t.wave === 'noise';
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= 16; i++) {
    const tt = s + ((e - s) * i) / 16;
    const rel = tt - s;
    const env = rel < t.attack ? rel / t.attack : Math.exp((-4.6 * (rel - t.attack)) / t.decay);
    const hz = t.to !== undefined ? t.hz * (t.to / t.hz) ** (i / 16) : t.hz;
    const half = amp * (t.gain / 100) * env + (noise ? 0 : 0.6);
    const band = noise ? (0.5 / (t.q ?? 1)) * (y(hz / 2) - y(hz)) * env : 0;
    top.push(`${x(tt).toFixed(1)},${(y(hz) - half - band).toFixed(1)}`);
    bottom.unshift(`${x(tt).toFixed(1)},${(y(hz) + half + band).toFixed(1)}`);
  }
  const opacity = noise ? 1 : t.wave === 'sine' ? 0.9 : t.wave === 'triangle' ? 0.75 : 0.6;
  return `<polygon points="${top.join(' ')} ${bottom.join(' ')}" fill="${noise ? 'rgba(237,231,216,.28)' : 'var(--c)'}" opacity="${opacity}"/>`;
}

export function draw(svg: SVGSVGElement, b: Built, mini: boolean, least = 1): void {
  const W = svg.clientWidth;
  const H = svg.clientHeight;
  if (W === 0 || H === 0) return;
  const [L, R, Tp, Bt] = mini ? [4, 4, 4, 4] : [52, 16, 28, 28];
  const span = Math.max(b.length, least);
  const x = (s: number) => L + ((W - L - R) * s) / span;
  const y = (hz: number) => Tp + (H - Tp - Bt) * (1 - (Math.log(hz) - LO) / (HI - LO));
  let out = '';
  if (!mini) {
    const release = b.marks[1]?.at ?? 0;
    out += `<rect x="${L}" y="${Tp}" width="${Math.max(0, x(release) - L)}" height="${H - Tp - Bt}" fill="var(--c)" opacity=".07"/>`;
    for (const hz of [100, 1000, 10000])
      out += `<line x1="${L}" x2="${W - R}" y1="${y(hz)}" y2="${y(hz)}" stroke="#2a3444"/><text x="${L - 8}" y="${y(hz) + 4}" text-anchor="end">${hz < 1000 ? hz : `${hz / 1000}k`} Hz</text>`;
    const step = span > 2.4 ? 0.5 : span > 1.2 ? 0.25 : span > 0.6 ? 0.1 : 0.05;
    const every = W < 520 ? 2 : 1;
    for (let i = 0, s = 0; s <= span + 1e-9; i++, s = i * step) if (i % every === 0) out += `<text x="${x(s)}" y="${H - 8}" text-anchor="middle">${+s.toFixed(2)} s</text>`;
    for (const m of b.marks)
      out += `<line x1="${x(m.at)}" x2="${x(m.at)}" y1="${Tp - 6}" y2="${H - Bt}" stroke="var(--c)" stroke-dasharray="3 4" opacity=".7"/><text class="ph" x="${x(m.at) + 6}" y="${Tp - 10}">${m.label}</text>`;
  }
  out += b.tones.map((t) => shape(t, x, y, mini ? 10 : 30)).join('');
  if (!mini) out += `<line id="head" x1="${L}" x2="${L}" y1="${Tp}" y2="${H - Bt}" stroke="#f3d27a" stroke-width="2" opacity="0"/>`;
  svg.innerHTML = out;
  svg.dataset.l = String(L);
  svg.dataset.w = String(W - L - R);
  svg.dataset.span = String(span);
}
