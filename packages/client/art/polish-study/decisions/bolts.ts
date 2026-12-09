// Spell bolts: Alatar's Blue fire leaps from Orc to Orc. Today every caster's projectile is the same
// spinning shard of light with a short trail of glows, recoloured; only Saruman's fireball is its own.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, Scorch, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, stretch, through, NOISE_GLSL } from '../kit.js';
import { NUMBER_COLOURS, type Actor } from '../stage.js';
import { EFFECTS } from '../../../src/look.js';
import { ABILITY_LOOKS } from '../../../src/unit-looks.js';
import { HEX_SPACING } from '../../../src/layout.js';
import { Grip, SPEED, aimLine, bigMoment, reached } from './cast-parts.js';

type K = 'alatar' | 'grishnakh' | 'gorbag' | 'shagrat';

interface Hop {
  readonly from: Actor | null;
  readonly to: Actor;
  readonly start: number;
  readonly land: number;
}

interface Beats {
  readonly cast: number;
  readonly release: number;
  /** The bolt's hops, from Alatar to the first Orc, then from each to the next. */
  readonly hops: readonly Hop[];
  /** Where a hop leaves: Alatar's hand at the release, or the Orc it last struck. */
  origin(hop: Hop, out?: THREE.Vector3): THREE.Vector3;
  /** Where the bolt is at `t`, and on which hop; null when it isn't in the air. */
  bolt(t: number, out?: THREE.Vector3): { hop: Hop; x: number } | null;
  /** The bolt's point on hop `hop` at share `x` of it. */
  along(hop: Hop, x: number, out?: THREE.Vector3): THREE.Vector3;
  /** Alatar's open left hand, where he kindles the fire, and the top of his staff, as his clip holds them now. */
  palm(out?: THREE.Vector3): THREE.Vector3;
  staff(out?: THREE.Vector3): THREE.Vector3;
}

const SEA = ABILITY_LOOKS.alatar!.colour;
const CORE = 0xe8fbff;

/** A flame's texture: a round body with a tongue of fire licking up from it, white at its heart, pointing up. */
function flameTexture(): THREE.CanvasTexture {
  return canvasTexture(128, (g) => {
    const layers: [string, number][] = [
      ['rgba(20,120,190,0.6)', 1],
      ['rgba(60,200,232,0.9)', 0.74],
      ['rgba(235,252,255,1)', 0.45],
    ];
    for (const [colour, k] of layers) {
      const r = 34 * k;
      const cy = 96 - 6 * (1 - k);
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(64 - r, cy);
      g.arc(64, cy, r, Math.PI, 0, true);
      // The tongue: up the right side, a lick to the left near its tip, down the left side.
      g.bezierCurveTo(64 + r, cy - 30 * k, 64 + 16 * k, cy - 52 * k, 64 + 6 * k, cy - 92 * k);
      g.bezierCurveTo(64 - 4 * k, cy - 70 * k, 64 - 22 * k, cy - 66 * k, 64 - 14 * k, cy - 50 * k);
      g.bezierCurveTo(64 - 30 * k, cy - 40 * k, 64 - r, cy - 20 * k, 64 - r, cy);
      g.fill();
    }
  });
}

/** A ring of runes on a disc: the rune sigil. */
function sigilTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(0, 0, 118, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, 80, 0, Math.PI * 2);
    g.stroke();
    // Runes round the band, and a star of lines inside.
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * Math.PI * 2);
      g.translate(0, -99);
      g.lineWidth = 5;
      g.beginPath();
      const r = hash(i, 3);
      g.moveTo(-7, 9);
      g.lineTo(0, -10);
      g.lineTo(7, 9);
      if (r > 0.5) {
        g.moveTo(-6, 2);
        g.lineTo(6, 2);
      } else {
        g.moveTo(0, -10);
        g.lineTo(0, 10);
      }
      g.stroke();
      g.restore();
    }
    g.lineWidth = 5;
    g.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) g.moveTo(Math.cos(a) * 76, Math.sin(a) * 76);
      else g.lineTo(Math.cos(a) * 76, Math.sin(a) * 76);
    }
    g.stroke();
  });
}

