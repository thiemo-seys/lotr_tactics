// Lifesteal: Gollum, wounded by Shagrat, uses My precious on him, three bites 0.1 s apart, each
// healing him for half the damage it deals. Today nothing ties the damage he deals to the Health he
// gets back: only his green numbers and a glow.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Flight, Glow, additive, easeIn, easeOut, envelope, glowMap, glowSprite, groundQuad, hash, kick, ringTexture, smooth, stretch } from '../kit.js';
import { NUMBER_COLOURS, at, type Actor, type Ctx } from '../stage.js';
import { BAR_WIDTH, barPoint, barSprite, fillHealth, healthEnd, streamMaterial, viewOver } from './heal-parts.js';

type K = 'gollum' | 'shagrat';

interface Bite {
  /** When it lands. */
  readonly t: number;
  /** Shagrat's health lost, and Gollum's gained (half of it, on his smaller bar). */
  readonly dealt: number;
  readonly healed: number;
}

interface Beats {
  readonly cast: number;
  readonly bites: readonly Bite[];
  /**
   * Lands the heals on Gollum's bar, each `delay` seconds after its bite (as long as what carries it
   * takes to reach him; 0, as the game does) and filling over `fill`, with their numbers, then
   * Shagrat's blow after. Each look calls it once.
   */
  apply(o: { delay: number; fill: number }): void;
  /** Where a bite's Health leaves Shagrat: his chest, a little towards Gollum. */
  from(t: number, out?: THREE.Vector3): THREE.Vector3;
  /** Where it goes into Gollum: his chest. */
  to(t: number, out?: THREE.Vector3): THREE.Vector3;
}

/** My precious's colour (unit-looks.ts), a paler cut, and the green of heals. */
const GOLD = 0xf0c040;
const PALE_GOLD = 0xfff0b8;
const GREEN = 0x8cf07a;
/** A physical hit's sparks (look.ts). */
const SPARKS = 0xffd27a;

/** A little further back than the page's framing, and aimed higher, so the numbers over Shagrat show. */
const VIEW = viewOver([at(3, 3), at(3, 4)], 6.3, 0.6);

/** The heals' numbers spread a little, so three in 0.2 s don't sit on one another. */
const DRIFT = [-0.3, 0, 0.3];

/** Today's impact at a bite: the physical sparks and a small glow at Shagrat (effects.ts, land). */
function impact(ctx: Ctx, at: Actor, t: number, seed: number): void {
  ctx.add(new Burst(ctx.root, { count: 8, at: at.chest(t), start: t, colour: SPARKS, size: [0.03, 0.06], speed: [3, 6], life: [0.2, 0.3], up: 0.4, glow: true, shard: true, seed }));
  ctx.add(new Glow(ctx.root, (x) => at.chest(x), (x) => kick(x - t, 0.18, 0.15), 1, 0xfff0d0));
}

