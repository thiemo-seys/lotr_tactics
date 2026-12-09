// Shields: Galadriel's Light of the Eldar shields Aragorn, two Orcs strike him, and the third blow
// breaks the shield and goes through. Today's look is a faint faceted shell that ripples when hit.

import * as THREE from 'three';
import { decision } from '../decision.js';
import { Burst, Glow, Ring, additive, canvasTexture, easeIn, easeOut, glowSprite, groundQuad, hash, kick, ringTexture, shellMaterial, smooth, through } from '../kit.js';
import { NUMBER_COLOURS, type Actor, type Ctx } from '../stage.js';
import { Shell } from '../../effects-study/fx.js';

type K = 'galadriel' | 'aragorn' | 'shagrat' | 'grishnakh';

interface Hit {
  /** When the blow lands. */
  readonly t: number;
  readonly from: Actor;
  /** How much shield is left after it, from 0 to 1 of what was given. */
  readonly left: number;
}

interface Beats {
  readonly cast: number;
  readonly release: number;
  /** When the shield lands on Aragorn. */
  readonly land: number;
  readonly hits: readonly Hit[];
  /** When the last blow breaks it. */
  readonly broke: number;
  /** The middle of the shell round Aragorn. */
  centre(t: number, out?: THREE.Vector3): THREE.Vector3;
  /** The way from the shell's middle to a blow's source, at a time. */
  towards(hit: Hit, out?: THREE.Vector3): THREE.Vector3;
  /** How much of the shield is left at `t`, from 1 as it lands to 0 as it breaks. */
  left(t: number): number;
  readonly radius: number;
  readonly colour: number;
}

const LIGHT = 0xe8f4ff;
const PALE = 0x9fd8ff;

/** The facets' shell, its faces lit one by one: each face's brightness is worked out each frame. */
class Facets {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly edges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  private readonly centroids: THREE.Vector3[] = [];
  private readonly colours: THREE.BufferAttribute;
  constructor(parent: THREE.Object3D, colour: number) {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const pos = geometry.attributes.position!;
    for (let i = 0; i < pos.count; i += 3) {
      const c = new THREE.Vector3();
      for (let k = 0; k < 3; k++) c.add(new THREE.Vector3().fromBufferAttribute(pos, i + k));
      this.centroids.push(c.normalize());
    }
    this.colours = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    geometry.setAttribute('color', this.colours);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.5, vertexColors: true, flatShading: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.renderOrder = this.edges.renderOrder = 6;
    parent.add(this.mesh, this.edges);
  }
  /** Lights each face by `light(direction of its middle)`. */
  light(f: (dir: THREE.Vector3, face: number) => number): void {
    this.centroids.forEach((dir, i) => {
      const k = f(dir, i);
      for (let v = 0; v < 3; v++) this.colours.setXYZ(i * 3 + v, k, k, k);
    });
    this.colours.needsUpdate = true;
  }
  place(centre: THREE.Vector3, scale: number, spin: number): void {
    for (const o of [this.mesh, this.edges]) {
      o.position.copy(centre);
      o.scale.setScalar(scale);
      o.rotation.set(0, spin, 0);
    }
  }
  show(visible: boolean): void {
    this.mesh.visible = this.edges.visible = visible;
  }
}

/** Runes drawn on a canvas, after the Elvish letters' strokes, for the runic rings. */
const RUNES = [
  'M6 18 C6 8, 12 4, 14 10 M14 10 C15 14, 18 14, 18 6',
  'M5 6 L12 18 L19 6 M9 12 L15 12',
  'M7 4 L7 20 M7 9 C13 5, 18 8, 12 13 M12 13 L18 20',
  'M5 16 C9 4, 15 4, 19 16 M12 8 L12 20',
];
function runeTexture(i: number): THREE.Texture {
  return canvasTexture(64, (g) => {
    g.scale(64 / 24, 64 / 24);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#fff';
    g.lineWidth = 2.2;
    g.stroke(new Path2D(RUNES[i % RUNES.length]!));
  });
}

