// Style 2, "Buy. Build. Battle.": a gameplay hype cut, as mobile and live-service games advertise.
// Real fights with their health bars and numbers showing, cut on the beat of the battle music (152
// BPM), big slanted words slammed in, shop cards from the game's portraits and data, trait counts,
// white flashes on the cuts and an end card with a call to action.

import { TRAITS, UNITS, type TraitId, type UnitId } from '@lotr-tactics/sim';
import brand from '../../../src/brand.json';
import { TRAIT_ICONS, iconSvg } from '../../../src/icons.js';
import type { Clip, Shot } from '../engine.js';
import { FELLOWSHIP_VS_MORDOR as F1, ROHAN_VS_ISENGARD as F2, black, card, envelope, lerp, moment, move, orbit, out, portrait, shake, span, vignette } from '../kit.js';

const BEAT = 60 / 152;
const beats = (n: number) => n * BEAT;
const GRADE = 'saturate(1.25) contrast(1.08) brightness(1.06)';

/** A word slammed in at `a`, from big to its size, held, and gone by `d`. */
function slam(text: string, t: number, a: number, d: number, size = 150, top = '14%'): string {
  if (t < a || t > d) return '';
  const k = out((t - a) / 0.18);
  const scale = lerp(2.6, 1, k) * lerp(1, 1.06, span(t, a + 0.2, d, (x) => x));
  return `<div class="hype-word" style="top:${top};font-size:${size}px;opacity:${Math.min(1, k * 1.5).toFixed(3)};transform:translateX(-50%) rotate(-4deg) scale(${scale.toFixed(4)})">${text}</div>`;
}

/** A shop card for a unit, sliding up at `a`. */
function shopCard(unitId: UnitId, t: number, a: number, x: number, picked: number): string {
  const info = card(unitId);
  const k = out((t - a) / 0.35);
  if (k <= 0) return '';
  const pick = span(t, picked, picked + 0.25);
  const leave = span(t, picked + 0.5, picked + 0.85);
  const y = lerp(260, 0, k) - leave * 520;
  const glow = pick > 0 ? `box-shadow:0 0 ${(40 * pick).toFixed(0)}px rgba(255,210,90,${(0.9 * pick).toFixed(2)}), 0 0 0 ${(4 * pick).toFixed(1)}px #ffd65a;` : '';
  const cost = `<div class="cost">${iconSvg('coin')}<b>${info.cost}</b></div>`;
  const traits = info.traits.map((trait) => `<span>${trait.icon}${trait.name}</span>`).join('');
  return `<div class="shop-card tier-${info.cost}" style="left:${x}px;transform:translateY(${y.toFixed(1)}px) scale(${lerp(1, 1.12, pick).toFixed(3)});opacity:${(1 - leave).toFixed(3)};${glow}"><img src="${portrait(unitId)}"/><div class="name">${info.name}</div><div class="traits">${traits}</div>${cost}</div>`;
}

