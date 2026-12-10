// Style 5, "Champions": a roster reveal, as fighting games introduce their characters. Each hero
// gets a bar of the battle music (152 BPM) in slow motion at their real cast, with a slanted plate
// that slides in with their name, ability, traits and cost from the game's data; their side shows
// in its word and sigil as well as its colour. Then a wall of portraits and the title.

import { UNIT_IDS, UNITS, type CombatInput, type UnitId } from '@lotr-tactics/sim';
import brand from '../../../src/brand.json';
import { iconSvg } from '../../../src/icons.js';
import type { Clip, Shot, ShotContext, View } from '../engine.js';
import { FELLOWSHIP_VS_MORDOR as F1, ROHAN_VS_ISENGARD as F2, black, card, envelope, lerp, moment, near, orbit, out, portrait, span, vignette } from '../kit.js';

const BEAT = 60 / 152;
const beats = (n: number) => n * BEAT;
const GRADE = 'contrast(1.12) saturate(1.1)';
const SHADOW = new Set(['mordor', 'nazgul', 'isengard', 'dark-lord']);

interface Hero {
  readonly id: UnitId;
  readonly input: CombatInput;
  readonly team: 'A' | 'B';
  readonly arena: Shot['arena'];
  readonly camera: (t: number, c: ShotContext) => View;
}

const HEROES: readonly Hero[] = [
  { id: 'aragorn', input: F1, team: 'A', arena: 'mordor', camera: (t, c) => near(c, 'aragorn', 'A', [lerp(2.4, 1.9, t / 1.6), 2.4, lerp(2.8, 2.4, t / 1.6)], 1.1, 34) },
  { id: 'witch-king', input: F1, team: 'B', arena: 'mordor', camera: (t, c) => orbit(c.at('witch-king', 'B'), lerp(5.6, 5, t / 1.6), 2.6, 0.95 - t * 0.12, 32, 1.7) },
  { id: 'gandalf', input: F1, team: 'A', arena: 'mordor', camera: (t, c) => orbit(c.at('gandalf', 'A'), lerp(4.0, 3.5, t / 1.6), 0.5, Math.PI + 0.35 - t * 0.08, 28, 1.75) },
  { id: 'saruman', input: F2, team: 'B', arena: 'osgiliath', camera: (t, c) => orbit(c.at('saruman', 'B'), lerp(3.9, 3.4, t / 1.6), 1.0, -0.4 + t * 0.12, 32, 1.5) },
  { id: 'legolas', input: F2, team: 'A', arena: 'osgiliath', camera: (t, c) => orbit(c.at('legolas', 'A'), lerp(3.6, 3.2, t / 1.6), 1.1, Math.PI + 0.6 + t * 0.12, 32, 1.3) },
  { id: 'treebeard', input: F2, team: 'B', arena: 'osgiliath', camera: (t, c) => orbit(c.at('treebeard', 'B'), lerp(7, 6.2, t / 1.6), 1.6, 0.3 + t * 0.1, 32, 2.8) },
  { id: 'eowyn', input: F2, team: 'A', arena: 'osgiliath', camera: (t, c) => orbit(c.at('eowyn', 'A'), lerp(3.5, 3.0, t / 1.6), 1.0, Math.PI - 0.5 + t * 0.1, 32, 1.2) },
  { id: 'theoden', input: F2, team: 'A', arena: 'osgiliath', camera: (t, c) => near(c, 'theoden', 'A', [lerp(-2.6, -2.0, t / 1.6), 2.6, lerp(2.8, 2.3, t / 1.6)], 1.2, 34) },
];

/** A hero's plate: slides in on the beat, name, ability, traits and cost, and its side in word, sigil and colour. */
function plate(id: UnitId, t: number): string {
  const info = card(id);
  const shadow = SHADOW.has(UNITS[id].origin);
  const k = out((t - beats(0.25)) / 0.25);
  const leave = span(t, beats(3.6), beats(4));
  const side = shadow ? `${iconSvg('mordor')}<span>Shadow</span>` : `${iconSvg('gondor')}<span>Free Peoples</span>`;
  const traits = info.traits.map((trait) => `<span class="ro-chip">${trait.icon}${trait.name}</span>`).join('');
  const cost = Array.from({ length: info.cost }, () => iconSvg('coin')).join('');
  return (
    `<div class="plate ${shadow ? 'shadow' : 'free'}" style="transform:translateX(${(lerp(-900, 0, k) - leave * 900).toFixed(1)}px) skewX(-12deg)">` +
    `<div class="unskew"><div class="side">${side}</div><div class="name">${info.name}</div><div class="ability">${info.ability}</div>` +
    `<div class="row">${traits}<span class="ro-cost">${cost}</span></div></div></div>` +
    `<div class="slash" style="opacity:${envelope(t, beats(0.2), beats(0.3), beats(0.5), beats(1.2)).toFixed(3)}"></div>`
  );
}

const WALL: readonly UnitId[] = UNIT_IDS.filter((id) => UNITS[id].cost >= 3).slice(0, 18);

const heroShots: Shot[] = HEROES.map((hero) => ({
  seconds: beats(4),
  arena: hero.arena,
  filter: GRADE,
  fight: { input: hero.input, from: moment(hero.input, 'cast', hero.id, hero.team) - 0.3, rate: 0.45 },
  camera: hero.camera,
  overlay: (t) => plate(hero.id, t),
}));

