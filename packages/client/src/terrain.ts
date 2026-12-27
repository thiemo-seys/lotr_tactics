import * as THREE from 'three';
import { assetUrl } from './assets.js';
import { ARENAS, type ArenaId, type ArenaLook } from './look.js';

const ground = {
  mordor: '#453a39', lothlorien: '#70804d', moria: '#424455',
  osgiliath: '#78757a', ruins: '#87765c', edoras: '#938456',
};

type Brush = CanvasRenderingContext2D;

function tree(c: Brush): void {
  c.save();
  c.translate(512, 504);
  c.strokeStyle = c.fillStyle = '#ece4bb';
  c.globalAlpha = 0.39;
  c.lineCap = 'round';
  function branch(x: number, y: number, angle: number, length: number, depth: number): void {
    const dx = length * Math.sin(angle);
    const dy = -length * Math.cos(angle);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + dx * 0.24, y + dy * 0.65, x + dx, y + dy);
    c.lineWidth = 1.5 + depth ** 2 * 0.45;
    c.stroke();
    if (depth > 0) {
      for (const sign of [-1, 1]) branch(x + dx, y + dy, angle * 0.8 + sign * 0.58, length * 0.69, depth - 1);
    } else {
      c.beginPath();
      c.ellipse(x + dx, y + dy, 4, 10, angle, 0, Math.PI * 2);
      c.fill();
    }
  }
  branch(0, 70, 0, 96, 5);
  for (const sign of [-1, 1]) {
    branch(0, 44, sign * 1.21, 78, 4);
    branch(0, 70, sign * 2.12, 63, 3);
  }
  c.restore();
}

function rift(c: Brush, random: () => number): void {
  c.save();
  c.lineCap = 'round';
  c.shadowColor = '#ff4a00';
  for (let i = 0; i < 3; i++) {
    let x = 485;
    let y = 520;
    for (let j = 0; j < 19; j++) {
      c.beginPath();
      c.moveTo(x, y);
      x += (i === 0 ? -1 : 1) * (4 + random() * 16);
      y += (i === 1 ? -1 : 1) * (random() * 24 - (i === 2 ? 5 : 9));
      c.lineTo(x, y);
      c.lineWidth = 5 - j * 0.23;
      c.strokeStyle = '#22191a';
      c.stroke();
      if (j < 12 && i !== 2) {
        c.shadowBlur = 18;
        c.strokeStyle = j % 4 === 0 ? '#ffb058' : '#dc5524';
        c.lineWidth = random() * 3 + 0.8;
        c.stroke();
        c.shadowBlur = 0;
      }
    }
  }
  c.restore();
}

function seal(c: Brush, id: ArenaId): void {
  c.save();
  c.translate(512, 512);
  c.globalAlpha = 0.26;
  c.lineWidth = 5;
  c.strokeStyle = c.fillStyle = id === 'ruins' ? '#ffd077' : '#f6edda';
  if (id === 'edoras') {
    const horse = new Path2D('M-188 58 Q-168 -38 -92 -60 L-88 -90 L-66 -65 L-13 -6 L-33 10 L-86 -16 Q-108 0 -89 37 L32 106 M-28 105 L-139 23 Q-137 -22 -106 -45 M-112 -56 L-218 -23 L-148 -25');
    c.stroke(horse);
    c.scale(-1, 1);
    c.stroke(horse);
  } else if (id === 'moria') {
    c.stroke(new Path2D('M-230 0 L0 -170 L230 0 L0 170 Z M-206 0 L0 -153 L206 0 L0 153 Z'));
    for (let i = 0; i < 8; i++) {
      c.fill(new Path2D(i % 2 ? 'M-20 0 L0 -80 L20 0 Z' : 'M-30 0 L0 -145 L30 0 Z'));
      c.rotate(Math.PI / 4);
    }
  } else if (id === 'ruins') {
    for (const r of [45, 54, 105, 121, 165]) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 24; i++) {
      c.fill(new Path2D(i % 2 ? 'M-6 -62 L0 -137 L6 -62 Z' : 'M-11 -62 L0 -195 L11 -62 Z'));
      c.rotate(Math.PI / 12);
    }
  } else if (id === 'osgiliath') {
    for (let i = -3; i <= 3; i++) {
      c.save();
      c.rotate(i * Math.PI / 6);
      c.translate(0, -193);
      c.fill(new Path2D('M0 -18 L4 -4 L16 0 L4 4 L0 18 L-4 4 L-16 0 L-4 -4 Z'));
      c.restore();
    }
  }
  c.restore();
}