/** A jagged path from `a` to `b` in `n` steps, its kinks fixed by `seed`; up to `x` of the way. */
function jag(a: THREE.Vector3, b: THREE.Vector3, n: number, seed: number, amount: number, x = 1): THREE.Vector3[] {
  const d = new THREE.Vector3().subVectors(b, a);
  const side = new THREE.Vector3(-d.z, 0, d.x).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const out: THREE.Vector3[] = [];
  const steps = Math.max(1, Math.ceil(n * x));
  for (let i = 0; i <= steps; i++) {
    const s = Math.min(x, i / n);
    const p = a.clone().addScaledVector(d, s);
    if (s > 0 && s < 1) {
      const k = amount * Math.sin(Math.PI * s) ** 0.5;
      p.addScaledVector(side, (hash(seed, i) - 0.5) * 2 * k).addScaledVector(up, (hash(seed + 5, i) - 0.5) * k);
    }
    out.push(p);
  }
  return out;
}

/** A pool of thin rods drawn along polylines each frame: lightning. */
class Rods {
  private readonly meshes: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>[] = [];
  private used = 0;
  constructor(parent: THREE.Object3D, count: number, colour: number, order: number) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.renderOrder = order;
      m.visible = false;
      parent.add(m);
      this.meshes.push(m);
    }
  }
  begin(): void {
    this.used = 0;
  }
  line(points: readonly THREE.Vector3[], width: number, opacity: number): void {
    for (let i = 0; i + 1 < points.length && this.used < this.meshes.length; i++) {
      const m = this.meshes[this.used++]!;
      stretch(m, points[i]!, points[i + 1]!, width);
      m.material.opacity = opacity;
    }
  }
  end(): void {
    for (let i = this.used; i < this.meshes.length; i++) this.meshes[i]!.visible = false;
  }
}