export default decision<Beats, K>({
  id: 'lifesteal',
  title: 'Lifesteal',
  today:
    "Three bites with a hit's sparks on the Orc, and on Gollum three green \"+\" numbers and a gold glow; his bar jumps. Nothing ties what he deals to what he gets back, so it reads as a hit on one unit and an unrelated heal on another.",
  scene: 'Shagrat wounds Gollum. Gollum uses My precious on him: three bites 0.1 s apart, each healing him for half the damage it deals. Then Shagrat strikes back.',
  units: {
    gollum: { unit: 'gollum', team: 'A', col: 3, row: 3, hp: 0.45 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4, hp: 0.95 },
  },
  view: VIEW,
  duration: 3.3,

  base(ctx, c) {
    const cast = 0.85;
    const release = 1.25;
    c.gollum.face = c.shagrat;
    c.shagrat.face = c.gollum;

    // Shagrat's first blow.
    c.shagrat.play(0.2, 'attack');
    c.shagrat.play(0.9, 'idle');
    c.gollum.hit(0.42, c.shagrat.position(0.42), 0.8);
    c.gollum.damage(0.42, 0.17);
    ctx.number(c.gollum, 0.42, '150', NUMBER_COLOURS.physical);

    // My precious: the wind-up, then three bites.
    c.gollum.play(cast, 'cast');
    c.gollum.play(release + 0.6, 'idle');
    ctx.add(new Glow(ctx.root, (t) => c.gollum.hand(t), (t) => (t >= cast && t < release + 0.1 ? Math.min(1, (t - cast) / (release - cast)) * (t < release ? 1 : 1 - (t - release) / 0.1) : 0), 1.4, GOLD));
    const bites: Bite[] = [0, 1, 2].map((i) => ({ t: release + i * 0.1, dealt: 0.08, healed: 0.07 }));
    bites.forEach((b, i) => {
      c.shagrat.hit(b.t, c.gollum.position(b.t), 0.55);
      c.shagrat.damage(b.t, b.dealt);
      ctx.number(c.shagrat, b.t, '90', NUMBER_COLOURS.physical, { drift: DRIFT[i] });
    });

    // Shagrat strikes back.
    const back = 2.35;
    c.shagrat.play(back, 'attack');
    c.shagrat.play(back + 0.7, 'idle');
    c.gollum.hit(back + 0.22, c.shagrat.position(back + 0.22), 0.8);
    ctx.number(c.gollum, back + 0.22, '130', NUMBER_COLOURS.physical);

    return {
      cast,
      bites,
      apply({ delay, fill }) {
        bites.forEach((b, i) => {
          fillHealth(c.gollum, b.t + delay, b.healed, fill);
          ctx.number(c.gollum, b.t + delay, '+45', NUMBER_COLOURS.heal, { drift: DRIFT[i] });
        });
        c.gollum.damage(back + 0.22, 0.15);
      },
      from(t, out = new THREE.Vector3()) {
        c.shagrat.chest(t, out);
        const towards = c.gollum.position(t).sub(c.shagrat.position(t)).setY(0).normalize();
        return out.addScaledVector(towards, 0.2);
      },
      to(t, out = new THREE.Vector3()) {
        return c.gollum.chest(t, out);
      },
    };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      b.apply({ delay: 0, fill: 0 });
      b.bites.forEach((bite, i) => {
        impact(ctx, c.shagrat, bite.t, 3 + i);
        // The heal reaches Gollum, an ally of its caster: a glow in the ability's colour.
        ctx.add(new Glow(ctx.root, (t) => c.gollum.chest(t), (t) => kick(t - bite.t, 0.4, 0.15), 1.6, GOLD));
      });
    },
  },

  options: [
    {
      id: 'wisps',
      name: 'Life wisps',
      blurb: "Each bite tears a wisp of light out of the Orc that arcs back into Gollum, turning from gold to green on the way; his bar fills as each arrives. The game's mana drain already speaks this way, so it would read at once.",
      build(ctx, c, b) {
        const travel = 0.32;
        b.apply({ delay: travel, fill: 0.15 });
        const TRAIL = 12;
        const gold = new THREE.Color(PALE_GOLD);
        const green = new THREE.Color(GREEN);
        b.bites.forEach((bite, i) => {
          impact(ctx, c.shagrat, bite.t, 3 + i);
          const flight = new Flight(b.from(bite.t), b.to(bite.t + travel), bite.t, bite.t + travel, 0.45 + 0.15 * i);
          const side = new THREE.Vector3().subVectors(flight.to, flight.from).cross(new THREE.Vector3(0, 1, 0)).normalize();
          const sprites = Array.from({ length: TRAIL }, () => glowSprite(ctx.root, 0xffffff, { order: 7 }));
          const at = new THREE.Vector3();
          ctx.each((t) => {
            sprites.forEach((s, k) => {
              const tk = t - k * 0.012;
              const f = flight.at(tk, at);
              s.visible = f !== null;
              if (f === null) return;
              const x = (tk - bite.t) / travel;
              at.addScaledVector(side, (i - 1) * 0.35 * Math.sin(x * Math.PI));
              s.position.copy(at);
              s.scale.setScalar((k === 0 ? 0.36 : 0.24) * (1 - 0.7 * (k / TRAIL)));
              s.material.color.copy(gold).lerp(green, smooth(x));
              if (k === 0) s.material.color.lerp(new THREE.Color(0xffffff), 0.5);
              s.material.opacity = 1 - (k / TRAIL) ** 1.4;
            });
          });
          // A puff where it goes in.
          const arrive = bite.t + travel;
          ctx.add(new Glow(ctx.root, (t) => c.gollum.chest(t), (t) => 0.8 * kick(t - arrive, 0.3, 0.12), 1.2, GREEN));
          ctx.add(new Burst(ctx.root, { count: 6, at: b.to(arrive), start: arrive, colour: GREEN, size: [0.025, 0.045], speed: [1, 2], life: [0.25, 0.4], up: 1, gravity: -1, glow: true, seed: 20 + i }));
        });
        c.gollum.tint = (t) => ({ colour: GREEN, k: b.bites.reduce((s, bite) => s + 0.3 * kick(t - bite.t - travel, 0.35, 0.15), 0) });
      },
    },
    {
      id: 'tether',
      name: 'Siphon tether',
      blurb: 'A taut thread of light hooks from Gollum into the Orc for the three bites; a bright bead runs back along it to him with each one, and it snaps as he lets go. One unbroken line says plainly who is feeding on whom.',
      build(ctx, c, b) {
        const travel = 0.22;
        b.apply({ delay: travel, fill: 0.15 });
        const first = b.bites[0]!.t;
        const last = b.bites.at(-1)!.t;
        const hook = first - 0.08;
        const snap = last + travel + 0.25;
        const material = () => new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        const cylinder = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
        const core = new THREE.Mesh(cylinder, material());
        const sheath = new THREE.Mesh(cylinder, material());
        const tail = new THREE.Mesh(cylinder, material());
        for (const m of [core, sheath, tail]) {
          m.renderOrder = 6;
          ctx.root.add(m);
        }
        core.material.color.setHex(PALE_GOLD);
        const ends = [glowSprite(ctx.root, GOLD, { order: 7 }), glowSprite(ctx.root, GOLD, { order: 7 })];
        const BEADS = 12;
        const beads = Array.from({ length: BEADS }, () => glowSprite(ctx.root, 0xffffff, { order: 8 }));
        const a = new THREE.Vector3();
        const z = new THREE.Vector3();
        const p = new THREE.Vector3();
        const q = new THREE.Vector3();
        ctx.each((t) => {
          b.to(t, a);
          b.from(t, z);
          const live = t >= hook && t < snap + 0.18;
          core.visible = sheath.visible = tail.visible = live;
          ends.forEach((e) => (e.visible = live));
          if (!live) {
            for (const s of beads) s.visible = false;
            return;
          }
          // It shoots out from Gollum to the Orc, holds, then snaps in two and each half whips back.
          const reach = easeOut((t - hook) / 0.08);
          const broken = t >= snap ? easeIn((t - snap) / 0.18) : 0;
          if (broken === 0) {
            p.lerpVectors(a, z, reach);
            const sway = 0.03 * Math.sin(t * 40);
            p.y += sway * (1 - reach);
            stretch(core, a, p, 0.012);
            stretch(sheath, a, p, 0.035);
            tail.visible = false;
            core.material.opacity = 1;
            sheath.material.opacity = 0.45 + 0.4 * b.bites.reduce((s, bite) => s + kick(t - bite.t, 0.2, 0.2), 0);
          } else {
            const mid = q.lerpVectors(a, z, 0.5);
            stretch(core, a, p.lerpVectors(mid, a, broken), 0.012);
            stretch(sheath, a, p, 0.03);
            stretch(tail, z, q.lerpVectors(mid, z, broken), 0.02);
            core.material.opacity = sheath.material.opacity = tail.material.opacity = 1 - broken;
          }
          ends[0]!.position.copy(a);
          ends[1]!.position.copy(z).lerp(a, 1 - reach);
          for (const e of ends) {
            e.scale.setScalar(0.32);
            e.material.opacity = 0.9 * (1 - broken);
          }
          // Beads: a bright one from each bite, small ones in between, all running back to Gollum.
          beads.forEach((s, k) => {
            const bite = b.bites[k % 3]!;
            const start = bite.t + Math.floor(k / 3) * 0.05;
            const x = (t - start) / travel;
            s.visible = x >= 0 && x < 1 && broken === 0;
            if (!s.visible) return;
            s.position.lerpVectors(z, a, easeIn(x) * 0.85 + 0.15 * x);
            const big = k < 3;
            s.scale.setScalar(big ? 0.34 : 0.15);
            s.material.color.setHex(big ? 0xffffff : PALE_GOLD);
            s.material.opacity = 1;
          });
        });
        b.bites.forEach((bite, i) => {
          impact(ctx, c.shagrat, bite.t, 3 + i);
          ctx.add(new Glow(ctx.root, (t) => c.gollum.chest(t), (t) => 0.7 * kick(t - bite.t - travel, 0.3, 0.12), 1.2, GREEN));
        });
        ctx.add(new Burst(ctx.root, { count: 10, at: b.from(snap).lerp(b.to(snap), 0.5), start: snap, colour: PALE_GOLD, size: [0.02, 0.04], speed: [1.5, 3], life: [0.2, 0.35], up: 0.4, glow: true, shard: true, seed: 9 }));
        c.gollum.tint = (t) => ({ colour: GREEN, k: b.bites.reduce((s, bite) => s + 0.25 * kick(t - bite.t - travel, 0.35, 0.15), 0) });
      },
    },
    {
      id: 'bar-to-bar',
      name: 'Bar to bar',
      blurb: "Half of each chunk the Orc's health bar loses breaks off and flies across into Gollum's bar, which fills where it lands. It shows the exchange where players already look, the bars, and says how much came back, not only that some did.",
      build(ctx, c, b) {
        const travel = 0.34;
        b.apply({ delay: travel, fill: 0.12 });
        const pieces = b.bites.map(() => ({
          edge: barSprite(ctx.root, 0x1b1410, null, THREE.NormalBlending),
          body: barSprite(ctx.root, 0xffffff, null, THREE.NormalBlending),
          glow: barSprite(ctx.root, PALE_GOLD, glowMap()),
          flash: barSprite(ctx.root, GREEN, glowMap()),
        }));
        for (const p of pieces) {
          p.edge.renderOrder = 15;
          p.body.renderOrder = 16;
          p.glow.renderOrder = 14;
          p.flash.renderOrder = 17;
        }
        const from = new THREE.Vector3();
        const to = new THREE.Vector3();
        const gold = new THREE.Color(PALE_GOLD);
        const green = new THREE.Color(GREEN);
        ctx.each((t) => {
          b.bites.forEach((bite, i) => {
            const p = pieces[i]!;
            const x = (t - bite.t) / travel;
            const flying = x >= 0 && x < 1;
            p.edge.visible = p.body.visible = p.glow.visible = flying;
            if (flying) {
              // From the middle of the chunk the bite took off Shagrat's bar, to the end of Gollum's.
              const end = healthEnd(c.shagrat, bite.t);
              barPoint(ctx, c.shagrat, t, end + bite.dealt * 0.5, from);
              barPoint(ctx, c.gollum, t, healthEnd(c.gollum, bite.t + travel - 0.001), to);
              const e = easeOut(x) * 0.4 + easeIn(x) * 0.6;
              p.body.position.lerpVectors(from, to, e);
              p.body.position.y += 0.45 * 4 * x * (1 - x);
              const w = (BAR_WIDTH * bite.dealt) / 2;
              const lift = 1 + 0.6 * Math.sin(x * Math.PI);
              p.body.scale.set(w * lift, 0.11 * lift, 1);
              p.edge.position.copy(p.body.position);
              p.edge.scale.set(w * lift + 0.05, 0.11 * lift + 0.05, 1);
              p.glow.position.copy(p.body.position);
              p.glow.scale.setScalar(0.45);
              p.body.material.color.copy(gold).lerp(green, smooth((x - 0.3) / 0.6));
              p.glow.material.color.copy(p.body.material.color);
              p.glow.material.opacity = 0.9;
            }
            const fk = kick(t - bite.t - travel, 0.3, 0.12);
            p.flash.visible = fk > 0;
            if (p.flash.visible) {
              barPoint(ctx, c.gollum, t, healthEnd(c.gollum, t), p.flash.position);
              p.flash.scale.set(0.5, 0.4, 1);
              p.flash.material.opacity = fk;
            }
          });
        });
        b.bites.forEach((bite, i) => impact(ctx, c.shagrat, bite.t, 3 + i));
      },
    },
    {
      id: 'gulp',
      name: 'Ravenous gulp',
      blurb: 'With each bite a swirl of motes is sucked out of the Orc and into Gollum, who swells and flushes green as he swallows it. Told by his body rather than by anything in the air, so it fits a creature that feeds.',
      build(ctx, c, b) {
        const travel = 0.24;
        b.apply({ delay: travel, fill: 0.15 });
        const MOTES = 9;
        b.bites.forEach((bite, i) => {
          impact(ctx, c.shagrat, bite.t, 3 + i);
          const sprites = Array.from({ length: MOTES }, () => glowSprite(ctx.root, 0xffffff, { order: 7 }));
          const axis = new THREE.Vector3();
          const u = new THREE.Vector3();
          const v = new THREE.Vector3();
          const z = new THREE.Vector3();
          const a = new THREE.Vector3();
          ctx.each((t) => {
            b.from(bite.t, z);
            b.to(t, a);
            axis.subVectors(a, z).normalize();
            u.crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize();
            v.crossVectors(axis, u).normalize();
            sprites.forEach((s, k) => {
              const r = (n: number) => hash(k + i * 17, n);
              const start = bite.t + r(1) * 0.08;
              const x = (t - start) / travel;
              s.visible = x >= 0 && x < 1;
              if (!s.visible) return;
              // Spiralling in towards the axis as it goes, from a ring round the Orc's chest.
              const e = easeIn(x);
              const turn = r(2) * Math.PI * 2 + x * 9;
              const radius = (0.3 + 0.15 * r(3)) * (1 - e);
              s.position.lerpVectors(z, a, e).addScaledVector(u, Math.cos(turn) * radius).addScaledVector(v, Math.sin(turn) * radius);
              s.scale.setScalar((0.1 + 0.06 * r(4)) * (0.6 + 0.6 * x));
              s.material.color.setHex(x < 0.5 ? PALE_GOLD : GREEN);
              s.material.opacity = 1;
            });
          });
        });
        // He swallows: a swell and a flush with each.
        const gulps = b.bites.map((bite) => bite.t + travel);
        c.gollum.grow = (t) => 1 + gulps.reduce((s, g) => s + 0.1 * kick(t - g, 0.26, 0.35), 0);
        c.gollum.tint = (t) => ({ colour: GREEN, k: gulps.reduce((s, g) => s + 0.35 * kick(t - g, 0.4, 0.2), 0) });
        for (const g of gulps) ctx.add(new Glow(ctx.root, (t) => c.gollum.chest(t), (t) => 0.5 * kick(t - g, 0.3, 0.15), 1, GREEN));
      },
    },
    {
      id: 'devour',
      name: 'Precious hunger',
      aaa: true,
      blurb: "AAA: each bite holds a beat and rips a ribbon of gold light out of the Orc, with shards and a red flash on him, that whips into Gollum and lights him from within. A gold ring turns at his feet, brighter with every bite, and light from him and the Orc falls on both.",
      build(ctx, c, b) {
        const travel = 0.2;
        b.apply({ delay: travel, fill: 0.2 });
        const light0 = ctx.light(0);
        const light1 = ctx.light(1);
        b.bites.forEach((bite, i) => {
          const from = b.from(bite.t);
          const to = b.to(bite.t + travel);
          const mid = from.clone().lerp(to, 0.5);
          const side = new THREE.Vector3().subVectors(to, from).cross(new THREE.Vector3(0, 1, 0)).normalize();
          mid.addScaledVector(side, (i - 1) * 0.45).y += 0.35 + 0.1 * i;
          const curve = new THREE.CatmullRomCurve3([from, mid, to]);
          const material = streamMaterial(GOLD, 0xffffff);
          const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.05, 6), material);
          tube.renderOrder = 7;
          ctx.root.add(tube);
          const head = glowSprite(ctx.root, 0xffffff, { order: 8 });
          ctx.each((t) => {
            const h = smooth((t - bite.t) / travel);
            const tl = smooth((t - bite.t - 0.06) / (travel + 0.08));
            tube.visible = h > 0 && tl < 1;
            material.uniforms.time!.value = t;
            material.uniforms.head!.value = h;
            material.uniforms.tail!.value = tl;
            head.visible = h > 0 && h < 1;
            if (head.visible) {
              head.position.copy(curve.getPoint(h));
              head.scale.setScalar(0.42);
              head.material.opacity = 1;
            }
          });
          const towards = new THREE.Vector3().subVectors(to, from).normalize();
          ctx.add(new Burst(ctx.root, { count: 12, at: from, start: bite.t, colour: 0xff8a50, size: [0.03, 0.07], speed: [2, 4], life: [0.25, 0.45], up: 0.3, glow: true, shard: true, towards, spread: 0.8, seed: 40 + i }));
          ctx.add(new Burst(ctx.root, { count: 6, at: from, start: bite.t, colour: SPARKS, size: [0.03, 0.05], speed: [3, 5], life: [0.15, 0.25], up: 0.4, glow: true, shard: true, seed: 50 + i }));
          ctx.add(new Glow(ctx.root, () => from, (t) => kick(t - bite.t, 0.2, 0.1), 1.3, 0xffb080));
          ctx.add(new Glow(ctx.root, (t) => c.gollum.chest(t), (t) => 0.75 * kick(t - bite.t - travel, 0.35, 0.1), 1.3, PALE_GOLD));
          const last = i === b.bites.length - 1;
          ctx.stop(bite.t, last ? 0.07 : 0.035);
          ctx.shake(bite.t, last ? 0.05 : 0.025);
        });
        const first = b.bites[0]!.t + travel;
        const end = b.bites.at(-1)!.t + travel;
        // The ring at his feet, and the light under it.
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.5, 0.04, 6, 40),
          new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: GOLD, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.3, flatShading: true, transparent: true }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.renderOrder = 4;
        ctx.root.add(ring);
        const pool = groundQuad(ctx.root, 1.9, additive(GOLD, ringTexture(0.55, 0.12)));
        ctx.each((t) => {
          const p = c.gollum.position(t);
          const k = envelope(t, first - 0.05, end + 1.1, 0.12, 0.5);
          ring.visible = pool.visible = k > 0;
          if (k > 0) {
            const fed = b.bites.filter((bite) => t >= bite.t + travel).length / b.bites.length;
            const pulse = b.bites.reduce((s, bite) => s + kick(t - bite.t - travel, 0.3, 0.12), 0);
            ring.position.set(p.x, 0.06 + 0.04 * Math.sin(t * 3), p.z);
            ring.rotation.z = t * 1.6;
            ring.scale.setScalar(0.85 + 0.15 * k + 0.12 * pulse);
            ring.material.opacity = k;
            ring.material.emissiveIntensity = 0.3 + 0.8 * fed + 1.2 * pulse;
            pool.position.set(p.x, 0.03, p.z);
            (pool.material as THREE.MeshBasicMaterial).opacity = k * (0.1 + 0.15 * fed + 0.2 * pulse);
          }
          // Light: red on the Orc as each bite tears, gold on Gollum as each arrives.
          let orc = 0;
          let gollum = 0;
          for (const bite of b.bites) {
            orc += 2.5 * kick(t - bite.t, 0.25, 0.08);
            gollum += 1.6 * kick(t - bite.t - travel, 0.4, 0.08);
          }
          gollum += 0.3 * k;
          if (orc > 0.01) {
            light1.position.copy(b.from(t)).y += 0.3;
            light1.color.setHex(0xff6a3a);
            light1.intensity = Math.max(light1.intensity, orc);
          }
          if (gollum > 0.01) {
            light0.position.copy(c.gollum.chest(t)).y += 0.7;
            light0.color.setHex(GOLD);
            light0.intensity = Math.max(light0.intensity, gollum);
          }
        });
        c.shagrat.tint = (t) => ({ colour: 0xff4a2a, k: b.bites.reduce((s, bite) => s + 0.3 * kick(t - bite.t, 0.18, 0.15), 0) });
        c.gollum.tint = (t) => ({ colour: GOLD, k: b.bites.reduce((s, bite) => s + 0.3 * kick(t - bite.t - travel, 0.4, 0.15), 0) + 0.1 * envelope(t, first, end + 1, 0.1, 0.5) });
        ctx.add(new Burst(ctx.root, { count: 16, at: c.gollum.home.clone().setY(0.15), start: end, colour: PALE_GOLD, size: [0.02, 0.05], speed: [1, 2.2], life: [0.5, 0.8], up: 3, gravity: -2, glow: true, shard: true, seed: 61 }));
        ctx.screen(end, '#ffe7a8', 0.08, 0.25);
      },
    },
  ],
});
