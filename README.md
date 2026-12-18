# Fieldlab 21 · Recovery Steps

[Guide](grounds21/README.md) · [Recovery trials](grounds21/reports/multistep.md) · [Impact mechanics](grounds21/reports/impact.md) · [Ragdoll checks](grounds21/reports/ragdoll.md)

# Fieldlab 20 · Impact & Balance

[Guide](grounds20/README.md) · [Impact mechanics](grounds20/reports/impact.md) · [Balance results](grounds20/reports/balance.md) · [Ragdoll checks](grounds20/reports/ragdoll.md)

# Fieldlab 19 · Ragdoll Lab

[Guide](grounds19/README.md) · [Knowledge base](grounds19/research/Fieldlab-Ragdoll-Knowledge-Base.md) · [Passive joints](grounds19/reports/bends.md) · [Matched falls](grounds19/reports/ragdoll.md)

# Fieldlab 18 · Knockdown & Recovery

[Controls and experiments](grounds18/README.md) · [Knockdown checks](grounds18/reports/knockdown.md) · [Restart checks](grounds18/reports/footing.md)

From grounds18 run `python3 build.py` and open Fieldlab-Grounds-18.html. Run the default Pendulums trial to see a knockdown and get-up. The Falls tab lets you disable automatic recovery and change the impact threshold. In manual play use K or LT + X to fall and Space or A to get up.

# Fieldlab 17 · Recovery Grounds

[Run the experiments](grounds17/README.md) · [Recovery times](grounds17/reports/recovery.md) · [Hazard limits](grounds17/reports/limits.md) · [Full course](grounds17/reports/linked.md)

From grounds17 run `python3 build.py` and open Fieldlab-Grounds-17.html. Under Trial, compare Quick run → Split · repeat with Split · reverse. Inspect the second push in Events. The Breakaway and Pendulums sections follow the mud pit. Earlier builds remain below.

# Fieldlab 16 · Locomotion Grounds

[Run and reproduce the connected course](grounds16/README.md) · [Precision report](grounds16/reports/benchmark.md) · [Gauntlet checks](grounds16/reports/linked.md)

From grounds16 run `python3 build.py` and open Fieldlab-Grounds-16.html. The seven adjustable surfaces lead into a moving Chaos deck, upward gust banks and a mud pit with projectile launchers. The previous Switchback demo and Godot sources remain available below.

# Fieldlab 15 · Switchback

Chase 37 targets. Green means cross, gold means stop, pink means jump.
The white ring previews the following target. Reach gates quickly for bonus
points. Tap D-pad up for free roam or hold it to start a new run. Down skips
a target. Click the left stick to flag a moment in the private hosted build.
Keyboard alternatives are N, J, K and M. Use LB or B to change animation.

The private site adds logging to the generated game. Standalone builds have
local replay only. No participant logs are stored here. Use the build commands
below with the new output name. After generating clips, export absolute paths
for THREE_PATH and CLIPS_PATH. From demo/ run node ../tests/circuit15.cjs.

The scripted runner completed all 37 gates in 74.51 simulation seconds with
zero skips. Randomized stress tests covered 32 starts and 19,200 fixed ticks,
checking finite head position, vertical clearance, foot length and pitch.
The previous terrain and input regression scripts also passed. These checks
do not prove full collision coverage or subjective motion quality.

From 3 m/s, stopping distance on rubber was 0.092 m, mud 0.285 m,
wet paint 0.556 m and ice 1.911 m. These are game tuning parameters.
The horizontal acceleration limit uses the material under the character
root. Belt and turntable add velocity. Wind is an oscillating lateral
velocity target. The solver does not integrate per-foot forces.
A bounded shoe pitch with heel lift and toe roll replaces the unconstrained
height lookup at discontinuities. Check diagonal edge turns in particular.

## Fieldlab 14 · Breakwater

**Play** the single-file browser build on desktop with WebGL. A new coastal test
court brings motion from the Godot project into a 120 Hz keyboard and controller
prototype. The original 13 lab is still the Godot entry point. Run the browser
build for the new playable course.

1. Press **1**, then **C**. Hold **W** and use **Z** to slow down. Reverse midway up the stairs.
2. Press **R** and drag the timeline back. Press **B** for earlier poses, **V** for trails and **T** for quarter speed. **Space** plays or pauses. **R** resumes live control.
3. In live play **B** switches the animated feet between adaptive placement and the sampled clip comparison. Try the same route both ways.
4. Press **2**, then **C**. At rest press **F**. After settling press **G**, then **F**. Compare the same 0.95 m/s forward disturbance on two surfaces. Move or jump during a response to interrupt it.

