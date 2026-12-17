# Fieldlab 12 · When should the character step?

On the moderate profile the pelvis began a visible weight transfer after
12.7 cm of floor travel. The moving-side foot lifted at 28.0 cm. With only
weight transfer, the ankle eventually missed its target by 4.25 cm.
With stepping allowed, the two leg solves stayed within 1 mm of the requested
targets. The simulation does not compute whether a real person would fall.

## Play the experiment

- F7 places the left foot on a fixed strip and the right foot on a moving
  strip. L cycles slow, moderate, fast, reverse, pulse and still. O cycles
  the three responses. Home repeats the trial. The default is moderate
  with shifting and stepping. Leave K enabled.
- Move or jump to break out immediately. Home re-arms the quiet stance
  experiment. Outside it, the split strips act as walkable geometry. Only
  F8 applies whole-body platform carry.
- F8 then L cycles the existing platforms and the new turntable and tilt.
  Space tests departure. Input remains world-relative.
- F9 then Y cycles 45°, 90° and 135° crossings with two NPCs. Home
  replays the current crossing. N returns to the population sweep.
- The HTML replay compares the three F7 responses with a fourth experimental
  trigger that omits the persistence check. Select Short pulse to see
  the difference. The top view separates the two contact surfaces.

## Decision rule

The split trial starts in a standardized stance with ankle targets 25 cm
apart. A downward query identifies each support separately. Store the
contact in that surface's local coordinates and reconstruct the world
target each tick. The moving strip translates parallel to the seam.
Its velocity and acceleration are known from successive scripted commands.
The planner has no access to later commands.

The model uses two 21 × 10.4 cm rectangular contact patches. To estimate
the margin for remaining in a neutral stance, project the moving contact
180 ms forward using velocity and acceleration, limiting the acceleration
term to ±2 m/s². Approximate the needed pressure point by displacing the
neutral midpoint against strip acceleration by 0.5 × 0.85 × a/9.81 m.
This assumes equal initial loading and a nominal 85 cm center of mass
height. Measure signed distance to the edges of the convex hull of the
projected patches. The second margin is the moving leg's remaining length
at that future point allowing 9.5 cm of pelvis drop. Use the smaller margin.

1. Below 5.5 cm of reserve, smoothly transfer the pelvis toward the
   fixed foot. Pelvis speed is capped at 0.85 m/s. A small acceleration
   correction acts along travel. A reported shift begins above 53% fixed
   load or 6% of the requested lateral transfer.
2. Below 1.2 cm of reserve for about 100 ms, arm a step. Exhausted
   projected reach bypasses the delay. Cancel a pending request when
   reserve recovers above 5.5 cm.
3. Wait for at least 94% estimated fixed-side load before lifting. Move
   the other foot for 270 ms with a 7.8 cm clearance arc. Bias landing
   against strip velocity by up to 5.5 cm and acquire a fresh local anchor.
4. Recompute a separate, current pressure margin with the applied pelvis
   displacement and estimated moving-side load. During swing only the
   fixed foot provides support. The check is a diagnostic, not a measured
   reaction force.

The lateral load estimate is 50% plus the fraction of the stance width
covered toward the fixed side. The controller and pelvis are distinct.
The visual solver shifts weight without dragging the collision body.
Physics input immediately releases both anchors and the experimental pose.
Ten tests covered the four movement directions and jump during each phase.

## Six motion profiles

Each trial lasts 5 s at 60 Hz, including a 0.75 s settling interval. All
policies receive identical strip travel. The peak target error below is
the distance between the moving ankle and requested IK target. In swing
that target is airborne. An unachievable target can leave the foot behind
even when the estimated pressure margin looks safe.

