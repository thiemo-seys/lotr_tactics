// Smith's Tongs' chip (docs/viewer-spec.md section 2, Item art): three designs of a smith's tongs in
// blackened iron. They aren't an item, so their frame is a plain square iron one with no gems or
// rivets (kit.mjs, kind 'tool'), on the warm dark of a forge.
import { INK, blur, sparkle } from '../kit.mjs';

const o = (w = .9) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

/** Blackened iron, lit from the left, in user space so a straight rein still gets its shading. */
const iron = (p) => `<linearGradient id="${p}biron" gradientUnits="userSpaceOnUse" x1="26" y1="0" x2="38" y2="0"><stop offset="0" stop-color="#aab2bd"/><stop offset=".35" stop-color="#5f6670"/><stop offset=".7" stop-color="#30343b"/><stop offset="1" stop-color="#17191d"/></linearGradient>
  <radialGradient id="${p}rivet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d7dde5"/><stop offset=".45" stop-color="#6b727d"/><stop offset="1" stop-color="#16181c"/></radialGradient>`;

/** Red-hot iron: white at its heart, through orange to a dull red. */
const hot = (p) => `<linearGradient id="${p}hot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c2"/><stop offset=".35" stop-color="#ffb347"/><stop offset=".75" stop-color="#e2531a"/><stop offset="1" stop-color="#8a1f0a"/></linearGradient>`;

/** A thick stroked line in blackened iron: its ink outline, the iron, and a lit edge. */
const bar = (p, d, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 1.8}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${d}" fill="none" stroke="url(#${p}biron)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/**
 * The tongs upright about x = 32, jaws at the top, pivot at `pivot`, the reins spreading to the
 * bottom. The jaws bow apart by `open` and meet at y = `tip`. Each rein crosses at the pivot to
 * become the other side's jaw, as a smith's tongs are made.
 */
function tongs(p, { tip = 8, pivot = 25, foot = 58, spread = 7.5, open = 4 } = {}) {
  const jawL = `M32 ${pivot + 1.2}C31 ${pivot - 3} ${32 - open - 1.4} ${pivot - 6} ${32 - open} ${(pivot + tip) / 2}S${31.2} ${tip + 3} ${31.2} ${tip}`;
  const jawR = `M32 ${pivot + 1.2}C33 ${pivot - 3} ${32 + open + 1.4} ${pivot - 6} ${32 + open} ${(pivot + tip) / 2}S${32.8} ${tip + 3} ${32.8} ${tip}`;
  const reinL = `M32 ${pivot + 1.2}L${32 - spread} ${foot}`;
  const reinR = `M32 ${pivot + 1.2}L${32 + spread} ${foot}`;
  return `${bar(p, reinR, 3.6)}${bar(p, jawL, 4.4)}
    ${bar(p, reinL, 3.6)}${bar(p, jawR, 4.4)}
    <path d="M${31.6 - spread * .25} ${pivot + 9}L${32.4 - spread + .9} ${foot - 1.2}" stroke="#c7ced8" stroke-width=".8" stroke-linecap="round" opacity=".8"/>
    <path d="M${32.4 + spread * .25 - .8} ${pivot + 9}L${32 + spread - .6} ${foot - 1.6}" stroke="#aab2bd" stroke-width=".6" stroke-linecap="round" opacity=".5"/>
    <path d="M${32 - open + .2} ${(pivot + tip) / 2 + 4}Q${32 - open - .6} ${(pivot + tip) / 2} ${31} ${tip + 3}" fill="none" stroke="#c7ced8" stroke-width=".8" stroke-linecap="round" opacity=".75"/>
    <circle cx="32" cy="${pivot + 1.2}" r="3.8" fill="url(#${p}rivet)" ${o(.8)}/>
    <circle cx="30.8" cy="${pivot}" r="1" fill="#fff" opacity=".7"/>
    <path d="M${32 - spread - 1.4} ${foot - 1.4}l2.6 2.6M${32 + spread - 1.2} ${foot + 1.2}l2.6 -2.6" stroke="${INK}" stroke-width=".6" opacity=".6"/>`;
}

const designs = [
  {
    title: 'Blackened tongs',
    draw: (p) => `<defs>${iron(p)}</defs>
      <g transform="rotate(38 32 32)">${tongs(p)}</g>
      ${sparkle(41.5, 13.5, 2.8)}`,
  },
  {
    title: 'Holding a red-hot bar',
    draw: (p) => `<defs>${iron(p)}${hot(p)}${blur(p, 2.5)}</defs>
      <g transform="rotate(38 32 34)">
        <ellipse cx="32" cy="10" rx="13" ry="5.5" fill="#ff7a1a" opacity=".55" filter="url(#${p}blur2.5)"/>
        <rect x="21" y="7.4" width="22" height="5.2" rx="1.4" fill="url(#${p}hot)" ${o(.9)}/>
        <path d="M22.4 8.6H41.6" stroke="#fff8dc" stroke-width=".7" stroke-linecap="round" opacity=".9"/>
        ${tongs(p, { tip: 10, pivot: 28, foot: 60, spread: 7, open: 4.4 })}
      </g>
      <g fill="#ffd27a"><circle cx="52" cy="10" r=".9"/><circle cx="55" cy="16" r=".6"/><circle cx="47" cy="6.8" r=".6"/><circle cx="56.4" cy="9" r=".5"/></g>`,
  },
  {
    title: 'Across the anvil',
    draw: (p) => `<defs>${iron(p)}
        <linearGradient id="${p}anvil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d8592"/><stop offset=".25" stop-color="#3c424b"/><stop offset="1" stop-color="#111316"/></linearGradient></defs>
      <path d="M10 42H44Q50 42 55 39.4Q51.6 45.6 44.6 46.4H40L37.4 50.6V53H45V57.6H18V53H25.4V50.6L22.6 46.4H15Q11.4 46 10 42z" fill="url(#${p}anvil)" ${o(1)}/>
      <path d="M11.4 43H44Q49 43 53 41.2" fill="none" stroke="#c7ced8" stroke-width=".7" opacity=".7"/>
      <g transform="rotate(62 32 30)">${tongs(p, { tip: 6, pivot: 23, foot: 55, spread: 6.5, open: 3.6 })}</g>
      ${sparkle(17.5, 37.5, 2.4, .9)}`,
  },
];

/** The tongs as the item scripts draw an item: their own kind, frame and forge-warm well. */
export default [{ id: 'smiths-tongs', name: "Smith's Tongs", kind: 'tool', bg: ['#6e3a18', '#2a1a12'], variants: designs }];
