// Untargetable: Shagrat and Grishnákh attack Frodo, who uses Slip away: untargetable for 2 s, then a
// strike with Sting. The Orcs lose him, stop and look round; he comes back and strikes. Today he
// only drops to 35% opacity, with no moment of going or coming back.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, easeIn, easeOut, envelope, glowSprite, groundQuad, hash, kick, smooth } from '../kit.js';
import { NUMBER_COLOURS, at, type Actor, type Ctx } from '../stage.js';
import { LEAF, Outlined, barPoint, viewOver } from './heal-parts.js';
import { dashedHexTexture, ghost, ghostMaterial, glyphTexture, shadowTexture, untargetableIcon } from './untargetable-parts.js';

type K = 'frodo' | 'shagrat' | 'grishnakh';

interface Beats {
  readonly cast: number;
  /** When he becomes untargetable, and when it ends and his strike lands. */
  readonly vanish: number;
  readonly back: number;
  /** When the Orcs have lost him and start to look round, and when they give up. */
  readonly search: readonly [number, number];
}

/** Slip away's colour (unit-looks.ts); Sting's blue, which glows when Orcs are near. */
const SLIP = 0xd8e4ff;
const STING = 0x8fc8ff;
/** A physical hit's sparks (look.ts). */
const SPARKS = 0xffd27a;
/** The game's fade for an untargetable unit (scene.ts, UNTARGETABLE_OPACITY). */
const TODAY_OPACITY = 0.35;

/**
 * Turns `actor` to look round between `t0` and `t1` without moving it: its facing is `angle(t)`
 * radians from the way to `towards`, laid down as short steps of a few millimetres, so it is a pure
 * function of time. Its own clip plays on.
 */
function lookRound(actor: Actor, t0: number, t1: number, towards: THREE.Vector3, angle: (t: number) => number): void {
  const step = 0.04;
  const base = towards.clone().sub(actor.position(t0)).setY(0).normalize();
  for (let t = t0; t < t1 - 1e-6; t += step) {
    const a = angle(t + step / 2);
    const dir = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    actor.move(t, Math.min(t1, t + step), actor.position(t).addScaledVector(dir, 0.002), { clip: false });
  }
}

/** A turn from `from` to `to` radians between `t0` and `t1`, eased. */
const turn = (t: number, t0: number, t1: number, from: number, to: number) => from + (to - from) * smooth((t - t0) / (t1 - t0));

/** Today's impact of the strike on Shagrat: the physical sparks and a small glow (effects.ts, land). */
function impact(ctx: Ctx, at: Actor, t: number): void {
  ctx.add(new Burst(ctx.root, { count: 8, at: at.chest(t), start: t, colour: SPARKS, size: [0.03, 0.06], speed: [3, 6], life: [0.2, 0.3], up: 0.4, glow: true, shard: true, seed: 5 }));
  ctx.add(new Glow(ctx.root, (x) => at.chest(x), (x) => kick(x - t, 0.18, 0.15), 1, 0xfff0d0));
}

