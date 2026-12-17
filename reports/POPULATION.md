# Fieldlab 09 · Population and movement cost

F9 opens or closes the population scene. N cycles the total count through
1, 10, 25, 50, 100 and 250. U compares adaptive detail with all NPCs
running Direct. Brackets change the target by 0.5 ms. The HUD shows
smoothed CPU time for movement plus animation and counts per level.
V changes the camera, B adds live ankle speeds. The player keeps all 08
controls, including the ability to change the player's own predictor.

## What fits a 2.5 ms target?

Measured in headless Godot 4.8 on this Linux host. Each cell describes
240 timed ticks at 60 Hz after warm-up. All times are milliseconds.
Full rate means Direct on every tick. NPC poses off is a separate run
without sorting or NPC animation. Both comparisons keep the player active.

| Total actors | Full median | Adaptive median | Adaptive p95 | Adaptive within target | NPC poses off median |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.13 | 0.13 | 0.20 | 100% | 0.13 |
| 10 | 1.39 | 0.96 | 1.20 | 100% | 0.45 |
| 25 | 3.65 | 2.32 | 2.93 | 76.7% | 1.01 |
| 50 | 7.29 | 2.49 | 2.82 | 52.1% | 1.98 |
| 100 | 15.35 | 4.38 | 4.77 | 0% | 4.17 |
| 250 | 38.63 | 10.64 | 11.59 | 0% | 10.79 |

The 250-actor control is slightly slower than adaptive in these separate
runs. Treat that gap as timing noise. The 50-actor median leaves almost no
headroom. Only 10 or fewer tested actors fit at p95. Profile terrain
queries and controller sweeps before reducing animation detail further.

The main comparisons ran in full, adaptive, adaptive, full order for each
count. Each pass used 60 warm-up ticks and 120 measured ticks. The harness
compared every actor's position on every tick with the first pass, including
the player's jump and reversal. The separate control repeated twice.
Timing includes synchronous movement, collision queries, animation and
scheduling. It excludes actor setup, I/O, rendering, HUD, AI, and engine
frame advance. Replays call drive synchronously in a static scene. NPCs
collide with the floor but do not block each other or the player. The
benchmark uses a fixed camera, while the interactive view follows the player.
These figures are not frame rate predictions.

## Detail levels

| Level | Pose rate | Work |
| --- | --- | --- |
| 0 | 60 Hz | Protected player, selected solver and nine joint velocities |
| 1 | 60 Hz | NPC with Direct and contact assistance |
| 2 | 30 Hz | Reactive leg solver |
| 3 | 15 Hz | Clip playback |
| 4 | 5 Hz | Clip playback |
| 5 | Suspended | Offscreen visual hidden, controller still active |

All levels retain 60 Hz root movement. Lower tiers advance by elapsed time
on staggered ticks and hold the last skeleton between samples. At 5 Hz
the stepping is visible. No skeletal interpolation or asset streaming is
implemented. The rigs stay resident. Returning actors can resume at a
different phase. This allocator governs animation only.

Every six ticks the allocator ranks nearby actors by distance (25),
projected height (20), screen visibility (15), interaction (15), speed
(10), importance (10) and projected proximity in half a second (5).
The optional priority dictionary accepts per-slot Vector2 values for
interaction and importance, both zero in the benchmark. Visibility tests
the projected bounds without testing occlusion. A small preference for
existing detail reduces switching. Offscreen demotion requires two checks
and exempts nearby or high-priority actors. Re-entry can take six ticks.
Every 12 ticks, measured time adjusts the allowance with a 5% dead band.
The 2.5 ms target is soft. The player and visible minimums take precedence.
A budget slider in the offline viewer only reclassifies the recorded data.

## What velocity adds

The tracker stores backward differences in world-aligned coordinates
relative to the controller at the pelvis and both hips, knees, ankles and
forefeet. Reset invalidates the first sample. Only information preceding
each command feeds the analysis. Angular motion is still visible because
the coordinate axes do not rotate with the character.

From 12 poses per condition fit a separate ridge regression with a fixed
penalty of 4 on standardized features. Compare ankle radius alone against
radius plus RMS ankle speed, mean radial velocity and mean vertical velocity.
The target is the mean 300 ms RMS ankle acceleration across six responses
as defined in the 08 report. The two test sets use disjoint approach ticks.
648 responses cover 108 starting poses on one rig. These are exploratory
phase comparisons on the same clips used in 08.

| Set | Radius mean absolute error | With velocity | Change |
| --- | ---: | ---: | ---: |
| Half interval | 4.29 m/s² | 4.07 m/s² | −5.0% |
| Quarter interval | 4.36 m/s² | 4.02 m/s² | −7.9% |

Jogging improved by 13.6% and 12.1%. Walking was mixed. Stair walking
worsened by 9.4% on the first set. Keep the extra features experimental.
The learned model runs offline. It does not change player inputs or the
mechanical budgets. The 08 thresholds by action, terrain and gait remain
available. Injury, load and friction modifiers have no calibration data yet.

## Reproduce

Use Godot 4.8 and Python with pandas and NumPy from the project root.
In the measurements archive, the CSVs are already generated. The timing
column adaptive uses 0 for all Direct, 1 for adaptive and 2 for NPC poses off.

~~~sh
out=$(mktemp -d)
godot --headless --fixed-fps 60 --script tests/crowd_controls.gd
godot --headless --fixed-fps 60 --script tests/population.gd -- "$out/population.csv"
godot --headless --fixed-fps 60 --script tests/population.gd -- "$out/floor.csv" --floor
for name in calibration heldout confirm; do
  godot --headless --fixed-fps 60 --script tests/options.gd -- "$out/$name.csv" --velocity --$name
done
python tests/evaluate09.py "$out" "$out"
python tests/view09.py "$out" "$out/inspector.html"
~~~
