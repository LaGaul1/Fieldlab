# Fieldlab 13 · Whole-body recovery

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
