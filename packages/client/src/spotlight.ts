// The trait highlight's spotlight in the scene (docs/game-spec.md section 12, The trait highlight):
// while a trait's line is hovered, the arena's lights drop, the units that count towards the trait keep
// their light, each with a pool of light on the ground under it, and the other units' labels fade.
// A lit unit's materials have their colour raised by as much as the lights drop, which changes only
// uniforms, so no shader is built and the unit looks as it did; the scene's light count never
// changes either, which would build every shader again.

import * as THREE from 'three';
import type { ItemId, Team, TraitId } from '@lotr-tactics/sim';
import { SPOTLIGHT } from './look.js';

/** A unit, as the spotlight asks whether it counts towards the trait. */
export interface SpotUnit {
  readonly unitId: string;
  readonly items: readonly ItemId[];
}

/** Which units the spotlight lights, or null for none. */
export type SpotMatch = ((unit: SpotUnit) => boolean) | null;

/** The trait hovered, and which units count towards it (trait-highlight.ts). */
export interface TraitLit {
  readonly trait: TraitId;
  readonly match: NonNullable<SpotMatch>;
}

/** What the spotlight needs of a unit's view in the scene. */
export interface SpotView {
  /** Placed where the unit stands. */
  readonly group: THREE.Object3D;
  /** Its model or pawn, whose materials are its own. */
  readonly body: { readonly object: THREE.Object3D };
  readonly unitId: string;
  /** The near side, A, is the person's in a fight. */
  readonly look: Team;
  readonly label: { readonly element: HTMLElement };
  readonly overlay: { readonly items: readonly ItemId[] };
}

/** The class a label takes while its unit is out of the spotlight (styles/spotlight.css). */
const UNLIT = 'unlit';

export class Spotlight {
  /** The pools of light, which the scene adds. */
  readonly group = new THREE.Group();
  private match: SpotMatch = null;
  /** Each material lit now, with its own colour, to put back. */
  private readonly lit = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  /** The materials of the units lit this frame, and the labels faded last frame and this one. */
  private readonly seen = new Set<THREE.Material>();
  private faded = new Set<HTMLElement>();
  private fading = new Set<HTMLElement>();
  private readonly pools: THREE.Mesh[] = [];
  private readonly poolGeometry = new THREE.CircleGeometry(SPOTLIGHT.pool.radius, 40);
  private readonly poolMaterial = new THREE.MeshBasicMaterial({
    map: poolTexture(),
    color: SPOTLIGHT.pool.colour,
    opacity: SPOTLIGHT.pool.strength,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly at = new THREE.Vector3();
  /** The unit asked about, kept so a frame allocates nothing. */
  private readonly unit: { unitId: string; items: readonly ItemId[] } = { unitId: '', items: [] };
  private readonly gain = 1 / SPOTLIGHT.dim;
  private pooled = 0;

  /** `dim` sets the arena's lights to a share of their strength (arena.ts, ArenaStage.dim). */
  constructor(private readonly dim: (share: number) => void) {}

  /** Lights the units `match` picks, or none; whether that changes what is drawn. */
  set(match: SpotMatch): boolean {
    if (match === this.match) return false;
    this.match = match;
    this.dim(match === null ? 1 : SPOTLIGHT.dim);
    return true;
  }

  /**
   * Lights the units for the frame about to be drawn: every unit of the board and bench on screen
   * in `planning`, and the near side's in `fight`; the far side's never. Done each frame, since a
   * unit's view, or its pawn's model, can change while the spotlight is on.
   */
  update(planning: Iterable<SpotView>, fight: readonly SpotView[]): void {
    if (this.match === null && this.lit.size === 0 && this.faded.size === 0 && this.pooled === 0) return;
    this.seen.clear();
    this.fading.clear();
    this.pooled = 0;
    for (const view of planning) this.light(view, true);
    for (let i = 0; i < fight.length; i++) this.light(fight[i]!, fight[i]!.look === 'A');
    for (const [material, colour] of this.lit) {
      if (this.seen.has(material)) continue;
      material.color.copy(colour);
      this.lit.delete(material);
    }
    for (const label of this.faded) if (!this.fading.has(label)) label.classList.remove(UNLIT);
    [this.faded, this.fading] = [this.fading, this.faded];
    for (let i = 0; i < this.pools.length; i++) this.pools[i]!.visible = i < this.pooled;
  }

  private light(view: SpotView, mine: boolean): void {
    const match = this.match;
    if (match === null) return;
    this.unit.unitId = view.unitId;
    this.unit.items = view.overlay.items;
    if (!mine || !match(this.unit)) {
      view.label.element.classList.add(UNLIT);
      this.fading.add(view.label.element);
      return;
    }
    view.body.object.traverse(this.brighten);
    const pool = this.pools[this.pooled] ?? this.addPool();
    view.group.getWorldPosition(this.at);
    pool.position.set(this.at.x, this.at.y + SPOTLIGHT.pool.lift, this.at.z);
    this.pooled++;
  }

  /** Raises a lit unit's colours by as much as the lights drop, once for each material. */
  private readonly brighten = (node: THREE.Object3D): void => {
    if (!(node instanceof THREE.Mesh)) return;
    const materials: readonly THREE.Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      this.seen.add(material);
      if (this.lit.has(material)) continue;
      this.lit.set(material, material.color.clone());
      material.color.multiplyScalar(this.gain);
    }
  };

  private addPool(): THREE.Mesh {
    const pool = new THREE.Mesh(this.poolGeometry, this.poolMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.renderOrder = 1;
    this.pools.push(pool);
    this.group.add(pool);
    return pool;
  }
}

/** A disc of light, full in its middle and fading to nothing at its rim. */
function poolTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const k = Math.max(0, 1 - r);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.min(1, k * SPOTLIGHT.pool.edge));
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.needsUpdate = true;
  return texture;
}