export const ROSTER: Clip = {
  id: 'roster',
  title: 'Champions (roster reveal)',
  fps: 30,
  width: 1280,
  height: 720,
  css: `
    .plate { position:absolute; left:-40px; bottom:70px; padding:16px 60px 18px 90px; border-left:10px solid; font-family:'Inter Variable', sans-serif; color:#fff; }
    .plate.free { background:linear-gradient(90deg, rgba(18,40,78,.95) 60%, rgba(18,40,78,0)); border-color:#e8c46a; }
    .plate.shadow { background:linear-gradient(90deg, rgba(70,10,8,.95) 60%, rgba(70,10,8,0)); border-color:#ff5a2a; }
    .plate .unskew { transform:skewX(12deg); }
    .plate .side { display:flex; align-items:center; gap:8px; font-size:15px; font-weight:800; letter-spacing:.28em; text-transform:uppercase; color:#e8dcc0; }
    .plate .side svg { width:20px; height:20px; }
    .plate .name { font-family:Cinzel, serif; font-weight:900; font-size:72px; line-height:1.05; text-shadow:0 4px 18px rgba(0,0,0,.6); }
    .plate .ability { font-size:22px; font-style:italic; font-weight:600; color:#f2d98e; margin-bottom:10px; }
    .plate .ability::before { content:'Ability · '; font-style:normal; color:#cbbfa6; font-weight:500; }
    .plate .row { display:flex; align-items:center; gap:10px; }
    .plate .ro-chip { display:flex; align-items:center; gap:6px; padding:4px 12px 4px 8px; border:1.5px solid rgba(255,255,255,.5); border-radius:20px; font-size:16px; font-weight:700; }
    .plate .ro-chip svg { width:18px; height:18px; } .plate .ro-cost { display:flex; margin-left:10px; color:#ffd24a; } .plate .ro-cost svg { width:22px; height:22px; margin-right:-4px; }
    .slash { position:absolute; left:0; right:0; top:50%; height:6px; background:linear-gradient(90deg, transparent, #fff, transparent); transform:rotate(-12deg); filter:blur(1px); box-shadow:0 0 30px #fff; }
    .intro { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-family:Cinzel, serif; font-weight:900; color:#f4e6c4; font-size:58px; letter-spacing:.12em; }
    .wall { position:absolute; left:0; right:0; top:46px; display:grid; grid-template-columns:repeat(9, 112px); gap:12px; justify-content:center; }
    .wall img { width:112px; height:112px; border-radius:12px; border:3px solid #c9a24a; background:#1c140b; box-shadow:0 6px 16px rgba(0,0,0,.6); }
    .wall-title { position:absolute; left:0; right:0; top:340px; text-align:center; font-family:Cinzel, serif; color:#f4e6c4; }
    .wall-title .count { font-family:'Inter Variable', sans-serif; font-weight:900; font-size:44px; letter-spacing:.06em; }
    .wall-title .count b { color:#ffd24a; } .wall-title .name { font-weight:900; font-size:92px; margin-top:6px; text-shadow:0 0 30px rgba(255,190,80,.4); }
    .wall-title .cta { margin-top:4px; font-size:20px; letter-spacing:.4em; }
    .wall-title .small { margin:20px auto 0; width:960px; font:12px 'Inter Variable', sans-serif; color:rgba(255,255,255,.55); }
  `,
  shots: [
    {
      seconds: beats(4),
      arena: 'mordor',
      filter: `${GRADE} brightness(.35) blur(2px)`,
      fight: { input: F1, from: 0, rate: 0.05 },
      camera: (t) => orbit([0, 0, 0], 14, 6, t * 0.05, 40),
      overlay: (t) => `<div class="intro" style="opacity:${envelope(t, 0.1, 0.5, beats(3.4), beats(4)).toFixed(3)};letter-spacing:${lerp(0.4, 0.12, span(t, 0.1, 1.2)).toFixed(3)}em">Choose your champions</div>`,
    },
    ...heroShots,
    {
      seconds: beats(10),
      arena: 'mordor',
      filter: `${GRADE} brightness(.3) blur(4px)`,
      fight: { input: F1, from: 0, rate: 0.05 },
      camera: (t) => orbit([0, 0, 0], 14, 8, 1 + t * 0.04, 40),
      overlay: (t) => {
        const tiles = WALL.map((id, i) => {
          const k = out((t - 0.05 - i * 0.045) / 0.25);
          return `<img src="${portrait(id)}" style="opacity:${Math.min(1, k * 1.5).toFixed(3)};transform:translateY(${lerp(-30, 0, k).toFixed(1)}px) scale(${lerp(1.3, 1, k).toFixed(3)})"/>`;
        }).join('');
        const title = span(t, 1.0, 1.6);
        return (
          `<div class="wall">${tiles}</div>` +
          `<div class="wall-title" style="opacity:${title.toFixed(3)}"><div class="count"><b>45</b> HEROES · <b>18</b> TRAITS · <b>8</b> PLAYERS</div>` +
          `<div class="name" style="transform:scale(${lerp(1.15, 1, title).toFixed(3)})">${brand.name.toUpperCase()}</div>` +
          `<div class="cta" style="opacity:${span(t, 1.8, 2.4).toFixed(3)}">PLAY FREE IN YOUR BROWSER</div><div class="small" style="opacity:${span(t, 2.2, 2.8).toFixed(3)}">${brand.notice}</div></div>`
        );
      },
    },
  ],
  frame: (t) => {
    const end = beats(4 + 4 * HEROES.length + 10);
    return vignette(0.5) + black(Math.max(1 - span(t, 0, 0.4), span(t, end - 0.5, end)));
  },
};
