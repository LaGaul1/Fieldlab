# Fieldlab 17 · Recovery Grounds

Open **Fieldlab-Grounds-17.html** in a desktop browser with WebGL. Start on Breakaway and press Y or Enter to run the first trial. Use the D-pad or header to jump between sections. From Precision, walk through Chaos, Updraft, Mud pit, Breakaway and Pendulums in one continuous run. **Trial → Gauntlet → Run trial** drives from the chosen start to the last finish.

## Compare two conditions

Open **Trial → Quick run**. Each selection immediately starts a repeatable test with a fresh runner, adaptive feet and seed 2048. It replaces the runner settings and the terrain settings for that station. Results keeps the last 20 automatic summaries on the device. Download the replay before switching settings if you need exact poses.

| Quick runs | What to watch |
| --- | --- |
| Split · repeat and Split · reverse | Two 1.8 m/s pushes land 650 ms apart. Reversing the second sends the runner across the seam. Watch the left grip and recovery timer. |
| Turn · baseline, slick and rocks | The runner reverses at 11 m and heads forward again at 5 m. Compare how far the hips travel after each change of direction. |
| Panels · fixed, 60 ms and 400 ms | The amber warning precedes release. Slow it down to see whether the foot had already unloaded. |
| Swing · contact and Swing · dodge | Change the start phase of four free-swinging weights by half a second. The same approach produces two impacts or none. |

**Events** jumps directly to an impact, lost support, hard landing, reversal, shove or flag. Press E to inspect the latest one and cycle in replay. Select 0.25× or step back with comma. **Recovered** requires 18 grounded ticks with stress below 24% and horizontal velocity within 0.48 m/s of the current command, adjusted for mud. A second disturbance interrupts the timer. Recovery can finish away from the original line. These thresholds are working definitions for comparing tests.

The offline build keeps recordings in the tab. The private hosted version sends active playtest data to its own database. Controls can pause logging. Flagging a frame makes the available second before and after it easier to inspect. See [recording details](LOGS.md).

## Try these experiments

| Key | Station | Experiment |
| --- | --- | --- |
| 1 | Baseline | Start flat. Change grip, add a folded ramp or bank the surface. |
| 2 | Rock garden | Increase tilt and narrow the support cells. Keep the seed fixed as you vary height. |
| 3 | Foot traps | Increase opening length through the length of a shoe. Look for a toe hanging over a lip or an ankle wedging on exit. |
| 4 | Split grip | Select Brake at 7 m and speed 2.85 m/s. Run, mirror grip, repeat. Change phase from 0.50 to 0.25. The next loaded foot can reverse which side needs grip. |
| 5 | Loose stones | Compare locked and rolling supports with the same seed. More or larger stones can widen the minimum spread to fit. |
| 6 | Rollers | Try one locked cylinder. Unlock it, then reduce mass. Spacing is capped to fit the span. |
| 7 | Mixed trail | Fissures, split grip, rolling debris and rollers. Extreme settings expose reach and clipping failures. |
| 8 | Chaos deck | 80 moving plates tilt, reverse belt direction and change grip. Set shock impulse to zero to isolate support motion. A slower gait changes which piston is up on arrival. |
| 9 | Updraft | Three pairs of blowers lift you from below. Isolate a ballistic landing by cutting air control, then vary crosswind. Jet reach is the height where lift fades away. Momentum can take you higher. |
| 0 | Mud pit | Try zero throwers to isolate drag. Default three slots fire a rotating mix of balls, cubes, batons and dumbbells at predicted positions. Each slot reloads in 2 s by default. Short periods wait for a slower object's intercept. Change direction after launch to dodge. |
| − | Breakaway | Green panels respond to weight. Gray panels stay fixed. Change trip load, delay, depth, reset time, gap and grip. At 85 cm depth, try a 0.50 m offset to reproduce the rim failure. |
| = | Pendulums | Change strike height, arm length, angle, phase, mass and grip. Amber floor rings warn of an approach. Set mass to zero to disable momentum transfer. |

The approach is 4 m. Distances in the Trial tab are measured from the spawn point. The 16 m active region ends at 20 m. A normal Cross releases movement at 21 m. Gauntlet from a precision start releases at 171 m. Cutback uses two adjustable turn markers. Double push uses a relative angle for the second shove. Use 0° to repeat it or 180° to reverse it. The auto driver follows a fixed heading and cannot plan around an obstacle. Timeouts are test outcomes. Manual play lets you jump and choose footpaths. In manual mode the runner continues to receive gusts and impacts while stationary inside a hazard. Pause to stop the clock.

