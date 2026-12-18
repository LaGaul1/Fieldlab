# Fieldlab 19 · Ragdoll Lab

Open **Fieldlab-Grounds-19.html** in a desktop browser with WebGL. Press **Enter** or **Y** to run into the pendulums. Press **T** to see the pink impact ring and lime markers at joints touching the floor. Choose **Events → First · Hip** in the default trial and step with comma and period. Press **R** to return to live play.

Read the [ragdoll knowledge base](research/Fieldlab-Ragdoll-Knowledge-Base.md) for research, source rights, test design, results and next experiments. See [joint response](reports/bends.md), [matched impacts](reports/ragdoll.md), [capture measurements](reports/mocap.md) and [playtest logging](LOGS.md).

## Try the new comparisons

Choose **Trial → Quick run**. The preset starts immediately. Select **0.25×** or use replay to compare one moment at a time.

| Tests | What to look for |
| --- | --- |
| Joints · hard, soft, recoil | Passive pendulum. First run with only hard limits, then add soft limits and resting tension, then add 85% limb recoil. Change single sliders under Body to isolate the effects. |
| Swing · contact, braced, passive, classic | Compare default active bracing, maximum bracing, no bracing and the prior procedural fall. Look at the first joint down and when the runner gets control back. |
| Push · low, high | Two lateral shoves with the same speed while running. The low shove is at 0.55 m, the high one at 1.55 m. |
| Rise · front, back, side | Try each measured get-up clock. The side landing uses a faster run on rocks and rolls into the nearer front or back routine. |

**Body** selects the response and timing. Active bracing adds pose tracking while falling. Passive leaves soft limits, resting tension and limb recoil available. Classic with Game timing reproduces build 18. Body grip scales surface friction during a physical fall. Substeps change the solver rate inside each simulation tick. Shove height affects commanded hits. Real hazards supply their contact locations. Settings changes reset the current trial.

Capture warps the existing recovery using hip elevation measured in three CMU recordings. It does not replay the original skeleton. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Fall and get back up

- In manual play, press **LT + X** or **K**. A standing drop tips backward. Momentum and bracing can change the outcome mid-stride. The on-screen Fall button works too.
- Press **A**, **Space** or **K** to get up. A request made during the fall queues for the first opportunity. By default the runner waits at least 0.85 s after entering Down before rising automatically. Under **Falls**, disable **Automatic get-up** to choose the timing yourself.
- Change **Impact threshold** and compare 1.15, 3.20 and 4.00 m/s. In the default approach these settings move the knockdown from the first impact to the second and then prevent it. Impact knockdowns can be disabled independently of deliberate falls.
- A new heavy strike can interrupt recovery. Time on the ground, time to stand and time to regain commanded speed measure different things. **Get up** marks the return of locomotion control. **Recovered** includes the subsequent stability test.

The impact score uses horizontal velocity transfer with adjustments for the hazard, swing speed and strike height. A low-speed touch can cause a stumble. On the floor, the runner slides according to grip and momentum. The head, torso and limbs supply collision samples so overhead swings can miss. A 17-point body model resolves motion during Active and Passive falls. The direction of the chest at recovery selects the assisted get-up. Full rigid-body ragdoll dynamics, support forces through the wrists, and precise contact across sharp terrain remain open work.

Use the D-pad or header to jump between sections. Walk from Precision through Chaos, Updraft, Mud pit, Breakaway and Pendulums in one continuous run. **Trial → Gauntlet → Run trial** drives from the chosen start to the last finish.

## Compare two conditions

Open **Trial → Quick run**. Each selection immediately starts a repeatable test with a fresh runner, adaptive feet and seed 2048. It replaces the runner settings and the terrain settings for that station. Results keeps the last 20 automatic summaries on the device. Download the replay before switching settings if you need exact poses.

| Quick runs | What to watch |
| --- | --- |
| Heavy swing | A 90 kg bob meets the runner on the first pass. Compare with a 2 kg bob at the same phase. |
| Fall forward and Fall backward | These force falls at 5 m on a flat floor. Compare the bracing and get-up animations in Side view. |
| Ice slide | A lateral shove on low friction tests how much momentum remains after a fall. |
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
| − | Breakaway | Green panels respond to weight. Gray panels stay fixed. Change trip load, delay, depth, reset time, gap and grip. At 85 cm depth, try a 0.50 m offset to test the step back up from a lowered panel. |
| = | Pendulums | Change strike height, arm length, angle, phase, mass and grip. Amber floor rings warn of an approach. Set mass to zero to disable momentum transfer. |

The approach is 4 m. Distances in the Trial tab are measured from the spawn point. The 16 m active region ends at 20 m. A normal Cross releases movement at 21 m. Gauntlet from a precision start releases at 171 m. Cutback uses two adjustable turn markers. Double push uses a relative angle for the second shove. Use 0° to repeat it or 180° to reverse it. The auto driver follows a fixed heading and cannot plan around an obstacle. Timeouts are test outcomes. Manual play lets you jump and choose footpaths. In manual mode the runner continues to receive gusts and impacts while stationary inside a hazard. Pause to stop the clock.

## Inputs

| Action | Keyboard | Standard Xbox layout |
| --- | --- | --- |
| Move and look | WASD and mouse | Left and right sticks |
| Sprint or slow walk | Hold Shift or Z | RT or LT |
| Jump or shove | Space or F | A or X |
| Fall or stand up | K or Space while down | LT + X or A while down |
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

This build uses a traction-limited root, nine probes per shoe, a procedural gait with two-link leg IK and baked upper-body samples. Ground contact changes can alter the path. The avatar can slip, brace, stumble and fall. Mud uses immersion, bed grip and drag. Projectiles use shape proxies against a chain of body spheres. Stones and cylinders roll on constrained areas. Railings, side equipment and gantries are decorative. High obstacles can block the runner, and extreme tests can produce visible overlaps. Upright pendulum contact uses a body capsule. During knockdowns it switches to joint and segment samples. Strike height changes the torso and hip reaction. See [falls](reports/knockdown.md), [footing](reports/footing.md), [precision checks](reports/benchmark.md), [linked course](reports/linked.md), [recovery experiments](reports/recovery.md) and [hazard limits](reports/limits.md).

## Next tests

1. Check hand and elbow clearance while getting up on slopes. Compare wrist drift with ankle drift on a moving belt.
2. Change the timing of a low second strike in 25 ms steps during a rise. Measure when support becomes strong enough to stay up.
3. Review the six extreme precision timeouts and the 144 mm sampled sole overlap on the maximum mixed trail. Preserve each failing condition with its closest passing control.
4. Keep at least three previous builds available for comparison.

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
    node tests/footing.cjs --save
    node tests/low-contacts.cjs
    node tests/fall.cjs --save
    node tests/mocap.cjs
    node tests/bends.cjs --save
    node tests/ragdoll.cjs --save
    node tests/handoff.cjs
    node tests/benchmark.cjs --save

See tests/AGENT-API.md for a JSON-lines simulation interface. Use the same seed and inputs to reproduce a run in the same runtime. The browser course is composed by src/grounds.js. Individual sections own local geometry, surface queries, forces and visual replay. The source kit includes the write-only logger endpoint, SQL and tests. For offline testing only the Python build is needed. The private deployment has a separate hosting manifest. Node 24 runs scripts/test-logs.mjs.
