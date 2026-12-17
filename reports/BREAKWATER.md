# Breakwater · playable experiment 14

The course is a standalone port. It samples the Godot animation library and
uses an independent player motor in both the browser and the Node environment.
The existing Godot split-floor, moving-platform, crowd and rail scenes remain
separate. This demo focuses on a single runner. Mouse, keyboard and standard
gamepad mapping are supported. Tests covered keyboard input and a synthetic
standard-layout pad. Physical controller latency and mappings still need a
hardware check.

## Track A · Reference mechanics

A planar fixed-height inverted pendulum tests 27 possible actions per scenario,
enforcing finite support and horizontal friction during the simulated portion.
The 240 Hz reference and a 480 Hz check made the same 81 grid choices. The
test set contains 130 additional speed and friction pairs. Across both splits
there are 5,697 candidate records and 61,742 states. The chosen hold, step or
failure comes from the solver. The result depends on assumed pressure control,
step timing, reach and success criteria. It does not validate human biomechanics.

The 48,330-byte table stores position and velocity every 50 ms. The runtime
uses cubic Hermite interpolation of these samples and consumes the landing
cue directly. A comparison of 10,679 positions at the gameplay rate against
the 59 successful grid traces gave 0.006 mm RMS error and 0.1785 mm maximum
error on the model's horizontal trajectory. This measures numerical fidelity
of the curve alone. It says nothing about the pose, real balance or the
accuracy of an unseen impulse. On the latter problem even the simple nearest
lookup missed 6 of 130 categories. See [the model and held-out checks](../reference/README.md).

## Track B · Playable motion

- At 120 Hz the motor integrates desired velocity with acceleration limits,
  checks floor height and step-up clearance, then poses the character. The
  camera and graphics run independently. Very slow machines cap elapsed time
  at 160 ms per frame to avoid runaway catch-up.
- Sampled upper-body motion is phase aligned to a two-leg gait. Each swing
  predicts its next foot target from current velocity and the remaining
  cycle time. Feet can release on sharp reversals. Heights along the swing
  and discontinuities under the sole inform the ankle target. The pelvis
  lowers for reach, and an analytic two-link solver places each knee.
- At rest a shove loads one of four speeds and two friction values. On firm
  ground the 0.95 m/s test prescribes a 47 cm step with touchdown at 267 ms.
  On low grip the same search has no feasible action. An animated crouch
  and return takes over. The visible trailing-foot adjustment is cosmetic.
  Grip only affects this test. Sprint traction is unchanged.
- Replay stores up to 960 samples in memory. Echoes show three previous
  poses 22 ticks apart. Export saves JSON to your device. The first reset
  frame has no input. Read push.travel for horizontal displacement during
  the shove. Browser replay is a pose record, not a full simulator checkpoint.

### Checks on this build

| Trial | Result |
|---|---|
| Movement sequences | 12 scripted paths passed continuity and height checks |
| Move or jump during recovery | 120/120 on the first simulation tick |
| Straight stairs at 1.35, 2.85, 5.2 m/s | 15,714 heel, ankle and toe centreline samples, none more than 1 mm below terrain |
| Paired deterministic agent routes | 3/3 reached the 24 m goal zone on tick 997 |
| Archived Godot regressions | smoke, movement, interrupt, angular, check12 and check13 passed |

At 1.35 m/s, mean horizontal ankle speed within 30 mm of resting height was
0.3614 m/s for sampled clip placement and 0.1212 m/s for adaptive feet.
The two modes spent 38.9% and 60.2% of samples in this band respectively.
Coverage differs even more for running. These are drift indicators with
different sample sets. Zero movement of deliberately pinned foot anchors
alone would be a poor measure of visual quality. The sole test uses a flat
three-point approximation along the foot rather than mesh collisions. It
does not cover arbitrary angles. Watch the riser during diagonal reversals,
especially as a foot leaves the edge.

The first development build let a stale sprint anchor jump more than a
metre when it released. A bounded transition and revised gait prevented
recurrence on the tested paths. Fast swings can still advance up to 10 cm
in one simulation tick. Inspect [movement](breakwater/motion.json),
[physics](breakwater/physics.json), [curve reconstruction](breakwater/decoder.json)
and [agent routes](breakwater/routes.json) for raw checks.

### Next decision

Spend the next physics pass on re-planning after a change to support or a
second impulse. Freeze the current test set and generate a new evaluation
split near the first-step boundary. For gameplay, prioritize exported runs
with visible slide, a knee snap or an unwanted delay. Keep the two evaluations
separate so a numerically precise curve cannot mask poor motion.
