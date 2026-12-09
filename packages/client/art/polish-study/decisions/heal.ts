// Heals: Shagrat and Grishnákh wound Boromir and Gimli, Elrond's Healer of Rivendell heals the
// two of them (the allies with the lowest Health %) and gives them Magic Resist, and the Orcs strike
// again. Today a heal is only a soft glow in the ability's colour and a green number.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Flight, Glow, NOISE_GLSL, Ring, additive, canvasTexture, easeIn, easeOut, envelope, glowMap, glowSprite, groundQuad, hash, kick, smooth } from '../kit.js';
import { NUMBER_COLOURS, type Actor } from '../stage.js';
import { LEAF, Outlined, PLUS, barPoint, barSprite, fillHealth, healthEnd, streamMaterial } from './heal-parts.js';

type K = 'elrond' | 'boromir' | 'gimli' | 'shagrat' | 'grishnakh';

interface Beats {
  readonly cast: number;
  /** When the heal lands on both. */
  readonly land: number;
  /** The two healed, Boromir then Gimli. */
  readonly targets: readonly Actor[];
  /**
   * Lands the heal on the bars, filling over `seconds` (0 jumps, as the game does), with the blows
   * after it. Each look calls it once.
   */
  apply(seconds: number): void;
}

/** Healer of Rivendell's colour (unit-looks.ts), and a paler cut of it. */
const MINT = 0x9cf0b0;
const PALE = 0xe2ffe8;
/** The Magic Resist buff's ring (look.ts, buff colours). */
const MR = 0xb89cff;

/** A ring of runes on the ground, for the AAA look's sigils. */
function sigilTexture(): THREE.Texture {
  return canvasTexture(256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 118, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 92, 0, Math.PI * 2);
    g.stroke();
    // Runes between the circles: short strokes in threes, after the Elvish letters.
    for (let i = 0; i < 16; i++) {
      g.save();
      g.rotate((i / 16) * Math.PI * 2);
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(-5, -112);
      g.lineTo(-5, -98);
      g.moveTo(-5, -106);
      g.quadraticCurveTo(4, -112, 6, -100);
      if (i % 2 === 0) {
        g.moveTo(9, -110);
        g.lineTo(9, -99);
      }
      g.stroke();
      g.restore();
    }
    // A six-pointed star of leaves inside.
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, -20);
      g.quadraticCurveTo(18, -52, 0, -84);
      g.quadraticCurveTo(-18, -52, 0, -20);
      g.stroke();
      g.restore();
    }
  });
}

/** A vertical fade for columns of light: bright at the foot, nothing at the top. */
function columnTexture(): THREE.Texture {
  return canvasTexture(128, (g) => {
    const v = g.createLinearGradient(0, 0, 0, 128);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    v.addColorStop(0.92, 'rgba(255,255,255,1)');
    v.addColorStop(1, 'rgba(255,255,255,0.6)');
    g.fillStyle = v;
    g.fillRect(0, 0, 128, 128);
  });
}