export default decision<Beats, K>({
  id: 'bolts',
  title: 'Spell bolts',
  today:
    'Every caster’s ability projectile is the same: a small spinning shard of light with a short trail of glows, in the ability’s colour, so Alatar’s Blue fire, Gandalf’s and Radagast’s bolts and the Ringwraiths’ differ only in hue. Only Saruman’s fireball is its own.',
  scene: 'Alatar hurls Blue fire at Grishnákh; it leaps on to Gorbag and then to Shagrat, 2 hexes at a time, striking each in turn.',
  units: {
    alatar: { unit: 'alatar', team: 'A', col: 3, row: 2 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 3, row: 4 },
    gorbag: { unit: 'gorbag', team: 'B', col: 4, row: 5, hp: 0.9 },
    shagrat: { unit: 'shagrat', team: 'B', col: 2, row: 5, hp: 0.85 },
  },
  view: { position: [0.3, 6.9, 6.2], target: [0.3, 0.5, -0.2] },
  duration: 2.6,

  base(ctx, c) {
    const cast = 0.5;
    const release = cast + 0.5;
    const order = [c.grishnakh, c.gorbag, c.shagrat];
    for (const u of order) u.face = c.alatar;
    c.alatar.face = c.grishnakh;
    c.alatar.play(cast, 'cast');
    c.alatar.play(cast + 1, 'idle');
    // Each hop takes the sim's time at 12 hexes a second; all three are 2 hexes.
    const hops: Hop[] = [];
    let from: Actor | null = null;
    let start = release;
    for (const to of order) {
      const flight = (2 * HEX_SPACING) / SPEED;
      hops.push({ from, to, start, land: start + flight });
      from = to;
      start += flight;
    }
    for (const h of hops) {
      h.to.hit(h.land, (h.from ?? c.alatar).position(h.land), 0.7);
      h.to.damage(h.land, 0.11);
      ctx.number(h.to, h.land, '96', NUMBER_COLOURS.magic);
    }

    // The cast's gathering glow, as the game draws it.
    ctx.add(new Glow(ctx.root, (t) => c.alatar.hand(t), (t) => (t >= cast && t < release + 0.1 ? Math.min(1, (t - cast) / (release - cast)) * (t < release ? 1 : 1 - (t - release) / 0.1) : 0), EFFECTS.gather.size, SEA));

    const palmGrip = new Grip(c.alatar, 'hand_l');
    const staffGrip = new Grip(c.alatar, 'hand_r');
    const beats: Beats = {
      cast,
      release,
      hops,
      origin(hop, out = new THREE.Vector3()) {
        return hop.from === null ? c.alatar.chest(hop.start, out) : hop.from.chest(hop.start, out);
      },
      along(hop, x, out = new THREE.Vector3()) {
        const a = beats.origin(hop);
        const t = hop.start + x * (hop.land - hop.start);
        return out.lerpVectors(a, hop.to.chest(t), x);
      },
      bolt(t, out = new THREE.Vector3()) {
        for (const hop of hops) {
          if (t < hop.start || t >= hop.land) continue;
          const x = (t - hop.start) / (hop.land - hop.start);
          beats.along(hop, x, out);
          return { hop, x };
        }
        return null;
      },
      palm: (out = new THREE.Vector3()) => palmGrip.at(out),
      staff: (out = new THREE.Vector3()) => staffGrip.at(out),
    };
    return beats;
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      aimLine(ctx, c.alatar, b.hops[0]!.to, b.cast, b.release, SEA);
      // The bolt: a faceted orb, white tinged a third of the way to its colour, spinning, with eight glows behind it.
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).lerp(new THREE.Color(SEA), 0.35) }));
      orb.visible = false;
      ctx.root.add(orb);
      const trail = Array.from({ length: 8 }, () => glowSprite(ctx.root, SEA, { order: 4 }));
      const p = new THREE.Vector3();
      ctx.each((t) => {
        const at = b.bolt(t, p);
        orb.visible = at !== null;
        if (at !== null) {
          orb.position.copy(p);
          orb.rotation.set(t * 9, t * 7, 0);
        }
        trail.forEach((s, i) => {
          // Each hop is its own projectile, so its trail starts where the hop does.
          const back = t - i * 0.018;
          s.visible = at !== null && back >= at.hop.start;
          if (!s.visible) return;
          b.along(at!.hop, (back - at!.hop.start) / (at!.hop.land - at!.hop.start), s.position);
          const fade = 1 - i / 8;
          s.scale.setScalar(0.6 * fade);
          s.material.opacity = 0.9 * fade;
        });
      });
      for (const h of b.hops) {
        reached(ctx, h.to, h.land, { enemy: true, colour: EFFECTS.sparks.magic, big: true, from: b.origin(h) });
        bigMoment(ctx, h.land);
      }
    },
  },

  options: [
    {
      id: 'crystal',
      name: 'Crystal shard',
      blurb:
        'A long faceted crystal, white inside a sea-blue shell, spinning along its flight and shedding tumbling shards behind it. It strikes as it shatters, with a hex flashing under the Orc, and a fresh crystal leaps on.',
      build(ctx, c, b) {
        const crystal = new THREE.Group();
        const shell = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: SEA, emissive: SEA, emissiveIntensity: 0.9, flatShading: true, transparent: true, opacity: 0.85 }));
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: CORE }));
        shell.scale.set(0.13, 0.13, 0.42);
        core.scale.set(0.13, 0.13, 0.42);
        crystal.add(shell, core);
        crystal.visible = false;
        ctx.root.add(crystal);
        const halo = glowSprite(ctx.root, SEA, { order: 4 });
        const p = new THREE.Vector3();
        const ahead = new THREE.Vector3();
        // Shards shed along the way: each a little tetrahedron left where the crystal was, tumbling down.
        const SHARDS = 26;
        const shardGeometry = new THREE.TetrahedronGeometry(1, 0);
        const shards = Array.from({ length: SHARDS }, (_, i) => {
          const m = new THREE.Mesh(shardGeometry, new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? CORE : SEA, transparent: true, depthWrite: false }));
          m.visible = false;
          ctx.root.add(m);
          return m;
        });
        const end = b.hops.at(-1)!.land;
        ctx.each((t) => {
          const at = b.bolt(t, p);
          crystal.visible = halo.visible = at !== null;
          if (at !== null) {
            b.along(at.hop, Math.min(1, at.x + 0.05), ahead);
            crystal.position.copy(p);
            crystal.lookAt(ahead);
            crystal.rotateZ(t * 25);
            halo.position.copy(p);
            halo.scale.setScalar(1.2);
            halo.material.opacity = 0.85;
          }
          shards.forEach((m, i) => {
            const born = b.release + (i / SHARDS) * (end - b.release);
            const age = t - born;
            m.visible = age >= 0 && age < 0.45;
            if (!m.visible) return;
            const at0 = b.bolt(born, new THREE.Vector3());
            if (at0 === null) {
              m.visible = false;
              return;
            }
            const q = b.along(at0.hop, at0.x);
            m.position.set(q.x + (hash(i, 1) - 0.5) * 0.6 * age, q.y - 2.5 * age * age + 0.2 * age, q.z + (hash(i, 2) - 0.5) * 0.6 * age);
            m.rotation.set(age * 12 + i, age * 9, 0);
            m.scale.setScalar(0.06 * (1 - age / 0.45));
            (m.material as THREE.MeshBasicMaterial).opacity = 1 - age / 0.45;
          });
        });
        // The launch: a flash at the staff's head and a hex of light under Alatar.
        ctx.add(new Glow(ctx.root, () => b.staff(), (t) => kick(t - b.release, 0.25, 0.1), 1.1, CORE));
        ctx.add(new Glow(ctx.root, () => b.staff(), (t) => (t >= b.cast && t < b.release ? 0.6 * easeIn((t - b.cast) / 0.5) : 0), 0.8, SEA));
        b.hops.forEach((h, i) => {
          ctx.add(new Burst(ctx.root, { count: 18, at: h.to.chest(h.land), start: h.land, colour: SEA, size: [0.04, 0.09], speed: [2, 4.5], life: [0.3, 0.6], up: 0.6, gravity: 7, glow: true, shard: true, seed: 3 + i }));
          ctx.add(new Burst(ctx.root, { count: 8, at: h.to.chest(h.land), start: h.land, colour: CORE, size: [0.02, 0.05], speed: [3, 5], life: [0.15, 0.3], up: 0.3, glow: true, shard: true, seed: 9 + i }));
          ctx.add(new Ring(ctx.root, { at: h.to.position(h.land).setY(0.05), start: h.land, seconds: 0.4, from: 0.5, to: 0.95, colour: SEA, opacity: 1, width: 0.14, blending: THREE.AdditiveBlending, sides: 6 }));
          ctx.add(new Glow(ctx.root, (t) => h.to.chest(t), (t) => kick(t - h.land, 0.2, 0.1), 1.2, CORE));
        });
        ctx.shake(b.hops[0]!.land, 0.05);
      },
    },
    {
      id: 'wisp-swarm',
      name: 'Wisp swarm',
      blurb:
        'A swarm of small blue wisps, gathered in Alatar’s hand, that weave round one another as they fly, each with its own tail, splash over the Orc they strike and stream on together. Another caster’s could be moths for Radagast or bats for a Nazgûl.',
      build(ctx, c, b) {
        const WISPS = 7;
        const TAIL = 5;
        const wisps = Array.from({ length: WISPS }, (_, i) => ({
          head: glowSprite(ctx.root, i % 3 === 0 ? CORE : 0x9ff0ff, { order: 7 }),
          tail: Array.from({ length: TAIL }, () => glowSprite(ctx.root, SEA, { order: 6 })),
          phase: hash(i, 1) * Math.PI * 2,
          spin: 0.8 + 0.6 * hash(i, 2),
          reach: 0.2 + 0.2 * hash(i, 3),
          lag: hash(i, 4) * 0.035,
        }));
        const side = new THREE.Vector3();
        const up = new THREE.Vector3(0, 1, 0);
        // Where wisp `w` is at `t`: weaving round the bolt's line, close in at each end of a hop.
        const place = (w: (typeof wisps)[number], t: number, out: THREE.Vector3): boolean => {
          const tt = t - w.lag;
          if (tt < b.release) {
            if (t < b.cast + 0.1 || t >= b.release) return false;
            // Gathering round his raised hand through the wind-up.
            const k = easeOut((t - b.cast - 0.1) / 0.3);
            const a = w.phase + t * 9 * w.spin;
            b.palm(out).add(new THREE.Vector3(Math.cos(a) * 0.18 * k, 0.1 + 0.08 * Math.sin(a * 1.3), Math.sin(a) * 0.18 * k));
            return true;
          }
          const at = b.bolt(tt, out);
          if (at === null) return false;
          const d = new THREE.Vector3().subVectors(b.along(at.hop, 1), b.origin(at.hop)).setY(0).normalize();
          side.set(-d.z, 0, d.x);
          const a = w.phase + tt * 30 * w.spin;
          const k = w.reach * Math.sin(Math.PI * at.x) ** 0.7 + 0.05;
          out.addScaledVector(side, Math.cos(a) * k).addScaledVector(up, Math.sin(a) * k * 0.8);
          return true;
        };
        const p = new THREE.Vector3();
        ctx.each((t) => {
          for (const w of wisps) {
            const live = place(w, t, p);
            w.head.visible = live;
            if (live) {
              w.head.position.copy(p);
              w.head.scale.setScalar(0.22);
              w.head.material.opacity = 1;
            }
            w.tail.forEach((s, k) => {
              const back = t - (k + 1) * 0.012;
              s.visible = live && place(w, back, s.position);
              s.scale.setScalar(0.16 * (1 - k / TAIL));
              s.material.opacity = 0.8 * (1 - k / TAIL);
            });
          }
        });
        // A splash where they strike, and the Orc lit for a moment.
        b.hops.forEach((h, i) => {
          ctx.add(new Burst(ctx.root, { count: 16, at: h.to.chest(h.land), start: h.land, colour: 0x9ff0ff, size: [0.025, 0.05], speed: [1.5, 3.5], life: [0.25, 0.5], up: 0.6, gravity: 2, glow: true, seed: 20 + i }));
          ctx.add(new Glow(ctx.root, (t) => h.to.chest(t), (t) => kick(t - h.land, 0.3, 0.1), 1.4, SEA));
          ctx.add(new Ring(ctx.root, { at: h.to.position(h.land).setY(0.05), start: h.land, seconds: 0.35, from: 0.2, to: 0.8, colour: SEA, opacity: 0.8, width: 0.12, blending: THREE.AdditiveBlending, sides: 24 }));
        });
      },
    },
    {
      id: 'chain-arc',
      name: 'Chain arc',
      blurb:
        'No missile: a jagged arc of blue fire cracks from Alatar’s staff to the first Orc and forks on from each to the next, crackling as it hangs a moment, so the bounce reads as one chain. Good for any bolt that jumps between targets.',
      build(ctx, c, b) {
        const glowRods = new Rods(ctx.root, 120, SEA, 5);
        const coreRods = new Rods(ctx.root, 120, CORE, 6);
        const staff = new THREE.Vector3();
        // Where each arc's ends are: Alatar's staff for the first, the Orc it last struck for the rest.
        const ends = (h: (typeof b.hops)[number], t: number): [THREE.Vector3, THREE.Vector3] => [h.from === null ? b.staff(staff).clone() : h.from.chest(t), h.to.chest(t)];
        ctx.each((t) => {
          glowRods.begin();
          coreRods.begin();
          b.hops.forEach((h, i) => {
            const x = Math.min(1, (t - h.start) / (h.land - h.start));
            const age = t - h.land;
            if (x < 0 || age > 0.3) return;
            const [a, z] = ends(h, t);
            const fade = age < 0 ? 1 : 1 - age / 0.3;
            // Re-drawn 30 times a second, as lightning flickers.
            const frame = Math.floor(t * 30);
            const points = jag(a, z, 9, i * 31 + frame, 0.32, x);
            glowRods.line(points, 0.05, 0.55 * fade);
            coreRods.line(points, 0.014, fade * (0.7 + 0.3 * hash(frame, i)));
            // Forks off the main arc.
            for (let f = 0; f < 2; f++) {
              const at = 2 + Math.floor(hash(i + f, frame) * 5);
              if (at >= points.length - 1) continue;
              const from = points[at]!;
              const tip = from.clone().add(new THREE.Vector3((hash(f, frame) - 0.5) * 0.9, (hash(f + 2, frame) - 0.6) * 0.6, (hash(f + 4, frame) - 0.5) * 0.9));
              const fork = jag(from, tip, 3, frame + f * 7, 0.12);
              glowRods.line(fork, 0.03, 0.4 * fade);
              coreRods.line(fork, 0.009, 0.8 * fade);
            }
          });
          glowRods.end();
          coreRods.end();
        });
        // A flare where it leaves and where each strikes, and the struck Orc lit blue for a moment.
        ctx.add(new Glow(ctx.root, () => b.staff(), (t) => kick(t - b.release, 0.35, 0.05), 1.3, CORE));
        ctx.add(new Glow(ctx.root, () => b.staff(), (t) => (t >= b.cast && t < b.release ? 0.3 + 0.4 * Math.abs(Math.sin(t * 37)) : 0), 0.7, SEA));
        b.hops.forEach((h, i) => {
          ctx.add(new Glow(ctx.root, (t) => h.to.chest(t), (t) => 1.2 * kick(t - h.land, 0.3, 0.05), 1.5, CORE));
          ctx.add(new Burst(ctx.root, { count: 14, at: h.to.chest(h.land), start: h.land, colour: CORE, size: [0.015, 0.035], speed: [3, 6], life: [0.12, 0.25], up: 0.4, glow: true, shard: true, seed: 50 + i }));
          h.to.tint = (t) => {
            const k = kick(t - h.land, 0.3, 0.05);
            return k > 0 ? { colour: 0x7fe6ff, k: k * (0.7 + 0.3 * Math.sin(t * 60)) } : null;
          };
        });
        const light = ctx.light(0);
        ctx.each((t) => {
          for (const h of b.hops) {
            const k = 3 * kick(t - h.land, 0.25, 0.05);
            if (k <= 0.01) continue;
            light.position.copy(h.to.chest(t)).setY(1.3);
            light.color.setHex(0x8fe8ff);
            light.intensity = Math.max(light.intensity, k);
          }
        });
      },
    },
    {
      id: 'rune-sigil',
      name: 'Rune sigil',
      blurb:
        'A disc of glowing runes, thrown spinning like a blade and leaving runes fading in the air behind it. Where it strikes it stamps itself on the ground under the Orc as a circle of runes that flashes and fades. Each caster could have its own runes.',
      build(ctx, c, b) {
        const sigil = sigilTexture();
        const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(SEA, sigil));
        const discCore = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(CORE, sigil));
        disc.renderOrder = 6;
        discCore.renderOrder = 7;
        disc.visible = discCore.visible = false;
        ctx.root.add(disc, discCore);
        const halo = glowSprite(ctx.root, SEA, { order: 5 });
        const p = new THREE.Vector3();
        const palm = new THREE.Vector3();
        // Runes left hanging in the air behind it.
        const glyphs = Array.from({ length: 12 }, (_, i) => {
          const s = glowSprite(ctx.root, i % 2 === 0 ? CORE : SEA, { map: sigil, order: 6 });
          return s;
        });
        const end = b.hops.at(-1)!.land;
        ctx.each((t) => {
          const kindle = t >= b.cast + 0.05 && t < b.release ? easeOut((t - b.cast - 0.05) / 0.35) : 0;
          const at = b.bolt(t, p);
          const where = at !== null ? p : kindle > 0 ? b.palm(palm).setY(palm.y + 0.12) : null;
          disc.visible = discCore.visible = halo.visible = where !== null;
          if (where !== null) {
            const size = at !== null ? 0.8 : 0.5 * kindle;
            for (const [m, k] of [
              [disc, 1],
              [discCore, 0.6],
            ] as const) {
              m.position.copy(where);
              // Tipped towards the camera so its runes read, spinning on its face.
              m.quaternion.copy(ctx.camera.quaternion);
              m.rotateX(-0.9);
              m.rotateZ(-t * 16);
              m.scale.setScalar(size * k);
              (m.material as THREE.MeshBasicMaterial).opacity = 1;
            }
            halo.position.copy(where);
            halo.scale.setScalar(size * 1.8);
            halo.material.opacity = 0.6;
          }
          glyphs.forEach((g, i) => {
            const born = b.release + ((i + 0.5) / glyphs.length) * (end - b.release);
            const age = t - born;
            const at0 = age >= 0 && age < 0.4 ? b.bolt(born) : null;
            g.visible = at0 !== null;
            if (at0 === null) return;
            g.position.copy(b.along(at0.hop, at0.x)).setY(b.along(at0.hop, at0.x).y + 0.25 * age);
            g.scale.setScalar(0.34 * (1 - age / 0.4));
            g.material.rotation = i;
            g.material.opacity = 0.8 * (1 - age / 0.4);
          });
        });
        // Each strike stamps the sigil on the ground under the Orc.
        b.hops.forEach((h, i) => {
          const stamp = groundQuad(ctx.root, 1, additive(SEA, sigil), 0.05);
          const flash = groundQuad(ctx.root, 1, additive(CORE, sigil), 0.052);
          ctx.each((t) => {
            const x = through(t, h.land, 0.7);
            stamp.visible = flash.visible = x >= 0;
            if (x < 0) return;
            const q = h.to.position(t);
            const size = 1.5 * (0.6 + 0.4 * easeOut(x * 5));
            for (const m of [stamp, flash]) {
              m.position.set(q.x, m === stamp ? 0.05 : 0.052, q.z);
              m.rotation.z = i + x * 0.8;
              m.scale.setScalar(size);
            }
            (stamp.material as THREE.MeshBasicMaterial).opacity = 1 - easeIn(x);
            (flash.material as THREE.MeshBasicMaterial).opacity = kick(t - h.land, 0.3, 0.1);
          });
          ctx.add(new Glow(ctx.root, (t) => h.to.chest(t), (t) => kick(t - h.land, 0.25, 0.1), 1.3, CORE));
          ctx.add(new Burst(ctx.root, { count: 10, at: h.to.position(h.land).setY(0.15), start: h.land, colour: SEA, size: [0.02, 0.05], speed: [0.5, 1.2], life: [0.4, 0.7], up: 3, gravity: -1, glow: true, seed: 70 + i }));
        });
      },
    },
    {
      id: 'blue-fire',
      name: 'Living blue fire',
      aaa: true,
      blurb:
        'AAA: a roiling ball of blue flame, white-hot at its heart, kindled in Alatar’s palm with light on his face, trailing fire and smoke and lighting the ground and the Orcs as it passes. Each strike bursts in a flare with a hit-stop and a shake, leaves a scorch and embers, and the fire leaps on.',
      build(ctx, c, b) {
        const fireMaterial = (scale: number, opacity: number) =>
          new THREE.ShaderMaterial({
            uniforms: { time: { value: 0 }, opacity: { value: opacity } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexShader: /* glsl */ `
              varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
              void main() {
                vLocal = position;
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
              }`,
            fragmentShader: /* glsl */ `
              uniform float time; uniform float opacity;
              varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
              ${NOISE_GLSL}
              void main() {
                float facing = abs(dot(normalize(vN), normalize(vV)));
                float n = fbm3(vLocal * ${scale.toFixed(1)} + vec3(0.0, -time * 6.0, time * 2.0));
                float heat = clamp(facing * 0.75 + n * 0.95 - 0.45, 0.0, 1.0);
                vec3 c = mix(vec3(0.0, 0.18, 0.5), vec3(0.1, 0.7, 0.9), smoothstep(0.15, 0.6, heat));
                c = mix(c, vec3(0.9, 1.0, 1.0), smoothstep(0.8, 1.0, heat));
                float a = smoothstep(0.2, 0.5, heat) * opacity;
                gl_FragColor = vec4(c * a * 1.15, 1.0);
              }`,
          });
        const inner = fireMaterial(4, 1);
        const outer = fireMaterial(2.5, 0.7);
        const sphere = new THREE.SphereGeometry(1, 24, 16);
        const ball = new THREE.Mesh(sphere, inner);
        const shell = new THREE.Mesh(sphere, outer);
        ball.renderOrder = 7;
        shell.renderOrder = 6;
        ctx.root.add(ball, shell);
        const halo = glowSprite(ctx.root, SEA, { order: 5 });
        const p = new THREE.Vector3();
        const ahead = new THREE.Vector3();
        const palm = new THREE.Vector3();
        const light = ctx.light(0);
        ctx.each((t) => {
          inner.uniforms.time!.value = t;
          outer.uniforms.time!.value = t * 0.8;
          const kindle = t >= b.cast + 0.05 && t < b.release ? easeOut((t - b.cast - 0.05) / 0.4) : 0;
          const at = b.bolt(t, p);
          const where = at !== null ? p : kindle > 0 ? b.palm(palm).setY(palm.y + 0.1) : null;
          ball.visible = shell.visible = halo.visible = where !== null;
          if (where === null) return;
          const r = at !== null ? 0.24 : 0.14 * kindle;
          ball.position.copy(where);
          shell.position.copy(where);
          if (at !== null) {
            // Stretched back along its flight.
            b.along(at.hop, Math.min(1, at.x + 0.05), ahead);
            ball.lookAt(ahead);
            shell.lookAt(ahead);
            ball.scale.set(r, r, r * 1.5);
            shell.scale.set(r * 1.5, r * 1.5, r * 2.6);
          } else {
            ball.scale.setScalar(r);
            shell.scale.setScalar(r * 1.4);
          }
          halo.position.copy(where);
          halo.scale.setScalar(r * 5);
          halo.material.opacity = 0.45;
          light.position.copy(where);
          light.color.setHex(0x5fd8ff);
          light.intensity = at !== null ? 6 : 3 * kindle;
        });
        // Fire and smoke streaming behind it.
        const end = b.hops.at(-1)!.land;
        const PUFFS = 40;
        const puffs = Array.from({ length: PUFFS }, (_, i) => glowSprite(ctx.root, i % 4 === 0 ? CORE : SEA, { order: 5 }));
        const smoke = Array.from({ length: 16 }, () => glowSprite(ctx.root, 0x1a2a34, { blending: THREE.NormalBlending, order: 4 }));
        ctx.each((t) => {
          puffs.forEach((s, i) => {
            const born = b.release + (i / PUFFS) * (end - b.release);
            const age = t - born;
            const at0 = age >= 0 && age < 0.25 ? b.bolt(born) : null;
            s.visible = at0 !== null;
            if (at0 === null) return;
            const q = b.along(at0.hop, at0.x);
            s.position.set(q.x + (hash(i, 1) - 0.5) * 0.15, q.y + age * 0.8, q.z + (hash(i, 2) - 0.5) * 0.15);
            s.scale.setScalar(0.45 * (1 - age / 0.25) + 0.1);
            s.material.opacity = 0.85 * (1 - age / 0.25);
          });
          smoke.forEach((s, i) => {
            const born = b.release + (i / smoke.length) * (end - b.release);
            const age = t - born;
            const at0 = age >= 0 && age < 0.9 ? b.bolt(born) : null;
            s.visible = at0 !== null;
            if (at0 === null) return;
            const q = b.along(at0.hop, at0.x);
            s.position.set(q.x, q.y + 0.5 * age, q.z);
            s.scale.setScalar(0.25 + 0.5 * age);
            s.material.opacity = 0.35 * (1 - age / 0.9);
          });
        });
        // The launch: light on Alatar's face, a burst from his hand.
        ctx.add(new Burst(ctx.root, { count: 16, at: c.alatar.hand(b.release), start: b.release, colour: CORE, size: [0.02, 0.045], speed: [2, 4], life: [0.15, 0.3], up: 0.3, towards: new THREE.Vector3().subVectors(b.hops[0]!.to.home, c.alatar.home).normalize(), spread: 1, glow: true, seed: 3 }));
        // Each strike: a flare of fire, light, sparks, a scorch, a hit-stop and a shake.
        const flareLight = ctx.light(1);
        const flame = flameTexture();
        b.hops.forEach((h, i) => {
          // The fire catches on the Orc and burns there a moment.
          const burn = [0, 1].map((k) => glowSprite(ctx.root, 0xffffff, { map: flame, blending: k === 0 ? THREE.NormalBlending : THREE.AdditiveBlending, order: 8 + k }));
          ctx.each((t) => {
            const x = through(t, h.land + 0.04, 0.6);
            burn.forEach((s, k) => {
              s.visible = x >= 0;
              if (x < 0) return;
              const chest = h.to.chest(t);
              const flick = 1 + 0.2 * Math.sin(t * 41 + i + k) * Math.sin(t * 19 + k);
              s.position.set(chest.x + (k - 0.5) * 0.12, chest.y + 0.1, chest.z + 0.2);
              s.scale.set(0.42 * flick * (1 - 0.5 * x), 0.62 * (2 - flick) * (1 - 0.3 * x), 1);
              s.material.opacity = (k === 0 ? 0.85 : 0.6) * (1 - easeIn(x));
            });
          });
          const blast = new THREE.Mesh(sphere, fireMaterial(3, 1));
          blast.renderOrder = 7;
          blast.visible = false;
          ctx.root.add(blast);
          ctx.each((t) => {
            const x = through(t, h.land, 0.35);
            blast.visible = x >= 0;
            if (x < 0) return;
            (blast.material as THREE.ShaderMaterial).uniforms.time!.value = t;
            (blast.material as THREE.ShaderMaterial).uniforms.opacity!.value = 0.75 * (1 - easeIn(x));
            blast.position.copy(h.to.chest(t));
            blast.scale.setScalar(0.15 + 0.4 * easeOut(x));
            const k = 7 * kick(t - h.land, 0.4, 0.08);
            if (k > flareLight.intensity) {
              flareLight.position.copy(h.to.chest(t)).setY(1.2);
              flareLight.color.setHex(0x6fdcff);
              flareLight.intensity = k;
            }
          });
          ctx.add(new Burst(ctx.root, { count: 20, at: h.to.chest(h.land), start: h.land, colour: CORE, size: [0.02, 0.05], speed: [3, 6], life: [0.2, 0.4], up: 0.5, gravity: 5, glow: true, shard: true, seed: 80 + i }));
          ctx.add(new Burst(ctx.root, { count: 10, at: h.to.chest(h.land), start: h.land + 0.05, colour: SEA, size: [0.015, 0.03], speed: [0.4, 1], life: [0.6, 1], up: 3, gravity: -1, glow: true, stagger: 0.3, seed: 90 + i }));
          ctx.add(new Ring(ctx.root, { at: h.to.position(h.land).setY(0.05), start: h.land, seconds: 0.35, from: 0.2, to: 1.1, colour: SEA, opacity: 0.9, width: 0.1, blending: THREE.AdditiveBlending, sides: 48 }));
          ctx.add(new Scorch(ctx.root, h.to.position(h.land), 0.5, h.land, 1.6, 0x081820, 0.45));
          const pool = groundQuad(ctx.root, 2.4, additive(SEA, ringTexture(0.1, 0.6)), 0.04);
          ctx.each((t) => {
            const k = kick(t - h.land, 0.6, 0.08);
            pool.visible = k > 0.01;
            if (!pool.visible) return;
            pool.position.set(h.to.position(t).x, 0.04, h.to.position(t).z);
            (pool.material as THREE.MeshBasicMaterial).opacity = 0.7 * k;
          });
          h.to.tint = (t) => {
            const k = kick(t - h.land, 0.35, 0.06);
            return k > 0 ? { colour: 0x3fc8f0, k: 0.7 * k } : null;
          };
          ctx.stop(h.land, i === b.hops.length - 1 ? 0.09 : 0.05);
          ctx.shake(h.land, i === b.hops.length - 1 ? 0.1 : 0.05);
        });
        ctx.screen(b.hops[0]!.land, '#a8ecff', 0.1, 0.2);
      },
    },
  ],
});
