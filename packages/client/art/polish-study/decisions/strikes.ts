// Signature strikes: Gimli's And my axe! on the three Orcs round him. Today most melee and area
// abilities are the same sequence, a gathering glow, lit hexes, then a shockwave ring and sparks,
// with only the colour to tell them apart.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, Scorch, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, smooth, through, NOISE_GLSL } from '../kit.js';
import { NUMBER_COLOURS, type Actor } from '../stage.js';
import { EFFECTS } from '../../../src/look.js';
import { ABILITY_LOOKS } from '../../../src/unit-looks.js';
import { Grip, HEX_EDGE, SIDE as SIDE_COLOUR, STRIKE, Swing, Trail, bigMoment, cellsWithin, faceOver, reachOf, reached, shockwave, telegraph } from './cast-parts.js';

const HEX_FILL = new THREE.CircleGeometry(0.84, 6, Math.PI / 2);
const HEX_RIM = new THREE.RingGeometry(0.66, 0.72, 6, 1, Math.PI / 2);

type K = 'gimli' | 'shagrat' | 'gorbag' | 'grishnakh';

interface Beats {
  readonly cast: number;
  /** When the blow lands on all three. */
  readonly release: number;
  readonly targets: readonly Actor[];
  /** The one it kills. */
  readonly killed: Actor;
  readonly centre: THREE.Vector3;
  /** The axe's path through the cast, its haft and its head. */
  readonly swing: Swing;
  /** The axe's head and its butt as the clip holds them now. */
  head(out?: THREE.Vector3): THREE.Vector3;
  /** The way the blow travels past a target, along the ground: across it, the way the axe sweeps. */
  across(target: Actor): THREE.Vector3;
}

const AXE = ABILITY_LOOKS.gimli!.colour;
const HOT = 0xffd9a0;
const WHITE = 0xfff6ea;

/** A soft streak, bright along its middle: a slash mark. */
function slashTexture(): THREE.CanvasTexture {
  return canvasTexture(64, (g) => {
    const v = g.createLinearGradient(0, 0, 0, 64);
    v.addColorStop(0.3, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,1)');
    v.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.beginPath();
    g.moveTo(0, 32);
    g.quadraticCurveTo(128, 8, 256, 32);
    g.quadraticCurveTo(128, 56, 0, 32);
    g.fill();
  }, 256);
}