export default decision<Beats, K>({
  id: 'untargetable',
  title: 'Untargetable',
  today:
    'The unit drops to 35% opacity on the spot and snaps back when it ends, with the icon on its label. Nothing marks the moment it goes or comes back, and at the game camera a faded unit looks like one still loading.',
  scene:
    "Shagrat and Grishnákh attack Frodo. He uses Slip away and can't be targeted for 2 s: Grishnákh's next blow finds nothing, and the Orcs stop and look round for him. Then he comes back and strikes Shagrat with Sting.",
  units: {
    frodo: { unit: 'frodo', team: 'A', col: 3, row: 3 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 4, row: 4 },
  },
  view: viewOver([at(3, 3), at(3, 4), at(4, 4)], 6.6, 0.55),
  duration: 4,

  base(ctx, c) {
    const cast = 0.75;
    const vanish = 1.15;
    const back = 3.15;
    c.frodo.face = c.shagrat;
    c.shagrat.face = c.frodo;
    c.grishnakh.face = c.frodo;

    // The Orcs' blows before he goes.
    const blows: { t: number; from: Actor; amount: number; text: string }[] = [
      { t: 0.15, from: c.shagrat, amount: 0.14, text: '120' },
      { t: 0.4, from: c.grishnakh, amount: 0.12, text: '105' },
    ];
    for (const b of blows) {
      const at = b.t + 0.22;
      b.from.play(b.t, 'attack');
      b.from.play(b.t + 0.7, 'idle');
      c.frodo.hit(at, b.from.position(at), 0.8);
      c.frodo.damage(at, b.amount);
      ctx.number(c.frodo, at, b.text, NUMBER_COLOURS.physical);
    }
    // Grishnákh's next blow comes down where Frodo was, and finds nothing.
    c.grishnakh.play(1.0, 'attack');
    c.grishnakh.play(1.7, 'idle');

    // Slip away: the wind-up and its glow, as the game draws it.
    c.frodo.play(cast, 'cast');
    c.frodo.play(vanish + 0.5, 'idle');
    ctx.add(new Glow(ctx.root, (t) => c.frodo.hand(t), (t) => (t >= cast && t < vanish + 0.1 ? Math.min(1, (t - cast) / (vanish - cast)) * (t < vanish ? 1 : 1 - (t - vanish) / 0.1) : 0), 1.4, SLIP));

    // They look round for him. Shagrat turns one way then the other; Grishnákh steps in, looks, steps back.
    const frodoAt = c.frodo.home;
    const search: [number, number] = [1.45, 2.95];
    lookRound(c.shagrat, 1.45, 2.95, frodoAt, (t) => (t < 2.0 ? turn(t, 1.45, 1.7, 0, 1.15) : t < 2.7 ? turn(t, 2.0, 2.35, 1.15, -1.2) : turn(t, 2.7, 2.95, -1.2, 0)));
    const g = c.grishnakh.home;
    const forward = frodoAt.clone().sub(g).setY(0).normalize();
    c.grishnakh.move(1.65, 1.9, g.clone().addScaledVector(forward, 0.28));
    lookRound(c.grishnakh, 1.9, 2.65, frodoAt, (t) => (t < 2.3 ? turn(t, 1.9, 2.1, 0, -1.3) : turn(t, 2.3, 2.5, -1.3, 0.9)));
    c.grishnakh.move(2.65, 2.95, g, { face: false });

    // He comes back with Sting's blow already falling.
    c.frodo.play(back - 0.22, 'attack');
    c.frodo.play(back + 0.5, 'idle');
    c.shagrat.hit(back, c.frodo.position(back), 1.3);
    c.shagrat.damage(back, 0.3);
    ctx.number(c.shagrat, back, '338', NUMBER_COLOURS.physical, { big: true });

    // The label's untargetable icon while it lasts, at the left of the bar's top.
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: untargetableIcon(), transparent: true, depthTest: false, depthWrite: false }));
    icon.renderOrder = 13;
    ctx.root.add(icon);
    ctx.each((t) => {
      icon.visible = t >= vanish && t < back;
      if (!icon.visible) return;
      barPoint(ctx, c.frodo, t, 0.08, icon.position).y += 0.17;
      icon.scale.setScalar(0.22);
    });
    return { cast, vanish, back, search };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      c.frodo.alpha = (t) => (t >= b.vanish && t < b.back ? TODAY_OPACITY : 1);
      // The status reaches Frodo, its caster's ally: a glow in the ability's colour.
      ctx.add(new Glow(ctx.root, (t) => c.frodo.chest(t), (t) => kick(t - b.vanish, 0.4, 0.15), 1.6, SLIP));
      impact(ctx, c.shagrat, b.back);
    },
  },

  options: [
    {
      id: 'cloak',
      name: 'Elven cloak',
      blurb: 'His Lórien cloak takes him: he fades almost to nothing in a swirl of silver leaves, leaving only a shimmering outline, like heat over stone, and steps back out of it to strike. The outline keeps him easy to find while saying he is out of reach.',
      build(ctx, c, b) {
        c.frodo.alpha = (t) => {
          if (t < b.vanish || t >= b.back) return 1;
          const go = 1 - 0.9 * smooth((t - b.vanish) / 0.22);
          const come = smooth((t - (b.back - 0.16)) / 0.16);
          return go + (1 - go) * come;
        };
        const material = ghostMaterial('rim', 0xbfe0cc, 0xffffff);
        const shell = ghost(c.frodo, material);
        ctx.each((t) => {
          const k = envelope(t, b.vanish - 0.05, b.back + 0.1, 0.18, 0.2);
          shell.object.visible = k > 0;
          if (k <= 0) return;
          shell.follow();
          material.uniforms.time.value = t;
          material.uniforms.opacity.value = 1.6 * k + 1.5 * kick(t - b.vanish, 0.35, 0.15) + 1.5 * kick(t - b.back + 0.1, 0.3, 0.3);
        });
        // Leaves: whirled off him as he goes, and back in as he returns.
        const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xd2e6c8, emissive: 0x6a9a70, emissiveIntensity: 0.6, flatShading: true, side: THREE.DoubleSide });
        const N = 12;
        const leaves = new Outlined(ctx.root, LEAF, N * 2, leafMaterial, { width: 0.3 });
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3();
        ctx.each((t) => {
          const home = c.frodo.position(t);
          leaves.place((i, out) => {
            const r = (k: number) => hash(i, k);
            const going = i < N;
            const life = 0.6 + 0.2 * r(1);
            const start = going ? b.vanish - 0.05 + r(2) * 0.1 : b.back - 0.05 - life;
            const x = (t - start) / life;
            if (x < 0 || x >= 1) return null;
            // Going: out and up in a spiral. Coming: the same path run backwards, into him.
            const y = going ? x : 1 - x;
            const a = r(3) * Math.PI * 2 + y * 4;
            const radius = 0.2 + 0.7 * easeOut(y);
            p.set(home.x + Math.cos(a) * radius, 0.25 + 0.6 * r(4) + 0.5 * y, home.z + Math.sin(a) * radius);
            q.setFromEuler(e.set(0.8 + Math.sin(t * 7 + i), -a, Math.sin(t * 5 + i * 3) * 0.6, 'YXZ'));
            const size = 0.15 * (going ? 1 - easeIn((x - 0.6) / 0.4) : smooth(x / 0.3));
            return out.compose(p, q, s.setScalar(size));
          });
        });
        impact(ctx, c.shagrat, b.back);
        ctx.add(new Glow(ctx.root, (t) => c.frodo.chest(t), (t) => 0.7 * kick(t - b.back + 0.05, 0.3, 0.2), 1.3, 0xeaf6ee));
      },
    },
    {
      id: 'ring',
      name: 'The Ring',
      blurb: 'A gold ring flashes in his hand and he is gone, bar and all, as a dark ripple runs out over the ground; only his shadow and the ring hanging where he stands are left. It flares and he is back. The strongest "gone", in the story\'s own terms.',
      build(ctx, c, b) {
        c.frodo.alpha = (t) => (t >= b.vanish && t < b.back - 0.04 ? 0 : t >= b.back - 0.04 && t < b.back ? 0.5 : 1);
        c.frodo.barShown = (t) => t < b.vanish || t >= b.back;
        const gold = new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xc89020, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.25, flatShading: true });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.22, 6, 24), gold);
        ring.renderOrder = 6;
        ctx.root.add(ring);
        const ringGlow = glowSprite(ctx.root, 0xffd36a, { order: 7 });
        const shadow = groundQuad(ctx.root, 1.6, new THREE.MeshBasicMaterial({ color: 0x000000, map: shadowTexture(), transparent: true, depthWrite: false }));
        ctx.each((t) => {
          // In his hand as he puts it on; hanging at his chest while he is gone; back in his hand as he takes it off.
          const on = t >= b.vanish - 0.15 && t < b.back + 0.12;
          ring.visible = ringGlow.visible = on;
          if (on) {
            const hand = c.frodo.hand(t);
            const chest = c.frodo.chest(t).add(new THREE.Vector3(0, 0.1, 0));
            const out = smooth((t - b.vanish) / 0.25);
            const inn = smooth((t - (b.back - 0.15)) / 0.15);
            ring.position.lerpVectors(hand, chest, out * (1 - inn));
            ring.position.y += 0.04 * Math.sin(t * 3) * out * (1 - inn);
            const pop = easeOut((t - b.vanish + 0.15) / 0.12);
            const gone = t >= b.back ? 1 - easeIn((t - b.back) / 0.12) : 1;
            const flare = kick(t - b.vanish, 0.3, 0.15) + kick(t - b.back + 0.05, 0.3, 0.3);
            ring.scale.setScalar(0.085 * pop * gone * (1 + 0.6 * flare));
            ring.rotation.set(0.5 + t * 2.2, t * 3.1, 0.3);
            ringGlow.position.copy(ring.position);
            ringGlow.scale.setScalar(0.35 + 1.2 * flare);
            ringGlow.material.opacity = (0.5 + 0.5 * flare) * gone;
          }
          const k = envelope(t, b.vanish, b.back, 0.15, 0.1);
          shadow.visible = k > 0;
          if (k > 0) {
            const p = c.frodo.position(t);
            shadow.position.set(p.x, 0.03, p.z);
            shadow.scale.setScalar(0.9 + 0.08 * Math.sin(t * 2.5));
            (shadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * k;
          }
        });
        // The world shifts: a dark ripple and the screen dimming as he goes; a flash as he comes back.
        const at = c.frodo.home.clone().setY(0.04);
        ctx.add(new Ring(ctx.root, { at, start: b.vanish, seconds: 0.6, from: 0.2, to: 2.2, colour: 0x1a1220, opacity: 0.75, width: 0.25 }));
        ctx.add(new Ring(ctx.root, { at, start: b.vanish + 0.06, seconds: 0.55, from: 0.2, to: 1.8, colour: 0xffe2a0, opacity: 0.6, width: 0.05, blending: THREE.AdditiveBlending }));
        ctx.screen(b.vanish, '#0e0a14', 0.35, 0.45);
        ctx.add(new Glow(ctx.root, (t) => c.frodo.chest(t), (t) => kick(t - b.back, 0.3, 0.1), 1.8, 0xfff0c8));
        ctx.add(new Ring(ctx.root, { at, start: b.back, seconds: 0.4, from: 0.2, to: 1.2, colour: 0xffe2a0, opacity: 0.8, width: 0.06, blending: THREE.AdditiveBlending }));
        ctx.screen(b.back, '#fff6e0', 0.12, 0.2);
        impact(ctx, c.shagrat, b.back);
      },
    },
    {
      id: 'smoke',
      name: 'Smoke and question marks',
      blurb: 'He ducks away in a puff of grey smoke and stays faint inside a thin wisp of it, while a "?" pops over each Orc that has lost him; another puff, and he is back. Comic and plain: the Orcs\' "?" says what untargetable means, not only that he looks different.',
      build(ctx, c, b) {
        c.frodo.alpha = (t) => {
          if (t < b.vanish || t >= b.back) return 1;
          return 1 - 0.78 * smooth((t - b.vanish) / 0.1) + 0.78 * smooth((t - (b.back - 0.08)) / 0.08);
        };
        const puff = (t: number, seed: number) =>
          ctx.add(new Burst(ctx.root, { count: 16, at: c.frodo.home.clone().setY(0.45), start: t, colour: 0xa8a39a, size: [0.16, 0.3], speed: [0.8, 1.8], life: [0.55, 0.85], up: 0.6, gravity: -0.6, drag: 4, shape: 'puff', seed }));
        puff(b.vanish - 0.03, 2);
        puff(b.back - 0.08, 3);
        // A thin wisp keeps curling off him while he is hidden.
        for (let k = 0; k < 6; k++) {
          const t = b.vanish + 0.25 + k * 0.28;
          ctx.add(new Burst(ctx.root, { count: 3, at: c.frodo.home.clone().setY(0.25 + 0.15 * (k % 3)), start: t, colour: 0xb8b2a8, size: [0.08, 0.14], speed: [0.2, 0.45], life: [0.6, 0.8], up: 2, gravity: -0.5, shape: 'puff', opacity: 0.7, seed: 10 + k }));
        }
        // A "?" over each Orc while it looks for him, and a "!" over Shagrat as the blow lands.
        const question = glyphTexture('?', '#ffe08a');
        const bang = glyphTexture('!', '#ffb070');
        const marks = [c.shagrat, c.grishnakh].map((orc, i) => ({ orc, i, sprite: new THREE.Sprite(new THREE.SpriteMaterial({ map: question, transparent: true, depthTest: false, depthWrite: false })) }));
        const alarm = new THREE.Sprite(new THREE.SpriteMaterial({ map: bang, transparent: true, depthTest: false, depthWrite: false }));
        for (const s of [...marks.map((m) => m.sprite), alarm]) {
          s.renderOrder = 13;
          ctx.root.add(s);
        }
        const [from, to] = b.search;
        ctx.each((t) => {
          for (const { orc, i, sprite } of marks) {
            const start = from + 0.05 + i * 0.25;
            const end = to - 0.1 + i * 0.05;
            sprite.visible = t >= start && t < end;
            if (!sprite.visible) continue;
            const age = t - start;
            const pop = age < 0.15 ? 1.5 - 0.5 * easeOut(age / 0.15) : 1;
            const shrink = 1 - easeIn((t - (end - 0.12)) / 0.12);
            orc.bar(t, sprite.position).y += 0.42 + 0.04 * Math.sin(t * 6 + i);
            sprite.scale.setScalar(0.5 * pop * shrink * Math.min(1, age / 0.06));
            sprite.material.rotation = 0.15 * Math.sin(t * 4 + i);
          }
          const age = t - b.back;
          alarm.visible = age >= 0 && age < 0.6;
          if (alarm.visible) {
            c.shagrat.bar(t, alarm.position).y += 0.1;
            alarm.position.x -= 0.75;
            alarm.scale.setScalar(0.42 * (age < 0.12 ? 1.6 - 0.6 * easeOut(age / 0.12) : 1) * (1 - easeIn((age - 0.45) / 0.15)));
          }
        });
        impact(ctx, c.shagrat, b.back);
      },
    },
    {
      id: 'hatch',
      name: 'Hatched ghost',
      blurb: 'Stripes wipe down over him and he is left as a ghost drawn in moving diagonal hatching, on a dashed hex; they wipe away as he strikes. A pattern rather than a fade, so "can\'t be targeted" reads in greyscale and tells apart from a unit merely dimmed.',
      build(ctx, c, b) {
        const wipe = 0.25;
        const top = c.frodo.height + 0.1;
        c.frodo.alpha = (t) => {
          if (t < b.vanish || t >= b.back) return 1;
          return 1 - smooth((t - b.vanish) / wipe) + smooth((t - (b.back - 0.1)) / 0.1);
        };
        const material = ghostMaterial('hatch', 0xa9c4f0, 0xf0f6ff);
        const shell = ghost(c.frodo, material);
        const hex = groundQuad(ctx.root, 1.9, additive(0xc8d8f8, dashedHexTexture()));
        ctx.each((t) => {
          const live = t >= b.vanish - 0.02 && t < b.back + 0.15;
          shell.object.visible = hex.visible = live;
          if (!live) return;
          shell.follow();
          material.uniforms.time.value = t;
          // The stripes wipe down from his head as he goes, and back up off him as he returns.
          const down = easeOut((t - b.vanish) / wipe);
          const up = easeIn((t - (b.back - 0.05)) / 0.2);
          material.uniforms.cut.value = t < b.back - 0.05 ? top * (1 - down) - 0.05 : top * up - 0.05;
          material.uniforms.opacity.value = 1.2;
          const p = c.frodo.position(t);
          hex.position.set(p.x, 0.035, p.z);
          hex.rotation.z = t * 0.4;
          const k = envelope(t, b.vanish, b.back + 0.15, 0.2, 0.2);
          (hex.material as THREE.MeshBasicMaterial).opacity = 0.75 * k;
        });
        impact(ctx, c.shagrat, b.back);
      },
    },
    {
      id: 'unseen',
      name: 'Into the Unseen',
      aaa: true,
      blurb: "AAA: time catches as he burns away upward into motes of pale light, the screen dims and a dark ripple runs out; a faint wavering outline and drifting motes stay where he is. The motes rush back, he reforms from the feet up, and Sting's blue arc lands with a flash, a hit-stop and a shake.",
      build(ctx, c, b) {
        const top = c.frodo.height + 0.15;
        const burn = 0.38;
        const form = 0.22;
        c.frodo.alpha = (t) => {
          if (t < b.vanish || t >= b.back) return 1;
          return 1 - smooth((t - b.vanish) / 0.12) + smooth((t - (b.back - 0.03)) / 0.03);
        };
        // The dissolve going, and forming again from the feet up as he comes back.
        const dissolve = ghostMaterial('dissolve', 0x5d7ab8, 0xe8f2ff);
        const burning = ghost(c.frodo, dissolve);
        // The outline while he is unseen.
        const rim = ghostMaterial('rim', 0x7f9ad8, 0xd8e6ff);
        const outline = ghost(c.frodo, rim);
        const light0 = ctx.light(0);
        const light1 = ctx.light(1);
        const shadow = groundQuad(ctx.root, 1.8, new THREE.MeshBasicMaterial({ color: 0x0a0814, map: shadowTexture(), transparent: true, depthWrite: false }));
        const MOTES = 26;
        const motes = Array.from({ length: MOTES }, () => glowSprite(ctx.root, 0xdfe8ff, { order: 7 }));
        ctx.each((t) => {
          const p = c.frodo.position(t);
          const going = t >= b.vanish && t < b.vanish + burn;
          const coming = t >= b.back - form && t < b.back;
          burning.object.visible = going || coming;
          if (going || coming) {
            burning.follow();
            dissolve.uniforms.time.value = t;
            dissolve.uniforms.opacity.value = 1.3;
            if (going) {
              dissolve.uniforms.keep.value = 1;
              dissolve.uniforms.cut.value = -0.2 + (top + 0.4) * easeIn((t - b.vanish) / burn);
            } else {
              dissolve.uniforms.keep.value = -1;
              dissolve.uniforms.cut.value = -0.2 + (top + 0.4) * easeOut((t - (b.back - form)) / form);
            }
          }
          const k = envelope(t, b.vanish + 0.2, b.back - 0.1, 0.3, 0.15);
          outline.object.visible = k > 0;
          if (k > 0) {
            outline.follow();
            rim.uniforms.time.value = t;
            rim.uniforms.opacity.value = 1.3 * k * (0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 4.3));
          }
          const s = envelope(t, b.vanish, b.back, 0.2, 0.1);
          shadow.visible = s > 0;
          if (s > 0) {
            shadow.position.set(p.x, 0.03, p.z);
            (shadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * s;
          }
          // Motes: torn off upward as he goes, drifting round him, rushing back in as he returns.
          motes.forEach((m, i) => {
            const r = (n: number) => hash(i, n);
            const a = r(1) * Math.PI * 2 + t * (0.6 + 0.6 * r(2));
            const h = 0.15 + r(3) * (top - 0.1);
            let y = h;
            let radius = 0.18;
            let size = 0;
            const out = (t - b.vanish - r(4) * 0.25) / 0.6;
            const back = (t - (b.back - form - 0.3 + r(5) * 0.15)) / 0.3;
            if (t < b.vanish || t >= b.back) {
              size = 0;
            } else if (back >= 0) {
              const x = 1 - easeIn(back);
              radius = 0.18 + 0.55 * x;
              y = h + 0.5 * x;
              size = back < 1 ? 0.09 : 0;
            } else if (out >= 0 && out < 1) {
              const x = easeOut(out);
              radius = 0.18 + 0.55 * x;
              y = h + 0.5 * x;
              size = 0.11 * (1 - 0.4 * x);
            } else if (out >= 1) {
              radius = 0.73;
              y = h + 0.5 + 0.08 * Math.sin(t * 2 + i);
              size = 0.05 * (0.6 + 0.4 * Math.sin(t * 5 + i * 2));
            }
            m.visible = size > 0.002;
            if (!m.visible) return;
            m.position.set(p.x + Math.cos(a) * radius, y, p.z + Math.sin(a) * radius);
            m.scale.setScalar(size);
            m.material.opacity = 0.95;
          });
          // Light: a cold flare as he goes, Sting's blue as he strikes.
          const lk = 4 * kick(t - b.vanish, 0.45, 0.1);
          if (lk > 0.01) {
            light0.position.copy(c.frodo.chest(t)).y += 0.3;
            light0.color.setHex(0xb8c8ff);
            light0.intensity = Math.max(light0.intensity, lk);
          }
          const sk = 5 * kick(t - b.back, 0.4, 0.08);
          if (sk > 0.01) {
            light1.position.copy(c.shagrat.chest(t)).lerp(c.frodo.chest(t), 0.5).y += 0.3;
            light1.color.setHex(STING);
            light1.intensity = Math.max(light1.intensity, sk);
          }
        });
        // The arc of Sting's blow, sweeping across in front of him.
        const arcMaterial = additive(STING);
        const arc = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32, 1, 0, Math.PI * 0.9), arcMaterial);
        arc.renderOrder = 8;
        ctx.root.add(arc);
        const toward = new THREE.Vector3().subVectors(c.shagrat.home, c.frodo.home).setY(0).normalize();
        ctx.each((t) => {
          const x = (t - b.back + 0.06) / 0.3;
          arc.visible = x >= 0 && x < 1;
          if (!arc.visible) return;
          const at = c.frodo.chest(t).addScaledVector(toward, 0.45);
          arc.position.copy(at);
          arc.lookAt(at.clone().add(new THREE.Vector3(-toward.z, 0.55, toward.x)));
          arc.rotation.z += -1.2 + 2.2 * easeOut(x);
          arcMaterial.opacity = 1 - easeIn(x);
          arc.scale.setScalar(0.9 + 0.3 * easeOut(x));
        });
        c.frodo.tint = (t) => ({ colour: STING, k: 0.6 * kick(t - b.back, 0.4, 0.1) + 0.4 * kick(t - b.vanish, 0.25, 0.1) });
        c.shagrat.tint = (t) => ({ colour: 0xffffff, k: 0.5 * kick(t - b.back, 0.15, 0.1) });
        // Going: a hit-stop, a dark ripple, the screen dimming.
        const at = c.frodo.home.clone().setY(0.04);
        ctx.stop(b.vanish, 0.06);
        ctx.shake(b.vanish, 0.03);
        ctx.screen(b.vanish, '#140e24', 0.35, 0.5);
        ctx.add(new Ring(ctx.root, { at, start: b.vanish, seconds: 0.7, from: 0.3, to: 2.4, colour: 0x120c1c, opacity: 0.8, width: 0.3 }));
        ctx.add(new Ring(ctx.root, { at, start: b.vanish + 0.04, seconds: 0.6, from: 0.3, to: 2, colour: 0xb8c8ff, opacity: 0.8, width: 0.04, blending: THREE.AdditiveBlending }));
        // Coming back: the strike.
        ctx.stop(b.back, 0.09);
        ctx.shake(b.back, 0.08);
        ctx.screen(b.back, '#e8f2ff', 0.16, 0.25);
        ctx.add(new Glow(ctx.root, (t) => c.frodo.chest(t), (t) => kick(t - b.back + 0.04, 0.3, 0.1), 1.8, 0xe8f2ff));
        const hitAt = c.shagrat.chest(b.back);
        ctx.add(new Burst(ctx.root, { count: 22, at: hitAt, start: b.back, colour: 0xdfeeff, size: [0.03, 0.07], speed: [3, 6], life: [0.25, 0.45], up: 0.4, glow: true, shard: true, towards: toward, spread: 1, seed: 71 }));
        ctx.add(new Burst(ctx.root, { count: 10, at: hitAt, start: b.back, colour: SPARKS, size: [0.03, 0.06], speed: [3, 6], life: [0.2, 0.3], up: 0.4, glow: true, shard: true, seed: 72 }));
        ctx.add(new Glow(ctx.root, () => hitAt, (t) => kick(t - b.back, 0.25, 0.08), 1.8, 0xffffff));
      },
    },
  ],
});
