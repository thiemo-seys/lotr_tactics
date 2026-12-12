import * as THREE from 'three';
import type { ItemId, Team, TraitId } from '@lotr-tactics/sim';
import { iconSvg, TRAIT_ICONS } from './icons.js';
import { SIGILS } from './look.js';
import { TRAIT_COLOURS } from './traits.js';

export interface SigilUnit {
  readonly unitId: string;
  readonly items: readonly ItemId[];
}

export interface TraitLit {
  readonly trait: TraitId;
  readonly match: (unit: SigilUnit) => boolean;
}

export interface SigilView {
  readonly group: THREE.Object3D;
  readonly unitId: string;
  readonly look: Team;
  readonly overlay: { readonly items: readonly ItemId[] };
}

export type SigilTexture = (trait: TraitId, drawn: () => void) => THREE.Texture;

export class Sigils {
  readonly group = new THREE.Group();
  private lit: TraitLit | null = null;
  private readonly textures = new Map<TraitId, THREE.Texture>();
  private readonly discs: THREE.Mesh[] = [];
  private readonly geometry = new THREE.PlaneGeometry(SIGILS.size, SIGILS.size);
  private readonly material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  private readonly at = new THREE.Vector3();
  private readonly unit: { unitId: string; items: SigilUnit['items'] } = { unitId: '', items: [] };
  private shown = 0;

  constructor(
    private readonly changed: () => void,
    private readonly texture: SigilTexture = sigilTexture,
  ) {}

  show(lit: TraitLit | null): void {
    if (lit === this.lit) return;
    this.lit = lit;
    if (lit !== null) {
      this.material.map = this.textureOf(lit.trait);
      this.material.needsUpdate = true;
    }
    this.changed();
  }

  update(planning: Iterable<SigilView>, fight: readonly SigilView[], seconds: number, still: boolean): void {
    if (this.lit === null && this.shown === 0) return;
    this.shown = 0;
    const turn = still ? 0 : (seconds * SIGILS.turn) % (2 * Math.PI);
    if (this.lit !== null) {
      for (const view of planning) this.place(view, this.lit.match, turn);
      for (let i = 0; i < fight.length; i++) if (fight[i]!.look === 'A') this.place(fight[i]!, this.lit.match, turn);
    }
    for (let i = 0; i < this.discs.length; i++) this.discs[i]!.visible = i < this.shown;
  }

  private place(view: SigilView, match: TraitLit['match'], turn: number): void {
    this.unit.unitId = view.unitId;
    this.unit.items = view.overlay.items;
    if (!match(this.unit)) return;
    const disc = this.discs[this.shown] ?? this.addDisc();
    view.group.getWorldPosition(this.at);
    disc.position.set(this.at.x, this.at.y + SIGILS.lift, this.at.z);
    disc.rotation.z = turn;
    this.shown++;
  }

  private textureOf(trait: TraitId): THREE.Texture {
    let texture = this.textures.get(trait);
    if (texture === undefined) {
      texture = this.texture(trait, this.changed);
      this.textures.set(trait, texture);
    }
    return texture;
  }

  private addDisc(): THREE.Mesh {
    const disc = new THREE.Mesh(this.geometry, this.material);
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = 2;
    this.discs.push(disc);
    this.group.add(disc);
    return disc;
  }
}

const INK = '#1b120a';

export function sigilTexture(trait: TraitId, drawn: () => void): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIGILS.pixels;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const colour = TRAIT_COLOURS[trait];
  const draw = (icon: HTMLImageElement | null) => {
    const g = canvas.getContext('2d');
    if (g === null) return;
    const n = SIGILS.pixels;
    const k = n / 512;
    const c = n / 2;
    g.clearRect(0, 0, n, n);
    g.strokeStyle = colour;
    g.shadowColor = colour;
    g.shadowBlur = 18 * k;
    g.lineWidth = 14 * k;
    g.beginPath();
    g.arc(c, c, n * 0.4, 0, 2 * Math.PI);
    g.stroke();
    g.lineWidth = 4 * k;
    g.setLineDash([18 * k, 12 * k]);
    g.beginPath();
    g.arc(c, c, n * 0.31, 0, 2 * Math.PI);
    g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < SIGILS.icons; i++) {
      const a = (i / SIGILS.icons) * 2 * Math.PI;
      const x = c + Math.cos(a) * n * 0.4;
      const y = c + Math.sin(a) * n * 0.4;
      g.fillStyle = INK;
      g.lineWidth = 5 * k;
      g.beginPath();
      g.arc(x, y, 34 * k, 0, 2 * Math.PI);
      g.fill();
      g.stroke();
      if (icon !== null) g.drawImage(icon, x - 24 * k, y - 24 * k, 48 * k, 48 * k);
    }
    texture.needsUpdate = true;
  };
  draw(null);
  const icon = new Image();
  icon.onload = () => {
    draw(icon);
    drawn();
  };
  icon.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconImage(TRAIT_ICONS[trait], colour))}`;
  return texture;
}

function iconImage(name: (typeof TRAIT_ICONS)[TraitId], colour: string): string {
  return iconSvg(name)
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" style="color:${colour}" `)
    .replace('>', '><style>.f{fill:currentColor;fill-opacity:.22}.s{fill:currentColor}</style>');
}