/** A flat many-pointed star, for an impact's flash. */
function starGeometry(points: number, inner: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 1 - 0.25 * hash(i, 7) : inner;
    const a = (i / (points * 2)) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

/** A glowing trail's material: added light, with the trail's own fade in its vertex colours. */
function trailMaterial(colour: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: colour, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}

/**
 * Cataclysm's telegraph: today's lit hexes, edged in the caster's side's colour so a glance still
 * says whose it is, but heating through the wind-up, embers stirring in them and pulsing faster
 * towards the release; then each flashes white-hot as the blow lands and cools to glowing cracks.
 */
function moltenHexes(ctx: Parameters<typeof telegraph>[0], points: readonly THREE.Vector3[], side: 'A' | 'B', start: number, land: number): void {
  const fill = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, heat: { value: 0 }, flash: { value: 0 }, cool: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vLocal; varying vec3 vWorld;
      void main() {
        vLocal = position.xy;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float heat; uniform float flash; uniform float cool;
      varying vec2 vLocal; varying vec3 vWorld;
      ${NOISE_GLSL}
      void main() {
        // How far out towards the hex's edge, 0 at its middle and 1 at its rim.
        vec2 a = abs(vLocal);
        float hexR = max(a.x * 0.866 + a.y * 0.5, a.y) / 0.84;
        vec3 q = vec3(vWorld.xz * 2.2, 0.0);
        float n = fbm3(q + vec3(0.0, 0.0, time * 0.8));
        // Cracks: thin bands where the noise crosses its middle.
        float crack = smoothstep(0.06, 0.0, abs(fbm3(q * 1.7 + 3.1) - 0.5));
        // Wind-up: heat creeping in from the rim, embers stirring, a pulse quickening.
        float pulse = 0.5 + 0.5 * sin(heat * heat * 26.0);
        float creep = smoothstep(1.05 - heat, 1.25 - heat, hexR);
        float wind = (0.10 + 0.30 * heat + 0.08 * pulse) * (0.45 + 0.9 * n) * (0.35 + 0.65 * creep) + crack * heat * 0.35;
        // The blow: white-hot, then cooling to embers in the cracks.
        float hot = flash * (0.9 + 0.4 * n);
        float ember = cool * (crack * 1.4 + 0.12 * n);
        vec3 c = vec3(1.0, 0.42, 0.08) * wind + vec3(1.0, 0.92, 0.75) * hot + mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.75, 0.4), cool) * ember;
        float k = smoothstep(1.0, 0.92, hexR);
        gl_FragColor = vec4(c * k, 1.0);
      }`,
  });
  const edge = new THREE.MeshBasicMaterial({ color: SIDE_COLOUR[side], transparent: true, depthWrite: false });
  const rim = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const group = new THREE.Group();
  for (const p of points) {
    for (const [g, m, y] of [
      [HEX_FILL, fill, 0.03],
      [HEX_EDGE, edge, 0.032],
      [HEX_RIM, rim, 0.034],
    ] as const) {
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(p.x, y, p.z);
      mesh.renderOrder = 1;
      group.add(mesh);
    }
  }
  ctx.root.add(group);
  const cools = 1.1;
  ctx.each((t) => {
    group.visible = t >= start && t < land + cools;
    if (!group.visible) return;
    const u = fill.uniforms;
    u.time!.value = t;
    if (t < land) {
      const x = (t - start) / (land - start);
      u.heat!.value = x;
      u.flash!.value = 0;
      u.cool!.value = 0;
      edge.opacity = 0.35 + 0.5 * x;
      rim.opacity = 0.15 + 0.5 * x * x;
    } else {
      const x = (t - land) / cools;
      u.heat!.value = 0;
      u.flash!.value = 1 - easeOut(x * 3.5);
      u.cool!.value = (1 - easeIn(x)) * smooth(x * 5);
      edge.opacity = 0.9 * (1 - easeOut(x * 2));
      rim.opacity = 0.9 * (1 - easeOut(x));
    }
  });
}

export default decision<Beats, K>({
  id: 'strikes',
  title: 'Signature strikes',
  today:
    'Most melee and area abilities, Gimli’s And my axe!, Glóin’s Cleaving blow, Beregond’s Shield bash, the Balrog’s Whip of flame, are the same: a glow gathers, the hexes light, then a shockwave ring and sparks in the ability’s colour. Only the colour tells them apart, and nothing follows the weapon.',
  scene: 'Gimli sweeps his axe through the three Orcs round him with And my axe!: Shagrat and Gorbag reel, and Grishnákh, nearly dead, falls.',
  units: {
    gimli: { unit: 'gimli', team: 'A', col: 3, row: 3, hp: 0.7 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 2, row: 3, hp: 0.14 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4, hp: 0.85 },
    gorbag: { unit: 'gorbag', team: 'B', col: 4, row: 4, hp: 0.7 },
  },
  view: { position: [0.1, 7.8, 6.6], target: [0.1, 0.3, -0.1] },
  duration: 3,

  base(ctx, c) {
    const cast = 0.75;
    const release = cast + 0.4;
    const targets = [c.grishnakh, c.shagrat, c.gorbag];
    const centre = c.gimli.home.clone();
    const middle = targets.reduce((s, u) => s.add(u.home), new THREE.Vector3()).multiplyScalar(1 / 3);
    c.gimli.face = faceOver(() => middle);
    for (const u of targets) u.face = c.gimli;

    const blow = (who: Actor, target: Actor, t: number, amount: number) => {
      who.play(t, 'attack');
      who.play(t + 0.75, 'idle');
      const hit = t + STRIKE;
      target.hit(hit, who.position(hit), 0.55);
      target.damage(hit, amount);
      ctx.number(target, hit, String(Math.round(amount * 900)), NUMBER_COLOURS.physical);
    };
    blow(c.shagrat, c.gimli, 0.05, 0.05);
    blow(c.gorbag, c.gimli, 0.35, 0.04);
    c.gimli.play(cast, 'cast');
    c.gimli.play(cast + 1, 'idle');
    // The blow, on all three at once.
    for (const u of targets) {
      u.hit(release, centre, 1.2);
      u.damage(release, 0.2);
      ctx.number(u, release, '162', NUMBER_COLOURS.physical);
    }
    c.grishnakh.dies(release + 0.02);
    blow(c.shagrat, c.gimli, release + 0.75, 0.05);
    blow(c.gorbag, c.gimli, release + 1.05, 0.04);

    // The cast's gathering glow, as the game draws it.
    ctx.add(new Glow(ctx.root, (t) => c.gimli.hand(t), (t) => (t >= cast && t < release + 0.1 ? Math.min(1, (t - cast) / (release - cast)) * (t < release ? 1 : 1 - (t - release) / 0.1) : 0), EFFECTS.gather.size, AXE));

    const headGrip = new Grip(c.gimli, 'hand_r');
    const buttGrip = new Grip(c.gimli, 'hand_r', (v) => -v.y);
    const innerGrip = { at: (out = new THREE.Vector3()) => buttGrip.at(out).lerp(headGrip.at(), 0.3) };
    // The trail runs from low on the haft to a little past the head, so the sweep reads at the game camera.
    const swing = new Swing(c.gimli, innerGrip, headGrip, cast, cast + 0.75, 1 / 120, 1.0);
    return {
      cast,
      release,
      targets,
      killed: c.grishnakh,
      centre,
      swing,
      head: (out = new THREE.Vector3()) => headGrip.at(out),
      across(target) {
        // The axe sweeps from Gimli's right to his left: across each target, right to left as he sees it.
        const d = new THREE.Vector3().subVectors(target.home, centre).setY(0).normalize();
        return new THREE.Vector3(d.z, 0, -d.x);
      },
    };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      const cells = cellsWithin(3, 3, 1).filter((cell) => !(cell.col === 3 && cell.row === 3));
      telegraph(ctx, cells.map((cell) => cell.p), AXE, 'A', b.cast, b.release);
      shockwave(ctx, b.centre, reachOf(b.centre, cells.map((cell) => cell.p)), b.release, AXE, { sparks: 46 });
      for (const u of b.targets) reached(ctx, u, b.release, { enemy: true, colour: EFFECTS.sparks.physical, big: true, from: b.centre });
      bigMoment(ctx, b.release);
    },
  },

  options: [
    {
      id: 'swing-arc',
      name: 'Swing arc',
      blurb:
        'The axe leaves a bright crescent along its real path as it sweeps, white at the edge and the ability’s colour behind, and each Orc it passes takes a slash across the body. Each unit’s weapon would draw its own: a long arc for an axe, a thrust for a spear, a curl for a whip.',
      build(ctx, c, b) {
        const strength = (t: number) => (t < b.release ? smooth((t - (b.release - 0.16)) / 0.05) : 1 - smooth((t - b.release - 0.05) / 0.16));
        ctx.add(new Trail(ctx.root, b.swing, { start: b.release - 0.16, end: b.release + 0.22, length: 0.2, strength, material: trailMaterial(AXE) }));
        ctx.add(new Trail(ctx.root, b.swing, { start: b.release - 0.16, end: b.release + 0.22, length: 0.16, edge: 0.8, strength, material: trailMaterial(WHITE) }));
        const slash = slashTexture();
        b.targets.forEach((u, i) => {
          const s = glowSprite(ctx.root, WHITE, { map: slash, order: 8 });
          const under = glowSprite(ctx.root, AXE, { map: slash, order: 7 });
          const tilt = 0.35 + 0.25 * (hash(i, 4) - 0.5);
          ctx.each((t) => {
            const x = through(t, b.release, 0.3);
            s.visible = under.visible = x >= 0;
            if (x < 0) return;
            const chest = u.chest(t);
            for (const [sprite, w, k] of [
              [s, 1.3, 1],
              [under, 1.6, 0.9],
            ] as const) {
              sprite.position.copy(chest).setY(chest.y + 0.05);
              sprite.material.rotation = tilt;
              sprite.scale.set(w * easeOut(x * 5), 0.32 * (1 - 0.6 * x), 1);
              sprite.material.opacity = k * (1 - easeIn(x));
            }
          });
          ctx.add(new Burst(ctx.root, { count: 10, at: u.chest(b.release), start: b.release, colour: HOT, size: [0.025, 0.05], speed: [2.5, 5], life: [0.15, 0.3], up: 0.3, towards: b.across(u), spread: 0.6, gravity: 5, glow: true, shard: true, seed: 3 + i }));
        });
        ctx.stop(b.release, 0.06);
        ctx.shake(b.release, 0.07);
      },
    },
    {
      id: 'earth-splitter',
      name: 'Earth-splitter',
      blurb:
        'The blow splits the ground: a crack glowing like a forge runs out to each Orc and a row of rock spikes bursts up along it, throwing the Orc into the air, then sinks back as dust. A Dwarf’s blow could crack stone, an Ent’s raise roots.',
      build(ctx, c, b) {
        const crackTexture = canvasTexture(64, (g) => {
          // A jagged crack down the middle, hot at its core.
          const path = new Path2D();
          path.moveTo(0, 32);
          for (let x = 0; x <= 256; x += 16) path.lineTo(x, 32 + (hash(x, 1) - 0.5) * 26);
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.strokeStyle = 'rgba(255,120,30,0.6)';
          g.lineWidth = 16;
          g.stroke(path);
          g.strokeStyle = 'rgba(255,236,190,1)';
          g.lineWidth = 5;
          g.stroke(path);
        }, 256);
        const rock = new THREE.MeshStandardMaterial({ color: 0x4a3c30, flatShading: true, emissive: 0xb8400c });
        // The rock comes up glowing from the forge-heat of the blow and cools as it sinks.
        ctx.each((t) => (rock.emissiveIntensity = 0.1 + 0.6 * (1 - smooth((t - b.release) / 0.7))));
        const spike = new THREE.ConeGeometry(0.26, 0.9, 5);
        spike.translate(0, 0.45, 0);
        b.targets.forEach((u, i) => {
          const to = u.home;
          const d = new THREE.Vector3().subVectors(to, b.centre).setY(0);
          const length = d.length();
          d.normalize();
          // The crack along the ground.
          const crack = groundQuad(ctx.root, 1, additive(0xffffff, crackTexture), 0.04);
          crack.rotation.z = Math.atan2(-d.z, d.x);
          crack.position.set(b.centre.x + (d.x * length) / 2, 0.04, b.centre.z + (d.z * length) / 2);
          crack.scale.set(length + 0.6, 0.85, 1);
          ctx.each((t) => {
            const x = through(t, b.release, 1.4);
            crack.visible = x >= 0;
            if (x < 0) return;
            (crack.material as THREE.MeshBasicMaterial).opacity = Math.min(1, x * 20) * (1 - easeIn(x)) * (0.7 + 0.3 * kick(t - b.release, 0.3, 0.2));
          });
          ctx.add(new Scorch(ctx.root, to, 0.5, b.release, 1.6, 0x1a1008, 0.4));
          // Spikes bursting up one after another along it, the last under the Orc.
          const n = 5;
          for (let k = 0; k < n; k++) {
            const s = (k + 1) / n;
            const t0 = b.release + k * 0.035;
            const m = new THREE.Mesh(spike, rock);
            const side = (hash(i * 7 + k, 2) - 0.5) * 0.3;
            const p = new THREE.Vector3(b.centre.x + d.x * length * s * 0.92 + d.z * side, 0, b.centre.z + d.z * length * s * 0.92 - d.x * side);
            m.rotation.set((hash(k, i) - 0.5) * 0.5, hash(i, k) * 3, (hash(k + 3, i) - 0.5) * 0.5);
            m.visible = false;
            ctx.root.add(m);
            const big = k === n - 1 ? 1.7 : 0.7 + 0.5 * s;
            ctx.each((t) => {
              const up = easeOut((t - t0) / 0.07);
              const down = smooth((t - t0 - 0.45) / 0.35);
              m.visible = t >= t0 && down < 1;
              if (!m.visible) return;
              m.position.set(p.x, -0.15 * down, p.z);
              m.scale.set(big, big * up * (1 - down), big);
            });
            ctx.add(new Burst(ctx.root, { count: 4, at: p.clone().setY(0.1), start: t0, colour: 0x8a7660, size: [0.08, 0.16], speed: [0.6, 1.4], life: [0.5, 0.9], up: 0.5, gravity: 0.6, opacity: 0.55, shape: 'puff', seed: i * 10 + k }));
          }
          ctx.add(new Burst(ctx.root, { count: 10, at: to.clone().setY(0.25), start: b.release + 0.1, colour: 0x6e5a46, size: [0.05, 0.1], speed: [2, 3.5], life: [0.5, 0.8], up: 1.4, gravity: 10, seed: 20 + i }));
          if (u !== b.killed) u.move(b.release + 0.1, b.release + 0.45, u.home, { hop: 0.35, face: false, clip: false });
        });
        ctx.add(new Glow(ctx.root, () => b.centre.clone().setY(0.2), (t) => kick(t - b.release, 0.35, 0.1), 2.2, AXE));
        ctx.shake(b.release, 0.12);
        ctx.stop(b.release, 0.06);
      },
    },
    {
      id: 'impact-frames',
      name: 'Impact frames',
      blurb:
        'The blow is shown on the Orcs it lands on: a big jagged star flashes behind each one, speed lines burst out round it, the Orc flashes white and is thrown back hard, and the moment holds. Per unit, the star’s shape and colour.',
      build(ctx, c, b) {
        const outer = starGeometry(9, 0.42);
        const inner = starGeometry(7, 0.5);
        const lines = Array.from({ length: 10 }, (_, k) => k);
        b.targets.forEach((u, i) => {
          const back = new THREE.Mesh(outer, new THREE.MeshBasicMaterial({ color: AXE, transparent: true, depthWrite: false, depthTest: false }));
          const front = new THREE.Mesh(inner, new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, depthWrite: false, depthTest: false }));
          back.renderOrder = 4;
          front.renderOrder = 5;
          ctx.root.add(back, front);
          const streaks = lines.map(() => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.04), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, depthWrite: false, depthTest: false }));
            m.geometry.translate(0.5, 0, 0);
            m.renderOrder = 5;
            ctx.root.add(m);
            return m;
          });
          const spin = hash(i, 1) * 3;
          ctx.each((t) => {
            const x = through(t, b.release, 0.26);
            back.visible = front.visible = x >= 0;
            const chest = u.chest(Math.min(t, b.release + 0.01));
            const toCam = new THREE.Vector3().subVectors(ctx.camera.position, chest).normalize();
            if (x >= 0) {
              for (const [m, size] of [
                [back, 0.72],
                [front, 0.46],
              ] as const) {
                m.position.copy(chest).addScaledVector(toCam, -0.3);
                m.quaternion.copy(ctx.camera.quaternion);
                m.rotateZ(spin + x * 0.4);
                m.scale.setScalar(size * (0.5 + 0.7 * easeOut(x * 4)) * (1 - 0.3 * x));
                (m.material as THREE.MeshBasicMaterial).opacity = x < 0.55 ? 1 : 1 - (x - 0.55) / 0.45;
              }
            }
            streaks.forEach((m, k) => {
              const sx = through(t, b.release + 0.02, 0.22);
              m.visible = sx >= 0;
              if (sx < 0) return;
              m.position.copy(chest).addScaledVector(toCam, 0.2);
              m.quaternion.copy(ctx.camera.quaternion);
              m.rotateZ((k / lines.length) * Math.PI * 2 + hash(k, i) * 0.4);
              m.translateX(0.35 + 0.9 * easeOut(sx));
              m.scale.set(0.5 * (1 - sx), 1 + hash(k, 3), 1);
              (m.material as THREE.MeshBasicMaterial).opacity = 1 - easeIn(sx);
            });
          });
          u.tint = (t) => {
            const k = kick(t - b.release, 0.22, 0.05);
            return k > 0 ? { colour: 0xffffff, k: 1.6 * k } : null;
          };
          u.hit(b.release + 0.001, b.centre, 1.1);
        });
        ctx.stop(b.release, 0.14);
        ctx.shake(b.release + 0.001, 0.1);
      },
    },
    {
      id: 'spectral-axe',
      name: 'Spectral axe',
      blurb:
        'A giant ghostly copy of the unit’s own weapon sweeps through all it strikes, with afterimages behind it and a flash where its edge meets each Orc, then breaks into motes. It says whose blow it is by shape: an axe for Gimli, a whip for the Balrog.',
      build(ctx, c, b) {
        // The axe, built flat: a haft and a bearded crescent blade, edges lit.
        const blade = new THREE.Shape();
        blade.moveTo(0, 0.16);
        blade.quadraticCurveTo(0.35, 0.22, 0.6, 0.55);
        blade.quadraticCurveTo(0.78, 0, 0.6, -0.55);
        blade.quadraticCurveTo(0.35, -0.22, 0, -0.16);
        blade.closePath();
        const bladeGeometry = new THREE.ShapeGeometry(blade, 6);
        bladeGeometry.rotateX(-Math.PI / 2);
        const haftGeometry = new THREE.PlaneGeometry(2.1, 0.09);
        haftGeometry.rotateX(-Math.PI / 2);
        haftGeometry.translate(-0.85, 0, 0);
        const edgeGeometry = new THREE.TorusGeometry(0.62, 0.035, 3, 14, 1.9);
        edgeGeometry.rotateZ(-0.95);
        edgeGeometry.translate(0.0, 0, 0);
        edgeGeometry.rotateX(-Math.PI / 2);
        const copies = [0, 1, 2, 3].map((k) => {
          const g = new THREE.Group();
          const fill = new THREE.Mesh(bladeGeometry, additive(AXE));
          const haft = new THREE.Mesh(haftGeometry, additive(AXE));
          const edge = new THREE.Mesh(edgeGeometry, additive(WHITE));
          edge.position.x = 0.05;
          g.add(fill, haft, edge);
          for (const m of [fill, haft, edge]) m.renderOrder = 6 - k;
          g.visible = false;
          ctx.root.add(g);
          return { g, fill, haft, edge, k };
        });
        // Swept about Gimli at waist height, from his right to his left, over the blow.
        const dir = (u: Actor) => Math.atan2(-(u.home.z - b.centre.z), u.home.x - b.centre.x);
        const from = dir(b.targets[2]!) - 0.7;
        // Round the front, anticlockwise from above: Grishnákh, straight to his left, is at a half turn.
        let to = dir(b.targets[0]!) + 0.6;
        while (to < from) to += Math.PI * 2;
        const t0 = b.release - 0.07;
        const t1 = b.release + 0.1;
        const angle = (t: number) => from + (to - from) * smooth((t - t0) / (t1 - t0));
        ctx.each((t) => {
          for (const copy of copies) {
            const tt = t - copy.k * 0.025;
            const live = tt >= t0 - 0.05 && t < t1 + 0.25;
            copy.g.visible = live;
            if (!live) continue;
            const a = angle(tt);
            const fade = (t < t0 ? smooth((t - (t0 - 0.06)) / 0.06) : 1) * (1 - smooth((t - t1) / 0.25));
            copy.g.position.set(b.centre.x, 0.75 + 0.1 * Math.sin((tt - t0) * 12), b.centre.z);
            copy.g.rotation.set(0, a, -0.12);
            copy.g.position.x += Math.cos(a) * 1.55;
            copy.g.position.z -= Math.sin(a) * 1.55;
            copy.g.scale.setScalar(1.05);
            const k = (1 - copy.k / 4) * fade;
            (copy.fill.material as THREE.MeshBasicMaterial).opacity = 0.55 * k;
            (copy.haft.material as THREE.MeshBasicMaterial).opacity = 0.45 * k;
            (copy.edge.material as THREE.MeshBasicMaterial).opacity = (copy.k === 0 ? 1 : 0.5) * k;
          }
        });
        // Where the edge meets each Orc: a flash and sparks.
        b.targets.forEach((u, i) => {
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => 1.2 * kick(t - b.release, 0.22, 0.1), 1.5, WHITE));
          ctx.add(new Burst(ctx.root, { count: 12, at: u.chest(b.release), start: b.release, colour: HOT, size: [0.03, 0.06], speed: [2.5, 5], life: [0.15, 0.35], up: 0.4, towards: b.across(u), spread: 0.7, gravity: 4, glow: true, shard: true, seed: 40 + i }));
        });
        // It breaks into motes.
        ctx.add(new Burst(ctx.root, { count: 26, at: new THREE.Vector3(b.centre.x - 1.2, 0.75, b.centre.z - 0.4), start: t1 + 0.08, colour: AXE, size: [0.03, 0.06], speed: [0.5, 1.4], life: [0.4, 0.8], up: 1.5, gravity: -1, glow: true, seed: 60 }));
        ctx.stop(b.release, 0.07);
        ctx.shake(b.release, 0.08);
      },
    },
    {
      id: 'cataclysm',
      name: 'Cataclysm',
      aaa: true,
      blurb:
        'AAA: the hexes it will hit heat up as the axe draws in light and grit lifts off the ground, then the blow lands with a long hit-stop, a shake and a flash: a trail of living fire along the swing, a burning shockwave across the ground with dust and flying rock, the hexes flashing white-hot, light on every unit, the Orcs thrown back, and cracks left glowing in the hexes as they cool.',
      build(ctx, c, b) {
        const light = ctx.light(0);
        const head = new THREE.Vector3();
        // Its hexes, as the game marks them, burning.
        const cells = cellsWithin(3, 3, 1).filter((cell) => !(cell.col === 3 && cell.row === 3));
        moltenHexes(ctx, cells.map((cell) => cell.p), 'A', b.cast, b.release);
        // Wind-up: light gathering on the axe, grit lifting round Gimli, the ground darkening under him.
        ctx.add(new Glow(ctx.root, () => b.head(head), (t) => (t >= b.cast && t < b.release ? 0.3 + 0.9 * easeIn((t - b.cast) / 0.4) : 0), 0.9, HOT));
        for (let i = 0; i < 14; i++) {
          const a = hash(i, 1) * Math.PI * 2;
          const r = 0.5 + hash(i, 2) * 0.6;
          const p = new THREE.Vector3(b.centre.x + Math.cos(a) * r, 0.05, b.centre.z + Math.sin(a) * r);
          const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 + 0.03 * hash(i, 3), 0), new THREE.MeshStandardMaterial({ color: 0x7a6650, flatShading: true }));
          m.visible = false;
          ctx.root.add(m);
          ctx.each((t) => {
            const x = (t - b.cast - hash(i, 4) * 0.15) / (b.release - b.cast);
            m.visible = x >= 0 && t < b.release + 0.6;
            if (!m.visible) return;
            if (t < b.release) {
              m.position.set(p.x, 0.05 + 0.35 * easeOut(x) + 0.03 * Math.sin(t * 20 + i), p.z);
            } else {
              // Flung out by the blow.
              const age = t - b.release;
              const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
              m.position.set(p.x + out.x * age * 5, 0.4 + age * 3 - 9 * age * age, p.z + out.z * age * 5);
              if (m.position.y < 0) m.visible = false;
            }
            m.rotation.set(t * 5 + i, t * 3, 0);
          });
        }
        const dark = groundQuad(ctx.root, 3.2, new THREE.MeshBasicMaterial({ color: 0x000000, map: ringTexture(0.2, 0.6), transparent: true, depthWrite: false }), 0.028);
        ctx.each((t) => {
          dark.visible = t >= b.cast && t < b.release + 0.1;
          dark.position.set(b.centre.x, 0.028, b.centre.z);
          (dark.material as THREE.MeshBasicMaterial).opacity = 0.5 * easeIn((t - b.cast) / 0.4) * (t < b.release ? 1 : 1 - (t - b.release) / 0.1);
        });

        // The swing's trail of living fire.
        const fire = new THREE.ShaderMaterial({
          uniforms: { time: { value: 0 } },
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            varying vec2 vUv; varying vec4 vColour;
            void main() { vUv = uv; vColour = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: /* glsl */ `
            uniform float time; varying vec2 vUv; varying vec4 vColour;
            ${NOISE_GLSL}
            void main() {
              float n = fbm3(vec3(vUv.x * 6.0 - time * 9.0, vUv.y * 3.0, time * 2.0));
              float edge = smoothstep(0.45, 1.0, vUv.y);
              float body = smoothstep(0.15, 0.9, n + vUv.y * 0.45) * vColour.a;
              vec3 hot = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.55), edge);
              vec3 c = mix(hot, vec3(1.0, 0.98, 0.9), smoothstep(0.85, 1.0, vUv.y) * (1.0 - vUv.x));
              gl_FragColor = vec4(c * body * (0.8 + edge), 1.0);
            }`,
        });
        ctx.each((t) => (fire.uniforms.time!.value = t));
        const strength = (t: number) => (t < b.release ? smooth((t - (b.release - 0.14)) / 0.06) : 1 - smooth((t - b.release - 0.08) / 0.2));
        ctx.add(new Trail(ctx.root, b.swing, { start: b.release - 0.14, end: b.release + 0.3, length: 0.18, strength, material: fire }, 36));

        // The blow: a burning shockwave on the ground, dust, rock, light, and the moment held.
        const wave = new THREE.ShaderMaterial({
          uniforms: { time: { value: 0 }, radius: { value: 0 }, opacity: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: /* glsl */ `
            uniform float time; uniform float radius; uniform float opacity; varying vec2 vUv;
            ${NOISE_GLSL}
            void main() {
              vec2 p = (vUv - 0.5) * 2.0;
              float r = length(p);
              float a = atan(p.y, p.x);
              float n = fbm3(vec3(cos(a) * 3.0, sin(a) * 3.0, time * 4.0 - r * 6.0));
              float band = smoothstep(0.16, 0.0, abs(r - radius + (n - 0.5) * 0.12)) * smoothstep(1.0, 0.85, r);
              float inner = smoothstep(radius, 0.0, r) * 0.25 * n;
              vec3 c = mix(vec3(1.0, 0.4, 0.08), vec3(1.0, 0.9, 0.6), band);
              gl_FragColor = vec4(c * (band * (0.6 + n) + inner) * opacity, 1.0);
            }`,
        });
        const waveQuad = groundQuad(ctx.root, 6, wave, 0.045);
        ctx.each((t) => {
          const x = through(t, b.release, 0.5);
          waveQuad.visible = x >= 0;
          if (x < 0) return;
          waveQuad.position.set(b.centre.x, 0.045, b.centre.z);
          wave.uniforms.time!.value = t;
          wave.uniforms.radius!.value = 0.15 + 0.8 * easeOut(x);
          wave.uniforms.opacity!.value = 1.3 * (1 - easeIn(x));
        });
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const p = new THREE.Vector3(b.centre.x + Math.cos(a) * 1.3, 0.1, b.centre.z + Math.sin(a) * 1.3);
          ctx.add(new Burst(ctx.root, { count: 3, at: p, start: b.release + 0.05, colour: 0x9a8670, size: [0.14, 0.24], speed: [0.8, 1.8], life: [0.7, 1.1], up: 0.35, towards: new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)), spread: 0.8, gravity: 0.4, opacity: 0.5, shape: 'puff', seed: 70 + i }));
        }
        ctx.add(new Burst(ctx.root, { count: 22, at: b.centre.clone().setY(0.2), start: b.release, colour: 0x6e5a46, size: [0.05, 0.11], speed: [3, 5.5], life: [0.5, 0.9], up: 1.1, gravity: 11, seed: 90 }));
        b.targets.forEach((u, i) => {
          u.tint = (t) => {
            const k = kick(t - b.release, 0.3, 0.05);
            return k > 0 ? { colour: 0xffd2a0, k: 0.9 * k } : null;
          };
          u.hit(b.release + 0.001, b.centre, 1.4);
          ctx.add(new Burst(ctx.root, { count: 18, at: u.chest(b.release), start: b.release, colour: HOT, size: [0.025, 0.06], speed: [3, 6.5], life: [0.2, 0.45], up: 0.5, towards: b.across(u), spread: 0.9, gravity: 6, glow: true, shard: true, seed: 100 + i }));
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => kick(t - b.release, 0.25, 0.08), 1.3, WHITE));
        });
        // Cracks left in the ground, cooling from white-hot to embers.
        const cracks = canvasTexture(256, (g) => {
          g.lineCap = 'round';
          g.strokeStyle = '#fff';
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2 + hash(k, 1) * 0.5;
            let x = 128;
            let y = 128;
            g.lineWidth = 6;
            g.beginPath();
            g.moveTo(x, y);
            for (let s = 0; s < 6; s++) {
              x += Math.cos(a + (hash(k, s) - 0.5) * 1.2) * (12 + 8 * hash(s, k));
              y += Math.sin(a + (hash(k, s) - 0.5) * 1.2) * (12 + 8 * hash(s, k));
              g.lineTo(x, y);
              g.lineWidth = 6 - s;
            }
            g.stroke();
          }
        });
        const crackMaterial = additive(0xffffff, cracks);
        const crackQuad = groundQuad(ctx.root, 3.2, crackMaterial, 0.04);
        ctx.add(new Scorch(ctx.root, b.centre, 1.1, b.release, 2.2, 0x140a04, 0.5));
        const hot = new THREE.Color();
        ctx.each((t) => {
          const x = through(t, b.release, 1.7);
          crackQuad.visible = x >= 0;
          if (x < 0) return;
          crackQuad.position.set(b.centre.x, 0.04, b.centre.z);
          crackQuad.scale.setScalar(0.6 + 0.4 * easeOut(x * 8));
          hot.setHex(0xfff0d0).lerp(new THREE.Color(0xff5a10), Math.min(1, x * 2.5));
          crackMaterial.color.copy(hot);
          crackMaterial.opacity = 1 - easeIn(x);
        });
        ctx.add(new Burst(ctx.root, { count: 24, at: b.centre.clone().setY(0.1), start: b.release + 0.15, colour: 0xff9a40, size: [0.015, 0.035], speed: [0.3, 1], life: [0.8, 1.4], up: 3, gravity: -0.8, glow: true, stagger: 0.6, seed: 120 }));
        ctx.each((t) => {
          const gather = t >= b.cast && t < b.release ? 2.5 * easeIn((t - b.cast) / 0.4) : 0;
          const flare = 12 * kick(t - b.release, 0.7, 0.06);
          if (gather + flare <= 0.01) return;
          const p = t < b.release ? b.head(head) : b.centre.clone().setY(0.8);
          light.position.copy(p);
          light.color.setHex(0xff9a40);
          light.intensity = gather + flare;
        });
        ctx.add(new Ring(ctx.root, { at: b.centre.clone().setY(0.05), start: b.release, seconds: 0.4, from: 0.3, to: 2.8, colour: HOT, opacity: 0.9, width: 0.03, blending: THREE.AdditiveBlending, sides: 64 }));
        ctx.stop(b.release, 0.13);
        ctx.shake(b.release, 0.17);
        ctx.screen(b.release, '#ffc890', 0.22, 0.3);
      },
    },
  ],
});
