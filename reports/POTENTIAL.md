# Fieldlab 08 · Which poses keep more moves open?

**The starting pose mattered much more than the size of the search.** In a
level jog with Direct, a pose 47.0% through the clip had an ankle radius of
55.5 cm and exceeded the acceleration budget on every command. At 63.4%
through the clip the radius was 9.9 cm and all six commands fit. Both poses
allowed the player to perform every action. The difference was how much
the ankles had to accelerate to do it.

Those two poses illustrate the range. There are exceptions. In Single, the
jog pose at 80.6% had a 49.3 cm radius and all six commands still fit.
Where the feet are going matters too.

## Try it

In the running lab, hold Shift + D, press B, then change direction or jump
at different parts of the stride. V zooms in. M cycles the modes. Leave K
and H on. B measures the solved pose every tick, even in modes with no
six-way search. It adds work. Use P separately for contact drift. The
offline inspector shows continuous steady travel above and independent
six-command experiments below. The two views have different time bases.

## What the live score measures

Every 160 ms projection starts from actual displacement and tests forward,
stop, left, right, reverse and forward jump. The horizon rolls with each
new evaluation. Four floor rays check projected moving ground endpoints,
one ray checks jump headroom and two estimate current foot support.
The stop stays at the current root. A failed terrain check zeros that
branch. Point samples can miss walls, narrow obstacles and intervening
gaps. Only the movement controller resolves full-body collision.

For each usable direction, the predictor estimates how much leg extension
remains after a partial weight shift, how well a foot is positioned to
brace, and how close its lower marker is to the surface. Jump uses
compression for takeoff. The stronger leg contributes 78% of the support
term for ground motion and 58% for jumping. These are design weights.

Let r be the root mean square of the ankles' horizontal distances from the
vertical axis through the controller. A rigid turn through angle θ would
sweep a chord of length 2r sin(θ/2). The turn term uses this distance d.
Forward uses zero. Stop and jump use max(0, r − 0.10 m) for re-centering.

- Each available branch scores 100 × (0.30 × support + 0.70 × exp(−d / 0.60 m)).
- Pose potential is 75% of the six-branch mean plus 25% of the weakest branch.
  This expresses equal interest in the six commands with a penalty for
  sacrificing one. A score of 70 does not imply a 70% chance of success.
- The search tries small pelvis shifts before leg IK. It subtracts 285 ×
  squared shift in metres from each candidate's gain. The sweep term
  stays fixed within this search because the planned foot targets stay
  fixed. This limits how much a pelvis shift can improve actual turn cost.
  The live readout and test measurements recompute from the solved ankles.

Direct and Economy evaluate the original pelvis placement and 2.2 cm
shifts down, forward and back at 15 Hz in steady travel. Full adds two
sideways and four combined downward shifts and evaluates every tick.
Each evaluation reuses its terrain samples. The older 260 ms landing
preview remains separate. Sudden turns, speed changes, stops, blocked
travel and jumps discard stale corrections. Small changes can trigger
early refresh. No pose forecast schedules a future input.

Economy and Full use the weakest of the three prior turn scores to set
the rate of a critically damped visual turn. Radius uses only the reversal
chord for the same purpose. Direct and Single retain the earlier visual
turn. The controller always consumes the current command first.

## Independent outcome measure

Replay the same approach to a specific pose six times. Verify matching
pre-command positions, skeletal landmarks and scores. Issue each command
once. Measure both ankles for the next 18 ticks at 60 Hz, including the
command boundary. Use a seven-sample binomial smoother and centered
derivatives, with samples on both sides. The outcome is root mean square
(RMS) world-space acceleration over the two ankles and 300 ms. Jerk is
the corresponding third derivative. These are motion measurements from
one rig. They do not measure muscle effort, joint torque or player feel.

Each command has its own budget for each course and gait. The budget is
the 75th percentile of that command's RMS acceleration in 12 Single
calibration poses. **Breadth** counts how many of the six measured responses
fit those fixed budgets. The count measures a relative cost threshold.
It cannot tell us whether an action was anatomically feasible. The p50
and p90 columns show the effect of tighter and looser thresholds.

There were three sets of 12 approach times for each of three conditions
(level walk at 1 m/s, level jog at 2.5 m/s, stairs at 1 m/s). The sets use
disjoint starting ticks spread across a stride. Calibration uses whole
sample intervals. The half-interval set named heldout also informed early
turn tuning. The quarter-interval confirm set is the final comparison.
Each set includes five playable modes and one fixed damping control.
That gives 3,888 six-way experiment branches in total, with 1,296 in
confirm. Replayed clips share motion and terrain, so the observations
cannot establish performance on other rigs, gaits or players.

## How well did the prediction rank the poses?

Spearman rank correlations below use only the 12 Single poses per
condition in confirm. Higher is better. A smaller radius receives a
higher rank. Cost means the average RMS acceleration across six responses
or across three turns as indicated.

| Condition | Score vs breadth | Small radius vs breadth | Score vs lower cost | Small radius vs lower cost | Score vs lower turn cost | Small radius vs lower turn cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Level walk | .52 | .67 | .45 | .63 | .70 | .87 |
| Level jog | .62 | .76 | .76 | .87 | .80 | .95 |
| Stair walk | .55 | .75 | .52 | .78 | .71 | .83 |

