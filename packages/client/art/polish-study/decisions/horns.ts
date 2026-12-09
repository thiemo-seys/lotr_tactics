// Horns and rallies: Boromir sounds the Horn of Gondor. The three Orcs within 2 hexes are taunted onto
// him and turn on him; Aragorn, Gimli and Legolas round him gain Armor and Magic Resist. Today a cast
// on allies only sends a faint wave across the ground, so a horn looks weaker than the Horn Gift.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, iconTexture, kick, ringTexture, shellMaterial, smooth, through } from '../kit.js';
import { NUMBER_COLOURS, at, type Actor, type Ctx } from '../stage.js';
import { Chevrons } from '../../effects-study/fx.js';
import { EFFECTS } from '../../../src/look.js';
import { ABILITY_LOOKS } from '../../../src/unit-looks.js';
import { Grip, HEX_EDGE, Line, SIDE, STRIKE, bigMoment, cellsWithin, fadeUpTexture, faceSwitch, reachOf, reached, ringPasses, shockwave, stoneHexes, telegraph, type Cell } from './cast-parts.js';

type K = 'boromir' | 'aragorn' | 'gimli' | 'legolas' | 'shagrat' | 'gorbag' | 'grishnakh';

interface Beats {
  readonly cast: number;
  /** When the horn sounds: the taunt and the buffs land. */
  readonly release: number;
  readonly enemies: readonly Actor[];
  /** The allies the buffs reach, Boromir among them. */
  readonly allies: readonly Actor[];
  /** Where Boromir stands. */
  readonly centre: THREE.Vector3;
  /** The hexes within 2 of him, and how far a wave over them reaches. */
  readonly hexes: readonly THREE.Vector3[];
  readonly cells: readonly Cell[];
  readonly reach: number;
  /** The horn's bell, as his clip holds it. */
  bell(out?: THREE.Vector3): THREE.Vector3;
  /** How far a unit stands from Boromir, along the ground. */
  away(unit: Actor): number;
}

const GOLD = ABILITY_LOOKS.boromir!.colour;
const PALE_GOLD = 0xffe7a8;
const WHITE = 0xfff6e0;
const BUFF = EFFECTS.buff.colours;

/** A flat chevron pointing along +x, on the ground: what draws a taunted unit's eye to its taunter. */
const ARROW = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.45);
  s.lineTo(0.1, 0);
  s.lineTo(-0.5, 0.45);
  s.lineTo(-0.2, 0.45);
  s.lineTo(0.4, 0);
  s.lineTo(-0.2, -0.45);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
})();

/** Chevrons on the ground in front of each taunted unit, sliding towards its taunter: the taunt's shape. */
function drawnIn(ctx: Ctx, b: Beats, boromir: Actor, when: (unit: Actor) => number, colour: number, o: { count?: number; size?: number } = {}): void {
  const count = o.count ?? 3;
  const material = additive(colour);
  for (const e of b.enemies) {
    const t0 = when(e);
    const pieces = Array.from({ length: count }, () => {
      const m = new THREE.Mesh(ARROW, material.clone());
      m.renderOrder = 3;
      m.visible = false;
      ctx.root.add(m);
      return m;
    });
    ctx.each((t) => {
      const p = e.position(t);
      const q = boromir.position(t);
      const d = new THREE.Vector3().subVectors(q, p).setY(0);
      const length = d.length();
      d.normalize();
      pieces.forEach((m, i) => {
        const x = through(t, t0 + i * 0.07, 0.6);
        m.visible = x >= 0;
        if (x < 0) return;
        const along = 0.25 + (length - 0.9) * easeOut(x) * 0.8;
        m.position.set(p.x + d.x * along, 0.05, p.z + d.z * along);
        m.rotation.y = Math.atan2(-d.z, d.x);
        m.scale.setScalar((o.size ?? 0.42) * (0.6 + 0.4 * easeOut(x * 3)));
        (m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - easeIn(x));
      });
    });
  }
}

/** A unit pulled a little towards Boromir as the taunt takes it: a blow from behind it. */
function yank(unit: Actor, boromir: Actor, t: number, power = 0.9): void {
  const p = unit.position(t);
  const q = boromir.position(t);
  unit.hit(t, p.clone().multiplyScalar(2).sub(q), power);
}

