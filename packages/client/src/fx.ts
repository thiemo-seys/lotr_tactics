// Draws the effects effects.ts says are live (docs/viewer-spec.md section 5, Effects): the punchy
// style, ported from the study in art/effects-study/ (fx.ts there). Each kind of piece is one
// instanced mesh made once, with its material, so a frame draws a few meshes whatever is on screen,
// the first effect of a kind compiles no new shader (the scene compiles them all as it starts, with
// the two point lights the effects light the ground with already in it), and a frame allocates
// nothing: each frame fills the instances afresh from the effects' lists.

import { TICKS_PER_SECOND, type Team } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TEAM_HALVES,
  easeIn,
  easeOut,
  hash,
  kick,
  smooth,
  sweepLight,
  type ColumnState,
  type Effects,
  type GiftRingState,
  type MarkState,
  type MissileState,
  type StunState,
  type SweepState,
  type ThrownState,
  type Vec3Out,
} from './effects.js';
import { BOARD_EXTENT, type Point } from './layout.js';
import { EFFECTS, GIFT_FX, STAR_UP, type ShotLook } from './look.js';
import type { MutablePoint, Playback } from './playback.js';
import { shardShare, type StarUp, type StarUpFrame } from './starup.js';

const T = TICKS_PER_SECOND;

/** What the effects need to know of the units the scene draws, by their id in the fight. */
export interface FxUnits {
  /** How many units the fight has had so far. */
  count(): number;
  /** The height of its chest, which projectiles leave from and strike, and sparks burst at. */
  chest(unit: number): number;
  /**
   * Where its shot leaves its bow, for an archer's model: across the ground from where it stands, in
   * `out.x` and `out.z`, and the height in `out.y`. Whether it has one; if not, shots leave its chest.
   */
  bow(unit: number, out: Vec3Out): boolean;
  /**
   * Where its ranged basic attack's shot leaves, its model's muzzle or else its bow, in the same way
   * as `bow`. Whether it has one; if not, shots leave ahead of its chest.
   */
  muzzle(unit: number, out: Vec3Out): boolean;
  /** How its ranged basic attacks look. */
  shot(unit: number): ShotLook;
  /** The way it faces, as an angle about the vertical. */
  facing(unit: number): number;
  /** Its livery colour, for its shards. */
  livery(unit: number): number;
  /** Its team. */
  team(unit: number): Team;
  /** How long after its death it starts to break up, in seconds (animation.ts, sinkDelay). */
  breakDelay(unit: number): number;
  /** Whether it has a shield now, from `combat.state`, so a shield used up is gone. */
  shielded(unit: number): boolean;
  /** How far its shell ripples now (effects.ts, hitInto). */
  ripple(unit: number): number;
}

/**
 * A star-up to draw (docs/viewer-spec.md section 4, Star-up; starup.ts): how far through it is, and
 * where its pieces are, in the scene's own frame, not the fight's turned one. The scene fills it in.
 */
export interface StarUpPieces {
  readonly starUp: StarUp;
  readonly frame: StarUpFrame;
  /** Whether its kept copy is on screen, which its pieces gather into and burst from. */
  shown: boolean;
  /** Whether the scene has worked out `sources`, which it does once, as the kept copy is first on screen. */
  placed: boolean;
  /** Where the kept copy stands, and the height of its chest. */
  x: number;
  z: number;
  chest: number;
  /** Where each spent copy's shards set off from: x, y and z for each, in the order of its spent copies. */
  readonly sources: Float32Array;
}

/**
 * One kind of piece: an instanced mesh whose instances are filled afresh each frame. With `alpha`,
 * each instance has its own opacity too, for pieces painted over the ground rather than added to it,
 * such as the side-coloured edges, which light added to pale stone would wash out.
 */