The compact ankle measurement ranked these poses better on all three
courses. Its advantage is strongest for turns, where this rig's visual
rotation carries the feet around the body. Radius alone cannot check
floor support or headroom. The initial support-only prototype ranked
level walking poorly, which led to adding the sweep term.

## What changed after the command?

Means from confirm, 36 poses per mode. Score and breadth cover all six
commands. The remaining columns use the 108 turns per mode. Acceleration
is in m/s² and jerk in m/s³. Slip is mean horizontal travel in cm per
successive marker pair within 4 cm of the ground. A turn without any such
pairs has no slip value. Reach is mean peak ankle target error per turn
in cm. The 07 report uses different windows and statistics.

| Mode | Score | Breadth / 6 | Acceleration | Jerk | Slip | Reach | Facing completed on tick 1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Single | 56.43 | 4.50 | 51.70 | 1800 | 1.85 | 1.71 | 25.9% |
| Direct | 57.31 | 4.44 | 51.71 | 1800 | 1.85 | 1.61 | 25.9% |
| Economy | 57.31 | 4.50 | 53.22 | 1689 | 1.93 | 1.59 | 9.6% |
| Full | 57.56 | 4.50 | 53.22 | 1689 | 1.93 | 1.57 | 9.6% |
| Radius | 56.43 | 4.53 | 53.12 | 1683 | 1.93 | 1.68 | 9.6% |
| Fixed damping control | 56.43 | 4.47 | 53.59 | 1710 | 1.92 | 1.71 | 9.7% |

All modes reached 90% of the turn by tick eight. Fixed damping alone
accounts for most of the jerk reduction. Radius reduced turn jerk about
6.5% versus Single, with an increase in acceleration and sliding. The
0.03 advantage in breadth amounts to just one extra within-budget
response out of 216. Tightening the budget to the median favors Single
and Direct. There is no clear gain in breadth from searching more poses.

Direct is the lab default because it exercises all six predictions and
keeps first-frame facing. It reduced turn reach error around 5% versus
Single, but two fewer responses met budget. Single remains a good low-cost
choice. For a smoother visual turn, try Radius. Full offers little return
here. Next, compare ankle velocities and swing phase at matched radii,
then try changing the unplanted foot's path while preserving contact.
The two similar-radius jog examples make a useful regression case.

## Timing

Godot 4.8 stable, headless Linux, Intel Xeon Platinum 8573C. One actor,
60 Hz. Timed body.drive including controller, playback and IK. No drawing,
debug display, CSV writes, setup or physics-server frame advance in the
timer. Ten order-balanced 480-tick blocks per mode per course (level,
stairs, turns), after warm-up. 72,000 timed ticks. These are host-specific
elapsed times. The paired difference is the median difference from
Single in the same round and course. The small negative Radius delta
is within timing noise.

| Mode | Median block mean, µs/tick | Tick p95, µs | Paired change, µs/tick | Extra rays/tick | Poses scored/tick |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single | 145.1 | 236 | 0 | 0 | 0 |
| Direct | 165.6 | 270 | +19.1 | 1.75 | 1.00 |
| Economy | 165.8 | 275 | +21.9 | 1.75 | 1.00 |
| Full | 238.0 | 362 | +91.2 | 6.97 | 9.95 |
| Radius | 146.8 | 233 | −0.1 | 0 | 0 |

The ray and candidate columns count only the six-way search. Enabling B
adds seven rays and one evaluation for each measured tick. Input that
changes constantly can alter the refresh rate.

## Reproduction

Use Godot 4.8 and Python 3 with NumPy and pandas. Run from the project
directory. The HTML builder uses only the Python standard library.
Use a directory outside the project for raw captures.

~~~sh
out=$(mktemp -d)
for mode in single direct economy full radius; do
  godot --headless --fixed-fps 60 --script tests/interrupt.gd -- --$mode
done
godot --headless --fixed-fps 60 --script tests/check_options.gd
godot --headless --fixed-fps 60 --script tests/options.gd -- "$out/calibration.csv" --ablation
godot --headless --fixed-fps 60 --script tests/options.gd -- "$out/heldout.csv" --ablation --heldout
godot --headless --fixed-fps 60 --script tests/options.gd -- "$out/confirm.csv" --ablation --confirm
python tests/summarize.py "$out/calibration.csv" "$out/heldout.csv" "$out/confirm.csv" --out "$out"
python tests/breadth.py "$out/calibration.csv" "$out/heldout.csv" "$out/confirm.csv" --out "$out"
godot --headless --fixed-fps 60 --script tests/potential.gd -- "$out/capture.csv"
python tests/potential_view.py "$out/capture.csv" "$out/inspector.html" --poses "$out/poses.csv"
godot --headless --fixed-fps 60 --script tests/cost.gd -- "$out/cost.csv"
~~~

The [compact tables](potential/) retain both validation sets and timing
by course. In the response CSV files, policy IDs 0 through 5 mean Single,
Economy, Full, fixed damping, Direct and Radius. The runtime M switch has
no fixed control, so its index 3 selects Radius. In poses.csv, p50, p75
and p90 are counts. The six command columns are p75 budget minus observed
acceleration in m/s². Positive margins are under budget. The continuous
capture holds 5,400 pose records across five courses and three strategies.
Steady travel is shared between Direct and Economy and between Radius
and Single. The code for each measurement is in the tests directory.