## Inputs

| Action | Keyboard | Standard Xbox layout |
| --- | --- | --- |
| Move and look | WASD and mouse | Left and right sticks |
| Sprint or slow walk | Hold Shift or Z | RT or LT |
| Jump or shove | Space or F | A or X |
| Toggle trial or reset | Enter or Q | Y or B |
| Change station | 1–9, 0, −, = | D-pad left or right |
| Camera or foot paths | C or T | RB or LB |
| Pause or replay | P or R | D-pad down or View |
| Slow or flag | V or M | Right or left stick click |
| Step through replay | Comma or period | Scrub with left stick |
| Next event in replay | E | Y |
| Panel or controls | Tab or H | D-pad up or Menu |

Click to capture, Esc to release. Drag to orbit when pointer lock is unavailable. The wheel zooms. The Follow and Overhead views use camera-relative movement. Other cameras keep W along the course. Press R to leave replay. F applies the configured shove speed, defaulting to 1.6 m/s. Zero degrees is forward and 90 degrees is right.

## Read the simulation

The simulation runs at 120 Hz. Camera and rendering are independent. The speed panel expands into per-foot readings. Load bars are estimates. The ground probe shows the nearest support under a swinging foot. Slip subtracts the velocity of the moving support at contact. Drift accumulates over planted samples. Clip reports maximum estimated sole penetration in millimetres. Tracks follow left ankle, right ankle and pelvis. Rings mark planned ankle targets projected onto the surface. Lines at contact show surface normals. Replay saves up to 90 simulated seconds including moving objects. On slow devices the simulation can run below real time.

This build uses a traction-limited root, nine probes per shoe, a procedural gait with two-link leg IK and baked upper-body samples. Ground contact changes can alter the path. The avatar can slip, brace and stumble. It does not simulate unrestricted ragdoll falls. Mud uses immersion, bed grip and drag. Projectiles use shape proxies against a chain of body spheres. Stones and cylinders roll on constrained areas. Railings, side equipment and gantries are decorative. High obstacles can block the runner, and extreme tests can produce visible overlaps. The pendulums use a simplified body capsule. Strike height changes the torso and hip reaction. See [precision checks](reports/benchmark.md), [linked course](reports/linked.md), [recovery experiments](reports/recovery.md) and [hazard limits](reports/limits.md).

## Next tests

1. Reproduce the panel rim failure at offsets −0.50 and +0.50 m. Compare a jump with a passive ride back up. Track the first invalid sole contact and the time spent waiting for support.
2. Mirror both grip and push direction. Repeat the 650 ms pair at several starting gait phases. Separate the effect of crossing the seam from left or right foot timing.
3. Trigger a pendulum impact just before and just after landing. Match horizontal impulse across knee and shoulder strikes. Measure the first stable plant, pelvis rotation and distance from the intended line.
4. Preserve any failing setup alongside its closest passing control. Keep at least three previous builds available for comparison.

## Rebuild and verify

Run **python3 build.py** in this folder to rebuild the offline HTML. The Three.js r160 runtime and motion samples are included. The kit preserves licensing files in v14. The rendering library may print a legacy bundle warning.

With Node 20 or newer run the following from the same folder.

    node tests/terrain.cjs
    node tests/motor.cjs
    node tests/chaos.cjs
    node tests/gust.cjs
    node tests/pit.cjs
    node tests/breakaway.cjs
    node tests/pendulum.cjs
    node tests/presets.cjs
    node tests/recovery.cjs --save
    node tests/limits.cjs --save
    node tests/linked.cjs
    node tests/benchmark.cjs --save

See tests/AGENT-API.md for a JSON-lines simulation interface. Use the same seed and inputs to reproduce a run in the same runtime. The browser course is composed by src/grounds.js. Individual sections own local geometry, surface queries, forces and visual replay. The private Site source also includes the write-only logger endpoint, SQL and tests. Its deployment build uses python3 build.py followed by bash scripts/build.sh and node scripts/validate-artifact.mjs. Node 24 runs scripts/test-logs.mjs.
