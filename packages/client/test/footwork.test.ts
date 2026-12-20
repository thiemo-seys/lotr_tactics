import { readFileSync } from 'node:fs';
import { ATTACKS, MELEE_TEMPLATES, MONSTERS, SUMMONS, TICKS_PER_SECOND, UNITS, toTicks } from '@lotr-tactics/sim';
import { AnimationMixer, LoopOnce, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { HEX_SPACING } from '../src/layout.js';
import { EFFECT_TICKS, lungeShare } from '../src/playback.js';
import { smooth } from '../src/easing.js';
import { STAR_GROW, starScale } from '../src/stars.js';

async function loadClip(id: string, clip: string) {
  const file = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url));
  const { scene, animations } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  const mixer = new AnimationMixer(scene);
  const action = mixer.clipAction(animations.find(a => a.name === clip)!);
  action.setLoop(LoopOnce, 1).play();
  action.clampWhenFinished = true;
  const frames = Math.round(action.getClip().duration * TICKS_PER_SECOND);
  const seek = (frame: number) => {
    action.time = frame / TICKS_PER_SECOND;
    mixer.update(0);
    scene.updateMatrixWorld(true);
  };
  return { scene, frames, seek };
}

async function sample(id: string, clip: string, parts: RegExp) {
  const { scene, seek } = await loadClip(id, clip);
  const vertices: { mesh: SkinnedMesh; index: number }[] = [];
  scene.traverse(mesh => {
    if (!(mesh instanceof SkinnedMesh)) return;
    const skin = mesh.geometry.attributes.skinIndex!;
    for (let index = 0; index < skin.count; index++) {
      if (parts.test(mesh.skeleton.bones[skin.getX(index)]!.name)) vertices.push({ mesh, index });
    }
  });
  expect(vertices.length).toBeGreaterThan(0);
  const point = new Vector3();
  return (frame: number) => {
    seek(frame);
    let floor = Infinity;
    let reach = -Infinity;
    for (const { mesh, index } of vertices) {
      mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
      floor = Math.min(floor, point.y);
      reach = Math.max(reach, point.z);
    }
    return { floor, reach };
  };
}