/** Shards and a flash where a shell breaks: the shared end of most options. */
function shatter(ctx: Ctx, at: THREE.Vector3, t: number, colour: number, o: { count: number; flash: number; hex?: boolean }): void {
  ctx.add(new Burst(ctx.root, { count: o.count, at, start: t, colour, size: [0.05, 0.12], speed: [2.2, 4.5], life: [0.45, 0.85], up: 0.7, gravity: 7, glow: true, shard: true, seed: 3 }));
  ctx.add(new Glow(ctx.root, () => at, (x) => o.flash * kick(x - t, 0.3, 0.1), 2.4, colour));
  ctx.add(new Ring(ctx.root, { at: new THREE.Vector3(at.x, 0.04, at.z), start: t, seconds: 0.45, from: 0.3, to: 1.6, colour, opacity: 0.8, width: 0.08, blending: THREE.AdditiveBlending, sides: o.hex === true ? 6 : 48 }));
}

export default decision<Beats, K>({
  id: 'shield',
  title: 'Shields',
  today: 'A faint faceted shell that pops in and ripples a little when hit. At the game camera it barely shows, and nothing says how much shield is left or when it breaks.',
  scene: "Galadriel's Light of the Eldar shields Aragorn. Shagrat and Grishnákh strike him twice; the third blow breaks the shield and goes through.",
  units: {
    galadriel: { unit: 'galadriel', team: 'A', col: 2, row: 2 },
    aragorn: { unit: 'aragorn', team: 'A', col: 3, row: 3, hp: 0.8 },
    shagrat: { unit: 'shagrat', team: 'B', col: 3, row: 4 },
    grishnakh: { unit: 'grishnakh', team: 'B', col: 4, row: 4 },
  },
  duration: 4.4,

  base(ctx, c) {
    const cast = 0.3;
    const release = 0.8;
    const land = 0.9;
    c.galadriel.face = c.aragorn;
    c.aragorn.face = c.shagrat;
    c.shagrat.face = c.aragorn;
    c.grishnakh.face = c.aragorn;
    c.galadriel.play(cast, 'cast');
    c.galadriel.play(release + 0.5, 'idle');
    // The cast's gathering glow, as the game draws it.
    ctx.add(new Glow(ctx.root, (t) => c.galadriel.hand(t), (t) => (t >= cast && t < release + 0.1 ? Math.min(1, (t - cast) / (release - cast)) * (t < release ? 1 : 1 - (t - release) / 0.1) : 0), 1.4, LIGHT));
    c.aragorn.shield(land, 0.42);

    const strikes: { t: number; from: Actor }[] = [
      { t: 1.45, from: c.shagrat },
      { t: 2.25, from: c.grishnakh },
      { t: 3.05, from: c.shagrat },
    ];
    const hits: Hit[] = [];
    const per = 0.17;
    let shield = 0.42;
    for (const s of strikes) {
      const hitAt = s.t + 0.22;
      s.from.play(s.t, 'attack');
      s.from.play(s.t + 0.7, 'idle');
      c.aragorn.hit(hitAt, s.from.position(hitAt), 0.8);
      const absorbed = Math.min(shield, per);
      c.aragorn.damage(hitAt, per);
      shield -= absorbed;
      ctx.number(c.aragorn, hitAt, String(Math.round(absorbed * 1000)), NUMBER_COLOURS.absorbed, { drift: per > absorbed ? -0.2 : 0, offset: per > absorbed ? -0.3 : 0 });
      if (per > absorbed) ctx.number(c.aragorn, hitAt + 0.08, String(Math.round((per - absorbed) * 1000)), NUMBER_COLOURS.physical, { drift: 0.2, offset: 0.3 });
      hits.push({ t: hitAt, from: s.from, left: shield / 0.42 });
    }
    const broke = hits.at(-1)!.t;
    const radius = 0.82;
    return {
      cast,
      release,
      land,
      hits,
      broke,
      radius,
      colour: PALE,
      centre: (t, out = new THREE.Vector3()) => {
        c.aragorn.position(t, out);
        out.y += c.aragorn.copy.chest * 0.62;
        return out;
      },
      towards(hit, out = new THREE.Vector3()) {
        const centre = this.centre(hit.t);
        return hit.from.chest(hit.t, out).sub(centre).normalize();
      },
      left(t) {
        if (t < land) return 0;
        let left = 1;
        for (const h of hits) if (t >= h.t) left = h.left;
        return t >= broke ? 0 : left;
      },
    };
  },

  current: {
    id: 'today',
    name: 'Today',
    blurb: 'The game as it is.',
    build(ctx, c, b) {
      ctx.add(new Glow(ctx.root, (t) => c.aragorn.chest(t), (t) => kick(t - b.land, 0.18, 0.2), 1, 0xfff0d0));
      ctx.add(new Shell(ctx.root, { centre: () => b.centre(0), radius: b.radius, start: b.land, end: b.broke, colour: PALE, opacity: 0.035, edgeOpacity: 0.4, pop: 0.35, blending: THREE.AdditiveBlending, hits: b.hits.map((h) => h.t) }));
    },
  },

  options: [
    {
      id: 'facets',
      name: 'Crystal facets',
      blurb: 'Today\'s shell made to read: bright faceted edges that fill in as it lands, the faces nearest a blow flaring, dimmer as it wears down, and a shatter into shards when it breaks.',
      build(ctx, c, b) {
        const shell = new Facets(ctx.root, PALE);
        const centre = new THREE.Vector3();
        const dirs = b.hits.map((h) => b.towards(h));
        ctx.each((t) => {
          const live = t >= b.land && t < b.broke;
          shell.show(live);
          if (!live) return;
          const age = t - b.land;
          const grow = easeOut(age / 0.28);
          const spin = 0.5 * t + 3 * (1 - grow);
          shell.place(b.centre(t, centre), b.radius * (0.4 + 0.6 * grow) * (1 + 0.05 * kick(age, 0.4, 0.4)), spin);
          const left = b.left(t);
          // Faces light in a sweep from the bottom as it lands, then by the blows on them.
          const rot = new THREE.Matrix4().makeRotationY(-spin);
          shell.light((dir, face) => {
            const sweep = smooth((age * 3.2 - (dir.y + 1) * 0.5) * 2);
            let k = 0.35 + 0.45 * left;
            b.hits.forEach((h, i) => {
              const d = t - h.t;
              if (d < 0 || d > 0.45) return;
              const local = dirs[i]!.clone().applyMatrix4(rot);
              k += 2.6 * Math.max(0, dir.dot(local) - 0.35) * (1 - d / 0.45);
            });
            return k * sweep * (0.85 + 0.15 * hash(face, Math.floor(t * 6)));
          });
          shell.mesh.material.opacity = 0.22 + 0.12 * left;
          shell.edges.material.opacity = 0.55 + 0.45 * left;
        });
        ctx.add(new Glow(ctx.root, (t) => c.aragorn.chest(t), (t) => kick(t - b.land, 0.3, 0.15), 1.6, LIGHT));
        for (const h of b.hits.slice(0, -1)) ctx.add(new Burst(ctx.root, { count: 7, at: b.centre(h.t).addScaledVector(b.towards(h), b.radius), start: h.t, colour: PALE, size: [0.03, 0.06], speed: [1.5, 3], life: [0.2, 0.35], up: 0.3, glow: true, shard: true, towards: b.towards(h), spread: 1.2 }));
        shatter(ctx, b.centre(b.broke), b.broke, PALE, { count: 30, flash: 1 });
      },
    },
    {
      id: 'hex-ward',
      name: 'Hex ward',
      blurb: 'A dome of hex cells, the board\'s own shape, that rises from a hex on the ground. A blow sends a ripple through the cells; it breaks into falling hex flakes.',
      build(ctx, c, b) {
        const material = shellMaterial({ colour: PALE, core: 0xffffff, pattern: 'hex', rim: 2.4, body: 0.55 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), material);
        dome.renderOrder = 6;
        dome.visible = false;
        ctx.root.add(dome);
        const base = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 6, 1, Math.PI / 2), additive(PALE));
        base.rotation.x = -Math.PI / 2;
        base.renderOrder = 2;
        ctx.root.add(base);
        const fill = groundQuad(ctx.root, 1.8, additive(PALE, ringTexture(0.75, 0.3)));
        const rx = 0.78;
        const ry = 1.55;
        ctx.each((t) => {
          const live = t >= b.land && t < b.broke + 0.12;
          dome.visible = base.visible = fill.visible = live;
          if (!live) return;
          const p = c.aragorn.position(t);
          const age = t - b.land;
          const rise = easeOut(age / 0.3);
          dome.position.set(p.x, 0.01, p.z);
          dome.scale.set(rx, ry * rise, rx);
          base.position.set(p.x, 0.035, p.z);
          fill.position.set(p.x, 0.03, p.z);
          const left = b.left(Math.min(t, b.broke - 0.001));
          const u = material.uniforms;
          u.time.value = t;
          u.opacity.value = (0.55 + 0.45 * left) * (1 + 0.6 * kick(age, 0.3, 0.2));
          b.hits.forEach((h, i) => {
            const d = b.towards(h);
            u.hitDirs.value[i]!.set(d.x / rx, Math.max(0.15, d.y / ry), d.z / rx).normalize();
            u.hitAges.value[i] = t - h.t;
          });
          u.crack.value = t >= b.broke ? Math.min(1, (t - b.broke) / 0.1) : 0;
          base.material.opacity = 0.9 * (0.5 + 0.5 * left);
          (fill.material as THREE.MeshBasicMaterial).opacity = 0.25 * left + 0.4 * kick(age, 0.35, 0.15);
        });
        const at = b.centre(b.broke);
        ctx.add(new Burst(ctx.root, { count: 34, at, start: b.broke + 0.08, colour: PALE, size: [0.06, 0.12], speed: [1.2, 3], life: [0.6, 1], up: 0.9, gravity: 5, glow: true, seed: 9 }));
        ctx.add(new Ring(ctx.root, { at: new THREE.Vector3(at.x, 0.04, at.z), start: b.broke, seconds: 0.4, from: 0.5, to: 1.5, colour: PALE, opacity: 0.9, width: 0.07, blending: THREE.AdditiveBlending, sides: 6 }));
      },
    },
    {
      id: 'runic-rings',
      name: 'Runic rings',
      blurb: 'Three rings of Elvish runes circle the unit, one for each third of the shield. A blow breaks a ring off, so what is left reads at a glance; the last one snaps as it breaks.',
      build(ctx, c, b) {
        const tilts = [
          [0.35, 0],
          [-0.5, 1.1],
          [0.15, 2.2],
        ] as const;
        const ringMaterial = (i: number) => new THREE.MeshBasicMaterial({ color: i === 0 ? LIGHT : PALE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        const rings = tilts.map((_, i) => {
          const group = new THREE.Group();
          const torus = new THREE.Mesh(new THREE.TorusGeometry(0.62 - i * 0.04, 0.016, 5, 64), ringMaterial(i));
          torus.rotation.x = Math.PI / 2;
          group.add(torus);
          const glyphs: THREE.Sprite[] = [];
          for (let k = 0; k < 4; k++) {
            const s = glowSprite(group, LIGHT, { map: runeTexture(i + k), order: 7 });
            s.visible = true;
            glyphs.push(s);
          }
          ctx.root.add(group);
          return { group, torus, glyphs };
        });
        // Which hit takes off which ring: the first two hits each break one, the last breaks the last.
        const offAt = b.hits.map((h) => h.t);
        ctx.each((t) => {
          const centre = b.centre(t);
          const age = t - b.land;
          rings.forEach((r, i) => {
            const gone = offAt[i]!;
            const live = t >= b.land + i * 0.06 && t < gone + 0.25;
            r.group.visible = live;
            if (!live) return;
            const a = age - i * 0.06;
            const grow = easeOut(a / 0.35);
            const snap = t >= gone ? (t - gone) / 0.25 : 0;
            const [tilt, phase] = tilts[i]!;
            r.group.position.copy(centre).setY(centre.y + (i - 1) * 0.22);
            r.group.rotation.set(tilt, phase + t * (1.2 + i * 0.4) * (i % 2 === 0 ? 1 : -1) + (1 - grow) * 6, 0);
            r.group.scale.setScalar((0.2 + 0.8 * grow) * (1 + 0.6 * easeOut(snap)));
            const flare = b.hits.some((h) => t >= h.t && t < h.t + 0.2) ? 1.8 : 1;
            (r.torus.material as THREE.MeshBasicMaterial).opacity = (0.95 * flare) * (1 - snap);
            r.glyphs.forEach((g, k) => {
              const ga = (k / 4) * Math.PI * 2;
              g.position.set(Math.cos(ga) * 0.6, 0, Math.sin(ga) * 0.6);
              g.scale.setScalar(0.2 * grow);
              g.material.opacity = (0.7 + 0.3 * Math.sin(t * 5 + k)) * (1 - snap);
            });
          });
        });
        b.hits.forEach((h, i) => {
          const at = b.centre(h.t).setY(b.centre(h.t).y + (i - 1) * 0.22);
          ctx.add(new Burst(ctx.root, { count: i === 2 ? 26 : 14, at, start: h.t, colour: LIGHT, size: [0.03, 0.07], speed: [2, 4], life: [0.3, 0.6], up: 0.2, glow: true, shard: true, seed: 5 + i }));
        });
        ctx.add(new Glow(ctx.root, (t) => c.aragorn.chest(t), (t) => kick(t - b.land, 0.35, 0.15), 1.4, LIGHT));
        ctx.add(new Glow(ctx.root, () => b.centre(b.broke), (t) => kick(t - b.broke, 0.25, 0.1), 2, LIGHT));
      },
    },
    {
      id: 'starlight-veil',
      name: 'Starlight veil',
      blurb: 'A soft veil of Galadriel\'s starlight wraps the unit, motes of light rising in it. A blow scatters the motes on its side; fewer remain as it wears; it breaks in a falling shower of light.',
      build(ctx, c, b) {
        const veilTexture = canvasTexture(128, (g) => {
          const v = g.createLinearGradient(0, 0, 0, 128);
          v.addColorStop(0, 'rgba(255,255,255,0)');
          v.addColorStop(0.55, 'rgba(255,255,255,0.55)');
          v.addColorStop(1, 'rgba(255,255,255,1)');
          g.fillStyle = v;
          g.fillRect(0, 0, 128, 128);
        });
        const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.7, 32, 1, true), additive(LIGHT, veilTexture));
        veil.renderOrder = 6;
        veil.visible = false;
        ctx.root.add(veil);
        const pool = groundQuad(ctx.root, 2, additive(LIGHT, ringTexture(0.55, 0.45)));
        const MOTES = 36;
        const motes = Array.from({ length: MOTES }, () => glowSprite(ctx.root, 0xffffff, { order: 7 }));
        const dirs = b.hits.map((h) => b.towards(h));
        ctx.each((t) => {
          const p = c.aragorn.position(t);
          const live = t >= b.land && t < b.broke;
          const age = t - b.land;
          const grow = easeOut(age / 0.4);
          const left = b.left(Math.min(t, b.broke - 0.001));
          veil.visible = pool.visible = live;
          if (live) {
            veil.position.set(p.x, 0.85, p.z);
            veil.scale.set(1, grow, 1);
            veil.material.opacity = (0.16 + 0.12 * left) * (1 + 1.2 * kick(age, 0.4, 0.2)) + b.hits.reduce((s, h) => s + 0.35 * kick(t - h.t, 0.25, 0.1), 0);
            pool.position.set(p.x, 0.03, p.z);
            (pool.material as THREE.MeshBasicMaterial).opacity = 0.35 * left + 0.3 * kick(age, 0.4, 0.2);
          }
          motes.forEach((m, i) => {
            const r = (k: number) => hash(i, k);
            const a0 = r(1) * Math.PI * 2;
            const dir = new THREE.Vector3(Math.cos(a0 + t * 0.9), 0, Math.sin(a0 + t * 0.9));
            // A mote goes when a blow lands on its side, or as the shield wears, or as it breaks.
            let gone = Infinity;
            b.hits.forEach((h, k) => {
              const side = dir.dot(new THREE.Vector3(dirs[k]!.x, 0, dirs[k]!.z).normalize());
              if (k < 2 && side > 0.3 && r(5) < 0.8 && h.t < gone) gone = h.t;
            });
            if (i / MOTES > 0.4 + 0.6 * b.left(b.hits[1]!.t)) gone = Math.min(gone, b.hits[1]!.t);
            gone = Math.min(gone, b.broke);
            const y = ((r(2) + t * (0.25 + 0.2 * r(3))) % 1) * 1.6 + 0.1;
            const radius = 0.5 + 0.15 * r(4);
            const spawn = b.land + r(6) * 0.3;
            if (t < spawn || t > gone + 0.6) {
              m.visible = false;
              return;
            }
            m.visible = true;
            const out = t > gone ? t - gone : 0;
            m.position.set(p.x + dir.x * (radius + out * 2.2), y - out * out * 3 + out * 0.6, p.z + dir.z * (radius + out * 2.2));
            m.scale.setScalar((0.09 + 0.05 * r(7)) * (out > 0 ? 1 - out / 0.6 : 1) * (0.7 + 0.3 * Math.sin(t * 7 + i)));
            m.material.opacity = 0.9;
          });
        });
        ctx.add(new Glow(ctx.root, (t) => c.aragorn.chest(t), (t) => kick(t - b.land, 0.4, 0.15), 1.6, LIGHT));
        ctx.add(new Glow(ctx.root, () => b.centre(b.broke), (t) => kick(t - b.broke, 0.3, 0.1), 2.2, LIGHT));
      },
    },
    {
      id: 'aegis',
      name: 'Aegis of light',
      aaa: true,
      blurb: 'AAA: a living energy shell with flowing light in it and a bright rim. A column of light drops it on, blows ripple out across it from where they strike with sparks and light on the unit, it cracks as it wears, and it shatters with a flash, a hit-stop and a shake.',
      build(ctx, c, b) {
        const outer = shellMaterial({ colour: PALE, core: 0xffffff, pattern: 'noise', rim: 2.0, body: 0.5 });
        const inner = shellMaterial({ colour: 0x6fb8ff, core: LIGHT, pattern: 'hex', rim: 3.0, body: 0.18 });
        const sphere = new THREE.SphereGeometry(1, 64, 40);
        const shellOut = new THREE.Mesh(sphere, outer);
        const shellIn = new THREE.Mesh(sphere, inner);
        shellOut.renderOrder = 7;
        shellIn.renderOrder = 6;
        ctx.root.add(shellOut, shellIn);
        const pool = groundQuad(ctx.root, 2.4, additive(PALE, ringTexture(0.62, 0.22)));
        const halo = groundQuad(ctx.root, 2.4, additive(0xffffff, ringTexture(0.2, 0.55)));
        // The column of light that drops the shield on.
        const columnTexture = canvasTexture(64, (g) => {
          const h = g.createLinearGradient(0, 0, 64, 0);
          h.addColorStop(0, 'rgba(255,255,255,0)');
          h.addColorStop(0.5, 'rgba(255,255,255,1)');
          h.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = h;
          g.fillRect(0, 0, 64, 64);
        });
        const column = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 5, 24, 1, true), additive(LIGHT, columnTexture));
        column.renderOrder = 8;
        ctx.root.add(column);
        const light = ctx.light(0);
        const dirs = b.hits.map((h) => b.towards(h));
        const pop = (x: number) => (x < 0 ? 0 : x >= 1 ? 1 : 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2);
        ctx.each((t) => {
          const centre = b.centre(t);
          const p = c.aragorn.position(t);
          const breaking = t >= b.broke && t < b.broke + 0.1;
          const live = (t >= b.land && t < b.broke) || breaking;
          shellOut.visible = shellIn.visible = pool.visible = halo.visible = live;
          const age = t - b.land;
          const left = b.left(Math.min(t, b.broke - 0.001));
          if (live) {
            const scale = b.radius * (0.2 + 0.8 * pop(age / 0.32)) * (breaking ? 1 + 0.15 * (t - b.broke) / 0.1 : 1);
            shellOut.position.copy(centre);
            shellOut.scale.setScalar(scale);
            shellIn.position.copy(centre);
            shellIn.scale.setScalar(scale * 0.93);
            // Flickers once it is low.
            const flicker = left < 0.5 && left > 0 ? 0.75 + 0.25 * Math.sin(t * 43) * Math.sin(t * 17) : 1;
            for (const [m, k] of [
              [outer, 0.9],
              [inner, 0.6],
            ] as const) {
              const u = m.uniforms;
              u.time.value = t;
              u.opacity.value = k * (0.6 + 0.4 * left) * flicker * (1 + 1.5 * kick(age, 0.35, 0.15));
              b.hits.forEach((h, i) => {
                u.hitDirs.value[i]!.copy(dirs[i]!);
                u.hitAges.value[i] = t - h.t;
              });
              u.crack.value = breaking ? 1 : 0.45 * (1 - left);
            }
            pool.position.set(p.x, 0.03, p.z);
            halo.position.set(p.x, 0.032, p.z);
            (pool.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.25 * left;
            (halo.material as THREE.MeshBasicMaterial).opacity = 0.25 * left + b.hits.reduce((s, h) => s + 0.6 * kick(t - h.t, 0.3, 0.1), 0);
          }
          // The column, from just before the shield lands.
          const cx = through(t, b.land - 0.12, 0.6);
          column.visible = cx >= 0;
          if (cx >= 0) {
            column.position.set(p.x, 2.5 + 3 * (1 - easeOut(cx * 3)), p.z);
            column.scale.set(1 - 0.7 * easeIn(cx), 1, 1 - 0.7 * easeIn(cx));
            column.material.opacity = 0.9 * (1 - easeIn(cx));
          }
          // Light on the unit and the ground: a glow while it lasts, a flare on each blow and as it breaks.
          let k = live ? 0.6 + 0.6 * left : 0;
          k += 6 * kick(age, 0.4, 0.1);
          for (const h of b.hits) k += 5 * kick(t - h.t, 0.3, 0.08);
          if (k > 0.01) {
            light.position.copy(centre).setY(centre.y + 0.4);
            light.color.setHex(PALE);
            light.intensity = Math.max(light.intensity, k);
          }
        });
        // Sparks spiralling in as it lands, and a ring on the ground.
        ctx.add(new Burst(ctx.root, { count: 22, at: b.centre(b.land), start: b.land, colour: LIGHT, size: [0.03, 0.06], speed: [2.5, 4], life: [0.35, 0.6], up: 0.5, glow: true, shard: true, seed: 2 }));
        ctx.add(new Ring(ctx.root, { at: b.centre(b.land).setY(0.04), start: b.land, seconds: 0.5, from: 0.3, to: 1.5, colour: PALE, opacity: 0.9, width: 0.06, blending: THREE.AdditiveBlending }));
        ctx.screen(b.land, '#cfe6ff', 0.12, 0.25);
        // Each blow: sparks off the shell where it strikes, a small hit-stop and shake.
        b.hits.slice(0, -1).forEach((h, i) => {
          const at = b.centre(h.t).addScaledVector(dirs[i]!, b.radius);
          ctx.add(new Burst(ctx.root, { count: 16, at, start: h.t, colour: 0xffffff, size: [0.02, 0.05], speed: [2.5, 5], life: [0.2, 0.4], up: 0.3, glow: true, shard: true, towards: dirs[i]!, spread: 0.9, seed: 11 + i }));
          ctx.add(new Glow(ctx.root, () => at, (t) => kick(t - h.t, 0.2, 0.1), 1.1, 0xffffff));
          ctx.stop(h.t, 0.05);
          ctx.shake(h.t, 0.03);
        });
        // The break.
        const at = b.centre(b.broke);
        ctx.add(new Burst(ctx.root, { count: 48, at, start: b.broke + 0.1, colour: PALE, size: [0.05, 0.14], speed: [2.5, 5.5], life: [0.5, 1], up: 0.6, gravity: 8, glow: true, shard: true, seed: 21 }));
        ctx.add(new Burst(ctx.root, { count: 30, at, start: b.broke + 0.1, colour: 0xffffff, size: [0.02, 0.04], speed: [3, 6], life: [0.25, 0.5], up: 0.4, glow: true, seed: 22 }));
        ctx.add(new Glow(ctx.root, () => at, (t) => 1.4 * kick(t - b.broke - 0.1, 0.35, 0.08), 3.2, 0xffffff));
        ctx.add(new Ring(ctx.root, { at: at.clone().setY(0.04), start: b.broke + 0.1, seconds: 0.5, from: 0.4, to: 2.2, colour: PALE, opacity: 1, width: 0.05, blending: THREE.AdditiveBlending }));
        ctx.stop(b.broke + 0.1, 0.09);
        ctx.shake(b.broke + 0.1, 0.09);
        ctx.screen(b.broke + 0.1, '#dff0ff', 0.2, 0.3);
      },
    },
  ],
});

