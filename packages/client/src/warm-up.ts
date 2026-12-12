import * as THREE from 'three';

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

export class WarmUp {
  private due = false;
  private readonly woken: THREE.InstancedMesh[] = [];
  private readonly added: THREE.Object3D[] = [];

  constructor(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    private readonly objects: readonly THREE.Object3D[],
    camera: THREE.Camera,
    private readonly scene: THREE.Scene,
    ready: () => void,
  ) {
    renderer.setRenderTarget(target);
    const compiled = objects.map((object) => renderer.compileAsync(object, camera, scene));
    renderer.setRenderTarget(null);
    void Promise.all(compiled).then(() => {
      this.due = true;
      ready();
    });
  }

  begin(): void {
    if (!this.due) return;
    this.due = false;
    for (const object of this.objects) {
      if (object.parent === null) {
        object.scale.setScalar(0);
        object.traverse((node) => (node.frustumCulled = false));
        this.scene.add(object);
        this.added.push(object);
        continue;
      }
      object.traverse((mesh) => {
        if (!(mesh instanceof THREE.InstancedMesh) || mesh.count > 0) return;
        mesh.setMatrixAt(0, NOWHERE);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.count = 1;
        mesh.visible = true;
        this.woken.push(mesh);
      });
    }
  }

  end(): void {
    for (const object of this.added) this.scene.remove(object);
    this.added.length = 0;
    for (const mesh of this.woken) {
      mesh.count = 0;
      mesh.visible = false;
    }
    this.woken.length = 0;
  }
}
