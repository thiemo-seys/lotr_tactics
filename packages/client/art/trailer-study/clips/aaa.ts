// Style 1, "The Shadow Gathers": an AAA cinematic. Wide letterboxed frame, film grain, a cold-dark
// grade, title cards in Cinzel on black, hero moments in slow motion, a cut montage, a crane-up
// reveal and a title over the dimmed board. Sound: drone, horn, braams, risers and an impact under
// the game's battle music (mix.mjs).

import brand from '../../../src/brand.json';
import type { Clip, Shot, ShotContext, View } from '../engine.js';
import { FELLOWSHIP_VS_MORDOR as F1, ROHAN_VS_ISENGARD as F2, black, envelope, grain, letterbox, lerp, moment, move, near, orbit, shake, smooth, span, vignette } from '../kit.js';

const W = 1920;
const H = 1080;
const GRADE = 'contrast(1.18) saturate(0.82) brightness(0.92)';

/** A title card's words, fading and sharpening in over [a, b] and out over [c, d]. */
function words(text: string, t: number, a: number, b: number, c: number, d: number, size = 40): string {
  const shown = envelope(t, a, b, c, d);
  if (shown <= 0) return '';
  const rise = span(t, a, c, (x) => x);
  return `<div class="aaa-card" style="opacity:${shown.toFixed(3)};filter:blur(${((1 - span(t, a, b)) * 8).toFixed(2)}px);transform:scale(${lerp(1.06, 1, rise).toFixed(4)});font-size:${size}px">${text}</div>`;
}

/** A shot of a unit's cast in slow motion, the camera turning round it. */
function heroShot(seconds: number, arena: Shot['arena'], input: typeof F1, unit: Parameters<typeof moment>[2] & string, team: 'A' | 'B', lead: number, rate: number, camera: (t: number, c: ShotContext) => View): Shot {
  const at = moment(input, 'cast', unit, team);
  return { seconds, arena, fight: { input, from: at - lead, rate }, camera, filter: GRADE };
}

const montage = (unit: Parameters<typeof moment>[2] & string, team: 'A' | 'B', angle: number, radius: number, height: number, lift: number): Shot => {
  const at = moment(F2, 'cast', unit, team);
  return {
    seconds: 0.75,
    arena: 'osgiliath',
    fight: { input: F2, from: at - 0.25, rate: 0.7 },
    filter: GRADE,
    camera: (t, c) => shake(orbit(c.at(unit, team), lerp(radius, radius * 0.82, t / 0.75), height, angle + t * 0.25, 32, lift), t, 0.025),
  };
};

