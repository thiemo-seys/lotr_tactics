import { PLAYER } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BENCH_SPACING, benchToWorld } from './layout.js';
import type { ArenaId } from './look.js';

const palettes = {
  mordor: [0x242431, 0x544d58, 0xceab8e, 0xffd961],
  lothlorien: [0x92633d, 0xe4b579, 0xfff1dc, 0xeeffff],
  moria: [0x242532, 0x45495a, 0xa2b5cc, 0xffac54],
  ruins: [0x574639, 0x867665, 0xcbac78, 0xffcd77],
  osgiliath: [0x404552, 0x787777, 0xbdb6a2, 0xffcd77],
  edoras: [0x5d3925, 0x95623c, 0xe6be6f, 0xffc258],
} as const;

function treadMap(elven: boolean): THREE.CanvasTexture {
  const panel = document.createElement('canvas');
  panel.width = panel.height = 256;
  const c = panel.getContext('2d')!;
  const metal = c.createLinearGradient(0, 0, 65, 256);
  const colours = elven ? ['#735037','#f7dea0','#d3a565','#fff5cb','#975723'] : ['#261e20','#88685b','#463130','#ac8169','#392a2d'];
  colours.forEach((colour, i) => metal.addColorStop(i / 4, colour));
  c.fillStyle = metal;
  c.fillRect(0, 0, 256, 256);
  const bed = c.createRadialGradient(120, 115, 10, 128, 128, 158);
  bed.addColorStop(0, elven ? '#dfb679' : '#544443');
  bed.addColorStop(0.8, elven ? '#b68451' : '#3a302f');
  bed.addColorStop(1, elven ? '#8a5736' : '#191618');
  c.beginPath();
  const inset = elven ? 28 : 18;
  for (const [x,y] of [[inset,10],[256-inset,10],[248,inset],[248,256-inset],[256-inset,246],[inset,246],[8,256-inset],[8,inset]] as const) c.lineTo(x,y);
  c.closePath();
  c.fillStyle = bed;
  c.fill();
  c.strokeStyle = elven ? '#fff1be' : '#151317';
  c.lineWidth = 3;
  c.stroke();
  c.save();
  c.clip();
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 4200; i++) {
    c.fillStyle = random() < 0.5 ? '#ffffff10' : '#2b111213';
    c.fillRect(random() * 256, random() * 256, elven ? 1 : 2, elven ? random() * 31 : 2);
  }
  c.restore();
  c.lineWidth = 4;
  c.strokeStyle = '#ffefbd';
  c.shadowColor = '#2c1b19';
  c.shadowOffsetY = 3;
  if (elven) {
    c.stroke(new Path2D('M128 201 Q118 146 141 88 M126 157 Q86 146 81 110 Q118 122 126 148 M127 174 Q169 166 180 128 Q133 135 127 174 M129 127 Q102 84 150 55 Q164 93 129 127'));
  } else {
    c.fillStyle = '#e2a76d';
    c.fill(new Path2D('M128 170 L145 193 L128 216 L111 193 Z'));
    c.fillStyle = '#986344';
    c.fill(new Path2D('M128 170 L145 193 L128 216 Z'));
  }
  const map = new THREE.CanvasTexture(panel);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function halo(colour: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, colour);
  g.addColorStop(0.35, colour + '88');
  g.addColorStop(1, colour + '00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function dressBench(group: THREE.Group, id: ArenaId): void {
  for (const child of group.children) {
    if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
      child.material.map?.dispose();
      child.material.dispose();
    }
  }
  group.clear();
  group.position.z = benchToWorld(0).z;
  const [base, tread, trim, light] = palettes[id];
  const parts: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const width = PLAYER.benchSize * BENCH_SPACING;
  const elven = id === 'lothlorien';
  function add(shape: THREE.BufferGeometry, colour: number, x: number, y: number, z: number): void {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const count = geometry.getAttribute('position').count;
    const colours = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const tint = new THREE.Color(colour);
    for (let i = 0; i < count; i++) colours.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute('color', colours);
    geometry.deleteAttribute('uv');
    geometry.translate(x, y, z);
    (colour === light ? lamps : parts).push(geometry);
  }
  function strand(points: [number, number, number][], radius: number, colour: number): void {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    add(new THREE.TubeGeometry(curve, 16, radius, 6), colour, 0, 0, 0);
  }
  const floor = new THREE.PlaneGeometry(width, 1.6).rotateX(-Math.PI / 2);
  const map = treadMap(elven);
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = PLAYER.benchSize;
  group.add(new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ map })));
  add(new THREE.BoxGeometry(width, 0.39, 1.66), base, 0, -0.21, 0);
  add(new THREE.BoxGeometry(width, 0.09, 1.76), tread, 0, -0.36, 0);
  add(new THREE.BoxGeometry(width, 0.035, 1.78), trim, 0, -0.3, 0);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width + 2.6, 2.7).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0d0911, transparent: true, opacity: 0.56, depthWrite: false }));
  shadow.material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 deck;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n deck=position.xz;');
    shader.fragmentShader = 'varying vec2 deck;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      'diffuseColor.a *= 1.0 - smoothstep(0.0, 0.65, length(max(abs(deck) - vec2(7.85, 0.70), vec2(0))));');
  };
  shadow.position.set(0, -0.46, 0.1);
  group.add(shadow);
  for (const sign of [-1, 1]) {
    add(new THREE.BoxGeometry(width, 0.055, 0.06), trim, 0, 0.006, sign * 0.82);
    const x = sign * (width / 2 + 0.48);
    add(new THREE.CylinderGeometry(0.59, 0.78, 0.55, 8), base, x, -0.17, 0);
    add(new THREE.CylinderGeometry(0.52, 0.62, 0.12, 8), trim, x, 0.15, 0);
    if (elven) {
      add(new THREE.OctahedronGeometry(0.32).scale(0.85, 2.1, 0.85), light, x, 0.93, 0);
      for (const dir of [-1, 1]) {
        strand([[x,0.19,0],[x+dir*0.41,0.78,0],[x+dir*0.26,1.32,0],[x,1.82,0]], 0.052, trim);
        strand([[x,0.12,0.22],[x+dir*0.58,0.58,0.2],[x+dir*0.45,1.1,0.12]], 0.066, tread);
      }
      strand([[x+sign*0.64,0.46,0],[x,0.03,0.68],[x-sign*0.7,-0.16,0.86],[x-sign*2,0,0.84]],0.09,trim);
    } else {
      add(new THREE.CylinderGeometry(0.36, 0.47, 0.42, 8), base, x, 0.39, 0);
      add(new THREE.CylinderGeometry(0.56, 0.34, 0.32, 8), tread, x, 0.64, 0);
      add(new THREE.CylinderGeometry(0.59, 0.59, 0.07, 8), trim, x, 0.79, 0);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        add(new THREE.ConeGeometry(0.095, 0.76, 5), base, x + Math.sin(a)*0.51, 0.94, Math.cos(a)*0.51);
        const fire = new THREE.ConeGeometry(0.18, 0.75 + 0.3*Math.sin(5*a), 5).rotateZ(-Math.sin(a)*0.34);
        add(fire, light, x + Math.sin(a)*0.22, 1.08, Math.cos(a)*0.22);
      }
      add(new THREE.ConeGeometry(0.23, 1.24, 5).rotateZ(-0.15), light, x, 1.32, 0);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(elven ? '#67cdff' : '#ff5008'),
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
    glow.position.set(x, 1.18, 0.26);
    glow.scale.setScalar(2.5);
    group.add(glow);
  }
  for (let i = 0; i < PLAYER.benchSize; i++) {
    const x = benchToWorld(i).x;
    if (elven) {
      for (const sign of [-1, 1]) {
        strand([[x,-0.27,0.9],[x+sign*0.32,-0.02,0.87],[x+sign*0.8,-0.2,0.9]],0.03,trim);
      }
    }
    if (i > 0) {
      const join = x - BENCH_SPACING / 2;
      add(new THREE.OctahedronGeometry(0.16).scale(0.85, 1.55, 0.88), trim, join, -0.12, 0.89);
      add(new THREE.BoxGeometry(0.052,0.055,1.57), tread, join, 0, 0);
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })),
    new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ vertexColors: true })));
}
