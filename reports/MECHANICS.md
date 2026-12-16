# Fieldlab 06 · Contact, reach and balance

## What changed

The visual solver tracks a heel and ball on each foot, the foot's movement
relative to the skeleton origin and the nearby tread heights. Inferred
support can move from heel to ball while preserving the horizontal anchor.
The anchor releases on swing, lost support or excessive displacement.
The solver lowers the pelvis by up to 14 cm, solves a two-link leg in the
animated knee plane and restores the foot orientation. A reach limit
preserves segment lengths. Each frame begins by restoring the authored pose.
K toggles this layer. The physics controller never reads the solved pose.

An 8.5 cm margin around each walking marker checks for step edges. A higher
sample must differ by more than 6.5 cm to override the central sample.
A forward swing probe looks 12 cm ahead. These distances are prototype
choices for this rig. A step clipped by a ray is not a full mesh collision.
The non-native backward and lateral clips bypass this solver because their
forced grounding makes the same stance rules unreliable. Flight, takeoff
and landing also bypass it.

## Paired runs

Godot 4.8, fixed 60 Hz, original J cadence, K off versus on. For each of 11
courses the controller follows the identical world-space path in both runs.
The experiment uses 19,840 paired-mode frame rows in total. Headless runs
advance controller and skeletal playback manually against static geometry.
One repeatable trajectory per setting does not measure population variation.

The original markers define both measurement windows. Skip 24 startup
frames, enter within +2.5 cm, leave beyond ±4 cm, and keep only complete
intervals spanning at least 100 ms. Exclude the stop/turn/jump sequence
from drift estimates. Measure maximum horizontal departure from the initial
marker in each fixed window, even if the corrected foot subsequently lifts.
An interval can cover inferred contact during foot roll. Counts refer to
markers, not steps. Framewise near-ground coverage uses ±4 cm on any marker.
The leg solver and the scoring code are independent. They share marker
geometry. Repeated runs can show millimetre-scale numerical variation.

| Course | Original median drift | Assisted median | Original / assisted peak burial |
| --- | ---: | ---: | ---: |
| Walk, 1 m/s | 7.41 cm | 0.73 cm | 0.76 / <0.01 cm |
| Jog, 2.5 m/s | 12.57 cm | <0.01 cm | 1.16 / <0.01 cm |
| Stair ascent | 5.22 cm | <0.01 cm | 25.38 / 2.64 cm |
| Stair descent | 4.91 cm | <0.01 cm | 23.68 / <0.01 cm |
| Ramp | 8.16 cm | 0.68 cm | 1.56 / <0.01 cm |

Near-zero medians reflect a locked pivot. Jogging still reaches 3.77 cm
at the 95th percentile. For walking the 95th percentile of the larger
ankle acceleration rises from 19.30 to 31.49 m/s². Peak requested versus
achieved ankle position differs by 19.05 cm on ascent. This can leave a
foot floating. Inactive corrections report zero reach error by convention.
Compare these signals alongside drift and penetration. Next, predict the
landing location earlier and ease the foot into contact before heel strike.
Prefer a feasible lower tread over extending the leg beyond its reach.

## Engineering signals and assumptions

World axes are metres, +Y up. Markers t, k, a, h and b represent hip, knee,
ankle, heel and ball. L and R denote the sides. e and w are elbow and wrist.
A negative gap means the marker is below the surface sampled by its ray.
Velocity and acceleration use centered differences after a seven-frame
binomial smoothing pass on position. Avoid interpreting endpoint derivatives.
Spikes can reflect changes in animation state and discrete collision steps.

The model assumes symmetric point masses totaling 1 kg for normalization.
Half is at the trunk midpoint, 8% at the head, and per side 10% thigh,
4.5% shin, 1.5% foot, 3% upper arm and 2% forearm. Segment midpoints
are estimates. The upper arm begins at the chest proxy. These are tunable
engineering assumptions without calibration to a specific person.

* The weighted point average estimates mass center. Summing squared
  horizontal radii times mass estimates vertical-axis inertia per kg.
  Angular momentum uses each point's offset crossed with its relative
  velocity, weighted by mass. It excludes segment spin about its own center.
* Project the horizontal center onto the line between the two near-ground
  foot centroids. The clipped line parameter estimates right support share.
  A single contact gets all support. Horizontal distance to this line
  segment is a balance proxy, not a dynamic instability verdict.
* The knee moment proxy is the horizontal knee-to-support distance times
  that side's estimated share and 9.81. This models only a static vertical
  reaction per kg. It omits joint forces, muscles and horizontal reactions.
* The level-ground friction demand proxy divides horizontal center acceleration
  by 9.81 plus vertical acceleration. It assumes no other external force.
  Read only on flat ground. Very low denominators and absent support leave
  blanks. The level model does not account for slope normals.

These outputs cannot measure actual load, surface friction or muscle torque.
Support is inferred geometrically. Verify real force claims with suitable
instrumentation before drawing biomechanical conclusions.

## Rebuild and inspect

Use a writable absolute path for the capture. The example assumes a POSIX
shell, Python 3 with NumPy and pandas, and Godot 4.8. Python is optional for
playing the lab. The viewer is self-contained once generated.

    mkdir -p build
    godot --headless --fixed-fps 60 --script tests/mechanics.gd -- "$PWD/build/points.csv"
    python tests/analyze.py build/points.csv build
    python tests/view.py build/points.csv build/mechanics.csv build/inspector.html

Open inspector.html locally. Choose Stair ascent and inspect frame 299,
then compare the left ball clearance and unreached target. Use the arrows
on the scrubber to move by one frame. The left and right poses share the
controller's moving reference frame. Short ground lines sample the local
surface only. The timeline curves use the stored world measurements.
See summary.csv for percentiles and matched.csv for each scored interval.