| Profile | Peak command | Steps without delay | Steps with delay | Peak shift-only error | Peak error with steps |
| --- | ---: | ---: | ---: | ---: | ---: |
| Slow | 0.06 m/s | 0 | 0 | <1 mm | <1 mm |
| Moderate | 0.20 m/s | 1 | 1 | 4.25 cm | <1 mm |
| Fast | 0.42 m/s | 3 | 2 | 49.01 cm | <1 mm |
| Reverse | ±0.25 m/s | 0 | 0 | <1 mm | <1 mm |
| Short pulse | 0.29 m/s | 2 | 0 | <1 mm | <1 mm |
| Still | 0 | 0 | 0 | <1 mm | <1 mm |

The pulse informed the delay, so this comparison is a tuning result.
The shift-only control is deliberately allowed to overextend. It is not
a shipping animation. The positive adjusted margins depend on simplified
contact assumptions and should be read alongside actual target errors.

## Separate speed trials

The additional trials ramp velocity over 0.75 s and run until approximately
55 cm of travel. Faster commands also accelerate harder. Distances are
absolute travel in cm. A miss means more than 5 mm of ankle target error
in a matched trial with stepping disabled. It measures this rig's reach
limit under the tested solver, not a universal human balance threshold.

| Speed, m/s | First visible shift | First lift | First miss without a step |
| ---: | ---: | ---: | ---: |
| 0.10 | 14.5 | 28.8 | 47.2 |
| 0.16 | 13.3 | 28.5 | 46.4 |
| 0.25 | 11.7 | 27.9 | 46.7 |
| 0.32 | 4.5 | 27.2 | 46.4 |
| 0.50 | 1.5 | 15.8 | 47.5 |
| 0.60 | 1.0 | 10.0 | 47.0 |
| −0.25 | 11.7 | 27.9 | 47.5 |
| −0.50 | 1.5 | 15.8 | 48.3 |

## Other tests and limits

The turntable rotates at 0.78 rad/s. At a 1 m radius, departure produced
about 0.78 m/s tangential speed and 0.78 rad/s visual spin. Steering
cancels free spin. This is kinematic velocity inheritance. No inertia
tensor or torque integration is involved. The tilt reaches ±7° with an
upright box and a slope clearance correction. In 540 idle ticks per mode
the reference point remained within 0.04 mm of its initial local position.
The tests cover the platform center region, not edge contact on a tilt.
Angular carry and split-floor balance are separate experiments.

The crossing test predicts closest approach over 1.1 s. One NPC has
priority and the other yields at a predicted separation under 72 cm and
resumes above 82 cm. All three scripted pairs completed the crossing.
Minimum center separations were 0.838, 0.830 and 0.827 m respectively.
This is a two-agent test without general multi-agent route planning.

The full split step, including moving the strip, sensing, animation and
controller, took about 0.14 ms median for one actor in the moderate run.
Timers exclude rendering and engine frame advance. See balance/results.csv
for the individual host-specific runs. This is an opt-in lab test and
does not add balance queries to the whole crowd.

## Reproduction

From the Godot 4.8 project root, use Python 3 with NumPy and pandas for
analysis. The viewer builder uses the standard library. The data archive
includes the Python files and raw CSVs.

~~~sh
out=$(mktemp -d)
godot --headless --fixed-fps 60 --script tests/split.gd -- "$out/split.csv"
godot --headless --fixed-fps 60 --script tests/split.gd -- "$out/instant.csv" --instant
godot --headless --fixed-fps 60 --script tests/speeds.gd -- "$out/speeds.csv"
godot --headless --fixed-fps 60 --script tests/check12.gd
godot --headless --fixed-fps 60 --script tests/angular.gd
python tests/evaluate12.py "$out" "$out"
python tests/view12.py "$out" "$out/inspector.html"
~~~

In the raw files mode numbers follow the L order starting at 0. Policy
0 holds, 1 shifts, 2 can step. Unreached events are −1 in speeds.csv and
blank in results.csv. Positions use metres, time uses physics ticks,
and us records microseconds. Margin and reach refer to projected neutral
stance. Supported_margin is the current estimate after weight transfer.
