import { BOARD_COLS, BOARD_HEXES, GIFTS, boardIndex, fromPlacement, type BoardPlace, type Place } from '@lotr-tactics/sim';
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { fileOf } from './captain-file.js';
import type { GiftRow } from './gifts.js';
import { HEX_RADIUS, benchToWorld, hexToWorld, type Point } from './layout.js';
import { BENCH_NOTE_HEIGHT, GIFT_ROWS, type ArenaId } from './look.js';
import { Battlefield } from './terrain.js';
import { dressBench } from './bench.js';
import { gridMaterial, gridColour } from './grid.js';
import type { Box } from './tip-place.js';
import { icon } from './ui/dom.js';

const MARKER_COLOURS = { ok: 0x97ffbd, no: 0xe35d5b } as const;

const GRID_STRENGTH = { fighting: 0.14, dragging: 2, planning: 1, perSecond: 6, stillStep: 2 } as const;

const geometry = {
  hex: new THREE.CircleGeometry(1, 6, Math.PI / 2).rotateX(-Math.PI / 2),
  hexOutline: new THREE.RingGeometry(0.78, HEX_RADIUS, 6, 1, Math.PI / 2),
  hexFill: new THREE.CircleGeometry(0.78, 6, Math.PI / 2),
  tileOutline: new THREE.RingGeometry(0.84, 0.99, 4, 1, Math.PI / 4),
  tileFill: new THREE.CircleGeometry(0.84, 4, Math.PI / 4),
};

interface GiftRowTag {
  readonly object: CSS2DObject;
  readonly element: HTMLElement;
}

