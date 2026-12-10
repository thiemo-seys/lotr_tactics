// Style 3, "The Red Book": a storybook. Each shot is a page of an old book, the fight seen through
// an inked plate beside words that write themselves in, with an illuminated capital and marginal
// devices drawn from the game's trait icons; the pages turn between shots, and the last is the
// title page. Sepia grade and paper grain; the calm theme (84 BPM, a page every bar and a half).

import type { TraitId } from '@lotr-tactics/sim';
import brand from '../../../src/brand.json';
import { TRAIT_ICONS, iconSvg } from '../../../src/icons.js';
import type { Clip } from '../engine.js';
import { FELLOWSHIP_VS_MORDOR as F1, ROHAN_VS_ISENGARD as F2, black, clamp01, lerp, moment, move, orbit, span } from '../kit.js';

const BAR = (60 / 84) * 4;
const PAGE = BAR * 1.5;
const INK = '#4a2c14';
const GRADE = 'sepia(.55) saturate(.9) contrast(1.04) brightness(1.08)';

type Rect = readonly [number, number, number, number];
/** Where the plate is on a story page: left, top, right, bottom. */
const PLATE: Rect = [520, 64, 1216, 656];

/** The parchment over everything but the plate, with the plate's inked frame. */
function parchment(plate: Rect): string {
  const [l, t, r, b] = plate;
  const hole = `${l}px ${t}px, ${l}px ${b}px, ${r}px ${b}px, ${r}px ${t}px, ${l}px ${t}px`;
  return (
    `<div class="parchment" style="clip-path:polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${hole})"></div>` +
    `<div class="plate" style="left:${l - 9}px;top:${t - 9}px;width:${r - l + 12}px;height:${b - t + 12}px"></div>`
  );
}

/** Words that ink themselves in from `a`, at `rate` letters a second, the first a red capital. */
function inked(text: string, t: number, a: number, rate = 44): string {
  const shown = Math.max(0, Math.floor((t - a) * rate));
  const first = text[0]!;
  const rest = text.slice(1);
  const head = rest.slice(0, shown);
  const fresh = rest.slice(shown, shown + 3);
  const tail = rest.slice(shown + 3);
  const capital = clamp01((t - a + 0.2) / 0.5);
  return `<div class="words"><span class="capital" style="opacity:${capital.toFixed(3)}">${first}</span>${head}<span style="opacity:.45">${fresh}</span><span style="opacity:0">${tail}</span></div>`;
}

/** A row of the game's trait icons, drawn as marginal devices. */
function devices(traits: readonly TraitId[], t: number, a: number): string {
  return `<div class="devices">${traits.map((trait, i) => `<span style="opacity:${clamp01((t - a - i * 0.18) / 0.4).toFixed(3)}">${iconSvg(TRAIT_ICONS[trait])}</span>`).join('')}</div>`;
}

const story = (words: string, traits: readonly TraitId[]) => (t: number) => parchment(PLATE) + inked(words, t, 0.45) + devices(traits, t, 2.6);