export default decision<Beats, K>({
  id: 'horns',
  title: 'Horns and rallies',
  today:
    'A horn that buffs allies is drawn as any cast on allies: a wave across the ground at 40% of a shockwave and a glow on each ally, so Boromir’s and Gamling’s horns look weaker than the Horn of Helm Hammerhand Gift. A taunt is only a thin line from each taunted unit to its taunter.',
  scene: 'Boromir sounds the Horn of Gondor. Shagrat, Gorbag and Grishnákh, within 2 hexes, are taunted onto him for 2 s and turn on him; Aragorn, Gimli, Legolas and Boromir himself gain Armor and Magic Resist.',
  units: {
    boromir: { unit: 'boromir', team: 'A', col: 3, row: 3, hp: 0.85 },
    aragorn: { unit: 'aragorn', team: 'A', col: 2, row: 3, hp: 0.7 },
    gimli: { unit: 'gimli', team: 'A', col: 4, row: 3, hp: 0.75 },
    legolas: { unit: 'legolas', team: 'A', col: 3, row: 1 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4, hp: 0.9 },
    gorbag: { unit: 'gorbag', team: 'B', col: 5, row: 4, hp: 0.8 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 2, row: 5 },
  },
  view: { position: [0.45, 10.6, 8.6], target: [0.45, 0, 0.1] },
  duration: 3.5,

  base(ctx, c) {
    const cast = 0.45;
    const release = cast + 0.4;
    const turn = release + 0.12;
    const centre = c.boromir.home.clone();
    const cells = cellsWithin(3, 3, 2);
    const hexes = cells.map((cell) => cell.p);
    const reach = reachOf(centre, hexes);
    const enemies = [c.shagrat, c.gorbag, c.grishnakh];
    const allies = [c.boromir, c.aragorn, c.gimli, c.legolas];

    // Before the horn the Orcs are on Aragorn and Gimli; after it, on Boromir.
    c.boromir.face = c.shagrat;
    c.aragorn.face = c.shagrat;
    c.gimli.face = c.gorbag;
    c.legolas.face = c.shagrat;
    c.shagrat.face = faceSwitch(c.aragorn, c.boromir, turn);
    c.gorbag.face = faceSwitch(c.gimli, c.boromir, turn);
    c.grishnakh.face = faceSwitch(c.aragorn, c.boromir, turn);

    const blow = (who: Actor, target: Actor, t: number, amount: number) => {
      who.play(t, 'attack');
      who.play(t + 0.75, 'idle');
      const hit = t + STRIKE;
      target.hit(hit, who.position(hit), 0.55);
      target.damage(hit, amount);
      ctx.number(target, hit, String(Math.round(amount * 900)), NUMBER_COLOURS.physical);
    };
    blow(c.shagrat, c.aragorn, 0.05, 0.06);
    blow(c.gorbag, c.gimli, 0.25, 0.05);
    c.boromir.play(cast, 'cast');
    c.boromir.play(cast + 1, 'idle');
    c.gorbag.move(release + 0.3, release + 0.75, at(4, 4));
    blow(c.shagrat, c.boromir, release + 0.42, 0.05);
    blow(c.aragorn, c.shagrat, release + 0.75, 0.07);
    blow(c.gorbag, c.boromir, release + 1.0, 0.05);
    blow(c.boromir, c.shagrat, release + 1.2, 0.07);
    blow(c.gimli, c.gorbag, release + 1.4, 0.07);
    blow(c.shagrat, c.boromir, release + 1.62, 0.04);

    // The cast's gathering glow, as the game draws it.
    ctx.add(new Glow(ctx.root, (t) => c.boromir.hand(t), (t) => (t >= cast && t < release + 0.1 ? Math.min(1, (t - cast) / (release - cast)) * (t < release ? 1 : 1 - (t - release) / 0.1) : 0), EFFECTS.gather.size, GOLD));

    // What lasts, as today: the taunt's line from each Orc's chest to Boromir's, pulsing faintly, and
    // the buffs' thin rings, Armor's gold under Magic Resist's lilac.
    const { taunt } = EFFECTS;
    for (const e of enemies) {
      ctx.add(
        new Line(
          ctx.root,
          (t, a, b) => {
            e.chest(t, a);
            c.boromir.chest(t, b);
          },
          (t) => (t >= release && t < release + 2 ? taunt.strength * (1 - taunt.pulse * (0.5 + 0.5 * Math.cos((t - release) * taunt.rate * 2 * Math.PI))) * Math.min(1, (t - release) / 0.1) : 0),
          0.022,
          SIDE.A,
          { additive: false, order: 3 },
        ),
      );
    }
    const ringGeometry = new THREE.RingGeometry(0.76, 0.88, 6, 1, Math.PI / 2);
    for (const a of allies) {
      for (const [colour, size] of [
        [BUFF.armor, 0.86],
        [BUFF.magicResist, 0.86],
      ] as const) {
        const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        ring.renderOrder = 1;
        ctx.root.add(ring);
        ctx.each((t) => {
          const g = easeOut((t - release) / 0.15);
          ring.visible = t >= release;
          if (!ring.visible) return;
          const p = a.position(t);
          ring.position.set(p.x, 0.04, p.z);
          ring.scale.setScalar(size * (0.7 + 0.3 * g));
          ring.material.opacity = 0.8 * g;
        });
      }
    }

    const bellGrip = new Grip(c.boromir, 'hand_l');
    return {
      cast,
      release,
      enemies,
      allies,
      centre,
      hexes,
      cells,
      reach,
      bell: (out = new THREE.Vector3()) => bellGrip.at(out),
      away: (unit) => Math.hypot(unit.home.x - centre.x, unit.home.z - centre.z),
    };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      telegraph(ctx, b.hexes, GOLD, 'A', b.cast, b.release);
      shockwave(ctx, b.centre, b.reach, b.release, GOLD, { sparks: 46 });
      // The allies' wave, at 40%.
      ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.047), start: b.release, seconds: EFFECTS.wave.seconds, from: 0.3, to: b.reach, colour: GOLD, opacity: EFFECTS.wave.strength, width: EFFECTS.shockwave.width, blending: THREE.AdditiveBlending, sides: 64 }));
      for (const e of b.enemies) reached(ctx, e, b.release, { enemy: true, colour: GOLD, big: true, from: b.centre });
      for (const a of b.allies) reached(ctx, a, b.release, { enemy: false, colour: GOLD, big: true });
      bigMoment(ctx, b.release);
    },
  },

  options: [
    {
      id: 'rolling-rings',
      name: 'Rolling rings',
      blurb:
        'The Horn Gift’s own look, from the horn: three rings with low walls of light roll out to the reach. As they pass, each ally sends up gold chevrons and each Orc lurches towards Boromir, chevrons on the ground pointing it at him.',
      build(ctx, c, b) {
        const wall = fadeUpTexture();
        const bands = [0, 1, 2].map((i) => {
          const start = b.release + i * 0.16;
          const k = [1, 0.7, 0.45][i]!;
          ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.05 + i * 0.001), start, seconds: 0.7, from: 0.4, to: b.reach, colour: PALE_GOLD, opacity: 0.95 * k, width: 0.03, blending: THREE.AdditiveBlending, sides: 64 }));
          const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), additive(GOLD, wall));
          mesh.renderOrder = 3;
          mesh.visible = false;
          ctx.root.add(mesh);
          return { mesh, start, k };
        });
        ctx.each((t) => {
          for (const band of bands) {
            const x = through(t, band.start, 0.7);
            band.mesh.visible = x >= 0;
            if (x < 0) continue;
            const r = 0.4 + (b.reach - 0.4) * easeOut(x);
            const h = 0.5 * (1 - 0.5 * x);
            band.mesh.position.set(b.centre.x, h / 2 + 0.02, b.centre.z);
            band.mesh.scale.set(r, h, r);
            band.mesh.material.opacity = 0.8 * band.k * (1 - easeIn(x));
          }
        });
        // The horn's blast at the bell.
        ctx.add(new Glow(ctx.root, () => b.bell(), (t) => 1.2 * kick(t - b.release, 0.35, 0.12), 1.4, PALE_GOLD));
        const passes = (u: Actor) => ringPasses(b.release, 0.7, 0.4, b.reach, b.away(u));
        for (const e of b.enemies) yank(e, c.boromir, passes(e), 0.9);
        drawnIn(ctx, b, c.boromir, passes, PALE_GOLD);
        for (const a of b.allies) {
          const t0 = a === c.boromir ? b.release : passes(a);
          ctx.add(new Chevrons(ctx.root, { feet: () => a.position(t0), start: t0, colour: GOLD, count: 3, height: 1.3, size: 0.13, camera: ctx.camera }));
          ctx.add(new Ring(ctx.root, { at: a.position(t0).setY(0.05), start: t0, seconds: 0.5, from: 0.3, to: 0.8, colour: GOLD, opacity: 0.9, width: 0.1, blending: THREE.AdditiveBlending, sides: 12 }));
        }
        ctx.shake(b.release, 0.06);
      },
    },
    {
      id: 'sound-arcs',
      name: 'Sound arcs',
      blurb:
        'The blast seen as sound: crescents of light pour from the horn’s bell to each unit it reaches. An ally’s turn into a gold shield with a raised chevron over its head; an Orc’s into a challenge mark that tips towards Boromir.',
      build(ctx, c, b) {
        const arcGeometry = new THREE.RingGeometry(0.78, 1, 16, 1, -0.75, 1.5);
        arcGeometry.rotateX(-Math.PI / 2);
        const targets = [...b.enemies, ...b.allies.filter((a) => a !== c.boromir)];
        const speed = 4.5;
        const arrive = (u: Actor) => b.release + 0.05 + b.away(u) / speed;
        const bell0 = new THREE.Vector3();
        for (const u of targets) {
          const enemy = b.enemies.includes(u);
          const colour = enemy ? 0xfff8ea : 0xffd34d;
          const arcs = [0, 1, 2, 3].map(() => {
            const m = new THREE.Mesh(arcGeometry, new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
            m.renderOrder = 6;
            m.visible = false;
            ctx.root.add(m);
            return m;
          });
          ctx.each((t) => {
            b.bell(bell0);
            const to = u.chest(t);
            const d = new THREE.Vector3().subVectors(to, bell0);
            const length = Math.hypot(d.x, d.z);
            arcs.forEach((m, i) => {
              const start = b.release + i * 0.06;
              const x = through(t, start, (arrive(u) - b.release) + 0.02);
              m.visible = x >= 0;
              if (x < 0) return;
              // A crescent flying out to the unit, bulging towards it and swelling as it goes.
              const along = easeOut(x);
              const size = 0.3 + 0.35 * along;
              const dx = d.x / length;
              const dz = d.z / length;
              m.position.set(bell0.x + d.x * along - dx * size, bell0.y + (to.y - bell0.y) * along, bell0.z + d.z * along - dz * size);
              m.rotation.set(0, Math.atan2(-dz, dx), 0);
              m.scale.setScalar(size);
              (m.material as THREE.MeshBasicMaterial).opacity = (1 - 0.2 * i) * (1 - easeIn((x - 0.7) / 0.3));
            });
          });
        }
        // The mark each one lands as, over its head: an ally's shield with a chevron up, an Orc's challenge.
        const shield = iconTexture('M12 2 L20 5 L20 11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 L4 5 Z M12 7 L7.5 12.5 L9.6 14.2 L12 11.3 L14.4 14.2 L16.5 12.5 Z');
        const challenge = iconTexture('M12 2 L22.5 20.5 L1.5 20.5 Z M10.6 8 L13.4 8 L12.9 14.5 L11.1 14.5 Z M12 15.6 A1.5 1.5 0 1 0 12 18.6 A1.5 1.5 0 1 0 12 15.6 Z');
        for (const u of targets) {
          const enemy = b.enemies.includes(u);
          const t0 = arrive(u);
          const icon = glowSprite(ctx.root, enemy ? 0xffffff : 0xffe08a, { map: enemy ? challenge : shield, blending: THREE.NormalBlending, order: 9, depthTest: false });
          ctx.each((t) => {
            const x = through(t, t0, 1.1);
            icon.visible = x >= 0;
            if (x < 0) return;
            const head = u.head(t);
            const pop = 1 + 0.5 * kick(t - t0, 0.25, 0.3);
            icon.position.set(head.x, head.y + 0.25 + 0.15 * easeOut(x), head.z);
            icon.scale.setScalar(0.6 * pop * Math.min(1, x * 8));
            icon.material.opacity = 1 - easeIn((x - 0.6) / 0.4);
            // An Orc's challenge tips over towards Boromir.
            if (enemy) {
              const side = Math.sign(c.boromir.position(t).x - u.position(t).x) || 1;
              icon.material.rotation = -side * 0.5 * easeOut((t - t0) / 0.3);
            }
          });
          if (enemy) yank(u, c.boromir, t0, 0.7);
          ctx.add(new Glow(ctx.root, (x) => u.chest(x), (x) => kick(x - t0, 0.3, 0.15), enemy ? 1 : 1.3, enemy ? WHITE : GOLD));
        }
        ctx.add(new Glow(ctx.root, () => b.bell(), (t) => 1.3 * kick(t - b.release, 0.4, 0.1), 1.3, PALE_GOLD));
        ctx.add(new Burst(ctx.root, { count: 14, at: c.boromir.chest(b.release).setY(1.5), start: b.release, colour: PALE_GOLD, size: [0.02, 0.05], speed: [1.5, 3], life: [0.3, 0.5], up: 0.6, glow: true, seed: 4 }));
      },
    },
    {
      id: 'standard',
      name: 'Raised standard',
      blurb:
        'A spectral banner of Gondor, the White Tree on black, unfurls over Boromir as he sounds the horn, and streamers of light run from it to each ally, landing as the tree on their chest. Each unit could raise its own: Rohan’s horse for Gamling.',
      build(ctx, c, b) {
        const cloth = canvasTexture(192, (g) => {
          g.fillStyle = '#15171c';
          g.fillRect(0, 0, 128, 192);
          g.strokeStyle = '#d9c48a';
          g.lineWidth = 5;
          g.strokeRect(4, 4, 120, 184);
          g.fillStyle = '#f4f1e6';
          // The White Tree: a trunk, boughs and a crown, with stars over it.
          g.fillRect(60, 70, 8, 80);
          g.beginPath();
          g.moveTo(64, 30);
          for (let i = 0; i <= 10; i++) {
            const a = Math.PI * (1.05 + 0.9 * (i / 10));
            const r = i % 2 === 0 ? 40 : 26;
            g.lineTo(64 + Math.cos(a) * r, 82 + Math.sin(a) * r * 0.9);
          }
          g.closePath();
          g.fill();
          g.fillRect(36, 150, 56, 6);
          for (const [x, y] of [
            [64, 18],
            [40, 28],
            [88, 28],
          ] as const) {
            g.beginPath();
            g.arc(x, y, 4, 0, Math.PI * 2);
            g.fill();
          }
          // The banner's tails.
          g.clearRect(0, 168, 128, 24);
          g.fillStyle = '#15171c';
          g.beginPath();
          g.moveTo(0, 168);
          g.lineTo(128, 168);
          g.lineTo(128, 192);
          g.lineTo(96, 172);
          g.lineTo(64, 192);
          g.lineTo(32, 172);
          g.lineTo(0, 192);
          g.closePath();
          g.fill();
        }, 128);
        const flagGeometry = new THREE.PlaneGeometry(0.95, 1.4, 8, 6);
        const rest = Float32Array.from(flagGeometry.attributes.position!.array);
        const flag = new THREE.Mesh(flagGeometry, new THREE.MeshBasicMaterial({ map: cloth, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
        flag.renderOrder = 7;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.1, 5), new THREE.MeshBasicMaterial({ color: 0xd9c48a, transparent: true }));
        const halo = glowSprite(ctx.root, PALE_GOLD, { order: 6 });
        const group = new THREE.Group();
        group.add(flag, pole);
        ctx.root.add(group);
        const from = b.release - 0.05;
        const until = b.release + 1.6;
        ctx.each((t) => {
          const live = t >= from && t < until;
          group.visible = halo.visible = live;
          if (!live) return;
          const x = (t - from) / 0.35;
          const rise = easeOut(x);
          const fade = 1 - smooth((t - (until - 0.35)) / 0.35);
          const p = c.boromir.position(t);
          group.position.set(p.x - 0.35, 0.95 + 0.9 * rise, p.z - 0.15);
          pole.position.set(-0.475, 0.1, 0);
          pole.material.opacity = fade;
          flag.material.opacity = fade * 0.92;
          flag.scale.set(1, Math.max(0.01, easeOut(x * 1.2)), 1);
          flag.position.set(0, 1.0 - 0.7 * flag.scale.y, 0);
          // It ripples in the wind, more towards its free edge.
          const pos = flagGeometry.attributes.position!;
          for (let i = 0; i < pos.count; i++) {
            const vx = rest[i * 3]!;
            const vy = rest[i * 3 + 1]!;
            const free = (vx + 0.475) / 0.95;
            pos.setZ(i, free * 0.09 * Math.sin(t * 9 - vx * 9 + vy * 2));
            pos.setY(i, vy - free * free * 0.04);
          }
          pos.needsUpdate = true;
          halo.position.set(p.x - 0.35, 2.4, p.z - 0.15);
          halo.scale.setScalar(2.2 * rise);
          halo.material.opacity = 0.55 * fade * (0.6 + kick(t - b.release, 0.5, 0.2));
        });
        // Streamers of light from the banner to each ally, landing as the tree on its chest.
        const tree = iconTexture('M12 2 L15 6 L19 5 L17 9 L21 11 L16.5 12 L13 11 L13 21 L11 21 L11 11 L7.5 12 L3 11 L7 9 L5 5 L9 6 Z', { fill: '#fffaf0' });
        const allies = b.allies.filter((a) => a !== c.boromir);
        allies.forEach((a, i) => {
          const start = b.release + 0.25 + i * 0.06;
          const land = start + 0.32;
          const top = () => c.boromir.position(start).add(new THREE.Vector3(-0.35, 2.4, -0.15));
          const path = (t: number, out = new THREE.Vector3()) => {
            const x = Math.min(1, Math.max(0, (t - start) / (land - start)));
            const p0 = top();
            const p1 = a.chest(t);
            out.lerpVectors(p0, p1, easeOut(x));
            out.y += 0.9 * Math.sin(Math.PI * x);
            return out;
          };
          const motes = Array.from({ length: 14 }, () => glowSprite(ctx.root, GOLD, { order: 6 }));
          ctx.each((t) => {
            motes.forEach((m, k) => {
              const back = t - k * 0.018;
              const live = back >= start && back < land && t < land + 0.2;
              m.visible = live;
              if (!live) return;
              m.position.copy(path(back));
              m.scale.setScalar(0.5 * (1 - k / 14));
              m.material.opacity = 0.95 * (1 - k / 14);
            });
          });
          const crest = glowSprite(ctx.root, 0xfff6dc, { map: tree, blending: THREE.NormalBlending, order: 9, depthTest: false });
          ctx.each((t) => {
            const x = through(t, land, 0.9);
            crest.visible = x >= 0;
            if (x < 0) return;
            const chest = a.chest(t);
            crest.position.set(chest.x, chest.y + 0.25 + 0.35 * easeOut(x), chest.z + 0.25);
            crest.scale.setScalar(0.38 * (1 + 0.4 * kick(t - land, 0.25, 0.3)));
            crest.material.opacity = 1 - easeIn((x - 0.5) / 0.5);
          });
          ctx.add(new Glow(ctx.root, (t) => a.chest(t), (t) => kick(t - land, 0.45, 0.15), 1.5, GOLD));
        });
        // The Orcs drawn in.
        for (const e of b.enemies) yank(e, c.boromir, b.release + 0.05, 0.8);
        drawnIn(ctx, b, c.boromir, () => b.release + 0.05, WHITE, { count: 2 });
        ctx.add(new Glow(ctx.root, () => b.bell(), (t) => 1.2 * kick(t - b.release, 0.35, 0.1), 1.3, PALE_GOLD));
        ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.05), start: b.release, seconds: 0.5, from: 0.4, to: 2.4, colour: PALE_GOLD, opacity: 0.7, width: 0.05, blending: THREE.AdditiveBlending, sides: 64 }));
      },
    },
    {
      id: 'tremor',
      name: 'Hex tremor',
      blurb:
        'The horn shakes the board: the hexes in reach jump and flash outwards ring by ring with a puff of dust. Allies’ hexes stay lit in gold with a hex rising up through them; under each Orc, chevrons on its hex point it at Boromir.',
      build(ctx, c, b) {
        const hexDist = (p: THREE.Vector3) => Math.round(Math.hypot(p.x - b.centre.x, p.z - b.centre.z) / 1.732);
        const holders = new Map<string, Actor>();
        for (const u of [...b.allies, ...b.enemies]) holders.set(`${u.home.x.toFixed(2)},${u.home.z.toFixed(2)}`, u);
        // The board's own stone tiles, copied over the hexes in reach, that jump and drop as the blast passes.
        const tiles = stoneHexes(ctx, b.cells);
        const lit = new THREE.Color();
        b.cells.forEach((cell, i) => {
          const h = cell.p;
          const ring = hexDist(h);
          const t0 = b.release + ring * 0.11;
          const who = holders.get(`${h.x.toFixed(2)},${h.z.toFixed(2)}`);
          const ally = who !== undefined && who.team === 'A';
          const edge = new THREE.Mesh(HEX_EDGE, new THREE.MeshBasicMaterial({ color: ally ? 0xffd34d : 0xfff3d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          edge.rotation.x = -Math.PI / 2;
          edge.renderOrder = 2;
          edge.visible = false;
          ctx.root.add(edge);
          const hold = ally ? 0.9 : 0.3;
          ctx.each((t) => {
            const jump = kick(t - t0, 0.3, 0.3);
            tiles.place(i, 0.16 * jump * (ring === 0 ? 0.6 : 1), (hash(i, 3) - 0.5) * 0.12 * jump, lit.copy(cell.colour).lerp(new THREE.Color(0xffe6a0), 0.7 * jump));
            const x = through(t, t0, hold);
            edge.visible = x >= 0;
            if (x < 0) return;
            edge.position.set(h.x, 0.04 + 0.16 * jump, h.z);
            edge.material.opacity = (ring === 0 || ally ? 1 : 0.7) * (1 - easeIn(x));
          });
          ctx.add(new Burst(ctx.root, { count: 6, at: new THREE.Vector3(h.x, 0.08, h.z), start: t0 + 0.2, colour: 0x9a8670, size: [0.08, 0.15], speed: [0.8, 1.6], life: [0.4, 0.7], up: 0.2, gravity: 0.5, opacity: 0.6, shape: 'puff', seed: h.x * 3 + h.z }));
        });
        // A hex outline rising up through each ally, the buff taking hold.
        for (const a of b.allies) {
          const t0 = b.release + hexDist(a.home) * 0.11 + 0.05;
          const hex = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 6, 1, Math.PI / 2), additive(GOLD));
          hex.rotation.x = -Math.PI / 2;
          hex.renderOrder = 6;
          ctx.root.add(hex);
          ctx.each((t) => {
            const x = through(t, t0, 0.55);
            hex.visible = x >= 0;
            if (x < 0) return;
            const p = a.position(t);
            hex.position.set(p.x, 0.06 + a.height * easeOut(x), p.z);
            hex.scale.setScalar(1 - 0.35 * x);
            hex.material.opacity = 1 - easeIn(x);
          });
        }
        for (const e of b.enemies) yank(e, c.boromir, b.release + hexDist(e.home) * 0.11, 0.8);
        drawnIn(ctx, b, c.boromir, (e) => b.release + hexDist(e.home) * 0.11, WHITE, { count: 3, size: 0.5 });
        ctx.add(new Glow(ctx.root, () => b.bell(), (t) => kick(t - b.release, 0.3, 0.1), 1.2, PALE_GOLD));
        ctx.shake(b.release, 0.1);
        ctx.shake(b.release + 0.11, 0.06);
      },
    },
    {
      id: 'call-of-gondor',
      name: 'Call of Gondor',
      aaa: true,
      blurb:
        'AAA: the horn’s blast as a shockwave of air and light that bursts from the bell, with shafts of light, dust thrown up along the ground and gold light on the units. Each ally is lit from within and a column of light rises from it; each Orc is yanked round on a chain of light.',
      build(ctx, c, b) {
        // The blast: a dome of rippling air and light from Boromir, out to the reach.
        const dome = shellMaterial({ colour: 0xffd27a, core: 0xffffff, pattern: 'noise', rim: 1.4, body: 0.25 });
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), dome);
        sphere.renderOrder = 7;
        ctx.root.add(sphere);
        const blast = 0.55;
        const passes = (u: Actor) => ringPasses(b.release, blast, 0.3, b.reach, b.away(u));
        const pool = groundQuad(ctx.root, 3.2, additive(GOLD, ringTexture(0.15, 0.6)));
        const rays = new THREE.Group();
        const rayTexture = fadeUpTexture();
        for (let i = 0; i < 9; i++) {
          const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1), additive(PALE_GOLD, rayTexture));
          ray.geometry.translate(0, 0.5, 0);
          ray.rotation.set(0, (i / 9) * Math.PI * 2, (hash(i, 2) - 0.5) * 1.6);
          ray.renderOrder = 8;
          rays.add(ray);
        }
        ctx.root.add(rays);
        const bell = new THREE.Vector3();
        const light = ctx.light(0);
        const allyLight = ctx.light(1);
        ctx.each((t) => {
          b.bell(bell);
          const x = through(t, b.release, blast);
          sphere.visible = x >= 0;
          if (x >= 0) {
            const r = 0.3 + (b.reach - 0.3) * easeOut(x);
            sphere.position.set(b.centre.x, 0, b.centre.z);
            sphere.scale.set(r, r * 0.45, r);
            dome.uniforms.time.value = t;
            dome.uniforms.opacity.value = 0.9 * (1 - easeIn(x));
            dome.uniforms.hitAges.value = [99, 99, 99, 99];
          }
          // Shafts of light from the bell as it sounds, turning.
          const rx = through(t, b.release - 0.05, 0.6);
          rays.visible = rx >= 0;
          if (rx >= 0) {
            rays.position.copy(bell);
            rays.rotation.y = t * 1.5;
            rays.scale.setScalar(0.4 + 1.8 * easeOut(rx * 2));
            rays.children.forEach((ray, i) => (((ray as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - easeIn(rx)) * (0.6 + 0.4 * hash(i, 5))));
          }
          // Light gathering at the horn through the wind-up, then flaring as it sounds.
          const gather = t >= b.cast && t < b.release ? 2 * easeIn((t - b.cast) / (b.release - b.cast)) : 0;
          const flare = 9 * kick(t - b.release, 0.6, 0.08);
          if (gather + flare > 0.01) {
            light.position.copy(bell).setY(bell.y + 0.3);
            light.color.setHex(0xffd890);
            light.intensity = gather + flare;
          }
          const px = through(t, b.release, 1.2);
          pool.visible = px >= 0;
          if (px >= 0) {
            pool.position.set(b.centre.x, 0.035, b.centre.z);
            (pool.material as THREE.MeshBasicMaterial).opacity = 0.8 * kick(t - b.release, 1.2, 0.1);
          }
        });
        ctx.add(new Glow(ctx.root, () => b.bell(), (t) => (t >= b.cast && t < b.release ? easeIn((t - b.cast) / 0.4) * 0.7 : 0) + 1.6 * kick(t - b.release, 0.45, 0.1), 1.8, PALE_GOLD));
        // Dust thrown up along the ground as the blast passes, and a bright ring at its foot.
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + hash(i, 1) * 0.3;
          const r = 1.2 + hash(i, 2) * (b.reach - 1.5);
          const p = new THREE.Vector3(b.centre.x + Math.cos(a) * r, 0.08, b.centre.z + Math.sin(a) * r);
          ctx.add(new Burst(ctx.root, { count: 3, at: p, start: ringPasses(b.release, blast, 0.3, b.reach, r), colour: 0xa08a6c, size: [0.12, 0.22], speed: [0.6, 1.4], life: [0.6, 1], up: 0.3, towards: new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a)), spread: 1, gravity: 0.6, opacity: 0.55, shape: 'puff', seed: i }));
        }
        ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.05), start: b.release, seconds: blast, from: 0.3, to: b.reach, colour: 0xfff0c0, opacity: 1, width: 0.04, blending: THREE.AdditiveBlending, sides: 64 }));
        ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.051), start: b.release + 0.08, seconds: blast * 1.2, from: 0.3, to: b.reach * 0.8, colour: GOLD, opacity: 0.5, width: 0.08, blending: THREE.AdditiveBlending, sides: 64 }));
        ctx.stop(b.release, 0.07);
        ctx.shake(b.release, 0.12);
        ctx.screen(b.release, '#ffe2a0', 0.16, 0.35);

        // Each ally: lit from within, a column of light rising from it, embers going up.
        const column = new THREE.CylinderGeometry(0.42, 0.5, 2.6, 6, 1, true);
        column.translate(0, 1.3, 0);
        for (const a of b.allies) {
          const t0 = a === c.boromir ? b.release : passes(a);
          a.tint = (t) => {
            const k = kick(t - t0, 0.9, 0.12);
            return k > 0 ? { colour: 0xffc860, k: 0.9 * k } : null;
          };
          const pillar = new THREE.Mesh(column, additive(GOLD, rayTexture));
          pillar.renderOrder = 7;
          pillar.visible = false;
          ctx.root.add(pillar);
          ctx.each((t) => {
            const x = through(t, t0, 0.8);
            pillar.visible = x >= 0;
            if (x < 0) return;
            const p = a.position(t);
            pillar.position.set(p.x, 0, p.z);
            pillar.scale.set(1 - 0.5 * x, 0.3 + 0.9 * easeOut(x * 2), 1 - 0.5 * x);
            pillar.material.opacity = 0.75 * (1 - easeIn(x));
          });
          ctx.add(new Burst(ctx.root, { count: 12, at: a.position(t0).setY(0.2), start: t0, colour: 0xffd890, size: [0.025, 0.05], speed: [0.8, 1.8], life: [0.6, 1], up: 3, gravity: -1.5, glow: true, stagger: 0.25, seed: 30 + a.home.x }));
          ctx.add(new Ring(ctx.root, { at: a.position(t0).setY(0.05), start: t0, seconds: 0.5, from: 0.3, to: 0.85, colour: GOLD, opacity: 1, width: 0.12, blending: THREE.AdditiveBlending, sides: 6 }));
        }
        ctx.each((t) => {
          const k = 4 * kick(t - passes(c.aragorn), 0.7, 0.12);
          if (k <= 0.01) return;
          const mid = c.aragorn.chest(t).add(c.gimli.chest(t)).multiplyScalar(0.5);
          allyLight.position.copy(mid).setY(1.6);
          allyLight.color.setHex(0xffc860);
          allyLight.intensity = k;
        });
        // Each Orc: a chain of light snaps from Boromir to it and yanks it round.
        const link = new THREE.TorusGeometry(0.06, 0.016, 4, 8);
        for (const e of b.enemies) {
          const t0 = passes(e);
          yank(e, c.boromir, t0 + 0.08, 1.1);
          const links = Array.from({ length: 12 }, (_, i) => {
            const m = new THREE.Mesh(link, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfff0c0 : GOLD, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
            m.renderOrder = 6;
            m.visible = false;
            ctx.root.add(m);
            return m;
          });
          ctx.each((t) => {
            const x = through(t, t0 - 0.06, 0.7);
            const from = c.boromir.chest(t);
            const to = e.chest(t);
            const d = new THREE.Vector3().subVectors(to, from);
            links.forEach((m, i) => {
              const s = i / (links.length - 1);
              const out = Math.min(1, x / 0.2);
              m.visible = x >= 0 && s <= out;
              if (!m.visible) return;
              const slack = 0.25 * (1 - easeOut((x - 0.15) / 0.15)) * Math.sin(Math.PI * s);
              m.position.copy(from).addScaledVector(d, s);
              m.position.y -= slack;
              m.lookAt(to);
              m.rotateZ(i % 2 === 0 ? 0 : Math.PI / 2);
              (m.material as THREE.MeshBasicMaterial).opacity = 1 - easeIn((x - 0.5) / 0.5);
            });
          });
          ctx.add(new Burst(ctx.root, { count: 10, at: e.chest(t0), start: t0 + 0.08, colour: 0xfff0c0, size: [0.025, 0.05], speed: [2, 4], life: [0.15, 0.3], up: 0.4, glow: true, shard: true, seed: 50 + e.home.x }));
          ctx.add(new Glow(ctx.root, (t) => e.chest(t), (t) => kick(t - t0 - 0.08, 0.25, 0.1), 1.2, 0xfff0d0));
        }
      },
    },
  ],
});