class Layer {
  readonly mesh: THREE.InstancedMesh;
  private readonly alpha: THREE.InstancedBufferAttribute | null;
  private count = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    readonly capacity: number,
    renderOrder = 0,
    alpha = false,
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    // Its instance colours exist from the start, so its shader is the one compiled for it.
    this.mesh.setColorAt(0, WHITE);
    this.mesh.count = 0;
    this.mesh.visible = false;
    if (alpha) {
      this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
      geometry.setAttribute('instanceAlpha', this.alpha);
      withInstanceAlpha(material);
    } else {
      this.alpha = null;
    }
  }

  begin(): void {
    this.count = 0;
  }

  /** Adds an instance, if there is room: drawn with `matrix`, in `colour`, and for a layer with alpha at `opacity`. */
  put(matrix: THREE.Matrix4, colour: THREE.Color, opacity = 1): void {
    if (this.count >= this.capacity) return;
    this.mesh.setMatrixAt(this.count, matrix);
    this.mesh.setColorAt(this.count, colour);
    this.alpha?.setX(this.count, opacity);
    this.count++;
  }

  end(): void {
    const { mesh, count, alpha } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.clearUpdateRanges();
    mesh.instanceColor!.addUpdateRange(0, count * 3);
    mesh.instanceColor!.needsUpdate = true;
    if (alpha !== null) {
      alpha.clearUpdateRanges();
      alpha.addUpdateRange(0, count);
      alpha.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

const WHITE = new THREE.Color(0xffffff);
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * Gives a basic material an opacity per instance, from the geometry's `instanceAlpha`: a small change
 * to its shader, with a cache key of its own, compiled once as the scene starts like the rest.
 */
function withInstanceAlpha(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float instanceAlpha;\nvarying float vInstanceAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceAlpha = instanceAlpha;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceAlpha;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= vInstanceAlpha;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'instance-alpha';
}

/**
 * Fades a material out across the board's edge, over EFFECTS.shockwave.edgeFade, so a ring round an
 * area near a corner stops at the board rather than running over the arena. Its instances are placed
 * in the board's own frame (the group's), which is what the fade reads.
 */
function withBoardFade(material: THREE.Material): void {
  const f = (n: number): string => n.toFixed(4);
  const fade = EFFECTS.shockwave.edgeFade / 2;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBoard;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvec4 boardPosition = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nboardPosition = instanceMatrix * boardPosition;\n#endif\nvBoard = boardPosition.xz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBoard;')
      .replace(
        '#include <opaque_fragment>',
        `vec2 pastBoard = abs(vBoard) - vec2(${f(BOARD_EXTENT.x)}, ${f(BOARD_EXTENT.z)});\ndiffuseColor.a *= 1.0 - smoothstep(${f(-fade)}, ${f(fade)}, max(pastBoard.x, pastBoard.y));\n#include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'board-fade';
}

/** Painted over what is behind, faded by instance: unlit, not writing depth. */
function paint(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options });
}

/** Light on: additive, unlit, not writing depth, as glows and flashes are. */
function light(options: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...options });
}

/** Darkening the ground by a colour: white leaves it as it is (premultiplied, so three.js allows MultiplyBlending). */
function shade(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false });
}

/** Faceted and lit like the models, coloured by instance. */
function faceted(options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.75, metalness: 0, ...options });
}

/** A geometry lying on the ground, from one drawn in the xy plane. */
function flatOn(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  return geometry.rotateX(-Math.PI / 2);
}

/** A soft round spot, for glows, built in code so it needs no image or canvas. */
function glowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      // As the study's gradient: bright at the heart, a soft falloff, nothing at the edge.
      const a = r >= 1 ? 0 : r < 0.25 ? 1 - r : r < 0.6 ? 0.75 - ((r - 0.25) / 0.35) * 0.57 : 0.18 * (1 - (r - 0.6) / 0.4);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** An arrow along +z, its tip at the origin's front: shaft, a metal head and fletching, in vertex colours. */
function arrowGeometry(): THREE.BufferGeometry {
  const part = (geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry => {
    const g = geometry.toNonIndexed();
    const c = new THREE.Color(colour);
    const colours = new Float32Array(g.attributes.position!.count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    return g;
  };
  const shaft = new THREE.CylinderGeometry(0.022, 0.022, 0.7, 4).rotateX(Math.PI / 2);
  const head = new THREE.ConeGeometry(0.06, 0.16, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42);
  const fletch = new THREE.BoxGeometry(0.12, 0.006, 0.16).translate(0, 0, -0.3);
  const fletch2 = new THREE.BoxGeometry(0.006, 0.12, 0.16).translate(0, 0, -0.3);
  const merged = mergeGeometries([part(shaft, 0x6b4a2e), part(head, 0xffe08a), part(fletch, 0xe8e0d0), part(fletch2, 0xe8e0d0)])!;
  merged.computeVertexNormals();
  return merged;
}

/** A five-pointed star, centred, for stunned units. */
function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.175);
}

/** A shield's faceted shell's edges, as thin prisms, so they read thicker than a line and can be instanced. */
function shellEdgeGeometry(): THREE.BufferGeometry {
  const edges = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
  const position = edges.attributes.position!;
  const parts: THREE.BufferGeometry[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  for (let i = 0; i < position.count; i += 2) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    const length = a.distanceTo(b);
    const prism = new THREE.CylinderGeometry(0.018, 0.018, length, 3, 1, true);
    q.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    prism.applyMatrix4(m);
    prism.deleteAttribute('uv');
    parts.push(prism);
  }
  return mergeGeometries(parts)!;
}

/**
 * Colours a geometry's vertices from 1 to 0 along an axis, from `from` to `to` on it, for pieces of
 * light that fade along their length; the instance's colour multiplies it.
 */
function fading(geometry: THREE.BufferGeometry, axis: 'x' | 'y', from: number, to: number): THREE.BufferGeometry {
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const v = axis === 'x' ? position.getX(i) : position.getY(i);
    const k = Math.max(0, Math.min(1, (v - to) / (from - to)));
    colours[3 * i] = colours[3 * i + 1] = colours[3 * i + 2] = k * k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** How many pieces of each kind can be on screen at once; more are left out. */
const CAPACITY = {
  glows: 320,
  sparks: 900,
  marks: 240,
  edges: 200,
  rings: 40,
  scorches: 8,
  lines: 64,
  streaks: 64,
  arrows: 96,
  orbs: 32,
  darts: 48,
  stones: 40,
  stars: 72,
  shells: 24,
  shards: 480,
  dust: 160,
  ribbons: 64,
  hexRings: 16,
  sweeps: 4,
  giftRings: 40,
  giftShards: 400,
  columns: 40,
  hornRings: 12,
  seals: 24,
} as const;

/** How many glowing copies trail a fireball or bolt, and how far apart they are in ticks. */
const TRAIL = { fireball: 16, bolt: 8, stone: 5 } as const;
const TRAIL_GAP = 0.55;

/** How many segments a charge's ribbon is drawn in. */
const RIBBON_SEGMENTS = 14;

/** The ground, for marks and rings: just above the tiles' tops, in the order they stack. */
const GROUND = { scorch: 0.022, mark: 0.03, ring: 0.045, status: 0.04 } as const;

export class FxView {
  /** Everything the effects draw, turned with the fight's layer (scene.ts). */
  readonly group = new THREE.Group();
  /** Two point lights, in the scene from the start: a caster's gathering glow, and an impact's flare. */
  readonly lights = [new THREE.PointLight(0xffffff, 0, 7, 1.6), new THREE.PointLight(0xffffff, 0, 9, 1.6)] as const;
  private readonly glows: Layer;
  private readonly sparks: Layer;
  private readonly marks: Layer;
  private readonly edges: Layer;
  private readonly rings: Layer;
  private readonly scorches: Layer;
  private readonly lines: Layer;
  private readonly sideLines: Layer;
  private readonly streakEdges: Layer;
  private readonly streaks: Layer;
  private readonly arrows: Layer;
  private readonly orbs: Layer;
  private readonly darts: Layer;
  private readonly stones: Layer;
  private readonly stars: Layer;
  private readonly shellFills: Layer;
  private readonly shellEdges: Layer;
  private readonly shards: Layer;
  private readonly dust: Layer;
  private readonly ribbons: Layer;
  /** Hex-shaped rings on the ground, for star-ups. */
  private readonly hexRings: Layer;
  // Gifts at tick 0 (docs/viewer-spec.md section 5, Effects, Gifts).
  /** Stat Gifts' bands of light across a team's half, bright at the head. */
  private readonly sweeps: Layer;
  /** Twelve-sided rings at the feet of the units stat Gifts reached: a bright core over a painted edge. */
  private readonly giftRings: Layer;
  private readonly giftRingEdges: Layer;
  /** Mana Gifts' fireworks: faceted shards streaking out over a unit's head. */
  private readonly giftShards: Layer;
  /** Light of Valinor's hexagonal columns, fading towards the top. */
  private readonly columns: Layer;
  /** The Horn's faceted rings on the ground, and the low walls over them, fading upwards. */
  private readonly hornRings: Layer;
  private readonly hornWalls: Layer;
  /** A silenced unit's eight-sided seal over its head (docs/viewer-spec.md section 5, Statuses). */
  private readonly seals: Layer;
  private readonly layers: Layer[];

  // Scratch, so a frame allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly look = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly billboard = new THREE.Quaternion();
  /** From the scene's frame into the group's, which turns with the fight: for star-ups, placed in the scene's. */
  private readonly unturn = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly p3 = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly colour = new THREE.Color();
  private readonly tint = new THREE.Color();
  private readonly hsl = { h: 0, s: 0, l: 0 };
  private readonly at: MutablePoint = { x: 0, z: 0 };
  private readonly mark: MarkState = { fill: 0, edge: 0 };
  private readonly flight: MissileState = { fromX: 0, fromZ: 0, toX: 0, toZ: 0, share: 0 };
  /** Where an archer's ability arrows and aim lines leave its bow (FxUnits.bow). */
  private readonly bow: Vec3Out = { x: 0, y: 0, z: 0 };
  /** Where a basic attack's shot leaves (FxUnits.muzzle). */
  private readonly muzzle: Vec3Out = { x: 0, y: 0, z: 0 };
  /** A shot's start and colour, for its trail. */
  private readonly shotTrail = { start: 0, colour: 0 };
  private readonly stun: StunState = { age: 0, left: 0 };
  private readonly sweep: SweepState = { head: 0, dir: 1, speed: 0, strength: 0 };
  private readonly giftRing: GiftRingState = { size: 0, strength: 0 };
  private readonly column: ColumnState = { bottom: 0, width: 1, strength: 0, landing: -1 };
  private readonly preyRing = { grow: 0, pulse: 0 };
  private readonly flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
  /** The side drawn as the near one, whose edges are blue (EFFECTS.sides). */
  side: Team = 'A';
  private drawn = false;

  constructor() {
    const glowMap = glowTexture();
    const disc = new THREE.PlaneGeometry(1, 1);
    this.glows = new Layer(disc, light({ map: glowMap }), CAPACITY.glows, 5);
    this.sparks = new Layer(new THREE.IcosahedronGeometry(1, 0), light(), CAPACITY.sparks, 4);
    this.marks = new Layer(flatOn(new THREE.CircleGeometry(0.84, 6, Math.PI / 2)), light(), CAPACITY.marks, 1);
    // Edges in the sides' colours and rings under units are painted, so they read on pale stone.
    this.edges = new Layer(flatOn(new THREE.RingGeometry(0.76, 0.88, 6, 1, Math.PI / 2)), paint(), CAPACITY.edges, 1, true);
    const ringMaterial = light({ side: THREE.DoubleSide });
    withBoardFade(ringMaterial);
    this.rings = new Layer(flatOn(new THREE.RingGeometry(1 - EFFECTS.shockwave.width, 1, 64)), ringMaterial, CAPACITY.rings, 2);
    this.scorches = new Layer(flatOn(new THREE.CircleGeometry(1, 9)), shade(), CAPACITY.scorches, 1);
    this.lines = new Layer(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), light(), CAPACITY.lines, 3);
    this.sideLines = new Layer(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), paint(), CAPACITY.lines, 3, true);
    // A streak's painted edge, then its bright core over it.
    this.streakEdges = new Layer(new THREE.CylinderGeometry(1, 0.15, 1, 6, 1, true), paint(), CAPACITY.streaks, 3, true);
    this.streaks = new Layer(new THREE.CylinderGeometry(1, 0.15, 1, 6, 1, true), light(), CAPACITY.streaks, 4);
    this.arrows = new Layer(arrowGeometry(), faceted({ vertexColors: true, emissive: 0x3a2400 }), CAPACITY.arrows);
    this.orbs = new Layer(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), CAPACITY.orbs);
    // A bolt of light: a faceted shard along +z, stretched as it is drawn.
    this.darts = new Layer(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), CAPACITY.darts);
    this.stones = new Layer(new THREE.DodecahedronGeometry(1, 0), faceted(), CAPACITY.stones);
    this.stars = new Layer(starGeometry(), faceted({ color: EFFECTS.stun.colour, emissive: EFFECTS.stun.colour, emissiveIntensity: 0.9 }), CAPACITY.stars);
    this.shellFills = new Layer(new THREE.IcosahedronGeometry(1, 1), light({ side: THREE.DoubleSide }), CAPACITY.shells, 6);
    this.shellEdges = new Layer(shellEdgeGeometry(), light(), CAPACITY.shells, 6);
    this.shards = new Layer(new THREE.TetrahedronGeometry(1, 0), faceted(), CAPACITY.shards);
    this.dust = new Layer(new THREE.IcosahedronGeometry(1, 0), faceted({ transparent: true, opacity: 0.35, depthWrite: false }), CAPACITY.dust, 2);
    this.ribbons = new Layer(flatOn(new THREE.PlaneGeometry(1, 1)), light({ side: THREE.DoubleSide }), CAPACITY.ribbons, 3);
    // Its corners towards ±z, as the board's hexes have them.
    this.hexRings = new Layer(flatOn(new THREE.RingGeometry(0.84, 1, 6, 1, Math.PI / 2)), light({ side: THREE.DoubleSide }), CAPACITY.hexRings, 2);
    // Gifts. The band, and the Horn's rings and walls, stop at the board's edge, as shockwaves do.
    const sweepMaterial = light({ side: THREE.DoubleSide, vertexColors: true });
    withBoardFade(sweepMaterial);
    this.sweeps = new Layer(fading(flatOn(new THREE.PlaneGeometry(1, 1, 8, 1)), 'x', 0.5, -0.5), sweepMaterial, CAPACITY.sweeps, 1);
    const ring = GIFT_FX.ring;
    this.giftRingEdges = new Layer(flatOn(new THREE.RingGeometry(0.84 - ring.edge, 1 + ring.edge, 12)), paint(), CAPACITY.giftRings, 2, true);
    this.giftRings = new Layer(flatOn(new THREE.RingGeometry(0.84, 1, 12)), light({ side: THREE.DoubleSide }), CAPACITY.giftRings, 2);
    this.giftShards = new Layer(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), CAPACITY.giftShards);
    this.columns = new Layer(fading(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0), 'y', 0, 1), light({ side: THREE.DoubleSide, vertexColors: true }), CAPACITY.columns, 5);
    const hornMaterial = light({ side: THREE.DoubleSide });
    withBoardFade(hornMaterial);
    this.hornRings = new Layer(flatOn(new THREE.RingGeometry(1 - GIFT_FX.horn.width, 1, 24)), hornMaterial, CAPACITY.hornRings, 2);
    const wallMaterial = light({ side: THREE.DoubleSide, vertexColors: true });
    withBoardFade(wallMaterial);
    this.hornWalls = new Layer(fading(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), 'y', 0, 1), wallMaterial, CAPACITY.hornRings, 2);
    this.seals = new Layer(flatOn(new THREE.RingGeometry(0.62, 1, 8, 1)), paint({ side: THREE.DoubleSide }), CAPACITY.seals, 5, true);
    this.layers = [
      this.glows,
      this.sparks,
      this.marks,
      this.edges,
      this.rings,
      this.scorches,
      this.lines,
      this.sideLines,
      this.streakEdges,
      this.streaks,
      this.arrows,
      this.orbs,
      this.darts,
      this.stones,
      this.stars,
      this.shellFills,
      this.shellEdges,
      this.shards,
      this.dust,
      this.ribbons,
      this.hexRings,
      this.sweeps,
      this.giftRingEdges,
      this.giftRings,
      this.giftShards,
      this.columns,
      this.hornRings,
      this.hornWalls,
      this.seals,
    ];
    for (const layer of this.layers) this.group.add(layer.mesh);
  }

  /** Every mesh of the effects, all of them, for compiling their shaders before the first is drawn. */
  get meshes(): readonly THREE.Object3D[] {
    return this.layers.map((layer) => layer.mesh);
  }

  /** Draws nothing, as when no fight is shown. Whether that changed what is on screen. */
  hide(): boolean {
    if (!this.drawn) return false;
    for (const layer of this.layers) {
      layer.begin();
      layer.end();
    }
    this.lights[0].intensity = 0;
    this.lights[1].intensity = 0;
    this.drawn = false;
    return true;
  }

  /** Starts a frame: every layer empty, and the lights out. Then `drawFight` and `drawStarUps` fill them, and `end`. */
  begin(camera: THREE.Camera): void {
    this.drawn = true;
    // Billboards face the camera from inside the turned group.
    this.unturn.copy(this.group.quaternion).invert();
    this.billboard.copy(this.unturn).multiply(camera.quaternion);
    for (let i = 0; i < this.layers.length; i++) this.layers[i]!.begin();
    this.lights[0].intensity = 0;
    this.lights[1].intensity = 0;
  }

  /** Ends a frame, sending what the layers hold to the GPU. */
  end(): void {
    for (let i = 0; i < this.layers.length; i++) this.layers[i]!.end();
  }

  /** Fills the layers from the fight's effects live at the playback's display time. */
  drawFight(fx: Effects, playback: Playback, units: FxUnits): void {
    const time = playback.time;
    this.drawGathers(fx, playback, units, time);
    this.drawMarks(fx, time);
    this.drawAimLines(fx, playback, units, time);
    this.drawMissiles(fx, units, time);
    this.drawShots(playback, units, time);
    this.drawRibbons(fx, playback, units, time);
    this.drawDisplacements(fx, playback, units, time);
    this.drawBursts(fx, playback, units, time);
    this.drawFizzles(fx, playback, units, time);
    this.drawGround(fx, playback, time);
    this.drawStatuses(fx, playback, units, time);
    this.drawShards(fx, playback, units, time);
    this.drawGifts(fx, playback, units, time);
  }

  /**
   * Fills the layers with a Captain's file in planning (docs/viewer-spec.md section 5, The Captain's
   * file): its hexes on the half on screen, lit faintly in their own colour, under the drop marker.
   * `points` are their centres in the scene's frame.
   */
  drawFile(points: readonly Point[]): void {
    const { file } = EFFECTS;
    for (let i = 0; i < points.length; i++) {
      const { x, z } = points[i]!;
      this.p2.set(x, 0, z).applyQuaternion(this.unturn);
      this.flat(this.marks, this.p2.x, GROUND.mark, this.p2.z, 1, 0, file.colour, file.fill);
      this.paintFlat(this.edges, this.p2.x, GROUND.mark + 0.002, this.p2.z, 1, file.colour, file.edge);
    }
  }

  /**
   * Fills the layers with the star-ups' pieces (docs/viewer-spec.md section 4, Star-up): the spent
   * copies' shards gathering into the kept copy, the flash, the hex rings, the hammer blow's sparks,
   * the shell's shards as it cracks, and the pillar. Placed in the scene's frame, so the ones on the
   * bench stay there while a fight with team B near is turned round.
   */
  drawStarUps(list: readonly StarUpPieces[]): void {
    for (let n = 0; n < list.length; n++) {
      const pieces = list[n]!;
      if (pieces.shown) this.drawStarUp(pieces);
    }
  }

  private drawStarUp({ starUp, frame: f, x, z, chest, sources }: StarUpPieces): void {
    const big = starUp.to === 3;
    const tier = big ? 3 : 2;
    const colour = STAR_UP.colours[tier];
    const { shards } = STAR_UP;
    const id = starUp.id % 1000;
    if (f.gathering) {
      // Each spent copy's shards arc from where it stood into the kept copy's chest.
      for (let c = 0; c < starUp.spent.length; c++) {
        const sx = sources[3 * c]!;
        const sy = sources[3 * c + 1]!;
        const sz = sources[3 * c + 2]!;
        for (let i = 0; i < shards[tier]; i++) {
          const u = shardShare(starUp, f.local, c, i);
          if (u < 0) continue;
          const key = id * 0.37 + c * 17.3 + i;
          const e = smooth(u);
          const lift = 4 * e * (1 - e);
          const arc = shards.arc[0] + (shards.arc[1] - shards.arc[0]) * hash(key, 1);
          const fromX = sx + (hash(key, 2) - 0.5) * 2 * shards.spread;
          const fromY = sy + (hash(key, 3) - 0.5) * 0.65;
          const fromZ = sz + (hash(key, 4) - 0.5) * 2 * shards.spread;
          const toX = x + (hash(key, 5) - 0.5) * 0.24;
          const toY = chest + (hash(key, 6) - 0.4) * 0.3;
          const toZ = z + (hash(key, 7) - 0.5) * 0.24;
          this.p.set(
            fromX + (toX - fromX) * e + (hash(key, 8) - 0.5) * 2 * shards.wander * lift,
            fromY + (toY - fromY) * e + arc * lift,
            fromZ + (toZ - fromZ) * e + (hash(key, 9) - 0.5) * 2 * shards.wander * lift,
          );
          this.e.set(hash(key, 10) * 24 * u, hash(key, 11) * 24 * u, hash(key, 12) * 6);
          this.q.setFromEuler(this.e);
          const grow = u < 0.12 ? u / 0.12 : u > 0.85 ? (1 - u) / 0.15 : 1;
          const size = (shards.size[0] + (shards.size[1] - shards.size[0]) * hash(key, 13)) * grow;
          this.colour.setHex(colour);
          if (i % 3 === 2) this.colour.multiplyScalar(0.7);
          this.shard(this.p, this.q, size);
        }
      }
    }
    if (f.flash >= 0) {
      this.p.set(x, chest, z).applyQuaternion(this.unturn);
      this.glow(this.p, STAR_UP.flash[tier] * (0.35 + 0.65 * easeOut(f.flash)), colour, 1.3 * (1 - f.flash) ** 2);
    }
    const { rings } = STAR_UP;
    for (let i = 0; i < f.rings.length; i++) {
      const r = f.rings[i]!;
      if (r < 0) continue;
      const to = rings[tier][i] ?? rings[tier][0];
      this.p.set(x, GROUND.ring + 0.01, z).applyQuaternion(this.unturn);
      this.flat(this.hexRings, this.p.x, this.p.y, this.p.z, rings.from + (to - rings.from) * easeOut(r), 0, colour, 0.95 * (1 - r) ** 1.4);
    }
    if (f.sparks >= 0) {
      // The hammer blow's sparks fly from the shell, with a glow where it strikes.
      const { blow } = STAR_UP;
      const age = f.sparks;
      const k = age / blow.sparkSeconds;
      for (let i = 0; i < blow.sparks; i++) {
        const key = id * 0.53 + i;
        const angle = hash(key, 1) * Math.PI * 2;
        const speed = 1.2 + 1.4 * hash(key, 2);
        const up = 1.5 + 1.7 * hash(key, 3);
        this.p.set(x + Math.cos(angle) * speed * age, chest + 0.1 + up * age - 6 * age * age, z + Math.sin(angle) * speed * age).applyQuaternion(this.unturn);
        this.matrix.compose(this.p, this.q.identity(), this.s.setScalar((0.025 + 0.02 * hash(key, 4)) * (1 - k)));
        this.sparks.put(this.matrix, this.colour.setHex(colour));
      }
      this.p.set(x, chest + 0.1, z).applyQuaternion(this.unturn);
      this.glow(this.p, 1.3, colour, 1.2 * (1 - k) ** 2);
    }
    if (f.crack >= 0) {
      // The shell cracks off into shards that fly out, fall and shrink away.
      const tau = f.crack * STAR_UP.crack.seconds;
      for (let i = 0; i < STAR_UP.crack.shards; i++) {
        const key = id * 0.71 + i;
        const angle = hash(key, 1) * Math.PI * 2;
        const speed = (1.4 + 1.8 * hash(key, 2)) * 1.25;
        const up = (1 + 2.2 * hash(key, 3)) * 1.25;
        this.p.set(
          x + (hash(key, 4) - 0.5) * 0.4 + Math.cos(angle) * speed * tau,
          Math.max(0.06, chest * 0.85 + (hash(key, 5) - 0.45) * 0.8 + up * tau - 4.9 * tau * tau),
          z + (hash(key, 6) - 0.5) * 0.4 + Math.sin(angle) * speed * tau,
        );
        this.e.set(hash(key, 7) * 14 * tau, hash(key, 8) * 14 * tau, hash(key, 9) * 14 * tau);
        this.q.setFromEuler(this.e);
        this.colour.setHex(colour);
        if (i % 3 === 2) this.colour.multiplyScalar(0.7);
        this.shard(this.p, this.q, (0.05 + 0.07 * hash(key, 10)) * (1 - f.crack * f.crack));
      }
    }
    if (f.pillar >= 0) {
      // A pillar of light: it shoots up, then thins and fades, with a white core.
      const { height, radius } = STAR_UP.pillar;
      const u = f.pillar;
      const grow = easeOut(Math.min(1, u / 0.18));
      const thin = u < 0.18 ? 1 : 1 - 0.75 * smooth((u - 0.18) / 0.82);
      this.p.set(x, (height * grow) / 2, z).applyQuaternion(this.unturn);
      this.matrix.compose(this.p, this.q.identity(), this.s.set(radius * thin, height * grow, radius * thin));
      this.lines.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.55 * (1 - u)));
      this.matrix.compose(this.p, this.q, this.s.set(radius * 0.4 * thin, height * grow, radius * 0.4 * thin));
      this.lines.put(this.matrix, this.colour.setHex(0xffffff).multiplyScalar(0.7 * (1 - u)));
    }
  }

  /** A star-up's shard at a point in the scene's frame, in `this.colour`. */
  private shard(at: THREE.Vector3, turn: THREE.Quaternion, size: number): void {
    if (size <= 0.001) return;
    at.applyQuaternion(this.unturn);
    this.matrix.compose(at, turn, this.s.setScalar(size));
    this.shards.put(this.matrix, this.colour);
  }

  private drawGathers(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const lamp = this.lights[0];
    for (let n = 0; n < fx.gathers.length; n++) {
      const g = fx.gathers[n]!;
      if (!live(g, time)) continue;
      const k = fx.gatherStrength(g, time);
      if (k <= 0.001) continue;
      // At its staff or hand: above its chest, a little ahead of it.
      const { x, z } = playback.positionInto(this.at, g.unit, time);
      const facing = units.facing(g.unit);
      const y = units.chest(g.unit) + 0.45;
      this.p.set(x + Math.sin(facing) * 0.25, y, z + Math.cos(facing) * 0.25);
      this.glow(this.p, EFFECTS.gather.size * (0.3 + 0.7 * k), g.colour, 1.2 * k);
      if (k * 10 > lamp.intensity) this.lamp(lamp, this.p, g.colour, 10 * k);
    }
  }

  private drawMarks(fx: Effects, time: number): void {
    for (let n = 0; n < fx.marks.length; n++) {
      const m = fx.marks[n]!;
      if (!live(m, time)) continue;
      const { fill, edge } = fx.markInto(this.mark, m, time);
      this.flat(this.marks, m.x, GROUND.mark, m.z, 1, 0, m.colour, fill);
      this.paintFlat(this.edges, m.x, GROUND.mark + 0.002, m.z, 1, this.sideColour(m.team), edge);
    }
  }

  private drawAimLines(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { aimLine } = EFFECTS;
    for (let n = 0; n < fx.aimLines.length; n++) {
      const line = fx.aimLines[n]!;
      if (!live(line, time)) continue;
      const k = fx.aimFirmness(line, time);
      const from = playback.positionInto(this.at, line.source, time);
      this.p.set(from.x, units.chest(line.source), from.z);
      if (units.bow(line.source, this.bow)) this.p.set(from.x + this.bow.x, this.bow.y, from.z + this.bow.z);
      const to = playback.positionInto(this.at, line.target, time);
      this.p2.set(to.x, units.chest(line.target), to.z);
      const width = aimLine.from + (aimLine.to - aimLine.from) * k;
      // A broken cast's drops to nothing.
      const left = fx.aimStrength(line, time);
      if (left <= 0.001) continue;
      // Edged in the side's colour, with the ability's colour down the middle.
      this.segment(this.sideLines, this.p, this.p2, width, this.sideColour(line.team), (0.25 + 0.6 * k * k) * left, true);
      this.segment(this.lines, this.p, this.p2, width * 0.5, line.colour, (0.3 + 0.7 * k * k) * left);
    }
  }

  private drawMissiles(fx: Effects, units: FxUnits, time: number): void {
    const lamp = this.lights[1];
    for (let n = 0; n < fx.missiles.length; n++) {
      const m = fx.missiles[n]!;
      if (!live(m, time)) continue;
      const f = fx.missileInto(this.flight, m, time);
      // A lob leaves the caster's hand or staff, above its chest, and comes down on the ground; an
      // archer's arrow leaves its bow.
      let fromY = units.chest(m.from) + (m.lob ? 0.45 : 0);
      if (m.kind === 'arrow' && !m.lob && units.bow(m.from, this.bow)) {
        f.fromX += this.bow.x;
        f.fromZ += this.bow.z;
        fromY = this.bow.y;
      }
      const toY = m.to !== null ? units.chest(m.to) : m.lob ? 0.25 : fromY;
      const arc = m.lob ? EFFECTS.lob.arc : 0;
      const span = Math.max(1e-6, m.end - m.start);
      const { arrow, streak, stone } = EFFECTS;
      this.along(this.p, f, fromY, toY, arc, f.share);
      const length = Math.hypot(f.toX - f.fromX, f.toZ - f.fromZ, toY - fromY) || 1;
      switch (m.kind) {
        case 'arrow': {
          this.along(this.p2, f, fromY, toY, arc, Math.min(1, f.share + 0.01));
          this.look.lookAt(this.p2, this.p, UP);
          this.q.setFromRotationMatrix(this.look);
          this.matrix.compose(this.p, this.q, this.s.set(arrow.across, arrow.across, arrow.along));
          this.colour.setHex(0xffffff);
          this.arrows.put(this.matrix, this.colour);
          this.along(this.p3, f, fromY, toY, arc, Math.max(0, f.share - streak.length / length));
          this.streak(this.p3, this.p, m.colour);
          this.glow(this.p, 0.8, m.colour, 1);
          break;
        }
        case 'stone': {
          this.e.set(time * 0.3, time * 0.23, 0);
          this.q.setFromEuler(this.e);
          this.matrix.compose(this.p, this.q, this.s.setScalar(m.lob ? stone.lobSize : stone.size));
          this.colour.setHex(stone.colour);
          this.stones.put(this.matrix, this.colour);
          if (!m.lob) {
            // A thrown stone streaks like an arrow, shorter, so a small one reads on pale stone.
            this.along(this.p3, f, fromY, toY, arc, Math.max(0, f.share - streak.stoneLength / length));
            this.streak(this.p3, this.p, m.colour);
          }
          this.glow(this.p, m.lob ? 1.1 : 0.9, m.colour, 0.9);
          this.trail(f, fromY, toY, arc, span, time, m, TRAIL.stone, m.lob ? 0.9 : 0.7, 0.8);
          break;
        }
        default: {
          // A fireball or a bolt: a bright core with a glowing trail, thick for a lob.
          const fire = m.kind === 'fireball';
          this.e.set(time * 0.3, time * 0.23, 0);
          this.q.setFromEuler(this.e);
          this.matrix.compose(this.p, this.q, this.s.setScalar(fire ? 0.24 : 0.14));
          this.colour.setHex(fire ? 0xffd27a : 0xffffff).lerp(this.tint.setHex(m.colour), fire ? 0 : 0.35);
          this.orbs.put(this.matrix, this.colour);
          this.trail(f, fromY, toY, arc, span, time, m, fire ? TRAIL.fireball : TRAIL.bolt, fire || m.lob ? EFFECTS.lob.trail : 0.6, 0.9);
          if (fire && 14 > lamp.intensity) this.lamp(lamp, this.p, m.colour, 14);
        }
      }
    }
  }

  /**
   * Ranged basic attacks' shots in flight (docs/viewer-spec.md section 5, Projectiles), in their
   * shooter's look: from where its attack clip looses them, its muzzle, or an archer's bow, turned the
   * way it faces, to the target's chest wherever it is, in a shallow arc; with a flash at the muzzle
   * as each leaves. Their impacts are effects.ts's bursts.
   */
  private drawShots(playback: Playback, units: FxUnits, time: number): void {
    const { shot } = EFFECTS;
    const { projectiles } = playback;
    for (let n = 0; n < projectiles.length; n++) {
      const pr = projectiles[n]!;
      // It leaves as the shooter's attack clip looses it, and is gone as it lands.
      if (time < pr.startTick || time >= pr.hitTick) continue;
      const look = units.shot(pr.source);
      // From its muzzle where the shooter stood as it loosed, or else ahead of its chest the way it shoots.
      const f = this.flight;
      let fromY: number;
      if (units.muzzle(pr.source, this.muzzle)) {
        f.fromX = pr.from.x + this.muzzle.x;
        f.fromZ = pr.from.z + this.muzzle.z;
        fromY = this.muzzle.y;
      } else {
        const way = units.facing(pr.source);
        f.fromX = pr.from.x + Math.sin(way) * shot.ahead;
        f.fromZ = pr.from.z + Math.cos(way) * shot.ahead;
        fromY = units.chest(pr.source);
      }
      const to = playback.positionInto(this.at, pr.target, time);
      f.toX = to.x;
      f.toZ = to.z;
      f.share = Math.min(1, Math.max(0, (time - pr.startTick) / (pr.hitTick - pr.startTick)));
      const toY = units.chest(pr.target);
      const ground = Math.hypot(f.toX - f.fromX, f.toZ - f.fromZ);
      const arc = shot.arc[look.kind] * ground;
      const length = Math.hypot(ground, toY - fromY) || 1;
      this.along(this.p, f, fromY, toY, arc, f.share);
      // Pointing along its flight, a little ahead.
      this.along(this.p2, f, fromY, toY, arc, Math.min(1, f.share + 0.02));
      if (this.p2.distanceToSquared(this.p) < 1e-10) this.p2.set(f.toX, toY, f.toZ);
      this.look.lookAt(this.p2, this.p, UP);
      this.q.setFromRotationMatrix(this.look);
      switch (look.kind) {
        case 'arrow': {
          this.matrix.compose(this.p, this.q, this.s.set(shot.arrow.across, shot.arrow.across, shot.arrow.along));
          this.arrows.put(this.matrix, this.colour.setHex(look.shaft ?? 0xffffff));
          this.along(this.p3, f, fromY, toY, arc, Math.max(0, f.share - shot.streak.arrow / length));
          this.streak(this.p3, this.p, look.colour, shot.streak.width);
          this.glow(this.p, 0.45, look.colour, 0.6);
          break;
        }
        case 'stone': {
          this.e.set(time * 0.45, time * 0.31, 0);
          this.q.setFromEuler(this.e);
          this.matrix.compose(this.p, this.q, this.s.setScalar(shot.stone));
          this.stones.put(this.matrix, this.colour.setHex(EFFECTS.stone.colour));
          this.along(this.p3, f, fromY, toY, arc, Math.max(0, f.share - shot.streak.stone / length));
          this.streak(this.p3, this.p, look.colour, shot.streak.width);
          this.glow(this.p, 0.5, look.colour, 0.6);
          break;
        }
        default: {
          // A shard of light, spinning about its flight, in a glow with a trail of glows behind it.
          const { bolt } = shot;
          this.q.multiply(this.spin.setFromAxisAngle(FORWARD, time * 0.6));
          this.matrix.compose(this.p, this.q, this.s.set(bolt.size, bolt.size, bolt.size * bolt.stretch));
          this.darts.put(this.matrix, this.colour.setHex(0xffffff).lerp(this.tint.setHex(look.colour), 0.4));
          this.glow(this.p, bolt.glow, look.colour, 1.1);
          this.shotTrail.start = pr.startTick;
          this.shotTrail.colour = look.colour;
          this.trail(f, fromY, toY, arc, pr.hitTick - pr.startTick, time, this.shotTrail, bolt.trail, bolt.trailSize, 0.85);
        }
      }
      // The flash at the muzzle as it leaves.
      const flash = (time - pr.startTick) / (shot.flash.seconds * T);
      if (flash < 1) {
        this.p.set(f.fromX, fromY, f.fromZ);
        const k = 1 - flash;
        this.glow(this.p, (look.kind === 'bolt' ? shot.flash.bolt : shot.flash.arrow) * (0.6 + 0.4 * k), look.colour, 1.3 * k * k);
      }
    }
  }

  /**
   * A streak from `tail` to `head`: a wide edge painted in a deep, saturated cut of `colour`, which
   * reads on pale stone and shells, and a bright core of light in `colour` down its middle.
   */
  private streak(tail: THREE.Vector3, head: THREE.Vector3, colour: number, width = 1): void {
    const { streak } = EFFECTS;
    this.tint.setHex(colour).getHSL(this.hsl);
    this.tint.setHSL(this.hsl.h, Math.max(this.hsl.s, 0.75), streak.edgeLightness);
    this.segment(this.streakEdges, tail, head, streak.edge * width, this.tint.getHex(), streak.edgeOpacity, true);
    this.segment(this.streaks, tail, head, streak.width * width, colour, 1);
  }

  /** Glowing copies behind a missile, each further back in time, smaller and fainter. */
  private trail(f: MissileState, fromY: number, toY: number, arc: number, span: number, time: number, m: { start: number; colour: number }, count: number, size: number, strength: number): void {
    for (let i = 0; i < count; i++) {
      const back = time - i * TRAIL_GAP;
      if (back < m.start) break;
      const share = (back - m.start) / span;
      this.along(this.p2, f, fromY, toY, arc, share);
      const fade = 1 - i / count;
      this.glow(this.p2, size * fade, m.colour, strength * fade);
    }
  }

  private drawRibbons(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { ribbon, dust } = EFFECTS;
    for (let n = 0; n < fx.ribbons.length; n++) {
      const r = fx.ribbons[n]!;
      if (!live(r, time)) continue;
      // A swap's is thinner and fainter than a charge's, without its dust or glow.
      const strength = fx.ribbonStrength(r, time) * (r.swap ? EFFECTS.swap.strength : 1);
      const width = ribbon.width * (r.swap ? EFFECTS.swap.width : 1);
      const head = Math.min(time, r.arrive);
      const length = ribbon.seconds * T;
      let last = playback.positionInto(this.at, r.unit, head);
      this.p.set(last.x, 0, last.z);
      for (let i = 1; i <= RIBBON_SEGMENTS; i++) {
        const ti = Math.max(r.start, head - (i / RIBBON_SEGMENTS) * length);
        last = playback.positionInto(this.at, r.unit, ti);
        this.p2.set(last.x, 0, last.z);
        const dx = this.p.x - this.p2.x;
        const dz = this.p.z - this.p2.z;
        const segment = Math.hypot(dx, dz);
        if (segment > 1e-4) {
          const a = 1 - (i - 0.5) / RIBBON_SEGMENTS;
          this.flat(this.ribbons, (this.p.x + this.p2.x) / 2, 0.06, (this.p.z + this.p2.z) / 2, 1, Math.atan2(dx, dz), r.colour, 0.85 * strength * a * a, width, segment + 0.02);
        }
        this.p.copy(this.p2);
      }
      if (r.swap) continue;
      // Dust thrown up from the hooves, a puff every few ticks of the charge.
      const every = dust.every * T;
      for (let tk = r.start; tk <= Math.min(time, r.arrive); tk += every) {
        const age = (time - tk) / (dust.seconds * T);
        if (age >= 1) continue;
        const at = playback.positionInto(this.at, r.unit, tk);
        for (let j = 0; j < 2; j++) {
          const h = hash(tk, j + r.unit);
          const size = dust.size * (0.6 + 0.8 * h) * (0.4 + 1.2 * easeOut(age)) * (1 - easeIn(age));
          this.p.set(at.x + (h - 0.5) * 0.7 * (1 + age), 0.08 + 0.5 * easeOut(age), at.z + (hash(j, tk) - 0.5) * 0.7 * (1 + age));
          this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(size));
          this.dust.put(this.matrix, this.colour.setHex(dust.colour));
        }
      }
      if (time < r.arrive) {
        const at = playback.positionInto(this.at, r.unit, time);
        this.p.set(at.x, units.chest(r.unit), at.z);
        this.glow(this.p, 2.2, 0xffe08a, 0.9);
      }
    }
  }

  /**
   * Units an ability moves (docs/viewer-spec.md section 5, Knockback and Travel): a knockback's dust,
   * kicked up at its feet as it sets off and trailing behind it, and a thrown unit's trail of glows
   * along its arc, as a lob's. The thrown unit itself the scene lifts (effects.ts, thrownInto).
   */
  private drawDisplacements(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { knockback, dust } = EFFECTS;
    for (let n = 0; n < fx.knockDust.length; n++) {
      const d = fx.knockDust[n]!;
      if (!live(d, time)) continue;
      // The kick as it sets off: puffs thrown out round its feet.
      const kickAge = (time - d.start) / (knockback.seconds * 1.6 * T);
      if (kickAge < 1) {
        const at = playback.positionInto(this.at, d.unit, d.start);
        for (let j = 0; j < knockback.kick; j++) {
          const angle = ((j + hash(d.start, j + d.unit)) / knockback.kick) * Math.PI * 2;
          const out = 0.25 + 0.6 * easeOut(kickAge);
          const size = knockback.kickSize * (0.6 + 0.6 * hash(j, d.unit)) * (0.5 + easeOut(kickAge)) * (1 - easeIn(kickAge));
          this.p.set(at.x + Math.cos(angle) * out, 0.06 + 0.3 * easeOut(kickAge), at.z + Math.sin(angle) * out);
          this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(size));
          this.dust.put(this.matrix, this.colour.setHex(dust.colour));
        }
      }
      // A puff every few ticks of the way, each fading.
      const every = knockback.every * T;
      for (let tk = d.start; tk <= Math.min(time, d.arrive); tk += every) {
        const age = (time - tk) / (knockback.seconds * T);
        if (age >= 1 || age < 0) continue;
        const at = playback.positionInto(this.at, d.unit, tk);
        const h = hash(tk, d.unit);
        const size = knockback.size * (0.7 + 0.6 * h) * (0.5 + easeOut(age)) * (1 - easeIn(age));
        this.p.set(at.x + (h - 0.5) * 0.4, 0.06 + 0.25 * easeOut(age), at.z + (hash(d.unit, tk) - 0.5) * 0.4);
        this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(size));
        this.dust.put(this.matrix, this.colour.setHex(dust.colour));
      }
    }
    for (let n = 0; n < fx.thrown.length; n++) {
      const t = fx.thrown[n]!;
      if (!live(t, time)) continue;
      const chest = units.chest(t.unit);
      const count = EFFECTS.throw.trail;
      for (let i = 0; i < count; i++) {
        const back = time - i * TRAIL_GAP;
        if (back < t.start) break;
        if (!fx.thrownInto(this.flying, t.unit, back)) continue;
        const at = playback.positionInto(this.at, t.unit, back);
        this.p.set(at.x, this.flying.lift + chest, at.z);
        const fade = 1 - i / count;
        this.glow(this.p, EFFECTS.lob.trail * fade * (i === 0 ? 1.4 : 1), t.colour, (i === 0 ? 0.5 : 0.9) * fade);
      }
    }
  }

  private drawBursts(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const lamp = this.lights[1];
    for (let n = 0; n < fx.bursts.length; n++) {
      const b = fx.bursts[n]!;
      if (!live(b, time)) continue;
      const age = (time - b.start) / T;
      // From the unit's chest where it stood as it was reached, or the point.
      if (b.unit === null) this.p.set(b.x, b.y, b.z);
      else {
        const at = playback.positionInto(this.at, b.unit, b.start);
        this.p.set(at.x, units.chest(b.unit), at.z);
      }
      const life = (b.end - b.start) / T;
      for (let j = 0; j < b.count; j++) {
        const key = b.seed * 13.7 + j;
        const pieceLife = life * (0.45 + 0.55 * hash(key, 5));
        const x = age / pieceLife;
        if (x >= 1) continue;
        const angle = hash(key, 1) * Math.PI * 2;
        const up = (b.unit === null ? 0.35 : 0.5) * (0.5 + hash(key, 2));
        const speed = b.speed * (0.5 + 0.5 * hash(key, 3));
        const norm = Math.hypot(1, up);
        const drag = 2.5;
        const travel = ((1 - Math.exp(-drag * age)) / drag) * speed;
        this.p2.set(
          this.p.x + (Math.cos(angle) / norm) * travel,
          Math.max(0.02, this.p.y + (up / norm) * travel - 0.5 * 4 * age * age),
          this.p.z + (Math.sin(angle) / norm) * travel,
        );
        const size = (0.04 + 0.05 * hash(key, 4)) * (b.unit === null ? 1.3 : 1) * (1 - easeIn(x));
        this.matrix.compose(this.p2, this.q.identity(), this.s.setScalar(size));
        this.sparks.put(this.matrix, this.colour.setHex(b.colour));
      }
      if (b.heart) {
        // The heart of a lob's blast: a big glow, and light on the ground round it.
        const k = kick(time - b.start, 0.5 * T, 0.1);
        this.p2.set(b.x, 0.6, b.z);
        this.glow(this.p2, 4.5, b.colour, 1.4 * k);
        if (40 * k > lamp.intensity) this.lamp(lamp, this.p2, b.colour, 40 * k);
      }
    }
    for (let n = 0; n < fx.glows.length; n++) {
      const g = fx.glows[n]!;
      if (!live(g, time)) continue;
      const k = kick(time - g.start, g.end - g.start, 0.15);
      if (g.unit === null) this.p.set(g.x, g.y, g.z);
      else {
        const at = playback.positionInto(this.at, g.unit, time);
        this.p.set(at.x, units.chest(g.unit), at.z);
      }
      this.glow(this.p, g.size * (0.3 + 0.7 * k), g.colour, k);
    }
  }

  /**
   * A broken cast's fizzle: a few dull sparks from where its glow gathered (drawGathers), which
   * scatter a little and fall, shrinking, with a faint puff at their heart.
   */
  private drawFizzles(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { fizzle } = EFFECTS.interrupt;
    for (let n = 0; n < fx.fizzles.length; n++) {
      const f = fx.fizzles[n]!;
      if (!live(f, time)) continue;
      const age = (time - f.start) / T;
      const x = through(f, time);
      const { x: ux, z: uz } = playback.positionInto(this.at, f.unit, f.start);
      const facing = units.facing(f.unit);
      this.p.set(ux + Math.sin(facing) * 0.25, units.chest(f.unit) + 0.45, uz + Math.cos(facing) * 0.25);
      this.glow(this.p, 0.7 * (1 + 0.5 * x), f.colour, 0.5 * (1 - easeOut(x)));
      for (let j = 0; j < f.count; j++) {
        const key = f.seed * 13.7 + j;
        const angle = hash(key, 1) * Math.PI * 2;
        const speed = fizzle.speed * (0.4 + 0.6 * hash(key, 3));
        const up = 0.3 + 0.5 * hash(key, 2);
        const drag = 3;
        const travel = ((1 - Math.exp(-drag * age)) / drag) * speed;
        this.p2.set(
          this.p.x + Math.cos(angle) * travel,
          Math.max(0.02, this.p.y + up * travel - 0.5 * fizzle.gravity * age * age),
          this.p.z + Math.sin(angle) * travel,
        );
        const size = fizzle.size * (0.7 + 0.6 * hash(key, 4)) * (1 - easeIn(x));
        this.matrix.compose(this.p2, this.q.identity(), this.s.setScalar(size));
        this.sparks.put(this.matrix, this.colour.setHex(f.colour));
      }
    }
  }

  private drawGround(fx: Effects, playback: Playback, time: number): void {
    for (let n = 0; n < fx.rings.length; n++) {
      const r = fx.rings[n]!;
      if (!live(r, time)) continue;
      const x = through(r, time);
      this.flat(this.rings, r.x, GROUND.ring, r.z, r.from + (r.to - r.from) * easeOut(x), 0, r.colour, r.strength * (1 - easeIn(x)));
    }
    const { scorch } = EFFECTS;
    for (let n = 0; n < fx.scorches.length; n++) {
      const s = fx.scorches[n]!;
      if (!live(s, time)) continue;
      const x = through(s, time);
      const strength = scorch.strength * Math.min(1, x * 8) * (1 - easeIn(x));
      this.colour.setHex(0xffffff).lerp(this.tint.setHex(scorch.colour), strength);
      this.p.set(s.x, GROUND.scorch, s.z);
      this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(scorch.radius * (0.7 + 0.3 * easeOut(x * 4))));
      this.scorches.put(this.matrix, this.colour);
    }
    const { rings } = EFFECTS;
    for (let n = 0; n < fx.statusRings.length; n++) {
      const r = fx.statusRings[n]!;
      if (!live(r, time)) continue;
      const g = fx.grow(r, rings.grow, time);
      if (g <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, r.unit, time);
      // Each kind at its own size, so a buffed and slowed unit shows both.
      const size = r.kind === 'buff' ? 0.86 : r.kind === 'slow' ? 0.76 : 0.96;
      this.paintFlat(this.edges, x, GROUND.status, z, size * (0.7 + 0.3 * g), r.colour, 0.8 * g);
    }
    // The Nazgûl's prey: its hex lit and outlined in the hunting side's colour, with a ping running out from it.
    const { prey } = EFFECTS;
    for (let n = 0; n < fx.preys.length; n++) {
      const mark = fx.preys[n]!;
      if (!fx.preyRingInto(this.preyRing, mark, time)) continue;
      const { grow, pulse } = this.preyRing;
      const { x, z } = playback.positionInto(this.at, mark.unit, time);
      const colour = this.sideColour(mark.team);
      this.flat(this.marks, x, GROUND.mark - 0.002, z, prey.size * (0.8 + 0.2 * grow), 0, colour, prey.fill * grow);
      this.paintFlat(this.edges, x, GROUND.status + 0.003, z, prey.size * (0.8 + 0.2 * grow), colour, prey.strength * grow);
      if (pulse >= 0) this.paintFlat(this.edges, x, GROUND.status + 0.004, z, prey.size * (1 + (prey.ping - 1) * easeOut(pulse)), colour, prey.strength * grow * (1 - pulse) ** 1.5);
    }
  }

  private drawStatuses(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    // Stars circling a stunned unit's head.
    const { stun, shield } = EFFECTS;
    for (let unit = 0; unit < units.count(); unit++) {
      if (!fx.stunInto(this.stun, unit, time)) continue;
      const { age, left } = this.stun;
      const grow = easeOut(age / stun.grow) * (1 - smooth((0.2 - left) / 0.2));
      const { x, z } = playback.positionInto(this.at, unit, time);
      const head = units.chest(unit) / 0.85 + 0.3 + this.lift(fx, unit, time);
      for (let i = 0; i < stun.count; i++) {
        const a = age * stun.turnsPerSecond * Math.PI * 2 + (i / stun.count) * Math.PI * 2;
        this.p.set(x + Math.cos(a) * stun.radius, head + 0.06 * Math.sin(a * 2), z + Math.sin(a) * stun.radius);
        this.e.set(0, -a, 0);
        this.q.setFromEuler(this.e);
        this.matrix.compose(this.p, this.q, this.s.setScalar(stun.size * grow));
        this.stars.put(this.matrix, this.colour.setHex(0xffffff));
      }
    }
    // A Hobbit's gold flare where a stun's stars would have circled, as it shrugs the stun off: a glow
    // swelling and fading, and a ring of sparks flying out round its head.
    const { shrug } = EFFECTS;
    for (let n = 0; n < fx.shrugFlares.length; n++) {
      const f = fx.shrugFlares[n]!;
      if (!live(f, time)) continue;
      const x = through(f, time);
      const { x: ux, z: uz } = playback.positionInto(this.at, f.unit, time);
      if (f.feet) {
        // At its feet, on the side the blow came from: the motes thrown out along the ground there.
        const { x: sx, z: sz } = playback.positionInto(this.at, f.source, f.start);
        const toward = Math.atan2(sx - ux, sz - uz);
        const fx0 = ux + Math.sin(toward) * shrug.side;
        const fz0 = uz + Math.cos(toward) * shrug.side;
        this.p.set(fx0, 0.15, fz0);
        this.glow(this.p, shrug.size * (0.5 + 0.5 * easeOut(x)), shrug.colour, 1.2 * (1 - easeIn(x)));
        for (let i = 0; i < shrug.count; i++) {
          const a = toward + ((i + hash(f.seed, i)) / shrug.count - 0.5) * Math.PI;
          const out = 0.1 + shrug.speed * easeOut(x) * (shrug.seconds * 0.5);
          this.p2.set(fx0 + Math.sin(a) * out, 0.06 + 0.15 * Math.sin(Math.PI * Math.min(1, x)), fz0 + Math.cos(a) * out);
          this.matrix.compose(this.p2, this.q.identity(), this.s.setScalar(0.07 * (1 - easeIn(x))));
          this.sparks.put(this.matrix, this.colour.setHex(shrug.colour));
        }
        continue;
      }
      const head = units.chest(f.unit) / 0.85 + 0.3;
      this.p.set(ux, head, uz);
      this.glow(this.p, shrug.size * (0.5 + 0.5 * easeOut(x)), shrug.colour, 1.2 * (1 - easeIn(x)));
      for (let i = 0; i < shrug.count; i++) {
        const a = ((i + hash(f.seed, i)) / shrug.count) * Math.PI * 2;
        const out = stun.radius * 0.6 + shrug.speed * easeOut(x) * (shrug.seconds * 0.5);
        this.p2.set(ux + Math.cos(a) * out, head + 0.1 * easeOut(x), uz + Math.sin(a) * out);
        this.matrix.compose(this.p2, this.q.identity(), this.s.setScalar(0.07 * (1 - easeIn(x))));
        this.sparks.put(this.matrix, this.colour.setHex(shrug.colour));
      }
    }
    // A silenced unit's seal of mist over its head, turning slowly.
    const { silence } = EFFECTS;
    for (let n = 0; n < fx.seals.length; n++) {
      const seal = fx.seals[n]!;
      if (!live(seal, time)) continue;
      const g = fx.grow(seal, silence.grow, time);
      if (g <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, seal.unit, time);
      const y = units.chest(seal.unit) / 0.85 + silence.above + this.lift(fx, seal.unit, time);
      const turn = fx.still ? 0 : (time / T) * silence.turnsPerSecond * Math.PI * 2;
      const size = silence.size * (0.6 + 0.4 * g);
      this.p.set(x, y, z);
      this.e.set(0, turn, 0);
      this.q.setFromEuler(this.e);
      this.matrix.compose(this.p, this.q, this.s.set(size, 1, size));
      this.seals.put(this.matrix, this.colour.setHex(silence.colour), silence.opacity * g);
      for (let i = 0; i < silence.motes; i++) {
        const a = -turn * 1.5 + (i / silence.motes) * Math.PI * 2;
        this.p.set(x + Math.cos(a) * size * 0.8, y + 0.04 * Math.sin(a * 2 + turn), z + Math.sin(a) * size * 0.8);
        this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(silence.moteSize * g * (0.8 + 0.4 * hash(i, seal.unit))));
        this.dust.put(this.matrix, this.colour.setHex(silence.mist));
      }
    }
    // A taunt's line from the taunted unit's chest to its taunter's, in the taunter's side's colour.
    const { taunt } = EFFECTS;
    const pulse = fx.tauntPulse(time);
    for (let unit = 0; unit < units.count(); unit++) {
      const taunter = fx.taunterOf(unit);
      if (taunter === null) continue;
      const from = playback.positionInto(this.at, unit, time);
      this.p.set(from.x, units.chest(unit) + this.lift(fx, unit, time), from.z);
      const to = playback.positionInto(this.at, taunter, time);
      this.p2.set(to.x, units.chest(taunter), to.z);
      this.segment(this.sideLines, this.p, this.p2, taunt.width, this.sideColour(units.team(taunter)), taunt.strength * pulse, true);
    }
    // An execute's slash across the unit, facing the camera: cutting across, then fading.
    const { execute } = EFFECTS;
    for (let n = 0; n < fx.slashes.length; n++) {
      const slash = fx.slashes[n]!;
      if (!live(slash, time)) continue;
      const x = through(slash, time);
      const cut = Math.min(1, x / execute.cut);
      const fade = x < execute.cut ? 1 : 1 - easeIn((x - execute.cut) / (1 - execute.cut));
      const { x: ux, z: uz } = playback.positionInto(this.at, slash.unit, slash.start);
      this.mid.set(ux, units.chest(slash.unit), uz);
      const tilt = execute.tilt * (hash(slash.seed, 3) > 0.5 ? 1 : -1);
      this.d.set(Math.cos(tilt), Math.sin(tilt), 0).applyQuaternion(this.billboard).multiplyScalar(execute.length / 2);
      this.p.copy(this.mid).sub(this.d);
      this.p2.copy(this.mid).addScaledVector(this.d, 2 * easeOut(cut) - 1);
      this.p3.copy(this.p2);
      this.streak(this.p, this.p3, slash.colour, (execute.width / EFFECTS.streak.width) * fade);
      this.glow(this.p3, 0.7 * fade, slash.colour, 1.2 * fade);
    }
    // A shell round a shielded unit, while it has a shield.
    for (let n = 0; n < fx.shells.length; n++) {
      const s = fx.shells[n]!;
      if (!live(s, time) || !units.shielded(s.unit)) continue;
      const g = fx.grow(s, shield.grow, time);
      if (g <= 0.001) continue;
      const pop = fx.shellPop(s, time);
      const ripple = units.ripple(s.unit);
      const { x, z } = playback.positionInto(this.at, s.unit, time);
      const radius = Math.min(shield.maxRadius, units.chest(s.unit) * shield.size + shield.pad);
      const scale = radius * (0.6 + 0.4 * g) * (1 + shield.pop * pop) * (1 + 0.06 * ripple);
      this.p.set(x, radius * 0.8 + this.lift(fx, s.unit, time), z);
      this.e.set(0, (time / T) * 0.6, 0);
      this.q.setFromEuler(this.e);
      this.matrix.compose(this.p, this.q, this.s.setScalar(scale));
      this.shellFills.put(this.matrix, this.colour.setHex(shield.colour).multiplyScalar(shield.fill * g * (1 + 1.5 * ripple)));
      this.shellEdges.put(this.matrix, this.colour.setHex(shield.colour).multiplyScalar(shield.edges * g * (1 + ripple)));
    }
  }

  private drawShards(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { shards } = EFFECTS;
    for (let unit = 0; unit < units.count(); unit++) {
      const share = fx.shardsShare(unit, units.breakDelay(unit), time);
      if (share < 0 || share >= 1) continue;
      const age = share * shards.seconds;
      const { x, z } = playback.positionInto(this.at, unit, time);
      const height = units.chest(unit) / 0.85;
      const livery = units.livery(unit);
      for (let i = 0; i < shards.count; i++) {
        const key = unit * 7.31 + i;
        const angle = hash(key, 1) * Math.PI * 2;
        const speed = shards.speed[0] + (shards.speed[1] - shards.speed[0]) * hash(key, 2);
        const up = 0.4 + 0.9 * hash(key, 3);
        const y0 = height * (0.15 + 0.85 * hash(key, 4));
        const drag = 2.5;
        const travel = ((1 - Math.exp(-drag * age)) / drag) * speed;
        this.p.set(x + Math.cos(angle) * travel, Math.max(0.03, y0 + up * travel - 0.5 * shards.gravity * age * age), z + Math.sin(angle) * travel);
        this.e.set(hash(key, 5) * 9 * age + hash(key, 7) * 6, hash(key, 6) * 9 * age, hash(key, 8) * 6);
        this.q.setFromEuler(this.e);
        const size = (shards.size[0] + (shards.size[1] - shards.size[0]) * hash(key, 9)) * (1 - easeIn(share));
        this.matrix.compose(this.p, this.q, this.s.setScalar(size));
        // The livery, and a darker cut of it, so the facets read.
        this.colour.setHex(livery);
        if (i % 3 === 2) this.colour.multiplyScalar(0.55);
        this.shards.put(this.matrix, this.colour);
      }
    }
  }

  /**
   * The Gifts that acted at tick 0 (docs/viewer-spec.md section 5, Effects, Gifts): stat Gifts' sweeps
   * lighting the hexes of their half and the rings at their units' feet, mana Gifts' fireworks, Light
   * of Valinor's columns and the Horn's rings. effects.ts says what shows under reduced motion.
   */
  private drawGifts(fx: Effects, playback: Playback, units: FxUnits, time: number): void {
    const { sweep, ring, mana, column, horn } = GIFT_FX;
    for (let n = 0; n < fx.giftSweeps.length; n++) {
      const s = fx.giftSweeps[n]!;
      const state = fx.sweepInto(this.sweep, s, this.side, time);
      if (state.strength <= 0) continue;
      const half = TEAM_HALVES[s.team];
      // The band, its head bright, trailing behind it.
      const depth = Math.abs(half.back - half.middle);
      this.flat(this.sweeps, state.head - (state.dir * sweep.band) / 2, GROUND.mark + 0.004, (half.back + half.middle) / 2, 1, state.dir > 0 ? 0 : Math.PI, s.colour, sweep.strength * state.strength, sweep.band, depth);
      // Each hex of the half lights as the head passes it.
      for (let i = 0; i < half.hexes.length; i++) {
        const h = half.hexes[i]!;
        const l = sweepLight(state, h.x);
        if (l <= 0) continue;
        this.flat(this.marks, h.x, GROUND.mark, h.z, 1, 0, s.colour, sweep.hex * l);
        this.paintFlat(this.edges, h.x, GROUND.mark + 0.002, h.z, 1, this.deep(s.colour, sweep.edgeLightness), sweep.edgeOpacity * l);
      }
    }
    for (let n = 0; n < fx.giftRings.length; n++) {
      const r = fx.giftRings[n]!;
      const state = fx.giftRingInto(this.giftRing, r, this.side, time);
      if (state.strength <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, r.unit, time);
      this.paintFlat(this.giftRingEdges, x, GROUND.status + 0.003, z, state.size, this.deep(r.colour, ring.edgeLightness), ring.edgeOpacity * state.strength);
      this.flat(this.giftRings, x, GROUND.status + 0.005, z, state.size, 0, r.colour, ring.strength * state.strength);
    }
    for (let n = 0; n < fx.giftSparks.length; n++) {
      const f = fx.giftSparks[n]!;
      const age = fx.giftSparksAge(f, time);
      if (age < 0) continue;
      const { x, z } = playback.positionInto(this.at, f.unit, time);
      const chest = units.chest(f.unit);
      const top = chest / 0.85 + mana.above;
      if (age < mana.rise) {
        // A mote rising from its chest.
        this.p.set(x, chest + (top - chest) * easeOut(age / mana.rise), z);
        this.matrix.compose(this.p, this.q.identity(), this.s.setScalar(mana.size * 1.2));
        this.sparks.put(this.matrix, this.colour.setHex(0xffffff).lerp(this.tint.setHex(f.colour), 0.5));
        this.glow(this.p, 0.45, f.colour, 0.9);
        continue;
      }
      // Bursting over its head, the sparks flying out every way and falling.
      const t = age - mana.rise;
      const life = mana.seconds - mana.rise;
      this.p.set(x, top, z);
      this.glow(this.p, mana.flash * (0.6 + 0.4 * easeOut(t / 0.12)), f.colour, 1.2 * (1 - easeOut(t / (0.5 * life))));
      for (let j = 0; j < mana.count; j++) {
        const key = f.seed * 13.7 + j;
        const pieceLife = life * (0.6 + 0.4 * hash(key, 5));
        const k = t / pieceLife;
        if (k >= 1) continue;
        const angle = hash(key, 1) * Math.PI * 2;
        const rise = 2 * hash(key, 2) - 0.6;
        const across = Math.sqrt(Math.max(0, 1 - rise * rise));
        const speed = mana.speed * (0.55 + 0.45 * hash(key, 3));
        const drag = 3;
        const travel = ((1 - Math.exp(-drag * t)) / drag) * speed;
        this.p2.set(x + Math.cos(angle) * across * travel, Math.max(0.05, top + rise * travel - 0.5 * mana.gravity * t * t), z + Math.sin(angle) * across * travel);
        // A faceted shard streaking the way it flies.
        const v = speed * Math.exp(-drag * t);
        this.d.set(Math.cos(angle) * across * v, rise * v - mana.gravity * t, Math.sin(angle) * across * v);
        if (this.d.lengthSq() < 1e-8) this.d.set(0, -1, 0);
        this.q.setFromUnitVectors(FORWARD, this.d.normalize());
        const size = mana.size * (0.7 + 0.6 * hash(key, 4)) * (1 - easeIn(k));
        this.matrix.compose(this.p2, this.q, this.s.set(size, size, size * mana.stretch));
        // Every third a paler cut, so the burst twinkles.
        this.colour.setHex(f.colour);
        if (j % 3 === 0) this.colour.lerp(this.tint.setHex(0xffffff), 0.6);
        this.giftShards.put(this.matrix, this.colour);
      }
    }
    for (let n = 0; n < fx.giftColumns.length; n++) {
      const c = fx.giftColumns[n]!;
      const state = fx.columnInto(this.column, c, time);
      if (state.strength <= 0.001) continue;
      const { x, z } = playback.positionInto(this.at, c.unit, time);
      const length = column.height - state.bottom;
      if (length > 0.01) {
        const radius = column.radius * state.width;
        this.p.set(x, state.bottom, z);
        this.matrix.compose(this.p, this.q.identity(), this.s.set(radius, length, radius));
        this.columns.put(this.matrix, this.colour.setHex(column.colour).multiplyScalar(column.strength * state.strength));
        this.matrix.compose(this.p, this.q, this.s.set(radius * column.core, length, radius * column.core));
        this.columns.put(this.matrix, this.colour.setHex(0xfff6dc).multiplyScalar(1.4 * column.strength * state.strength));
      }
      if (state.landing >= 0) {
        // Where it lands: a flash, and its hex lit gold.
        const k = state.landing;
        this.p.set(x, 0.35, z);
        this.glow(this.p, column.glow * (0.6 + 0.4 * k), column.colour, k * k);
        this.flat(this.marks, x, GROUND.mark, z, 1, 0, column.colour, 0.45 * k);
      }
    }
    for (let n = 0; n < fx.hornRings.length; n++) {
      const r = fx.hornRings[n]!;
      const state = fx.hornRingInto(this.giftRing, r, time);
      if (state.strength <= 0.001) continue;
      const colour = GIFT_FX.tiers.mithril;
      this.flat(this.hornRings, r.x, GROUND.ring, r.z, state.size, 0, colour, state.strength);
      this.p.set(r.x, 0, r.z);
      this.matrix.compose(this.p, this.q.identity(), this.s.set(state.size, horn.wall, state.size));
      this.hornWalls.put(this.matrix, this.colour.setHex(colour).multiplyScalar(0.55 * state.strength));
    }
  }

  /** How high a thrown unit is lifted at `time`, so what is drawn on it flies with it; 0 for any other. */
  private lift(fx: Effects, unit: number, time: number): number {
    return fx.thrownInto(this.flying, unit, time) ? this.flying.lift : 0;
  }

  /** A deep cut of a colour, its hue and saturation at `lightness`, painted under light so it reads on pale stone. */
  private deep(colour: number, lightness: number): number {
    this.tint.setHex(colour).getHSL(this.hsl);
    return this.tint.setHSL(this.hsl.h, this.hsl.s, lightness).getHex();
  }

  // Placing pieces

  /** A point `share` of the way along a missile's path, `arc` above the line at its middle. */
  private along(out: THREE.Vector3, f: MissileState, fromY: number, toY: number, arc: number, share: number): THREE.Vector3 {
    return out.set(f.fromX + (f.toX - f.fromX) * share, fromY + (toY - fromY) * share + arc * 4 * share * (1 - share), f.fromZ + (f.toZ - f.fromZ) * share);
  }

  /** A glow at a point, facing the camera, `size` across, in `colour` at `strength`. */
  private glow(at: THREE.Vector3, size: number, colour: number, strength: number): void {
    if (strength <= 0.001) return;
    this.matrix.compose(at, this.billboard, this.s.setScalar(size));
    this.glows.put(this.matrix, this.colour.setHex(colour).multiplyScalar(Math.min(1.5, strength)));
  }

  /** A piece lying on the ground, turned `yaw` about the vertical, scaled by `scale`, or `sx` across and `sz` along. */
  private flat(layer: Layer, x: number, y: number, z: number, scale: number, yaw: number, colour: number, strength: number, sx = scale, sz = scale): void {
    if (strength <= 0.001) return;
    this.p.set(x, y, z);
    this.e.set(0, yaw, 0);
    this.q.setFromEuler(this.e);
    this.matrix.compose(this.p, this.q, this.s.set(sx, 1, sz));
    layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }

  /** A piece lying on the ground in a layer with alpha, painted in `colour` at `opacity`. */
  private paintFlat(layer: Layer, x: number, y: number, z: number, scale: number, colour: number, opacity: number): void {
    if (opacity <= 0.001) return;
    this.p.set(x, y, z);
    this.matrix.compose(this.p, this.q.identity(), this.s.set(scale, 1, scale));
    layer.put(this.matrix, this.colour.setHex(colour), Math.min(1, opacity));
  }

  /** A unit cylinder stretched from `a` to `b`, `radius` thick; `painted`, at `strength` opacity. */
  private segment(layer: Layer, a: THREE.Vector3, b: THREE.Vector3, radius: number, colour: number, strength: number, painted = false): void {
    this.d.subVectors(b, a);
    const length = this.d.length();
    if (length < 1e-4 || strength <= 0.001) return;
    this.q.setFromUnitVectors(UP, this.d.divideScalar(length));
    this.mid.copy(a).lerp(b, 0.5);
    this.matrix.compose(this.mid, this.q, this.s.set(radius, length, radius));
    if (painted) layer.put(this.matrix, this.colour.setHex(colour), Math.min(1, strength));
    else layer.put(this.matrix, this.colour.setHex(colour).multiplyScalar(strength));
  }

  /** Puts a point light at a point in the group, in world space. */
  private lamp(lamp: THREE.PointLight, at: THREE.Vector3, colour: number, intensity: number): void {
    lamp.position.copy(at).applyQuaternion(this.group.quaternion);
    lamp.color.setHex(colour);
    lamp.intensity = intensity;
  }

  private sideColour(team: Team): number {
    return EFFECTS.sides[team === this.side ? 'A' : 'B'];
  }

  dispose(): void {
    for (const layer of this.layers) layer.dispose();
  }
}

function live(effect: { start: number; end: number }, time: number): boolean {
  return effect.start <= time && time < effect.end;
}

function through(effect: { start: number; end: number }, time: number): number {
  return (time - effect.start) / (effect.end - effect.start);
}
