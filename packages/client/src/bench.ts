import { PLAYER } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BENCH_SPACING, benchToWorld } from './layout.js';
import type { ArenaId } from './look.js';

const palettes = {
  mordor: [0x242431, 0x544d58, 0xceab8e, 0xffd961],
  lothlorien: [0x92633d, 0xe4b579, 0xfff1dc, 0xeeffff],
  moria: [0x242532, 0x505369, 0xce926a, 0xffb94e],
  ruins: [0x574639, 0x867665, 0xcbac78, 0xffcd77],
  osgiliath: [0xa8a399, 0x35466b, 0xeee2cb, 0xffcd77],
  edoras: [0x5d3925, 0x95623c, 0xe6be6f, 0xffc258],
} as const;

const surfaces = {
  mordor: ['#544443', '#3a302f', '#191618', '#ce9170'],
  lothlorien: ['#dfb679', '#b68451', '#8a5736', '#fff1be'],
  edoras: ['#ad7341', '#814622', '#4b2917', '#ffcf77'],
  moria: ['#454758', '#2d303c', '#15171f', '#dbac81'],
  osgiliath: ['#485777', '#2e3b56', '#171f30', '#eee2c9'],
  ruins: ['#bf935e', '#977046', '#664735', '#ffce80'],
} as const;

function emblem(c: CanvasRenderingContext2D, id: ArenaId): void {
  c.lineWidth = 4;
  c.strokeStyle = c.fillStyle = surfaces[id][3];
  c.shadowColor = '#2c1b19';
  c.shadowOffsetY = 3;
  switch (id) {
    case 'lothlorien':
      c.stroke(new Path2D('M128 201 Q118 146 141 88 M126 157 Q86 146 81 110 Q118 122 126 148 M127 174 Q169 166 180 128 Q133 135 127 174 M129 127 Q102 84 150 55 Q164 93 129 127'));
      break;
    case 'mordor':
      c.fillStyle = '#e2a76d';
      c.fill(new Path2D('M128 170 L145 193 L128 216 L111 193 Z'));
      c.fillStyle = '#986344';
      c.fill(new Path2D('M128 170 L145 193 L128 216 Z'));
      break;
    case 'edoras':
      c.stroke(new Path2D('M40 128 L92 83 L164 159 L198 128 L164 97 L92 173 Z M58 128 L92 97 L164 173 L216 128 L164 83 L92 159 Z'));
      break;
    case 'moria':
      c.stroke(new Path2D('M60 128 L128 60 L196 128 L128 196 Z M82 128 L128 82 L174 128 L128 174 Z M128 158 V121 M103 110 L128 134 L153 110'));
      break;
    case 'osgiliath':
      c.translate(128, 128);
      for (let i = 0; i < 8; i++) {
        c.fill(new Path2D(i % 2 ? 'M-10 0 L0 -47 L10 0 Z' : 'M-12 0 L0 -78 L12 0 Z'));
        c.rotate(Math.PI / 4);
      }
      break;
    case 'ruins':
      c.translate(128, 128);
      c.beginPath();
      c.arc(0, 0, 33, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 12; i++) {
        c.fill(new Path2D('M-7 -42 L0 -79 L7 -42 Z'));
        c.rotate(Math.PI / 6);
      }
  }
}

