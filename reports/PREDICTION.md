# Fieldlab 07 | Interruptible landing preview

## Control contract

The existing body resolves directional input, jump and collision first.
Only the visible skeleton uses a forecast. During walking or jogging the
preview is recomputed each physics tick from actual displacement, clip
phase and playback rate. Nothing in the preview writes movement velocity,
queues input or chooses the player's route.

An abrupt heading change (dot product below 0.94), stop or speed change
greater than 0.35 m/s in a tick clears the old horizontal anchor and
preview. Gradual changes immediately redirect the estimate. Confidence
ramps up again over about 100 ms of steady travel. That time applies
only to the visual forecast. Takeoff, flight, landing and unsupported
clips bypass it. Physics can still constrain motion at obstacles.
Visual facing and pelvis movement ease over time.

## What the solver chooses

The horizon is capped at 260 ms. Strike phases of 0.95 for walk and 0.04
for jog come from inspecting these two native motion cycles. Right contact
is offset by half a cycle. Recalibrate for other clips. Probes sample heel
and forefoot at the nominal strike and ±8 cm along travel. Candidate
cost weights uneven support, stride change and overextension. Missing
or implausibly high or low support rejects a candidate. This is a local
estimate for static ground, with no route planning or guarantee that a
sampled patch will remain reachable.

On walking swings, a cubic fore-aft adjustment slows the foot before
contact. The swing can rise early for a step and bias the stride toward
a flatter patch. Existing anchors and reach limits still apply. A
transient lateral pelvis correction of up to 1.2 cm anticipates load
transfer during walk and jog. Jogging retains the earlier foot path.
The correction is visual, with no artificial inertia applied to controls.
Backward and strafe remain comparison controls.

## How to reproduce

Use Godot 4.8 from the project root. For the offline analysis install
NumPy and pandas in a Python 3 environment. The supplied viewer runs
locally without those dependencies.

    mkdir -p build
    godot --headless --fixed-fps 60 --script tests/interrupt.gd
    godot --headless --fixed-fps 60 --script tests/mechanics.gd -- "$PWD/build/points.csv"
    python tests/analyze.py build/points.csv build
    python tests/view.py build/points.csv build/mechanics.csv build/inspector.html

In the viewer, choose Walk and ankle jerk. On stair ascent compare
stride bias, foot clearance and unreached target. Zero forecast time
means there is no current candidate. The recorded bias is the chosen
candidate offset before confidence weighting. The transfer trace is
the magnitude of the added horizontal pelvis correction.

## Evidence and limitations

The interruption suite applies six commands at 18 points in each of two
gaits. It checks the first displacement on an unobstructed runway and
ensures stale targets are cleared. Jump displacement is compared with
the same launch position and prediction disabled because collision
recovery can perturb the first airborne displacement. A separate wall
stop and 240 changing analog inputs exercise blocked and gradual turns.
These tests measure simulation response, not device or display latency.

Both runs in the 11 paired cases use the same controller, active legs K
and original J cadence. Off means reactive, on means predictive. The
recording has 19,840 frame rows. The controller positions match on every
paired frame. The evaluator uses the archived build 06 marker windows in
control06.csv so a raised foot cannot simply disappear from scoring.
Use these windows only with this exact protocol. The regression gate
checks the walking speeds for reduced 95th percentile acceleration and
jerk, and flat median drift under 3 cm. An individual visual result still
requires review.

At 1 m/s, ankle jerk fell from 733 to 618 m/s³ at the 95th percentile.
Median foot drift remained 0.73 cm. Stair ascent peak marker intrusion
fell from 2.63 to 1.16 cm, but near-ground coverage fell from 88.4% to
83.5%. The largest reach error remains 19.06 cm. The model can leave a
foot floating, and ramp acceleration increased. Next prioritize reachable
tread selection and support duration. The predictor is experimental.

See MECHANICS.md for the mass assumptions. Jerk is the third derivative
of smoothed marker position, using the larger ankle magnitude per frame.
Angular momentum rate measures change in the modeled angular momentum
per unit mass. The energy variation measure sums absolute changes per
second in each point mass's gravitational plus translational kinetic
energy, normalized by total mass. These are comparison proxies, not
measured effort or a physical conservation law. No joint torque or
momentum constraint slows player input. No claim is made that smaller
values always look better.
