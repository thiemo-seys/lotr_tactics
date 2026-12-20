import * as THREE from 'three';
import { CLIPS, newPose, type ClipLengths, type ClipSet, type PoseBuffer } from './animation.js';

const HIDDEN_SCALE = 1e-4;

export class Animator {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: readonly (THREE.AnimationAction | null)[];
  private readonly shown = newPose();
  private readonly bones = new Map<string, { readonly bone: THREE.Object3D | null; hidden: boolean }>();

  constructor(
    private readonly root: THREE.Object3D,
    clips: ClipSet<THREE.AnimationClip>,
    readonly lengths: ClipLengths,
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = CLIPS.map((name) => {
      const clip = clips[name];
      if (clip === undefined) return null;
      const action = this.mixer.clipAction(clip);
      action.weight = 0;
      action.play();
      return action;
    });
    this.shown.weight = -1;
  }

  reset(): void {
    this.shown.weight = -1;
  }

  pose(pose: PoseBuffer): void {
    const shown = this.shown;
    if (
      pose.clip === shown.clip &&
      pose.time === shown.time &&
      pose.fromClip === shown.fromClip &&
      pose.fromTime === shown.fromTime &&
      pose.weight === shown.weight
    ) {
      return;
    }
    shown.clip = pose.clip;
    shown.time = pose.time;
    shown.fromClip = pose.fromClip;
    shown.fromTime = pose.fromTime;
    shown.weight = pose.weight;
    for (let i = 0; i < CLIPS.length; i++) {
      const clip = CLIPS[i];
      const action = this.actions[i];
      if (action === null || action === undefined) continue;
      if (clip === pose.clip) {
        action.time = pose.time;
        action.weight = pose.weight;
      } else if (clip === pose.fromClip) {
        action.time = pose.fromTime;
        action.weight = 1 - pose.weight;
      } else {
        action.weight = 0;
      }
    }
    this.mixer.update(0);
    for (const entry of this.bones.values()) if (entry.hidden) entry.bone?.scale.setScalar(HIDDEN_SCALE);
  }

  attackPoint(name: string, point: THREE.Vector3, space: THREE.Object3D): number | null {
    if (this.shown.clip !== 'attack' || this.shown.weight <= 0) return null;
    const bone = this.root.getObjectByName(name);
    if (!bone) return null;
    space.worldToLocal(bone.localToWorld(point));
    return this.shown.time;
  }

  hide(name: string, hidden: boolean): void {
    let entry = this.bones.get(name);
    if (entry === undefined) {
      if (!hidden) return;
      entry = { bone: this.root.getObjectByName(name) ?? null, hidden: false };
      this.bones.set(name, entry);
    }
    if (entry.bone === null || entry.hidden === hidden) return;
    entry.hidden = hidden;
    entry.bone.scale.setScalar(hidden ? HIDDEN_SCALE : 1);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }
}