export function terrain(id: ArenaId): THREE.CanvasTexture {
  let seed = 113;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = ground[id];
  c.fillRect(0, 0, 1024, 1024);
  const garden = id === 'lothlorien' || id === 'edoras';
  const grain = document.createElement('canvas');
  const g = grain.getContext('2d')!;
  for (const size of [8, 24, 80, 256, 1024]) {
    grain.width = grain.height = size;
    const pixels = g.createImageData(size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const n = random() * 255;
      pixels.data.fill(n, i, i + 3);
      pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    c.globalCompositeOperation = 'overlay';
    c.globalAlpha = size === 8 ? 0.15 : 0.065;
    c.drawImage(grain, 0, 0, 1024, 1024);
  }
  c.globalCompositeOperation = 'source-over';
  const step = garden ? 9 : 66;
  const corner = () => random() * step * 0.65;
  let previous: [number, number][] = [];
  for (let y = -step; y < 1120; y += step) {
    const row: [number, number][] = [];
    for (let x = -step; x < 1120; x += step) {
      const i = row.length;
      row.push([x + corner(), y + corner()]);
      if (!i || !previous.length) continue;
      c.globalAlpha = 0.012 + random() * 0.05;
      c.fillStyle = random() > 0.5 ? '#fff1be' : '#100d15';
      c.beginPath();
      c.moveTo(...previous[i - 1]!);
      c.lineTo(...previous[i]!);
      c.lineTo(...row[i]!);
      if (!garden || random() > 0.5) c.lineTo(...row[i - 1]!);
      c.closePath();
      c.fill();
      if (!garden) {
        c.strokeStyle = '#110e16';
        c.lineWidth = 2;
        c.stroke();
      }
    }
    previous = row;
  }
  c.globalAlpha = 1;
  if (id === 'lothlorien') {
    for (let i = 0; i < 80; i++) {
      const x = random() * 1024;
      const y = random() * 1024;
      const pool = c.createRadialGradient(x, y, 0, x, y, 12 + random() * 64);
      pool.addColorStop(0, 'rgba(255,230,123,0.22)');
      pool.addColorStop(1, 'rgba(255,230,123,0)');
      c.fillStyle = pool;
      c.fillRect(x - 80, y - 80, 160, 160);
    }
    tree(c);
  }
  if (id === 'mordor') rift(c, random);
  if (id === 'osgiliath') tree(c);
  seal(c, id);
  for (let i = 0; i < 1700; i++) {
    const x = random() * 1024;
    const y = random() * 1024;
    const edge = Math.max(Math.abs(x - 512), Math.abs(y - 512));
    if (edge < 330 && random() > 0.08) continue;
    c.globalAlpha = 0.28 + random() * 0.58;
    c.fillStyle = garden ? (random() < 0.5 ? '#d38c29' : '#ffda61') : '#29232a';
    c.beginPath();
    c.ellipse(x, y, 1 + random() * 2, 2 + random() * 5, random() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-in';
  for (const axis of [0, 1]) {
    const fade = c.createLinearGradient(0, 0, 1024 * axis, 1024 * (1 - axis));
    for (const p of [0, 0.16, 0.84, 1]) fade.addColorStop(p, p === 0 || p === 1 ? 'transparent' : 'black');
    c.fillStyle = fade;
    c.fillRect(0, 0, 1024, 1024);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function verge(id: ArenaId): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null {
  if (id !== 'mordor' && id !== 'lothlorien') return null;
  const grove = id === 'lothlorien';
  const colours = grove ? [0x385528, 0x698037, 0x989338, 0xefaf29] : [0x211d26, 0x3c3136, 0x543d3a, 0x241e25];
  const positions: number[] = [];
  const tones: number[] = [];
  let seed = 59;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const point = new THREE.Vector3();
  const rock = new THREE.IcosahedronGeometry(1).getAttribute('position');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      const x = side * (8.1 + random() * 3);
      const z = -10 + random() * 18;
      const radius = Math.min(Math.abs(x) - 7.6, random() * 1.1 + 0.22);
      for (let j = 0; j < (grove ? 12 : 4); j++) {
        const size = radius * (j === 0 ? 1 : random() * 0.48);
        const height = size * (grove ? 0.65 : 0.8 + random() * 1.4);
        const offset = (j === 0 ? 0 : radius * random()) * side;
        const tint = new THREE.Color(colours[j === 0 ? 0 : Math.floor(random() * colours.length)]!);
        const along = z + (random() - 0.5) * 2;
        for (let v = 0; v < rock.count; v++) {
          point.fromBufferAttribute(rock, v);
          positions.push(x + offset + size * (point.x + side * point.y * 0.4), height * point.y, along + point.z * size);
          tones.push(tint.r, tint.g, tint.b);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ flatShading: true, vertexColors: true }));
}

export interface Stage {
  readonly painted: boolean;
  readonly missing: boolean;
}

const isPainted = (id: ArenaId): boolean => (ARENAS[id] as ArenaLook).painted === true;

const framing = {
  mordor: 1.54, lothlorien: 1.3, edoras: 1.32,
  ruins: 1.34, moria: 1.32, osgiliath: 1.24,
} satisfies Record<ArenaId, number>;

export class Battlefield extends THREE.Group {
  private readonly ground = new THREE.Mesh(new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true }));
  private border: ReturnType<typeof verge> = null;
  private painting: THREE.Texture | null = null;
  private wanted?: ArenaId;
  private current?: ArenaId;
  private asked = false;
  private play = false;
  private crop = 1.3;
  private readonly depth = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ colorWrite: false }));

  constructor(private readonly redraw: () => void) {
    super();
    this.ground.renderOrder = -2;
    this.ground.position.y = -0.015;
    this.depth.position.y = -0.52;
    this.depth.visible = false;
    this.add(this.ground, this.depth);
  }

  choose(id: ArenaId, play: boolean): void {
    this.wanted = id;
    this.play = play;
    if (this.current === undefined || !isPainted(id)) this.lay(id);
  }

  private lay(id: ArenaId): void {
    if (this.current === id) return;
    this.current = id;
    this.asked = false;
    this.crop = framing[id];
    this.painting?.dispose();
    this.painting = null;
    if (this.border) {
      this.remove(this.border);
      this.border.geometry.dispose();
      this.border.material.dispose();
    }
    this.border = verge(id);
    if (this.border) this.add(this.border);
    this.ground.material.map?.dispose();
    this.ground.material.map = terrain(id);
    const span = id === 'lothlorien' ? 1 : 0.88;
    this.ground.scale.set(span, 1, span);
    if (!isPainted(id)) this.loadPainting(id);
  }

  private loadPainting(id: ArenaId): void {
    if (!this.play || this.asked) return;
    this.asked = true;
    new THREE.TextureLoader().load(assetUrl('keyArt', id), (texture) => {
      if (this.current !== id || this.painting) return texture.dispose();
      texture.colorSpace = THREE.SRGBColorSpace;
      this.painting = texture;
      this.redraw();
    });
  }

  backdrop(locked: boolean, aspect: number, { painted, missing }: Stage): THREE.Texture | null {
    if (this.wanted !== undefined && (painted || missing)) this.lay(this.wanted);
    if (missing && this.current !== undefined) this.loadPainting(this.current);
    const art = locked && !painted ? this.painting : null;
    this.ground.visible = !art && !painted;
    if (this.border) this.border.visible = !art && !painted;
    this.depth.visible = !!art;
    if (art) {
      const width = Math.min(1, Math.max(0.7, aspect / 2));
      art.repeat.set(width, Math.min(0.82, Math.max(0.6, this.crop / aspect)));
      art.offset.set((1 - width) / 2, 1 - art.repeat.y);
    }
    return art;
  }
}