**H** opens all controls. Xbox-style pads use the left stick, right trigger, A,
right bumper for the side camera, X for the shove, Y for grip and View for
replay. Use the D-pad to switch lanes. Click the court to capture the pointer
and press Escape to release it. The mouse wheel controls distance. **U**
hides the UI. The traces and JSON export are local to your session.

## Two tracks, one test

- [Physics reference](reference/README.md) explores limited grip and contact using an offline solver. [Player tests](reports/BREAKWATER.md) cover the runtime reconstruction, traversal and limitations.
- [AI environment](demo/AI.md) runs the same course and character without rendering. It accepts JSON lines and returns terrain samples, contact events, progress, joints and recovery state. No model training or account is required.

### Rebuild from this branch

Use Python with NumPy, Node 20+ and Godot 4.8. From the project root, the
following commands obtain the matching MIT-licensed Three.js distribution,
sample our existing clips and create an offline HTML file. The archive
includes the engine and baked samples for headless use.

    npm install --prefix ../field-deps three@0.160.0
    cp ../field-deps/node_modules/three/build/three.min.js ./three.min.js
    python demo/build.py three.min.js clips.json ../Fieldlab-Breakwater-14.html
    node tests/motor14.cjs
    node tests/pad14.cjs
    node demo/env.cjs --check
    python reference/bake.py ../traces
    python reference/verify.py
    node tests/decode14.cjs ../traces/grid_states.csv

Regenerate the HTML after changing the response table. The browser rig is an
original articulated mannequin. Arm, shoulder and idle motion draw on the
existing CC0 Quaternius material in motion/actor.scn. The detailed KayKit
and Quaternius notices remain under motion/. See demo/three-LICENSE.

## Fieldlab 13 · Whole-body recovery

Open project.godot with Godot 4.8, run with F5 and press **F6**.
Use **L** for the push, **O** for available responses and **Home** to replay.
Keep leg assistance on. Move or jump to cancel. The most revealing pair
is **Shove** followed by **Same + rail** with Adaptive selected.
[Read the experiment and reproduce the measurements](reports/RECOVERY.md).

## Fieldlab 12 · Balance on independent supports

Open project.godot in Godot 4.8, press F5 and then **F7**. **L** changes
floor motion. **O** compares holding, shifting and stepping. **Home**
restarts the trial. Movement or jump immediately returns control to you.
**F8** adds turntable and tilt modes via L. **F9** then **Y** starts
the two-character crossing trials. See [balance results](reports/BALANCE.md)
for assumptions, measurements and replay instructions.

## Fieldlab 11 · Moving platforms and character contact

Open project.godot with Godot 4.8 and press F5. Press **F8** to ride
the moving platform. **L** changes motion and **O** toggles the recovery
step. **F9** opens crowd tests with contacts enabled. **I** toggles
contacts and **N** changes population. See [the test guide](reports/INTERACTION.md)
for controls, measured results, assumptions and limitations.

## Fieldlab 10 · Shared collision checks and smoother crowds

Open project.godot with Godot 4.8. Press F5 then F9. N cycles the population.
Use T to compare Sweeps, Shared and Shared + smooth without resetting actors.
The default is Shared + smooth. U switches adaptive animation on or off.
See [results and test procedure](reports/SCALING.md).

## Fieldlab 09 · Adaptive crowd animation

Open project.godot in Godot 4.8 and press F5. **F9** opens the population
lab, **N** cycles the count, **U** toggles adaptive detail, and **[ / ]**
change the time target. **B** displays ankle velocities during walking or
jogging. F9 returns to the original course.

See [measurements and controls](reports/POPULATION.md) for the scaling
curves, limitations and velocity results.

## Fieldlab 08 · How many moves does a pose keep open?

Hold **Shift + D** to walk, then reverse with **A**, turn with **W** or
jump with **Space**. Toggle **B** for the six live forecasts and **V** to
zoom. Press **M** to cycle Direct → Single → Economy → Full → Radius.
Press **C** for flat ground and **Home** to reset between trials.
Keep **K** and **H** enabled to run the predictors.

Direct starts with the four-candidate search at 15 Hz and keeps the
original facing response. Economy uses the same search with a damped
turn. Full tests ten candidates every tick. Radius uses ankle spacing
from the yaw axis to shape turns. Single is the earlier landing preview.
All modes receive current input every physics tick. The B overlay adds
a separate full-rate measurement after the leg solve.

Read [the results and reproduction guide](reports/POTENTIAL.md) for the
difference between an estimated score and six measured responses, CPU
times, data formats and the offline inspector.