export class BoardView {
  private readonly grid = gridMaterial();
  private readonly board = new THREE.InstancedMesh(geometry.hex, this.grid.material, BOARD_HEXES.length);
  private readonly field: Battlefield;
  private surfaceId?: ArenaId;
  private gridTime = 0;
  private readonly bench = new THREE.Group();
  private readonly benchNote = document.createElement('div');
  private readonly marker = new THREE.Group();
  private readonly markerOutline = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.95, depthWrite: false });
  private readonly markerFill = new THREE.MeshBasicMaterial({ color: MARKER_COLOURS.ok, transparent: true, opacity: 0.22, depthWrite: false });
  private readonly hexMarker = new THREE.Group();
  private readonly tileMarker = new THREE.Group();
  private readonly giftRowTags: GiftRowTag[] = [];
  private giftRowsShown = '';
  private readonly fileFrom: { drag: BoardPlace | null; point: BoardPlace | null } = { drag: null, point: null };
  private filePoints: Point[] = [];
  private fileKey = '';
  private readonly fileCorner = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly canvas: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly frame: THREE.Object3D,
    private readonly redraw: () => void,
    private readonly benchFraming: boolean,
    arena: ArenaId,
  ) {
    this.field = new Battlefield(redraw);
    this.buildBoard();
    this.dress(arena);
    this.buildBenchNote();
    this.buildMarker();
  }

  get file(): readonly Point[] {
    return this.filePoints;
  }

  set benchShown(shown: boolean) {
    this.bench.visible = shown;
  }

  dress(id: ArenaId): void {
    if (this.surfaceId === id) return;
    if (!this.surfaceId) this.bench.visible = false;
    this.surfaceId = id;
    this.field.choose(id, this.benchFraming);
    this.grid.material.color.setHex(gridColour[id]);
    dressBench(this.bench, id);
    this.redraw();
  }

  fadeGrid(seconds: number, fighting: boolean, dragging: boolean, still: boolean): void {
    const strength = this.grid.strength;
    const target = fighting ? GRID_STRENGTH.fighting : dragging ? GRID_STRENGTH.dragging : GRID_STRENGTH.planning;
    const step = still ? GRID_STRENGTH.stillStep : (seconds - this.gridTime) * GRID_STRENGTH.perSecond;
    this.gridTime = seconds;
    if (strength.value === target) return;
    const delta = target - strength.value;
    strength.value = Math.abs(delta) <= step ? target : strength.value + Math.sign(delta) * step;
    this.redraw();
  }

  backdrop(locked: boolean, aspect: number): THREE.Texture | null {
    return this.field.backdrop(locked, aspect);
  }

  markPlace(place: Place | null, ok = true): void {
    this.redraw();
    this.marker.visible = place !== null;
    if (place === null) return;
    const bench = 'bench' in place;
    this.hexMarker.visible = !bench;
    this.tileMarker.visible = bench;
    const { x, z } = bench ? benchToWorld(place.bench) : hexToWorld(fromPlacement('A', place));
    this.marker.position.set(x, 0.015, z);
    const colour = ok ? MARKER_COLOURS.ok : MARKER_COLOURS.no;
    this.markerOutline.color.setHex(colour);
    this.markerFill.color.setHex(colour);
  }

  markGiftRows(rows: readonly GiftRow[]): void {
    const key = rows.map((r) => `${r.row}:${r.tier}:${r.gifts.join(',')}`).join('|');
    if (key === this.giftRowsShown) return;
    this.giftRowsShown = key;
    this.tintBoard();
    const stone = new THREE.Color();
    const tint = new THREE.Color();
    rows.forEach((giftRow, i) => {
      tint.setHex(GIFT_ROWS.colours[giftRow.tier]);
      let left = Infinity;
      let z = 0;
      for (let col = 0; col < BOARD_COLS; col++) {
        const hex = fromPlacement('A', { col, row: giftRow.row });
        const index = boardIndex(hex);
        this.board.getColorAt(index, stone);
        this.board.setColorAt(index, stone.lerp(tint, GIFT_ROWS.tint));
        const at = hexToWorld(hex);
        if (at.x < left) {
          left = at.x;
          z = at.z;
        }
      }
      const tag = this.giftRowTag(i);
      tag.element.className = `gift-row-tag tier-${giftRow.tier}`;
      tag.element.replaceChildren(icon('brooch'), giftRow.gifts.map((id) => GIFTS[id].name).join(' · '));
      tag.object.center.set(1, 0.5);
      tag.object.position.set(left - GIFT_ROWS.tagGap, 0.05, z);
      tag.object.visible = true;
    });
    for (let i = rows.length; i < this.giftRowTags.length; i++) this.giftRowTags[i]!.object.visible = false;
    this.board.instanceColor!.needsUpdate = true;
    this.redraw();
  }

  showBenchFull(): void {
    const note = this.benchNote;
    note.classList.remove('shown');
    note.textContent = '';
    void note.offsetWidth;
    note.textContent = 'Your bench is full';
    note.classList.add('shown');
    this.redraw();
  }

  markFile(from: 'drag' | 'point', place: BoardPlace | null, fighting: boolean): void {
    this.fileFrom[from] = place;
    const shown = fighting ? null : (this.fileFrom.drag ?? this.fileFrom.point);
    const key = shown === null ? '' : `${shown.col},${shown.row}`;
    if (key === this.fileKey) return;
    this.fileKey = key;
    this.filePoints = shown === null ? [] : fileOf(shown).map((p) => hexToWorld(fromPlacement('A', p)));
    this.redraw();
  }

  fileBoxInto(out: Box): boolean {
    if (this.filePoints.length === 0) return false;
    const rect = this.canvas.getBoundingClientRect();
    out.left = Infinity;
    out.top = Infinity;
    out.right = -Infinity;
    out.bottom = -Infinity;
    for (const point of this.filePoints) {
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 6 + (i * Math.PI) / 3;
        const corner = this.fileCorner.set(point.x + HEX_RADIUS * Math.cos(angle), 0, point.z + HEX_RADIUS * Math.sin(angle));
        this.frame.localToWorld(corner).project(this.camera);
        const x = rect.left + ((corner.x + 1) / 2) * rect.width;
        const y = rect.top + ((1 - corner.y) / 2) * rect.height;
        out.left = Math.min(out.left, x);
        out.right = Math.max(out.right, x);
        out.top = Math.min(out.top, y);
        out.bottom = Math.max(out.bottom, y);
      }
    }
    return true;
  }

  private giftRowTag(i: number): GiftRowTag {
    let tag = this.giftRowTags[i];
    if (tag === undefined) {
      const element = document.createElement('div');
      const object = new CSS2DObject(element);
      this.scene.add(object);
      tag = { object, element };
      this.giftRowTags[i] = tag;
    }
    return tag;
  }

  private buildBoard(): void {
    this.scene.add(this.field, this.bench);
    const matrix = new THREE.Matrix4();
    BOARD_HEXES.forEach((hex, i) => {
      const { x, z } = hexToWorld(hex);
      this.board.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
    });
    this.tintBoard();
    this.board.renderOrder = -1;
    this.scene.add(this.board);
  }

  private tintBoard(): void {
    const white = new THREE.Color();
    BOARD_HEXES.forEach((_, i) => this.board.setColorAt(i, white));
    this.board.instanceColor!.needsUpdate = true;
  }

  private buildBenchNote(): void {
    const note = this.benchNote;
    note.className = 'bench-note';
    note.setAttribute('role', 'status');
    const object = new CSS2DObject(note);
    object.center.set(0.5, 1);
    const { z } = benchToWorld(0);
    object.position.set(0, BENCH_NOTE_HEIGHT, z);
    this.scene.add(object);
  }

  private buildMarker(): void {
    const flat = (shape: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 1;
      return mesh;
    };
    this.hexMarker.add(flat(geometry.hexFill, this.markerFill), flat(geometry.hexOutline, this.markerOutline));
    this.tileMarker.add(flat(geometry.tileFill, this.markerFill), flat(geometry.tileOutline, this.markerOutline));
    this.marker.add(this.hexMarker, this.tileMarker);
    this.marker.visible = false;
    this.scene.add(this.marker);
  }
}