export const STORYBOOK: Clip = {
  id: 'storybook',
  title: 'The Red Book (storybook)',
  fps: 24,
  width: 1280,
  height: 720,
  css: `
    .parchment { position:absolute; inset:0; background:radial-gradient(ellipse at 40% 45%, #f4e7c9 0%, #ead7ae 55%, #c9a874 100%); }
    .plate { position:absolute; border:3px double ${INK}; outline:1px solid ${INK}; outline-offset:5px; box-shadow:inset 0 0 40px 18px rgba(234,215,174,.9); }
    .words { position:absolute; left:74px; top:120px; width:390px; font-family:Cinzel, serif; font-size:27px; line-height:1.55; color:${INK}; }
    .words .capital { float:left; font-weight:900; font-size:96px; line-height:.86; margin:6px 12px 0 0; color:#9b1c12; text-shadow:2px 2px 0 #d4a536; }
    .devices { position:absolute; left:74px; top:560px; display:flex; gap:18px; color:${INK}; } .devices svg { width:38px; height:38px; }
    .title-page { position:absolute; left:0; right:0; top:410px; text-align:center; font-family:Cinzel, serif; color:${INK}; }
    .title-page .name { font-weight:900; font-size:84px; color:#9b1c12; text-shadow:2px 2px 0 #d4a536; letter-spacing:.06em; }
    .title-page .rule { margin:6px auto 14px; width:420px; height:14px; background:radial-gradient(circle, ${INK} 3px, transparent 4px) center/14px 14px no-repeat,
      linear-gradient(${INK},${INK}) center/100% 1px no-repeat; }
    .title-page .tag { font-size:26px; } .title-page .cta { margin-top:22px; font-size:19px; letter-spacing:.3em; }
    .title-page .small { margin:26px auto 0; width:900px; font:12px 'Inter Variable', sans-serif; color:rgba(74,44,20,.7); }
    .turn { position:absolute; top:0; bottom:0; width:1500px; background:linear-gradient(90deg, rgba(60,35,10,.0) 0, rgba(60,35,10,.45) 20px, #e9d6ac 60px, #f2e4c4 70%, #ddc497 100%); }
  `,
  shots: [
    {
      seconds: PAGE,
      arena: 'lothlorien',
      filter: GRADE,
      fight: { input: F1, from: 0, rate: 0.06 },
      camera: (t) => orbit([0, 0, 2.2], lerp(8, 7, t / PAGE), 3.4, 0.55 - t * 0.05, 40, 1.0),
      overlay: story('In the Third Age of the world, the Free Peoples gathered their companies.', ['elf', 'dwarf', 'gondor', 'hobbit', 'istari']),
    },
    {
      seconds: PAGE,
      arena: 'mordor',
      filter: GRADE,
      fight: { input: F1, from: 0, rate: 0.06 },
      camera: (t) => move({ position: [1.4, 2.8, 2.6], target: [0, 1.1, -3.4], fov: 40 }, { position: [-0.6, 2.4, 1.8], target: [0.2, 1.3, -3.4], fov: 38 }, t / PAGE),
      overlay: story('And the Shadow mustered against them, in the fire of the Dark Tower.', ['mordor', 'nazgul', 'dark-lord']),
    },
    {
      seconds: PAGE,
      arena: 'osgiliath',
      filter: GRADE,
      fight: { input: F2, from: moment(F2, 'cast', 'theoden', 'A') - 1.4, rate: 0.55 },
      camera: (t, c) => orbit(c.centre(), lerp(10, 8.6, t / PAGE), 5.2, 0.55 - t * 0.05, 40, 0.6),
      overlay: story('Upon a field of many sides they met, and the tale of that day is told still.', ['rohan', 'rider', 'ent', 'isengard']),
    },
    // The title page: the plate closes to a small picture above the title.
    {
      seconds: BAR * 2,
      arena: 'osgiliath',
      filter: GRADE,
      fight: { input: F2, from: moment(F2, 'end') - 1, rate: 0.5 },
      camera: (t, c) => orbit(c.centre(), 9, 7, 0.3 + t * 0.04, 40, 0.5),
      overlay: (t) => {
        const k = span(t, 0, 1.2);
        const plate: Rect = [lerp(PLATE[0], 470, k), lerp(PLATE[1], 90, k), lerp(PLATE[2], 810, k), lerp(PLATE[3], 380, k)];
        const shown = span(t, 1.0, 2.0);
        return (
          parchment(plate) +
          `<div class="title-page" style="opacity:${shown.toFixed(3)}"><div class="name">${brand.name}</div><div class="rule"></div><div class="tag">${brand.tagline}</div>` +
          `<div class="cta" style="opacity:${span(t, 2.0, 2.8).toFixed(3)}">PLAY FREE IN YOUR BROWSER</div><div class="small" style="opacity:${span(t, 2.4, 3.2).toFixed(3)}">${brand.notice}</div></div>`
        );
      },
    },
  ],
  frame: (t) => {
    // A page turns over each cut: a leaf sweeps across from the right, hiding the cut at its middle.
    let turn = '';
    for (const at of [PAGE, PAGE * 2, PAGE * 3]) {
      const p = (t - (at - 0.4)) / 0.8;
      if (p > 0 && p < 1) turn = `<div class="turn" style="left:${lerp(1280, -1500, p).toFixed(1)}px"></div>`;
    }
    const paper = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='p'><feTurbulence type='fractalNoise' baseFrequency='0.035' numOctaves='4' seed='4'/><feColorMatrix values='0 0 0 0 0.35  0 0 0 0 0.22  0 0 0 0 0.08  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23p)'/></svg>`;
    const fibres = `<div style="position:absolute;inset:0;mix-blend-mode:multiply;opacity:.55;background:url(&quot;data:image/svg+xml;utf8,${paper}&quot;)"></div>`;
    const end = BAR * 2 + PAGE * 3;
    return turn + fibres + `<div style="position:absolute;inset:0;box-shadow:inset 0 0 120px rgba(80,45,10,.45)"></div>` + black(Math.max(1 - span(t, 0, 0.8), span(t, end - 0.8, end)), '#1a0f05');
  },
};