## Getting started

Open project.godot in Godot 4.8 and press F5. The mannequin starts at
the left end of the teal stairs. Hold D to climb. With four stairs, keep
walking to drop onto the platform. Press Home, toggle G and repeat to
compare the guarded stop. Jumping deliberately bypasses the guard.

| Action | Input |
| --- | --- |
| Walk | WASD or first gamepad left stick |
| Jump | Space or Xbox A |
| Toggle edge guard | G (off by default) |
| Add or remove a stair | Right or Left arrow |
| Clear stairs / restore four | C / R |
| Return to start | Home |

From the start, move up with W to the blue ramp or down with S to the
orange paving. Move right to cross either lane. Walk back down to compare
descent. Editing the stairs resets the walker. Falling below the course
also returns it to the start. Space previously cleared stairs in build 02.

## Controller contract

Attach walker.gd to an upright, unscaled CharacterBody3D with its origin
at the feet. It builds a 0.46 × 1.70 × 0.46 m box collider and a smoothed
skeletal visual. Call reset(world_position) at a clear spawn. Each physics
tick call drive(Vector2(world_x, world_z), jump_pressed_this_tick, delta).
Use grounded for support state. The lab and tests use the same entry point.
The lab owns inputs, terrain, respawn and the stair editor.

Ground motion sweeps the body, attempts up to 34 cm of lift when blocked,
and checks support up to 34 cm below the original height. Walkable surfaces
are limited to about 45°. Walking speed is 2.5 m/s horizontally. Air motion
uses Godot move_and_slide with gravity and full horizontal steering.
The guard checks the whole footprint so part of the body may overhang.
It only applies to grounded walking. Static terrain is the current target.
Moving platforms and camera-relative steering remain untested.

## Regression tests

Run from the project root with Godot 4.8 on PATH. Failures exit nonzero.

    godot --headless --script tests/smoke.gd
    godot --headless --fixed-fps 60 --script tests/traversal.gd
    godot --headless --fixed-fps 60 --script tests/movement.gd

Smoke checks editor bounds and 32 collision probes. Traversal checks the
flat lane, every tread in both directions at counts 1–8, edge guard and reset.
Movement checks both side lanes, free fall, landing, wall blocking and sliding,
diagonal speed, jump gating, low clearance, ceiling contact and a 60° incline.

## 04 · Motion review

Press V for a closer view. Press C for a flat runway. Hold Shift + D
to walk and release Shift to jog. Press Space to test the jump sequence.
At the start, walk toward the middle first. Hold F to face screen right,
then try A to backpedal or W / S to strafe. Release F for free steering.
These three transferred clips are experimental. The ground controller,
collision size and original gamepad movement remain unchanged.

    godot --headless --fixed-fps 60 --script tests/animation.gd

See [the motion plan](motion/PLAN.md) for provenance, measured limitations,
source acquisition, regeneration, tests and the next development steps.
The compiled actor and library are included. No external downloads are
needed to play. Keep MotionSources outside the Godot project.

## 05 · Contact analysis

Clear with C, enable the drift readout with P and hold D. Press Home and J
to repeat with the trial jog rate. J only changes jog playback. V zooms in.
For lateral motion, hold F with W or S. See [measurements](reports/CONTACT.md).

    godot --headless --fixed-fps 60 --script tests/contact.gd

The terminal prints the path to the new JSON file. To choose a destination,
append -- followed by an absolute output filename. The captured baseline
and trial data are in reports/contacts.json.

## 06 · Gait mechanics

K toggles leg assistance. It starts enabled for forward walking, jogging and
idle. C clears the stairs. Hold Shift + D to walk, press V for a close view,
and use Home to restart before comparing K off and K on. P shows near-ground
drift and J still controls the separate cadence experiment. The earlier
contact regression runs with K off to preserve its control condition.

Read [the mechanics notes](reports/MECHANICS.md) for the paired experiment,
limitations, viewer and reproduction steps.

## 07 · Predictive movement

Select Single with M to reproduce this comparison.

Start with K assistance on. Toggle H to compare the reactive solver with
the new prediction layer. P shows remaining forecast time and selected
stride bias during the swing. Press C for flat ground and hold Shift + D.
Reverse, release or jump during a step. V zooms in. R restores four steps.
The H toggle does not change input, collision or travel speed.

    godot --headless --fixed-fps 60 --script tests/interrupt.gd

Read [the prediction notes](reports/PREDICTION.md) for the paired experiment.
The historical build 06 measurements in MECHANICS.md describe the earlier
comparison. In this build, off and on refer to H with K enabled in both.