describe('viewer spec 4–5 — contact and recovery in the shipped clips', () => {
  const melee = [
    ...Object.values(UNITS).filter(unit => MELEE_TEMPLATES.has(unit.template)).flatMap(unit => [unit.id, `${unit.id}-2`]),
    ...Object.values(MONSTERS).filter(monster => monster.stats.range === 1).map(monster => monster.id),
    ...Object.keys(SUMMONS),
  ];

  it.each(melee)('%s lifts its feet instead of sliding through an adjacent attack', async id => {
    const { scene, seek } = await loadClip(id, 'attack');
    scene.updateMatrixWorld(true);
    const point = new Vector3();
    const feet: { mesh: SkinnedMesh; index: number; planted: number | null }[] = [];
    let radius = 0;
    scene.traverse(mesh => {
      if (!(mesh instanceof SkinnedMesh)) return;
      const { position, skinIndex } = mesh.geometry.attributes;
      for (let index = 0; index < position!.count; index++) {
        point.fromBufferAttribute(position!, index).applyMatrix4(mesh.matrixWorld);
        radius = Math.max(radius, Math.hypot(point.x, point.z));
        const bone = mesh.skeleton.bones[skinIndex!.getX(index)]!;
        if (point.y < 0.03 && /(?:foot_[lr]|leg_\d_3_[lr])$/.test(bone.name)) feet.push({ mesh, index, planted: null });
      }
    });
    expect(feet.length).toBeGreaterThan(0);
    const scale = starScale(id.endsWith('-2') ? 2 : 1, radius);
    const { lungeIn, lungeHold, lungeOut } = EFFECT_TICKS;
    const hit = toTicks(ATTACKS.meleeHitSeconds);
    const start = hit - lungeIn;
    const retreat = hit + lungeHold;
    const stride = HEX_SPACING * lungeShare(HEX_SPACING);
    let slide = 0;
    let contact = false;
    for (let frame = start; frame <= retreat + lungeOut; frame += 0.25) {
      seek(frame);
      const travel = stride * (smooth((frame - start) / lungeIn) - smooth((frame - retreat) / lungeOut));
      for (const foot of feet) {
        foot.mesh.getVertexPosition(foot.index, point).applyMatrix4(foot.mesh.matrixWorld);
        if (scale * point.y > 0.01) {
          foot.planted = null;
          continue;
        }
        if (frame === hit) contact = true;
        const z = scale * point.z + travel;
        foot.planted ??= z;
        slide = Math.max(slide, Math.abs(z - foot.planted));
      }
    }
    expect(contact).toBe(true);
    expect(slide).toBeLessThan(0.08 * HEX_SPACING);
  });

  const cuts = ['aragorn', 'balin', 'gimli', 'gloin', 'eowyn', 'gothmog', 'sam', 'shagrat'];
  const variants = cuts.flatMap(unit => [unit, `${unit}-2`].map(id => ({ id, unit })));

  it.each(variants)('$id keeps the weapon arm moving smoothly through the cut', async ({ id, unit }) => {
    const clips = unit === 'aragorn' || unit === 'gloin' ? ['attack', 'cast'] : ['attack'];
    for (const clip of clips) {
      const { scene, frames, seek } = await loadClip(id, clip);
      seek(0);
      const arm = ['upper_arm_r', 'forearm_r', 'hand_r'].map(name => scene.getObjectByName(name)!);
      const previous = arm.map(bone => bone.getWorldQuaternion(new Quaternion()));
      const current = new Quaternion();
      for (let frame = 1; frame <= frames; frame++) {
        seek(frame);
        arm.forEach((bone, i) => {
          bone.getWorldQuaternion(current);
          const limit = bone.name === 'hand_r' ? Math.PI / 3 : Math.PI / 4;
          expect(previous[i]!.angleTo(current), `${clip} frame ${frame} ${bone.name}`).toBeLessThan(limit);
          previous[i]!.copy(current);
        });
      }
    }
  });

  it.each([...cuts, 'boromir', 'merry'])(
    '%s pulls the weapon back without a second thrust during recovery',
    async id => {
      const pose = await sample(id, 'attack', /^hand_r$/);
      const start = 7 + EFFECT_TICKS.lungeHold;
      let closest = Infinity;
      let extraReach = 0;
      for (let frame = start - 1; frame < start + EFFECT_TICKS.lungeOut; frame += 0.5) {
        const retreat = smooth((frame - start) / EFFECT_TICKS.lungeOut);
        const tip = pose(frame).reach + HEX_SPACING * lungeShare(HEX_SPACING) * (1 - retreat);
        closest = Math.min(closest, tip);
        extraReach = Math.max(extraReach, tip - closest);
      }
      expect(extraReach).toBeLessThan(0.05 * HEX_SPACING);
    },
  );

  it.each([
    { id: 'gloin', scale: 1 },
    { id: 'gloin-2', scale: STAR_GROW },
  ])('$id plants each boot against the board as the other steps', async ({ id, scale }) => {
    const left = await sample(id, 'attack', /^foot_l$/);
    const right = await sample(id, 'attack', /^foot_r$/);
    const { lungeIn, lungeHold, lungeOut } = EFFECT_TICKS;
    const hit = 7;
    const start = hit - lungeIn;
    const retreat = hit + lungeHold;
    const end = retreat + lungeOut;
    const stride = HEX_SPACING * lungeShare(HEX_SPACING);
    const plant = (foot: typeof left, from: number, to: number, offset: number) => {
      const toe = scale * foot(0).reach + offset;
      for (let frame = from; frame <= to; frame += 0.5) {
        const pose = foot(frame);
        const travel = stride * (smooth((frame - start) / lungeIn) - smooth((frame - retreat) / lungeOut));
        expect(Math.abs(scale * pose.reach + travel - toe), `toe at frame ${frame}`).toBeLessThan(0.02);
        expect(Math.abs(scale * pose.floor), `sole at frame ${frame}`).toBeLessThan(0.01);
      }
    };
    plant(right, start, start + 1, 0);
    plant(left, hit - 1, retreat + 2, stride);
    plant(right, end - 2, end, 0);
    expect(left(start + 1).floor).toBeGreaterThan(0.03);
    expect(right(hit - 1).floor).toBeGreaterThan(0.03);
    expect(right(retreat + 2).floor).toBeGreaterThan(0.03);
    expect(left(end - 2).floor).toBeGreaterThan(0.03);
  });

  it.each(['sauron', 'sauron-2'])('%s drives the mace to the next hex at chest height and holds it there', async id => {
    const pose = await sample(id, 'attack', /^hand_r$/);
    const hit = toTicks(ATTACKS.meleeHitSeconds);
    const distance = HEX_SPACING * (1 - lungeShare(HEX_SPACING));
    for (let frame = hit; frame <= hit + 5; frame++) {
      const { reach, floor } = pose(frame);
      expect(reach).toBeGreaterThan(distance);
      expect(floor).toBeGreaterThan(0.6);
      expect(floor).toBeLessThan(0.9);
    }
  });

  it.each(['sauron', 'treebeard', 'eomer'])('%s pushes off and lands around the fast part of the return', async id => {
    const pose = await sample(id, 'attack', /foot_[lr]$/);
    const start = 7 + EFFECT_TICKS.lungeHold;
    const end = start + EFFECT_TICKS.lungeOut;
    expect(pose(7).floor).toBeCloseTo(0, 2);
    expect(pose(start).floor).toBeCloseTo(0, 2);
    expect(pose((start + end) / 2).floor).toBeGreaterThan(0.05);
    expect(pose(end).floor).toBeCloseTo(0, 2);
  });
});
