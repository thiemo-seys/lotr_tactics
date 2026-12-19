import * as THREE from 'three';
import { fromPlacement, type Place } from '@lotr-tactics/sim';
import { iconSvg } from './icons.js';
import { benchToWorld, hexToWorld } from './layout.js';
import { MENTOR_RING } from './look.js';

export class MentorRing {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.PlaneGeometry(MENTOR_RING.size, MENTOR_RING.size);
  private readonly material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  private readonly discs: THREE.Mesh[] = [];
  private key = '';

  constructor(private readonly changed: () => void) {}

  show(places: readonly Place[]): void {
    const key = places.map((p) => ('bench' in p ? `b${p.bench}` : `${p.col},${p.row}`)).join(' ');
    if (key === this.key) return;
    this.key = key;
    if (this.material.map === null && places.length > 0) this.material.map = ringTexture(this.changed);
    places.forEach((place, i) => {
      const at = 'bench' in place ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place));
      const disc = this.discs[i] ?? this.addDisc();
      disc.position.set(at.x, MENTOR_RING.lift, at.z);
    });
    for (let i = 0; i < this.discs.length; i++) this.discs[i]!.visible = i < places.length;
    this.changed();
  }

  private addDisc(): THREE.Mesh {
    const disc = new THREE.Mesh(this.geometry, this.material);
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = 3;
    this.discs.push(disc);
    this.group.add(disc);
    return disc;
  }
}

function ringTexture(drawn: () => void): THREE.Texture {
  const canvas = document.createElement('canvas');
  const n = MENTOR_RING.pixels;
  canvas.width = canvas.height = n;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const k = n / 256;
  const c = n / 2;
  const radius = n * 0.4;
  const badge = { x: c, y: c + radius, r: 26 * k };
  const draw = (rune: HTMLImageElement | null) => {
    const g = canvas.getContext('2d');
    if (g === null) return;
    g.clearRect(0, 0, n, n);
    g.setLineDash([16 * k, 10 * k]);
    g.lineCap = 'round';
    g.strokeStyle = MENTOR_RING.ink;
    g.lineWidth = 11 * k;
    g.beginPath();
    g.arc(c, c, radius, 0, 2 * Math.PI);
    g.stroke();
    g.strokeStyle = MENTOR_RING.colour;
    g.lineWidth = 6 * k;
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = MENTOR_RING.ink;
    g.beginPath();
    g.arc(badge.x, badge.y, badge.r, 0, 2 * Math.PI);
    g.fill();
    g.lineWidth = 3 * k;
    g.stroke();
    if (rune !== null) g.drawImage(rune, badge.x - badge.r * 0.8, badge.y - badge.r * 0.8, badge.r * 1.6, badge.r * 1.6);
    texture.needsUpdate = true;
  };
  draw(null);
  const rune = new Image();
  rune.onload = () => {
    draw(rune);
    drawn();
  };
  rune.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(runeImage())}`;
  return texture;
}

function runeImage(): string {
  return iconSvg('mentor')
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" style="color:${MENTOR_RING.colour}" `)
    .replace('>', '><style>.f{fill:currentColor;fill-opacity:.18}.s{fill:currentColor}</style>');
}