/** The traits a team's units bring, with how many, most first. */
function traitsOf(units: readonly UnitId[]): { id: TraitId; count: number }[] {
  const counts = new Map<TraitId, number>();
  for (const id of new Set(units)) for (const trait of [UNITS[id].origin, ...UNITS[id].classes]) counts.set(trait, (counts.get(trait) ?? 0) + 1);
  return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

const ROHAN = F2.teams.A.map((unit) => unit.unitId as UnitId);
const SHOP: readonly UnitId[] = ['eomer', 'theoden', 'legolas', 'eowyn', 'gandalf'];

/** A 2-beat cut of a cast, labels showing, the camera punching in. */
function cut(input: typeof F1, arena: Shot['arena'], unit: UnitId, team: 'A' | 'B', angle: number, radius: number, height: number, lift: number): Shot {
  return {
    seconds: beats(2),
    arena,
    labels: true,
    filter: GRADE,
    fight: { input, from: moment(input, 'cast', unit, team) - 0.25, rate: 1.1 },
    camera: (t, c) => shake(orbit(c.at(unit, team), lerp(radius * 1.15, radius, out(t / 0.3)), height, angle, 38, lift), t, t < 0.15 ? 0.08 : 0.012),
  };
}

const STATS: readonly [number, string, string][] = [
  [18, '45', 'heroes'],
  [22, '18', 'traits'],
  [26, '8', 'players'],
];

export const HYPE: Clip = {
  id: 'hype',
  title: 'Buy. Build. Battle. (gameplay hype)',
  fps: 30,
  width: 1280,
  height: 720,
  css: `
    .hype-word { position:absolute; left:50%; font-family:'Inter Variable', sans-serif; font-weight:900; font-style:italic; letter-spacing:-.02em; color:#fff;
      -webkit-text-stroke:5px #1a1206; paint-order:stroke fill; text-shadow:0 8px 0 #1a1206, 0 12px 30px rgba(0,0,0,.6); white-space:nowrap; transform-origin:50% 60%; }
    .hype-word em { font-style:italic; color:#ffd24a; }
    .shop-card { position:absolute; bottom:40px; width:200px; height:286px; border-radius:14px; overflow:hidden; background:#16110b; border:3px solid #6b5636; font-family:'Inter Variable', sans-serif; color:#fff; }
    .shop-card.tier-3 { border-color:#3e8bd6 } .shop-card.tier-4 { border-color:#a35bd6 } .shop-card.tier-5 { border-color:#e2b23a }
    .shop-card img { width:100%; height:200px; object-fit:cover; display:block; background:#2b2116; }
    .shop-card .name { position:absolute; top:168px; left:0; right:0; padding:4px 10px; font-weight:800; font-size:19px; background:linear-gradient(transparent, rgba(0,0,0,.85)); }
    .shop-card .traits { padding:8px 10px; display:flex; flex-direction:column; gap:3px; font-size:13px; color:#e9dcc4; }
    .shop-card .traits span { display:flex; align-items:center; gap:5px; } .shop-card .traits svg { width:15px; height:15px; }
    .shop-card .cost { position:absolute; top:8px; right:8px; display:flex; align-items:center; gap:3px; background:rgba(0,0,0,.7); border-radius:20px; padding:3px 9px 3px 5px; font-size:18px; color:#ffd24a; }
    .shop-card .cost svg { width:20px; height:20px; }
    .traits-panel { position:absolute; left:34px; top:150px; display:flex; flex-direction:column; gap:10px; font-family:'Inter Variable', sans-serif; }
    .trait-row { display:flex; align-items:center; gap:12px; background:rgba(14,10,6,.85); border:2px solid #c9a24a; border-radius:12px; padding:8px 16px 8px 10px; color:#fff; font-weight:800; font-size:22px; }
    .trait-row svg { width:34px; height:34px; color:#ffd24a; } .trait-row .n { font-size:26px; color:#ffd24a; min-width:24px; text-align:center; }
    .trait-row small { font-weight:600; font-size:15px; color:#cdbb98; margin-left:4px; }
    .stat { position:absolute; left:46px; bottom:54px; font-family:'Inter Variable', sans-serif; font-weight:900; font-style:italic; color:#fff; -webkit-text-stroke:4px #1a1206; paint-order:stroke fill;
      text-shadow:0 6px 0 #1a1206; display:flex; align-items:baseline; gap:14px; transform-origin:0 100%; }
    .stat b { font-size:118px; color:#ffd24a; } .stat span { font-size:62px; text-transform:uppercase; }
    .end { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:26px; }
    .end .logo { font-family:Cinzel, serif; font-weight:900; font-size:104px; color:#ffe7a6; -webkit-text-stroke:3px #2a1a06; paint-order:stroke fill; text-shadow:0 6px 0 #2a1a06, 0 0 40px rgba(255,190,80,.5); }
    .end .cta { font-family:'Inter Variable', sans-serif; font-weight:900; font-style:italic; font-size:34px; color:#1a1206; background:linear-gradient(#ffe27a,#f1b72a); border-radius:60px; padding:16px 46px;
      box-shadow:0 7px 0 #8a5c0c, 0 14px 30px rgba(0,0,0,.5); text-transform:uppercase; }
    .end .small { font-family:'Inter Variable', sans-serif; font-size:12px; color:rgba(255,255,255,.6); position:absolute; bottom:18px; left:120px; right:120px; text-align:center; }
  `,
  shots: [
    // BUY: the shop over the board, blurred.
    {
      seconds: beats(6),
      arena: 'edoras',
      filter: `${GRADE} blur(5px) brightness(.6)`,
      fight: { input: F2, from: 0, rate: 0.05 },
      camera: (t) => orbit([0, 0, 1.5], 13, 8, 0.3 - t * 0.05, 40),
      overlay: (t) => slam('BUY', t, 0.05, 9, 170, '6%') + SHOP.map((id, i) => shopCard(id, t, 0.15 + i * 0.09, 58 + i * 236, i === 1 ? beats(3) : 99)).join(''),
    },
    // BUILD: the army on its board, with its traits counting up.
    {
      seconds: beats(6),
      arena: 'edoras',
      labels: true,
      filter: GRADE,
      // Held at the start: Rohan's Riders charge as the fight begins.
      fight: { input: F2, from: 0, rate: 0 },
      camera: (t) => orbit([0.4, 0, 2.6], lerp(8.4, 7.4, t / beats(6)), 6.5, -0.35 + t * 0.06, 42),
      overlay: (t) => {
        const rows = traitsOf(ROHAN).slice(0, 4).map((trait, i) => {
          const k = out((t - 0.35 - i * beats(1)) / 0.25);
          if (k <= 0) return '';
          const def = TRAITS[trait.id];
          const level = def.breakpoints.filter((b) => b <= trait.count).length;
          return `<div class="trait-row" style="transform:translateX(${lerp(-260, 0, k).toFixed(1)}px)">${iconSvg(TRAIT_ICONS[trait.id])}<span class="n">${trait.count}</span>${def.name}<small>${level > 0 ? `level ${level}` : `${def.breakpoints[0]} to start`}</small></div>`;
        });
        return slam('BUILD', t, 0.05, 9, 150, '5%') + `<div class="traits-panel">${rows.join('')}</div>`;
      },
    },
    // BATTLE: the fight from the game's own camera, nearer.
    {
      seconds: beats(6),
      arena: 'edoras',
      labels: true,
      filter: GRADE,
      fight: { input: F2, from: 2.6, rate: 1.25 },
      camera: (t, c) => {
        const centre = c.centre();
        const punch = span(t, beats(3.5), beats(3.8), out) - span(t, beats(4.5), beats(5.5));
        return shake(move({ position: [centre[0], 10.5, centre[2] + 10], target: centre, fov: 42 }, { position: [centre[0], 7.5, centre[2] + 7], target: centre, fov: 42 }, punch), t, 0.02);
      },
      overlay: (t) => slam('BATTLE!', t, 0.05, 9, 150, '5%'),
    },
    cut(F1, 'lothlorien', 'gandalf', 'A', Math.PI + 0.3, 4.2, 2.2, 1.3),
    cut(F2, 'edoras', 'treebeard', 'B', 0.5, 7, 3, 2.4),
    cut(F1, 'lothlorien', 'witch-king', 'B', 0.7, 5.5, 3, 1.6),
    cut(F2, 'edoras', 'saruman', 'B', -0.5, 4.5, 2.4, 1.2),
    cut(F1, 'lothlorien', 'legolas', 'A', Math.PI - 0.5, 4.2, 2.4, 1.2),
    cut(F2, 'edoras', 'theoden', 'A', 0.6, 5, 2.6, 1.4),
    // The last ones standing.
    {
      seconds: beats(6),
      arena: 'edoras',
      labels: true,
      filter: GRADE,
      fight: { input: F2, from: moment(F2, 'end') - 0.6, rate: 1 },
      camera: (t, c) => orbit(c.centre(), lerp(9, 7.5, t / beats(6)), 4.5, 0.2 + t * 0.12, 40, 0.8),
      overlay: (t) => slam('BE THE <em>LAST ONE</em> STANDING', t, 0.1, 9, 76, '9%'),
    },
    // The end card.
    {
      seconds: beats(8),
      arena: 'edoras',
      filter: `${GRADE} blur(6px) brightness(.45)`,
      fight: { input: F2, from: moment(F2, 'end'), rate: 1 },
      camera: (t, c) => orbit(c.centre(), 9, 5, 1 + t * 0.05, 40, 0.8),
      overlay: (t) => {
        const k = out((t - 0.05) / 0.3);
        const cta = out((t - 0.6) / 0.3);
        return (
          `<div class="end"><div class="logo" style="transform:scale(${lerp(1.8, 1, k).toFixed(3)});opacity:${Math.min(1, k * 2).toFixed(3)}">${brand.name.toUpperCase()}</div>` +
          `<div class="cta" style="transform:scale(${(lerp(0.4, 1, cta) * (1 + 0.035 * Math.sin(t * 9) * span(t, 1.2, 1.5))).toFixed(3)});opacity:${Math.min(1, cta * 3).toFixed(3)}">Play free in your browser</div>` +
          `<div class="small" style="opacity:${span(t, 1.2, 1.7).toFixed(3)}">${brand.notice}</div></div>`
        );
      },
    },
  ],
  frame: (t) => {
    // A white flash on each montage cut, the stats over the montage, and out to black at the end.
    let flash = 0;
    for (let n = 18; n <= 30; n += 2) flash = Math.max(flash, envelope(t, beats(n) - 0.001, beats(n), beats(n), beats(n) + 0.14));
    const stats = STATS.map(([at, number, word]) => {
      const k = out((t - beats(at)) / 0.2);
      const shown = envelope(t, beats(at), beats(at) + 0.08, beats(at + 3.4), beats(at + 3.9));
      return shown <= 0 ? '' : `<div class="stat" style="opacity:${shown.toFixed(3)};transform:scale(${lerp(1.7, 1, k).toFixed(3)}) rotate(-3deg)"><b>${number}</b><span>${word}</span></div>`;
    }).join('');
    return vignette(0.35) + stats + black(flash * 0.7, '#fff') + black(span(t, beats(43), beats(44)));
  },
};
