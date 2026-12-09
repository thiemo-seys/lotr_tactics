// Draws one of each kind of effect's piece, and a star-up's shell, too small to see, as the scene
// starts, so that the first real one doesn't hold up a frame of a fight (docs/viewer-spec.md section 5, Effects, Cost).
// Compiling a shader ahead isn't enough: three.js asks the GPU about it the first time it is drawn
// with, which waits for every frame already sent, and the driver builds its pipeline then too.

import * as THREE from 'three';

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

export class WarmUp {
  /** Whether the shaders are compiled and nothing has been drawn with them yet. */
  private due = false;
  /** The meshes given an instance for the frame being drawn. */
  private readonly woken: THREE.InstancedMesh[] = [];
  /** The objects put in the scene for the frame being drawn. */
  private readonly added: THREE.Object3D[] = [];

  /**
   * Compiles the shaders of `objects`, in the background where the browser can, as `scene` lights them
   * and for `target`, the texture it is drawn into: three.js builds another program for the canvas.
   *
   * @param objects what to compile, and then draw with: one that isn't in the scene is put in it, at
   *   no size, for a frame; in one that is, the instanced meshes, each hidden while it has no
   *   instances, are given one.
   * @param ready called once they are compiled, so that a frame is drawn even where nothing moves.
   */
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

  /**
   * Before a frame is drawn: the first time after the shaders are ready, the objects not in the scene
   * put in it at no size, and an instance scaled to nothing of every mesh that has none.
   */
  begin(): void {
    if (!this.due) return;
    this.due = false;
    for (const object of this.objects) {
      if (object.parent === null) {
        object.scale.setScalar(0);
        // At no size, culling would go by a point that may be out of view.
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

  /** Once it has been drawn: those objects taken out of the scene, and those meshes empty and hidden again. */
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
