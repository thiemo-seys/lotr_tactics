// The effects' warm-up (docs/viewer-spec.md section 5, Effects, Cost).

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { WarmUp } from '../src/warm-up.js';

const layer = (count: number) => {
  const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 4);
  mesh.count = count;
  mesh.visible = count > 0;
  return mesh;
};

function setUp() {
  const empty = layer(0);
  const busy = layer(2);
  const group = new THREE.Group().add(empty, busy);
  let compiled = () => {};
  const targets: unknown[] = [];
  const renderer = {
    setRenderTarget: (target: unknown) => targets.push(target),
    compileAsync: () => new Promise<void>((resolve) => (compiled = resolve)),
  } as unknown as THREE.WebGLRenderer;
  const target = {} as THREE.WebGLRenderTarget;
  let frames = 0;
  const warmUp = new WarmUp(renderer, target, [group], new THREE.Camera(), new THREE.Scene(), () => frames++);
  return { empty, busy, warmUp, target, targets, compiled: () => compiled(), frames: () => frames };
}

describe('the warm-up', () => {
  it('compiles for the texture the scene is drawn into, then asks for a frame', async () => {
    const t = setUp();
    expect(t.targets).toEqual([t.target, null]);
    expect(t.frames()).toBe(0);
    t.compiled();
    await new Promise((resolve) => setTimeout(resolve));
    expect(t.frames()).toBe(1);
  });

  it('draws nothing extra until the shaders are ready', () => {
    const t = setUp();
    t.warmUp.begin();
    expect(t.empty.visible).toBe(false);
    t.warmUp.end();
  });

  it('draws one instance scaled to nothing of each empty mesh, for one frame, and leaves the others alone', async () => {
    const t = setUp();
    t.compiled();
    await new Promise((resolve) => setTimeout(resolve));
    t.warmUp.begin();
    expect([t.empty.visible, t.empty.count, t.busy.count]).toEqual([true, 1, 2]);
    const matrix = new THREE.Matrix4();
    t.empty.getMatrixAt(0, matrix);
    expect(matrix.determinant()).toBe(0);
    t.warmUp.end();
    expect([t.empty.visible, t.empty.count, t.busy.visible, t.busy.count]).toEqual([false, 0, true, 2]);
    t.warmUp.begin();
    expect(t.empty.visible).toBe(false);
  });
});
