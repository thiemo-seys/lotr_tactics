# Orc grunt movement and attack study

From the repository root, run `pnpm --filter @lotr-tactics/client dev` and open `/art/strike-study/` on the printed server. This page uses Vite for the client's modules, fonts and shipped model. Heavy chop uses the in-game Orc grunt. The other two versions are local to the study.

Watch **Run & strike** at normal speed first. Use **Side** at half speed to follow a boot against a tile edge, then **Board** to compare the axe paths from above. Drag the timeline to pause and scrub. **Show impact** stops on the simulated hit. Toggle **Game lunge** to isolate the whole model's forward and backward motion in all three views.

| Version | Run | Attack |
| --- | --- | --- |
| Original | Short stride | Straight chop |
| Heavy chop | Low, steady carry with longer ground contact | Weight back, axe overhead, front foot down at the hit |
| Wide sweep | Higher bounce and a larger arm swing | Shoulders wind back, axe sweeps across and down |

## What changes

The viewer moves the unit one hex in 15 ticks. During a planted phase the original run moves the ankle back by 0.30 leg lengths (about 0.13) while the unit travels 0.442 hexes (about 0.77). Both new runs move the ankle back at the board's speed for a shorter contact. They use 24 frames per cycle for sampling. Playback fits the cycle to one hex as usual.

The page feeds two steps and a melee attack into the client's Playback, fightPoseInto and Animator. The tiles move under the camera so the unit stays in view. The new versions also blend from the last running pose over the first two attack ticks in **Run & strike**. Both use the same transition as the in-game grunt. **Strike** plays the attack alone. Both strikes reach the target line on tick 7 and last 22 ticks, like the original attack. The next hex is empty so the axe stays visible.

## Rebuild and check

Run in this directory with Blender 4.5 LTS. Run `pnpm models orc-grunt` from the repository root to rebuild Heavy chop. Keep original.glb as a snapshot of the old run and chop. Rebuild Wide sweep separately.

```sh
blender --background --factory-startup --python-exit-code 1 --python build.py -- sweep.glb
for style in original sweep; do
  blender --background --factory-startup --python-exit-code 1 --python ../clash.py -- "$style.glb" jerkin --clips=move,attack
done
```