/** A rising column of light, with streaks of noise running up it: the AAA look's. */
function risingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, opacity: { value: 0 }, colour: { value: new THREE.Color(MINT) }, core: { value: new THREE.Color(PALE) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float opacity; uniform vec3 colour; uniform vec3 core;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      ${NOISE_GLSL}
      void main() {
        float a = vUv.x * 6.2831853;
        float v = vUv.y;
        float n = fbm3(vec3(cos(a) * 1.6, sin(a) * 1.6, v * 3.2 - time * 2.6));
        float streak = smoothstep(0.42, 0.78, n);
        float fade = smoothstep(0.0, 0.1, v) * pow(1.0 - v, 1.3);
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float edge = 0.3 + 0.7 * pow(1.0 - facing, 1.4);
        float k = (0.2 + streak * 1.3) * fade * edge;
        gl_FragColor = vec4(mix(colour, core, streak * 0.75) * k * opacity, 1.0);
      }`,
  });
}

export default decision<Beats, K>({
  id: 'heal',
  title: 'Heals',
  today:
    'A soft glow in the ability\'s colour on each unit healed, and a green "+" number; the bar jumps. Nothing travels from the healer and nothing rises; the glow is the kind an impact makes, so a heal reads as a weak blow, and at the game camera hardly at all.',
  scene:
    "Shagrat and Grishnákh wound Boromir and Gimli. Elrond's Healer of Rivendell heals the two of them, the allies with the lowest Health %, and gives them Magic Resist (the thin violet ring); then the Orcs strike again.",
  units: {
    elrond: { unit: 'elrond', team: 'A', col: 4, row: 2 },
    boromir: { unit: 'boromir', team: 'A', col: 3, row: 3, hp: 0.8 },
    gimli: { unit: 'gimli', team: 'A', col: 2, row: 3, hp: 0.85 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 2, row: 4 },
  },
  duration: 3.8,

  base(ctx, c) {
    const cast = 1.45;
    const land = 1.95;
    c.elrond.face = c.boromir;
    c.boromir.face = c.shagrat;
    c.gimli.face = c.grishnakh;
    c.shagrat.face = c.boromir;
    c.grishnakh.face = c.gimli;

    // The Orcs' blows: two each before the heal, one each after.
    const blows: { t: number; from: Actor; to: Actor; amount: number }[] = [
      { t: 0.15, from: c.shagrat, to: c.boromir, amount: 0.2 },
      { t: 0.4, from: c.grishnakh, to: c.gimli, amount: 0.18 },
      { t: 0.95, from: c.shagrat, to: c.boromir, amount: 0.2 },
      { t: 1.15, from: c.grishnakh, to: c.gimli, amount: 0.18 },
      { t: 2.75, from: c.shagrat, to: c.boromir, amount: 0.15 },
      { t: 2.95, from: c.grishnakh, to: c.gimli, amount: 0.12 },
    ];
    for (const b of blows) {
      const at = b.t + 0.22;
      b.from.play(b.t, 'attack');
      b.from.play(b.t + 0.7, 'idle');
      b.to.hit(at, b.from.position(at), 0.8);
      ctx.number(b.to, at, String(Math.round(b.amount * 1000)), NUMBER_COLOURS.physical);
    }
    for (const b of blows) if (b.t + 0.22 < land) b.to.damage(b.t + 0.22, b.amount);

    c.elrond.play(cast, 'cast');
    c.elrond.play(land + 0.5, 'idle');
    // The cast's gathering glow, as the game draws it.
    ctx.add(new Glow(ctx.root, (t) => c.elrond.hand(t), (t) => (t >= cast && t < land + 0.1 ? Math.min(1, (t - cast) / (land - cast)) * (t < land ? 1 : 1 - (t - land) / 0.1) : 0), 1.4, MINT));

    const targets = [c.boromir, c.gimli];
    const amounts = [0.3, 0.25];
    for (const u of targets) ctx.number(u, land, '+250', NUMBER_COLOURS.heal);
    // The Magic Resist buff's thin ring under each, as the game draws it, growing in over 0.15 s.
    const hexRing = new THREE.RingGeometry(0.76, 0.88, 6, 1, Math.PI / 2);
    for (const u of targets) {
      const ring = new THREE.Mesh(hexRing, new THREE.MeshBasicMaterial({ color: MR, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.renderOrder = 1;
      ctx.root.add(ring);
      ctx.each((t) => {
        const g = easeOut((t - land) / 0.15);
        ring.visible = g > 0.001;
        if (!ring.visible) return;
        const p = u.position(t);
        ring.position.set(p.x, 0.035, p.z);
        ring.scale.setScalar(0.86 * (0.7 + 0.3 * g));
        ring.material.opacity = 0.8 * g;
      });
    }
    return {
      cast,
      land,
      targets,
      apply(seconds) {
        targets.forEach((u, i) => fillHealth(u, land, amounts[i]!, seconds));
        for (const b of blows) if (b.t + 0.22 >= land) b.to.damage(b.t + 0.22, b.amount);
      },
    };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, _c, b) {
      b.apply(0);
      // An ally an ability reaches glows in its colour for 0.4 s (effects.ts, land).
      for (const u of b.targets) ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => kick(t - b.land, 0.4, 0.15), 1.6, MINT));
    },
  },

  options: [
    {
      id: 'athelas',
      name: 'Athelas leaves',
      blurb: 'A whirl of faceted kingsfoil leaves spirals up round each unit healed, from its feet to over its head, as it glows green from within and its bar fills. Leaves never mean a blow, so a heal reads as itself, and it suits Middle-earth.',
      build(ctx, c, b) {
        b.apply(0.35);
        const material = new THREE.MeshStandardMaterial({ color: 0xb4ee9a, emissive: 0x4fbf58, emissiveIntensity: 0.75, flatShading: true, side: THREE.DoubleSide });
        const N = 14;
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3();
        b.targets.forEach((u, ti) => {
          const leaves = new Outlined(ctx.root, LEAF, N, material, { width: 0.28 });
          ctx.each((t) => {
            const home = u.position(t);
            leaves.place((i, out) => {
              const r = (k: number) => hash(i + ti * 31, k);
              const start = b.land - 0.06 + r(1) * 0.3;
              const life = 0.8 + 0.35 * r(2);
              const x = (t - start) / life;
              if (x < 0 || x >= 1) return null;
              const a = r(3) * Math.PI * 2 + x * (4.5 + 2 * r(4));
              const radius = 0.3 + 0.28 * easeOut(x) + 0.06 * r(5);
              const y = 0.1 + (u.height + 0.05) * (0.75 + 0.35 * r(6)) * easeOut(x * 1.15);
              p.set(home.x + Math.cos(a) * radius, y, home.z + Math.sin(a) * radius);
              q.setFromEuler(e.set(0.9 + 0.5 * Math.sin(t * 8 + i), -a, 0.6 * Math.sin(t * 6 + i * 2), 'YXZ'));
              const size = 0.24 * smooth(x / 0.12) * (1 - easeIn((x - 0.65) / 0.35));
              return out.compose(p, q, s.set(size, size * 1.1, size));
            });
          });
          u.tint = (t) => ({ colour: MINT, k: 0.4 * kick(t - b.land, 0.8, 0.2) });
          ctx.add(new Ring(ctx.root, { at: u.home.clone().setY(0.04), start: b.land, seconds: 0.5, from: 0.25, to: 0.85, colour: MINT, opacity: 0.8, width: 0.12, blending: THREE.AdditiveBlending, sides: 6 }));
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => 0.6 * kick(t - b.land, 0.45, 0.15), 1.3, MINT));
        });
        // A few leaves leave Elrond's hand as it goes off.
        ctx.add(new Burst(ctx.root, { count: 8, at: c.elrond.hand(b.land), start: b.land - 0.04, colour: 0xb4ee9a, size: [0.04, 0.07], speed: [1.2, 2.2], life: [0.35, 0.55], up: 0.8, gravity: 1, glow: true, shard: true, seed: 4 }));
      },
    },
    {
      id: 'blessing',
      name: 'Light from above',
      blurb: 'A soft shaft of light comes down on each unit healed, with motes drifting down it and a pool of light at its feet. Light falling on a unit, never flying at it, reads as a gift at the game camera, apart from any hit.',
      build(ctx, _c, b) {
        b.apply(0.35);
        const texture = columnTexture();
        b.targets.forEach((u, ti) => {
          const column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.52, 3.2, 24, 1, true), additive(0xbff5cc, texture));
          column.renderOrder = 6;
          column.visible = false;
          ctx.root.add(column);
          const pool = groundQuad(ctx.root, 2, additive(MINT, glowMap()));
          const MOTES = 12;
          const motes = Array.from({ length: MOTES }, () => glowSprite(ctx.root, 0xffffff, { order: 7 }));
          ctx.each((t) => {
            const p = u.position(t);
            // The shaft comes down from above in 0.15 s, holds, and thins as it fades.
            const down = easeOut((t - (b.land - 0.15)) / 0.15);
            const fade = envelope(t, b.land - 0.15, b.land + 0.95, 0.01, 0.55);
            column.visible = down > 0 && fade > 0;
            if (column.visible) {
              column.position.set(p.x, 3.2 - 1.6 * down, p.z);
              column.scale.set(0.75 + 0.25 * fade, down, 0.75 + 0.25 * fade);
              column.material.opacity = 0.4 * fade * (1 + 0.8 * kick(t - b.land, 0.3, 0.1));
            }
            pool.visible = fade > 0;
            if (pool.visible) {
              pool.position.set(p.x, 0.03, p.z);
              (pool.material as THREE.MeshBasicMaterial).opacity = 0.5 * fade;
            }
            motes.forEach((m, i) => {
              const r = (k: number) => hash(i + ti * 19, k);
              const start = b.land - 0.1 + r(1) * 0.55;
              const x = (t - start) / (0.6 + 0.25 * r(2));
              m.visible = x >= 0 && x < 1;
              if (!m.visible) return;
              const a = r(3) * Math.PI * 2;
              const radius = 0.08 + 0.3 * r(4);
              m.position.set(p.x + Math.cos(a) * radius, 2.4 * (1 - easeIn(x)) + 0.1, p.z + Math.sin(a) * radius);
              m.scale.setScalar(0.13 * (0.6 + 0.4 * r(5)) * (1 - easeIn((x - 0.7) / 0.3)));
              m.material.opacity = 0.95;
            });
          });
          u.tint = (t) => ({ colour: PALE, k: 0.45 * kick(t - b.land, 0.7, 0.15) });
          ctx.add(new Ring(ctx.root, { at: u.home.clone().setY(0.04), start: b.land, seconds: 0.45, from: 0.2, to: 0.9, colour: PALE, opacity: 0.9, width: 0.1, blending: THREE.AdditiveBlending }));
        });
      },
    },
    {
      id: 'streams',
      name: 'Healing streams',
      blurb: "A stream of light arcs from Elrond's hand to each unit healed, and a halo rises up its body from its feet as the bar fills, with a glint running along the bar. It ties each heal to its healer, which no other look does.",
      build(ctx, c, b) {
        b.apply(0.4);
        const TRAIL = 22;
        const halo = new THREE.TorusGeometry(0.42, 0.028, 4, 28);
        b.targets.forEach((u, ti) => {
          const start = b.land - 0.26;
          const from = c.elrond.hand(start);
          const flight = new Flight(from, u.chest(b.land), start, b.land, 0.55 + 0.15 * ti);
          const side = new THREE.Vector3().subVectors(flight.to, from).cross(new THREE.Vector3(0, 1, 0)).normalize();
          const trail = Array.from({ length: TRAIL }, () => glowSprite(ctx.root, MINT, { order: 7 }));
          const at = new THREE.Vector3();
          ctx.each((t) => {
            trail.forEach((s, k) => {
              const tk = t - k * 0.01;
              const f = flight.at(tk, at);
              s.visible = f !== null;
              if (f === null) return;
              const x = (tk - start) / (b.land - start);
              at.addScaledVector(side, 0.08 * Math.sin(x * 9 + ti * 2) * Math.sin(x * Math.PI));
              s.position.copy(at);
              s.scale.setScalar((k === 0 ? 0.42 : 0.26) * (1 - 0.6 * (k / TRAIL)));
              s.material.color.setHex(k < 2 ? 0xffffff : MINT);
              s.material.opacity = 0.95 * (1 - (k / TRAIL) ** 1.5);
            });
          });
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => kick(t - b.land, 0.4, 0.12), 1.4, PALE));
          // Two halos rising from the feet to over the head.
          for (let h = 0; h < 2; h++) {
            const ring = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ color: h === 0 ? PALE : MINT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
            ring.rotation.x = Math.PI / 2;
            ring.renderOrder = 6;
            ctx.root.add(ring);
            ctx.each((t) => {
              const x = (t - b.land - h * 0.14) / 0.55;
              ring.visible = x >= 0 && x < 1;
              if (!ring.visible) return;
              const p = u.position(t);
              ring.position.set(p.x, 0.05 + (u.height + 0.05) * easeOut(x), p.z);
              ring.scale.setScalar(1.05 - 0.35 * x);
              ring.material.opacity = (h === 0 ? 1 : 0.7) * (1 - easeIn((x - 0.5) / 0.5));
            });
          }
          ctx.add(new Burst(ctx.root, { count: 10, at: u.home.clone().setY(0.15), start: b.land, colour: PALE, size: [0.03, 0.05], speed: [0.6, 1.2], life: [0.5, 0.8], up: 4, gravity: -1.5, glow: true, seed: 7 + ti }));
          // A glint running along the bar as it fills.
          const glint = barSprite(ctx.root, PALE, glowMap());
          ctx.each((t) => {
            const k = envelope(t, b.land, b.land + 0.6, 0.05, 0.25);
            glint.visible = k > 0;
            if (!glint.visible) return;
            barPoint(ctx, u, t, healthEnd(u, t), glint.position);
            glint.scale.set(0.34, 0.34, 1);
            glint.material.opacity = k;
          });
        });
        ctx.add(new Glow(ctx.root, (t) => c.elrond.hand(t), (t) => kick(t - b.land + 0.26, 0.35, 0.2), 1.2, PALE));
      },
    },
    {
      id: 'plus',
      name: 'Rising pluses',
      blurb: "Faceted green pluses, the heal number's own sign made solid and outlined, pop out of each unit healed and float up round it. The plainest look: a plus can't be mistaken for a hit even in greyscale, at any distance.",
      build(ctx, _c, b) {
        b.apply(0.3);
        const material = new THREE.MeshStandardMaterial({ color: 0xc6ffc0, emissive: 0x3cc858, emissiveIntensity: 0.85, flatShading: true });
        const SMALL = 6;
        const q = new THREE.Quaternion();
        const spin = new THREE.Quaternion();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3();
        const toCamera = new THREE.Vector3();
        b.targets.forEach((u, ti) => {
          const pieces = new Outlined(ctx.root, PLUS, 1 + SMALL, material, { width: 0.2 });
          ctx.each((t) => {
            const home = u.position(t);
            toCamera.subVectors(ctx.camera.position, home).setY(0).normalize();
            pieces.place((i, out) => {
              if (i === 0) {
                // The big one: pops out in front of the chest, swells, rises and shrinks away.
                const age = t - b.land;
                const x = age / 0.95;
                if (x < 0 || x >= 1) return null;
                const pop = age < 0.12 ? easeOut(age / 0.12) * 1.3 : 1.3 - 0.3 * smooth((age - 0.12) / 0.12);
                const size = 0.34 * pop * (1 - easeIn((x - 0.7) / 0.3));
                p.copy(home).addScaledVector(toCamera, 0.38).setY(u.copy.chest + 0.15 + 0.45 * easeOut(x));
                q.copy(ctx.camera.quaternion).multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5 * Math.sin(age * 5)));
                return out.compose(p, q, s.setScalar(size));
              }
              const r = (k: number) => hash(i + ti * 13, k);
              const start = b.land + 0.05 + r(1) * 0.4;
              const x = (t - start) / (0.7 + 0.2 * r(2));
              if (x < 0 || x >= 1) return null;
              const a = (i / SMALL) * Math.PI * 2 + r(3);
              p.set(home.x + Math.cos(a) * 0.45, 0.25 + 0.6 * r(4) + 0.75 * easeOut(x), home.z + Math.sin(a) * 0.45);
              q.copy(ctx.camera.quaternion).multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 4 + i));
              const size = 0.2 * smooth(x / 0.15) * (1 - easeIn((x - 0.6) / 0.4));
              return out.compose(p, q, s.setScalar(size));
            });
          });
          u.tint = (t) => ({ colour: MINT, k: 0.5 * kick(t - b.land, 0.6, 0.15) });
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => 0.8 * kick(t - b.land, 0.35, 0.12), 1.3, MINT));
        });
      },
    },
    {
      id: 'imladris',
      name: 'Grace of Imladris',
      aaa: true,
      blurb: "AAA: a rune circle turns under Elrond as he gathers the light, which lights him green. Ribbons of light whip to each unit healed, a sigil blooms under it with a column of rising light, motes and green light on it and the ground, and its bar flares and fills.",
      build(ctx, c, b) {
        b.apply(0.45);
        const sigilMap = sigilTexture();
        const light0 = ctx.light(0);
        const light1 = ctx.light(1);
        // Elrond's circle and the light gathering in his hand.
        const circle = groundQuad(ctx.root, 1.9, additive(MINT, sigilMap));
        ctx.each((t) => {
          const k = t < b.land ? smooth((t - b.cast) / (b.land - b.cast)) : 1 - smooth((t - b.land) / 0.5);
          circle.visible = k > 0.001;
          const p = c.elrond.position(t);
          if (circle.visible) {
            circle.position.set(p.x, 0.035, p.z);
            circle.rotation.z = t * 0.9;
            circle.scale.setScalar(0.8 + 0.2 * k + 0.25 * kick(t - b.land, 0.4, 0.1));
            (circle.material as THREE.MeshBasicMaterial).opacity = 0.85 * k + 0.6 * kick(t - b.land, 0.4, 0.1);
          }
          if (t >= b.cast && t < b.land + 0.3) {
            light0.position.copy(c.elrond.hand(t)).y += 0.2;
            light0.color.setHex(MINT);
            light0.intensity = t < b.land ? 3.5 * smooth((t - b.cast) / (b.land - b.cast)) : 6 * (1 - (t - b.land) / 0.3);
          }
        });
        ctx.add(new Glow(ctx.root, (t) => c.elrond.hand(t), (t) => 1.3 * kick(t - b.land + 0.05, 0.35, 0.1), 2.2, PALE));
        ctx.add(new Burst(ctx.root, { count: 18, at: c.elrond.hand(b.land), start: b.land - 0.2, colour: PALE, size: [0.02, 0.05], speed: [2, 3.5], life: [0.25, 0.45], up: 0.6, glow: true, shard: true, seed: 31 }));

        const column = new THREE.CylinderGeometry(0.5, 0.62, 2.4, 32, 1, true);
        b.targets.forEach((u, ti) => {
          // The ribbon from Elrond's hand, along a curve that swings out to the side.
          const from = c.elrond.hand(b.land);
          const to = u.chest(b.land);
          const mid = from.clone().lerp(to, 0.5);
          const out = new THREE.Vector3().subVectors(to, from).cross(new THREE.Vector3(0, 1, 0)).normalize();
          mid.addScaledVector(out, ti === 0 ? 0.35 : -0.35).y += 0.75;
          const curve = new THREE.CatmullRomCurve3([from, mid, to]);
          const ribbonMaterial = streamMaterial(MINT);
          const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.055, 6), ribbonMaterial);
          ribbon.renderOrder = 7;
          ctx.root.add(ribbon);
          const ribbonGlow = glowSprite(ctx.root, PALE, { order: 8 });

          const sigil = groundQuad(ctx.root, 2, additive(MINT, sigilMap));
          const riseMaterial = risingMaterial();
          const rise = new THREE.Mesh(column, riseMaterial);
          rise.renderOrder = 6;
          ctx.root.add(rise);
          const MOTES = 18;
          const motes = Array.from({ length: MOTES }, () => glowSprite(ctx.root, 0xffffff, { order: 7 }));
          const flare = barSprite(ctx.root, PALE, glowMap());
          const light = ti === 0 ? light0 : light1;
          ctx.each((t) => {
            const p = u.position(t);
            // The ribbon: its head leaves the hand 0.2 s before the heal lands, its tail follows it in.
            const head = smooth((t - (b.land - 0.2)) / 0.2);
            const tail = smooth((t - (b.land - 0.06)) / 0.26);
            ribbon.visible = head > 0 && tail < 1;
            ribbonMaterial.uniforms.time!.value = t;
            ribbonMaterial.uniforms.head!.value = head;
            ribbonMaterial.uniforms.tail!.value = tail;
            ribbonGlow.visible = head > 0 && head < 1;
            if (ribbonGlow.visible) {
              ribbonGlow.position.copy(curve.getPoint(head));
              ribbonGlow.scale.setScalar(0.55);
              ribbonGlow.material.opacity = 1;
            }
            // The sigil and the column of rising light.
            const k = envelope(t, b.land, b.land + 1.35, 0.08, 0.6);
            sigil.visible = rise.visible = k > 0;
            if (k > 0) {
              const age = t - b.land;
              sigil.position.set(p.x, 0.04, p.z);
              sigil.rotation.z = -t * 1.2;
              sigil.scale.setScalar(0.55 + 0.45 * easeOut(age / 0.3));
              (sigil.material as THREE.MeshBasicMaterial).opacity = 0.9 * k + 0.8 * kick(age, 0.35, 0.1);
              rise.position.set(p.x, 1.2, p.z);
              rise.scale.set(0.85 + 0.15 * k, 0.4 + 0.6 * easeOut(age / 0.35), 0.85 + 0.15 * k);
              riseMaterial.uniforms.time!.value = t;
              riseMaterial.uniforms.opacity!.value = 1.1 * k + 1.2 * kick(age, 0.3, 0.1);
            }
            motes.forEach((m, i) => {
              const r = (n: number) => hash(i + ti * 41, n);
              const start = b.land + r(1) * 0.8;
              const x = (t - start) / (0.6 + 0.3 * r(2));
              m.visible = x >= 0 && x < 1;
              if (!m.visible) return;
              const a = r(3) * Math.PI * 2 + x * 3;
              const radius = 0.25 + 0.3 * r(4);
              m.position.set(p.x + Math.cos(a) * radius, 0.1 + 1.9 * easeOut(x) * (0.7 + 0.3 * r(5)), p.z + Math.sin(a) * radius);
              m.scale.setScalar(0.1 * (0.6 + 0.4 * r(6)) * (1 - easeIn((x - 0.6) / 0.4)));
              m.material.color.setHex(r(7) < 0.4 ? MINT : 0xffffff);
              m.material.opacity = 1;
            });
            // Light on the unit and the ground, and the bar flaring at its end as it fills.
            const lk = 7 * kick(t - b.land, 0.45, 0.08) + 2.2 * k;
            if (lk > 0.01 && t >= b.land) {
              light.position.set(p.x, 0.9, p.z);
              light.color.setHex(MINT);
              light.intensity = Math.max(light.intensity, lk);
            }
            const fk = envelope(t, b.land, b.land + 0.7, 0.04, 0.3);
            flare.visible = fk > 0;
            if (flare.visible) {
              barPoint(ctx, u, t, healthEnd(u, t), flare.position);
              flare.scale.set(0.55, 0.42, 1);
              flare.material.opacity = fk;
            }
          });
          u.tint = (t) => {
            const age = t - b.land;
            return { colour: MINT, k: 0.95 * kick(age, 0.5, 0.1) + 0.22 * envelope(t, b.land, b.land + 1.3, 0.1, 0.5) * (0.6 + 0.4 * Math.sin(t * 9)) };
          };
          ctx.add(new Glow(ctx.root, (t) => u.chest(t), (t) => 1.2 * kick(t - b.land, 0.4, 0.08), 2, PALE));
          ctx.add(new Burst(ctx.root, { count: 22, at: u.home.clone().setY(0.2), start: b.land, colour: PALE, size: [0.025, 0.06], speed: [1.2, 2.6], life: [0.5, 0.9], up: 3, gravity: -2.5, glow: true, shard: true, seed: 12 + ti }));
          ctx.add(new Ring(ctx.root, { at: u.home.clone().setY(0.045), start: b.land, seconds: 0.5, from: 0.3, to: 1.2, colour: MINT, opacity: 1, width: 0.08, blending: THREE.AdditiveBlending }));
        });
        ctx.screen(b.land, '#dcffe4', 0.1, 0.3);
      },
    },
  ],
});
