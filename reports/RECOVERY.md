# Fieldlab 13 · How much support does a pose need?

The F6 experiment applies a single forward disturbance after half a second
of quiet stance. L cycles eight cases. O unlocks responses in order from
passive through adaptive. Home restarts. F6 exits. Movement, jump or disabling
leg assistance cancels the experiment. F7 retains the independent floor test.

## Recorded results

The input is initial forward capture error, a scalar that represents how far
ahead of equilibrium the projected balance point starts. It is neither the
distance the character moves nor a measured force. The 5 mm target applies
to this model variable. Times below include the integration tick.

| Initial error | Cheapest feasible plan | First below 5 mm |
|---|---|---:|
| 40 mm | Ankle | 417 ms |
| 82 mm | Ankle, hip | 717 ms |
| 120 mm | Ankle, hip, spine, arms | 833 ms |
| 140 mm | Ankle, hip, step | 900 ms |
| 180 mm | All except hand | 950 ms |
| 220 mm | Drop to crouch | — |
| 220 mm with rail | Ankle, hip, brace | 883 ms |
| 300 mm with rail | Drop to crouch | — |

The middle cases expose a useful change in strategy. At 140 mm a step
replaces the torso and arm corrections. At 180 mm all five are needed.
For the rail pair, the wrist reached the near face at 150 ms. The rear
foot reached the step target at 250 ms in both stepping trials. Maximum
ankle tracking error across all trials was under 0.30 mm relative to IK
targets. This does not measure sole slip against an arbitrary surface.

## What is simulated

The solver uses a forward capture-error approximation at 60 Hz. Write x
for error, k = 3.4/60 and C for the sum of available equivalent support
offsets in metres. Each tick uses x_next = x + k (x − min(C, 3x)).
These response magnitudes, onset delays and disruption weights are tuning
assumptions. Changing the weights can change which strategy wins.

| Action | Offset mm | Delay ticks | Disruption | Solo recoverable error mm | Median / p95 µs |
|---|---:|---:|---:|---:|---:|
| Passive | 0 | 0 | 0 | 0.18 | 110 / 212 |
| Ankle | 60 | 0 | 1 | 57.23 | 110 / 171 |
| Hip | 45 | 3 | 3 | 36.32 | 110 / 161 |
| Spine | 32 | 4 | 4 | 24.56 | 109 / 159 |
| Arms | 24 | 6 | 5 | 16.51 | 113 / 161 |
| Step | 190 | 15 | 18 | 68.26 | 110 / 165 |
| Brace | 320 | 9 | 28 | 163.06 | 118 / 170 |
| Drop | — | — | fallback | — | 111 / 160 |

Solo limits are calculated with ideal timing. For each combination the
planner starts with 5 mm at tick 60 and works backward using the smaller
of x_next/(1−2k) and (x_next+kC)/(1+k), capped at 330 mm each tick.
The 64 results are sorted once per lab creation by disruption and then
bit mask. The first allowed plan with enough reserve wins. Scanning took
6 µs median and 11 µs p95 on 24 adaptive decisions, excluding table setup.
A forward simulation independently checked all 64 availability masks for
166 starting errors from 0 through 330 mm. All 10,624 decisions agreed.

Ankle support is modeled through planted-foot IK and sway. Hip translation,
spine pitch, arm swing, rear-foot swing and two-link wrist placement run on
the actual skeleton. The step and brace require an ankle or wrist within
8 mm of a known target before they contribute. Losing the rail in a
separate test forced the fallback. The drop lowers the pelvis and folds
the torso. It terminates the error simulation and holds the pose until
input or reset. It is a precursor to a controlled fall, without impact,
ragdoll or stand-up dynamics. Root motion and collision remain player driven.

The model does not infer torque, contact force, friction, or centre of mass
from the rig. The rail and floor are authored fixtures. F6 does not yet
generalize to arbitrary surfaces, sideways pushes, multiple impacts or
the moving F7 floor. These traces are suitable for reproducing the controller
and testing regressions. Using them as physical ground truth would teach
the assumptions above. Next test a second push during swing and compare
replanning against the current one-shot decision.

## Timing and validation

Godot 4.8 headless, fixed 60 Hz, one actor. Three repeats of 7 policies ×
8 cases produced 168 runs. The adaptive update took 118 µs median and
196 µs p95 over 2,184 post-onset ticks. The component table measures a
whole character update with a forced mask on ticks 1–30 after planning,
12 repeats each, same 40 mm starting error and rail fixture. Passive holds
the same solver path with zero support. These are elapsed times including
movement and animation, excluding rendering, file output and frame waits.
Small differences overlap host jitter. Do not add the rows or extrapolate
them to a crowd. The planner optimizes disruption, with runtime reported
separately. All 40 directional and jump interruptions passed on the first
physics tick. The previous 11 regression scripts also passed.

## Reproduce from the project root

    mkdir -p data
    godot --headless --editor --quit
    godot --headless --fixed-fps 60 --script tests/check13.gd
    godot --headless --fixed-fps 60 --script tests/recovery.gd -- "$PWD/data/raw.csv"
    godot --headless --fixed-fps 60 --script tests/components13.gd -- "$PWD/data/components.csv"
    python tests/evaluate13.py data reports/recovery
    python tests/view13.py data/raw.csv replay.html

The measurements archive can also be used alone. In its extracted directory
run python evaluate13.py . results and python view13.py raw.csv replay.html.
The first repeat contains 17 joint positions in metres relative to the test
origin. Later repeats omit joint columns. Frame zero records the state after
the first update. Contact flags use the tick start time. The field plan_us
is held for the trial and should only be counted at frame zero. A wrist
error of −1 indicates no attempted brace. For drops, error freezes at exit.
Policy indices 0–6 follow the O menu, mode indices 0–7 follow the table above.
See [runs](recovery/runs.csv) and [component costs](recovery/cost.csv).
