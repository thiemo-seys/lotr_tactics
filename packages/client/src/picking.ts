import * as THREE from 'three';
import type { UnitView } from './bodies.js';
import type { Point } from './layout.js';

export type UnitPick =
  | { readonly kind: 'fight'; readonly id: number; readonly label: HTMLElement }
  | { readonly kind: 'planning'; readonly id: number; readonly label: HTMLElement };

export interface Pickable {
  shownViews(): UnitView[];
  isOwn(view: UnitView): boolean;
  aliveInFight(key: number): boolean;
}

export class Picker {
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly viewOf = new WeakMap<THREE.Object3D, UnitView>();

  constructor(
    private readonly canvas: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly views: Pickable,
  ) {}

  register(view: UnitView): void {
    this.viewOf.set(view.group, view);
  }

  unitAt(clientX: number, clientY: number, target: EventTarget | null = null): UnitPick | null {
    const label = target instanceof Element ? target.closest('.unit-label') : null;
    if (label !== null) {
      for (const view of this.views.shownViews()) if (view.overlay.element === label) return this.pickOf(view);
      return null;
    }
    return this.viewAt(clientX, clientY, this.pickOf);
  }

  planningUnitAt(clientX: number, clientY: number): number | null {
    return this.viewAt(clientX, clientY, (view) => (this.views.isOwn(view) ? view.key : null));
  }

  groundPoint(clientX: number, clientY: number): Point | null {
    this.aimRay(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit === null ? null : { x: hit.x, z: hit.z };
  }

  groundAtScreen(ndcX: number, ndcY: number): THREE.Vector3 | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  private readonly pickOf = (view: UnitView): UnitPick | null => {
    if (!view.group.visible) return null;
    const label = view.overlay.element;
    if (this.views.isOwn(view)) return { kind: 'planning', id: view.key, label };
    return this.views.aliveInFight(view.key) ? { kind: 'fight', id: view.key, label } : null;
  };

  private viewAt<T>(clientX: number, clientY: number, pick: (view: UnitView) => T | null): T | null {
    this.aimRay(clientX, clientY);
    const groups: THREE.Object3D[] = [];
    for (const view of this.views.shownViews()) if (view.group.visible) groups.push(view.group);
    for (const hit of this.raycaster.intersectObjects(groups, true)) {
      for (let object: THREE.Object3D | null = hit.object; object !== null; object = object.parent) {
        const view = this.viewOf.get(object);
        if (view === undefined) continue;
        const picked = pick(view);
        if (picked !== null) return picked;
        break;
      }
    }
    return null;
  }

  private aimRay(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
  }
}
