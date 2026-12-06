// Poses a rigged model's clips for the scene, from display time (docs/viewer-spec.md section 4).

import * as THREE from 'three';
import { CLIPS, newPose, type ClipLengths, type ClipSet, type PoseBuffer } from './animation.js';

/** How small a hidden bone is drawn: next to nothing, so its skinned vertices meet at its joint. */
const HIDDEN_SCALE = 1e-4;

/**
 * A rigged copy's clips on a mixer of its own, one action per clip. Each frame the scene sets it to
 * a pose: every action's time and weight, with display time deciding both, so the mixer's own clock
 * never runs.
 */
export class Animator {
  private readonly mixer: THREE.AnimationMixer;
  /** In the order of CLIPS; null for a clip the model hasn't, `cast` for a fighter with no ability. */
  private readonly actions: readonly (THREE.AnimationAction | null)[];
  /** The pose last applied, so a paused fight doesn't pose its units again. */
  private readonly shown = newPose();
  /** Bones hidden by `hide`, by name, looked up once: null for one the model hasn't. */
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

  /** Poses it afresh next time, whatever it was last set to. */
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
      // animation.ts never plays a clip the model hasn't (ClipLengths).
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
    // With no time passing, the mixer only blends the clips at the times just set.
    this.mixer.update(0);
    // A hidden bone stays hidden, though a clip that keys its scale has just set it.
    for (const entry of this.bones.values()) if (entry.hidden) entry.bone?.scale.setScalar(HIDDEN_SCALE);
  }

  /**
   * Hides a bone of the model, and what is skinned to it, by shrinking it to nothing after the
   * clips are posed; or shows it again. Nothing for a model without one.
   */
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