export const AAA: Clip = {
  id: 'aaa',
  title: 'The Shadow Gathers (AAA cinematic)',
  fps: 24,
  width: W,
  height: H,
  css: `
    .aaa-card { position:absolute; inset:0; background:radial-gradient(ellipse 45% 22% at center, rgba(0,0,0,.55), transparent); display:flex; align-items:center; justify-content:center; font-family:Cinzel, serif; font-weight:400;
      letter-spacing:.3em; color:#f4ead4; text-shadow:0 0 18px rgba(255,190,110,.35), 0 0 2px rgba(0,0,0,.9); text-align:center; }
    .aaa-title { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:Cinzel, serif; color:#efe4cc; }
    .aaa-title .name { font-weight:900; font-size:132px; line-height:1; background:linear-gradient(100deg,#8a6a2e 0%,#e9c77a 30%,#fff4d6 var(--shine),#e2bb63 calc(var(--shine) + 8%),#8a6a2e 100%);
      -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 4px 24px rgba(0,0,0,.8)) drop-shadow(0 0 30px rgba(255,170,80,.25)); }
    .aaa-title .rule { width:520px; height:1px; margin:28px 0 22px; background:linear-gradient(90deg,transparent,#c9a55c,transparent); }
    .aaa-title .tag { font-size:26px; letter-spacing:.42em; }
    .aaa-title .cta { margin-top:46px; font-size:20px; letter-spacing:.5em; color:#d8c9a8; }
    .aaa-notice { position:absolute; left:0; right:0; bottom:150px; text-align:center; font:15px 'Inter Variable', sans-serif; color:rgba(220,210,190,.55); padding:0 260px; }
  `,
  shots: [
    // Over the Fellowship's shoulders, towards Mordor's host and the fire behind it.
    {
      seconds: 4.5,
      arena: 'mordor',
      fight: { input: F1, from: 0, rate: 0.12 },
      filter: GRADE,
      camera: (t) => move({ position: [0.8, 1.5, 9.5], target: [0, 1.5, -5], fov: 30 }, { position: [0.3, 1.25, 7.2], target: [0, 1.6, -5], fov: 30 }, t / 4.5),
      overlay: (t) => words('A shadow falls across Middle-earth', t, 1.0, 2.0, 3.6, 4.4),
    },
    // The two lines, side on.
    {
      seconds: 3.5,
      arena: 'mordor',
      fight: { input: F1, from: 0.2, rate: 0.15 },
      filter: GRADE,
      camera: (t) => move({ position: [-10, 0.8, 0.3], target: [0, 1.1, 0], fov: 28 }, { position: [-7.2, 0.95, 0.1], target: [0, 1.15, 0], fov: 28 }, t / 3.5),
      overlay: (t) => words('Eight warlords muster for war', t, 0.3, 1.2, 2.7, 3.4),
    },
    // Black, on the braam.
    {
      seconds: 2,
      arena: 'mordor',
      camera: () => ({ position: [0, 10, 10], target: [0, 0, 0] }),
      overlay: (t) => black(1) + words('Only one will hold the field', t, 0.05, 0.6, 1.5, 1.95, 54),
    },
    heroShot(3, 'mordor', F1, 'aragorn', 'A', 0.45, 0.3, (t, c) => near(c, 'aragorn', 'A', [lerp(2.6, 1.6, smooth(t / 3)), lerp(2.3, 2.0, t / 3), lerp(2.6, 2.9, t / 3)], 1.0, 32)),
    heroShot(2.4, 'mordor', F1, 'gandalf', 'A', 0.5, 0.33, (t, c) => orbit(c.at('gandalf', 'A'), lerp(4.2, 3.5, smooth(t / 2.4)), 0.45, Math.PI + 0.35 - t * 0.08, 28, 1.75)),
    heroShot(3.1, 'mordor', F1, 'witch-king', 'B', 0.6, 0.35, (t, c) => orbit(c.at('witch-king', 'B'), lerp(5.8, 4.8, t / 3.1), 2.6, 0.95 - t * 0.12, 32, 1.7)),
    montage('treebeard', 'B', 0.3, 6.5, 1.6, 2.8),
    montage('saruman', 'B', -0.4, 3.6, 1.0, 1.5),
    montage('eowyn', 'A', Math.PI - 0.5, 3.2, 1.0, 1.2),
    montage('legolas', 'A', Math.PI + 0.6, 3.4, 1.1, 1.3),
    // Théoden's charge: slow, then up and away over the whole battle.
    {
      seconds: 4.5,
      arena: 'osgiliath',
      fight: { input: F2, from: moment(F2, 'cast', 'theoden', 'A') - 0.55, rate: (t) => lerp(0.22, 1.3, span(t, 1.1, 2.6)) },
      filter: GRADE,
      camera: (t, c) => {
        const centre = c.centre();
        return move(near(c, 'theoden', 'A', [1.4, 0.7, 2.6], 1.3, 32), { position: [centre[0] + 3, 10, centre[2] + 10.5], target: centre, fov: 40 }, span(t, 1.0, 4.5));
      },
    },
    // The title, over the board dimmed.
    {
      seconds: 7,
      arena: 'mordor',
      fight: { input: F1, from: 0, rate: 0.08 },
      filter: (t) => `${GRADE} brightness(${lerp(0.25, 0.4, t / 7).toFixed(3)}) blur(3px)`,
      camera: (t) => orbit([0, 0, -1], 17, 11, 0.4 - t * 0.04, 36),
      overlay: (t) => {
        const name = span(t, 0.25, 1.6);
        const shine = lerp(-20, 120, span(t, 1.2, 3.4, (x) => x));
        return (
          `<div class="aaa-title" style="opacity:${envelope(t, 0.2, 1.2, 6.3, 6.95).toFixed(3)}">` +
          `<div class="name" style="--shine:${shine.toFixed(1)}%;letter-spacing:${lerp(0.5, 0.14, name).toFixed(3)}em;filter:blur(${((1 - name) * 10).toFixed(2)}px)">${brand.name.toUpperCase()}</div>` +
          `<div class="rule" style="transform:scaleX(${span(t, 1.0, 2.2).toFixed(3)})"></div>` +
          `<div class="tag" style="opacity:${span(t, 1.6, 2.6).toFixed(3)}">${brand.tagline.toUpperCase()}</div>` +
          `<div class="cta" style="opacity:${span(t, 3.0, 3.8).toFixed(3)}">PLAY FREE IN YOUR BROWSER</div>` +
          `</div>` +
          `<div class="aaa-notice" style="opacity:${envelope(t, 3.6, 4.4, 6.3, 6.95).toFixed(3)}">${brand.notice}</div>`
        );
      },
    },
  ],
  frame: (t, frame) => {
    // Up from black at the start, a dip at each hard cut into black, and out at the end.
    const fade = Math.max(1 - span(t, 0, 1.6), span(t, 32.4, 33));
    return black(fade) + vignette(0.55) + grain(frame, 0.11) + letterbox(W, H, 2.39);
  },
};