function treadMap(id: ArenaId): THREE.CanvasTexture {
  const elven = id === 'lothlorien';
  const [centre, edge, shade, border] = surfaces[id];
  const panel = document.createElement('canvas');
  panel.width = panel.height = 256;
  const c = panel.getContext('2d')!;
  const metal = c.createLinearGradient(0, 0, 65, 256);
  const colours = [shade, border, edge, border, shade];
  colours.forEach((colour, i) => metal.addColorStop(i / 4, colour));
  c.fillStyle = metal;
  c.fillRect(0, 0, 256, 256);
  const bed = c.createRadialGradient(120, 115, 10, 128, 128, 158);
  bed.addColorStop(0, centre);
  bed.addColorStop(0.8, edge);
  bed.addColorStop(1, shade);
  c.beginPath();
  const inset = elven ? 28 : 18;
  for (const [x,y] of [[inset,10],[256-inset,10],[248,inset],[248,256-inset],[256-inset,246],[inset,246],[8,256-inset],[8,inset]] as const) c.lineTo(x,y);
  c.closePath();
  c.fillStyle = bed;
  c.fill();
  c.strokeStyle = shade;
  c.lineWidth = 3;
  c.stroke();
  c.save();
  c.clip();
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 4200; i++) {
    c.fillStyle = random() < 0.5 ? '#ffffff10' : '#2b111213';
    const grain = 2 + random() * 30;
    c.fillRect(random() * 256, random() * 256, id === 'edoras' ? grain : 2, elven ? grain : 2);
  }
  c.restore();
  emblem(c, id);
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
  const map = treadMap(id);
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
    const inward = -sign;
    if (id === 'edoras') {
      const carving = parts.length;
      const profile = new THREE.Shape();
      profile.moveTo(-0.49, 0.19);
      profile.bezierCurveTo(-0.52, 1.05, -0.3, 1.56, 0.14, 1.62);
      profile.lineTo(0.13, 1.86);
      profile.lineTo(0.35, 1.62);
      profile.lineTo(0.51, 1.54);
      profile.lineTo(0.92, 0.97);
      profile.lineTo(0.82, 0.79);
      profile.lineTo(0.64, 0.82);
      profile.lineTo(0.25, 1.08);
      profile.bezierCurveTo(-0.02, 0.74, 0.36, 0.46, 0.45, 0.19);
      profile.closePath();
      const horse = new THREE.ExtrudeGeometry(profile, { depth: 0.29, bevelSegments: 2, bevelSize: 0.055, bevelThickness: 0.07 });
      if (sign > 0) horse.rotateY(Math.PI);
      add(horse, trim, x, 0, -inward * 0.145);
      for (const dir of [-1, 1]) {
        add(new THREE.IcosahedronGeometry(0.055), base, x + inward * 0.42, 1.4, dir * 0.22);
        strand([[x + inward * 0.24, 1.61, dir * 0.18], [x - inward * 0.26, 1.27, dir * 0.24],
          [x - inward * 0.48, 0.48, dir * 0.19]], 0.09, tread);
        strand([[x + inward * 0.3, 1.53, dir * 0.22], [x + inward * 0.2, 1.05, dir * 0.22],
          [x + inward * 0.04, 0.58, dir * 0.26]], 0.032, 0x275335);
      }
      for (const piece of parts.slice(carving)) {
        piece.translate(0, -0.29, 0).rotateX(-0.57).translate(0, 0.29, 0.18);
      }
      add(new THREE.BoxGeometry(1.05, 0.18, 0.96), 0x254532, x, 0.25, 0);
      continue;
    }
    if (id === 'ruins') {
      const stone = 0xcda875;
      add(new THREE.BoxGeometry(1.44, 0.16, 1.12), tread, x, 0.25, 0);
      add(new THREE.DodecahedronGeometry(0.53).scale(1.26, 0.81, 0.73), stone, x - inward * 0.18, 0.65, 0);
      const carving = parts.length;
      const head = x + inward * 0.24;
      add(new THREE.IcosahedronGeometry(0.52, 1), 0x956738, head, 1.02, 0);
      for (const dir of [-1, 1]) {
        add(new THREE.IcosahedronGeometry(0.135), stone, head + inward * 0.14, 1.36, dir * 0.25);
        add(new THREE.IcosahedronGeometry(0.067), base, head + inward * 0.55, 1.21, dir * 0.155);
      }
      add(new THREE.DodecahedronGeometry(0.35), stone, head + inward * 0.25, 1.12, 0);
      add(new THREE.DodecahedronGeometry(0.21), stone, head + inward * 0.49, 1.01, 0);
      add(new THREE.IcosahedronGeometry(0.083), base, head + inward * 0.66, 1.08, 0);
      for (const piece of parts.slice(carving)) {
        piece.translate(-head, -1.02, 0).rotateY(-inward * 0.75).rotateX(-0.45).translate(head, 1.11, 0);
      }
      for (const dir of [-1, 1]) {
        add(new THREE.DodecahedronGeometry(0.18).scale(1.7, 0.79, 0.82), stone, head + inward * 0.31, 0.42, dir * 0.24);
        for (let j = 0; j < 5; j++) {
          const a = j * 0.68;
          add(new THREE.DodecahedronGeometry(0.116), 0x4b672b,
            x + dir * (0.32 + j * 0.09), 0.29 - j * 0.12, 0.56 + 0.13 * Math.sin(a));
        }
      }
      continue;
    }
    if (id === 'osgiliath' || id === 'moria') {
      const tower = id === 'osgiliath';
      const n = tower ? 12 : 8;
      add(new THREE.CylinderGeometry(0.56, 0.61, 0.22, n), base, x, 0.29, 0);
      add(new THREE.CylinderGeometry(0.26, 0.31, 0.69, n), light, x, 0.73, 0);
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        const dx = Math.sin(a) * 0.45;
        const dz = Math.cos(a) * 0.45;
        const pillar = new THREE.BoxGeometry(tower ? 0.069 : 0.2, 0.76, 0.11).rotateY(a);
        add(pillar, base, x + dx, 0.74, dz);
      }
      add(new THREE.CylinderGeometry(0.58, 0.55, 0.12, n), trim, x, 1.13, 0);
      if (tower) {
        add(new THREE.SphereGeometry(0.54, n, 5, 0, Math.PI * 2, 0, Math.PI / 2), tread, x, 1.18, 0);
        add(new THREE.ConeGeometry(0.09, 0.32, 6), trim, x, 1.78, 0);
        for (let i = 0; i < 4; i++) {
          const rib = new THREE.TorusGeometry(0.55, 0.018, 4, 12, Math.PI).rotateY(i * Math.PI / 4);
          add(rib, trim, x, 1.18, 0);
        }
      } else {
        add(new THREE.CylinderGeometry(0.36, 0.58, 0.24, n), tread, x, 1.3, 0);
        add(new THREE.CylinderGeometry(0.32, 0.35, 0.06, n), light, x, 1.44, 0);
        for (const bar of [-0.16, 0, 0.16]) {
          add(new THREE.BoxGeometry(0.056, 0.045, 0.63), base, x + bar, 1.49, 0);
        }
        for (const dir of [-1, 1]) {
          strand([[x + dir * 0.45, 0.15, 0.41], [x + dir * 0.37, 0.66, 0.49], [x, 1.07, 0.54]], 0.06, trim);
        }
      }
    } else if (elven) {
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
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(elven ? '#67cdff' : id === 'osgiliath' ? '#ffb84f' : '#ff5008'),
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
    glow.position.set(x, elven || id === 'mordor' ? 1.18 : 0.73, 0.26);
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
    if (id === 'edoras') {
      add(new THREE.BoxGeometry(1.51, 0.32, 0.06), 0x16412c, x, -0.18, 0.87);
      add(new THREE.OctahedronGeometry(0.115).scale(1.7, 1, 0.5), trim, x, -0.16, 0.92);
    } else if (id === 'osgiliath') {
      add(new THREE.BoxGeometry(0.55, 0.2, 0.14), trim, x, 0.1, -0.8);
      strand([[x - 0.72, -0.36, 0.91], [x, -0.06, 0.91], [x + 0.72, -0.36, 0.91]], 0.045, trim);
    } else if (id === 'moria') {
      add(new THREE.BoxGeometry(0.28, 0.28, 0.08).rotateZ(Math.PI / 4), trim, x, -0.17, 0.93);
      add(new THREE.BoxGeometry(0.17, 0.17, 0.1).rotateZ(Math.PI / 4), base, x, -0.17, 0.95);
    }
    if (i > 0) {
      const join = x - BENCH_SPACING / 2;
      add(new THREE.OctahedronGeometry(0.16).scale(0.85, 1.55, 0.88), trim, join, -0.12, 0.89);
      add(new THREE.BoxGeometry(0.052,0.055,1.57), tread, join, 0, 0);
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })));
  if (lamps.length) group.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ vertexColors: true })));
}
