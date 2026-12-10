// Style 4, "Tabletop": a tilt-shift diorama. The board seen from above like painted miniatures on a
// table: a slow orbit, a shallow band of focus with the near and far edges blurred, bright toy
// colours, the fights in fast motion, and small placards for captions, each set down with a clack.
// The galloping battle theme (168 BPM in 6/8: a bar is 3 quarters).

import brand from '../../../src/brand.json';
import type { Clip } from '../engine.js';
import { FELLOWSHIP_VS_MORDOR as F1, ROHAN_VS_ISENGARD as F2, black, lerp, orbit, out, span } from '../kit.js';

const BAR = (60 / 168) * 3;
const SHOT = BAR * 4;
const GRADE = 'saturate(1.55) contrast(1.1) brightness(1.07)';

/** A placard with a caption, set down at `a` with a little drop and bounce. */
function placard(text: string, t: number, a: number, end: number): string {
  if (t < a) return '';
  const k = out((t - a) / 0.22);
  const bounce = Math.sin(Math.min(1, (t - a) / 0.35) * Math.PI) * (1 - k) * 8;
  const gone = span(t, end - 0.25, end);
  return `<div class="placard" style="transform:translate(-50%, ${(lerp(-40, 0, k) - bounce).toFixed(1)}px) rotate(-1.5deg);opacity:${(Math.min(1, k * 2) * (1 - gone)).toFixed(3)}">${text}</div>`;
}

/** The tilt-shift's blurred bands, top and bottom, over the board's own blur away from focus. */
const TILT = `<div class="tilt top"></div><div class="tilt bottom"></div>`;

export const DIORAMA: Clip = {
  id: 'diorama',
  title: 'Tabletop (tilt-shift diorama)',
  fps: 30,
  width: 1280,
  height: 720,
  css: `
    .tilt { position:absolute; left:0; right:0; height:300px; backdrop-filter:blur(7px); }
    .tilt.top { top:0; -webkit-mask-image:linear-gradient(#000 20%, transparent); mask-image:linear-gradient(#000 20%, transparent); }
    .tilt.bottom { bottom:0; -webkit-mask-image:linear-gradient(transparent, #000 80%); mask-image:linear-gradient(transparent, #000 80%); }
    .placard { position:absolute; left:50%; bottom:46px; font-family:'Inter Variable', sans-serif; font-weight:800; font-size:30px; color:#3a2610; background:#fbf3e2;
      padding:12px 28px; border-radius:10px; border:3px solid #3a2610; box-shadow:0 6px 0 #3a2610, 0 12px 22px rgba(0,0,0,.35); white-space:nowrap; }
    .sign { position:absolute; left:50%; top:50%; padding:26px 64px 30px; border-radius:22px; background:linear-gradient(#a06a3a,#7a4a22); border:5px solid #3a2610;
      box-shadow:0 10px 0 #3a2610, 0 26px 40px rgba(0,0,0,.45), inset 0 2px 0 rgba(255,255,255,.25); text-align:center; }
    .sign .name { font-family:Cinzel, serif; font-weight:900; font-size:76px; color:#fff1cc; text-shadow:0 4px 0 #3a2610; }
    .sign .cta { margin-top:8px; font-family:'Inter Variable', sans-serif; font-weight:800; font-size:22px; color:#ffe2a3; letter-spacing:.06em; }
    .small { position:absolute; bottom:14px; left:140px; right:140px; text-align:center; font:12px 'Inter Variable', sans-serif; color:rgba(255,255,255,.85); text-shadow:0 1px 2px #000; }
  `,
  shots: [
    {
      seconds: SHOT,
      arena: 'edoras',
      filter: GRADE,
      fight: { input: F2, from: 0, rate: (t) => (t < 1.2 ? 0.05 : 2.4) },
      camera: (t) => orbit([0, 0, 0.6], 12.5, 11.5, 0.75 - t * 0.07, 34),
      overlay: (t) => TILT + placard('Pick your heroes.', t, 0.35, SHOT),
    },
    {
      seconds: SHOT,
      arena: 'lothlorien',
      filter: GRADE,
      fight: { input: F1, from: 1.5, rate: 2.4 },
      camera: (t, c) => orbit(c.centre(), 11.5, 10, -0.6 + t * 0.08, 34),
      overlay: (t) => TILT + placard('Set them on the board.', t, 0.3, SHOT),
    },
    {
      seconds: SHOT,
      arena: 'osgiliath',
      filter: GRADE,
      fight: { input: F2, from: 4, rate: 2.2 },
      camera: (t, c) => orbit(c.centre(), lerp(11, 9.5, t / SHOT), 9, 2.4 - t * 0.07, 34),
      overlay: (t) => TILT + placard('Watch them fight it out.', t, 0.3, SHOT),
    },
    {
      seconds: SHOT,
      arena: 'edoras',
      filter: GRADE,
      fight: { input: F2, from: 9, rate: 1.5 },
      camera: (t, c) => orbit(c.centre(), lerp(10, 15, span(t, 0, SHOT)), lerp(9, 15, span(t, 0, SHOT)), 0.9 + t * 0.05, 34),
      overlay: (t) => {
        const k = out((t - 0.3) / 0.3);
        if (k <= 0) return TILT;
        const bounce = Math.sin(Math.min(1, (t - 0.3) / 0.45) * Math.PI) * (1 - k) * 14;
        return (
          TILT +
          `<div class="sign" style="transform:translate(-50%, calc(-50% + ${(lerp(-60, 0, k) - bounce).toFixed(1)}px)) rotate(-2deg);opacity:${Math.min(1, k * 2).toFixed(3)}"><div class="name">${brand.name}</div><div class="cta">Play free in your browser</div></div>` +
          `<div class="small" style="opacity:${span(t, 1.2, 1.8).toFixed(3)}">${brand.notice}</div>`
        );
      },
    },
  ],
  frame: (t) => black(Math.max(1 - span(t, 0, 0.5), span(t, SHOT * 4 - 0.5, SHOT * 4))),
};
