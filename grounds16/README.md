# Fieldlab 16 · Locomotion Grounds

The runner starts in a precision lane. Switch that lane between seven calibrated surfaces. Continue past END to reach the Chaos deck, Updraft and Mud pit without a reset. The header buttons and number keys jump to fresh starts. Use **Trial → Gauntlet → Run trial** to traverse all remaining sections. **Cross**, **Brake** and **Weave** run one test from the current starting station.

Open Fieldlab-Grounds-16.html in a desktop browser with WebGL. The offline build keeps a local replay. The private hosted build also saves playtest data automatically. Use **Controls** to pause logging. **Results** remembers your last 20 automatic trials on the device and can reload their conditions. Changing a setting restarts the simulation and clears the current replay. Results are summaries. Download a recording before resetting if you need its exact poses.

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

The approach is 4 m. Distances in the Trial tab are measured from the spawn point. The 16 m active region ends at 20 m. A normal Cross releases movement at 21 m. Gauntlet from a precision start releases at 111 m. The auto driver follows a fixed heading and cannot plan around an obstacle. Timeouts are test outcomes. Manual play lets you jump and choose footpaths. In manual mode the runner continues to receive gusts and impacts while stationary inside a hazard. Pause to stop the clock.

## Inputs

| Action | Keyboard | Standard Xbox layout |
| --- | --- | --- |
| Move and look | WASD and mouse | Left and right sticks |
| Sprint or slow walk | Hold Shift or Z | RT or LT |
| Jump or shove | Space or F | A or X |
| Toggle trial or reset | Enter or Q | Y or B |
| Change station | 1–9, 0 | D-pad left or right |
| Camera or foot paths | C or T | RB or LB |
| Pause or replay | P or R | D-pad down or View |
| Slow or flag | V or M | Right or left stick click |
| Step through replay | Comma or period | Scrub with left stick |
| Panel or controls | Tab or H | D-pad up or Menu |

Click to capture, Esc to release. Drag to orbit when pointer lock is unavailable. The wheel zooms. The Follow and Overhead views use camera-relative movement. Other cameras keep W along the course. Press R to leave replay. F applies the configured shove speed, defaulting to 1.6 m/s. Zero degrees is forward and 90 degrees is right.

## Read the simulation

The simulation runs at 120 Hz. Camera and rendering are independent. The speed panel expands into per-foot readings. Load bars are estimates. The ground probe shows the nearest support under a swinging foot. Slip subtracts the velocity of the moving support at contact. Drift accumulates over planted samples. Clip reports maximum estimated sole penetration in millimetres. Tracks follow left ankle, right ankle and pelvis. Rings mark planned ankle targets projected onto the surface. Lines at contact show surface normals. Replay saves up to 60 simulated seconds including moving objects. On slow devices the simulation can run below real time.

This build uses a traction-limited root, nine probes per shoe, a procedural gait with two-link leg IK and baked upper-body samples. Ground contact changes can alter the path. The avatar can slip, brace and stumble. It does not simulate unrestricted ragdoll falls. Mud uses immersion, bed grip and drag. Projectiles use shape proxies against a chain of body spheres. Stones and cylinders roll on constrained areas. Railings, side equipment and gantries are decorative. High obstacles can block the runner, and extreme tests can produce visible overlaps. See reports/benchmark.md and reports/linked.md.

## Rebuild and verify

Run **python3 build.py** in this folder to rebuild the offline HTML. The Three.js r160 runtime and motion samples are included. The kit preserves licensing files in v14. The rendering library may print a legacy bundle warning.

With Node 20 or newer run the following from the same folder.

    node tests/terrain.cjs
    node tests/motor.cjs
    node tests/chaos.cjs
    node tests/gust.cjs
    node tests/pit.cjs
    node tests/linked.cjs
    node tests/benchmark.cjs --save

See tests/AGENT-API.md for a JSON-lines simulation interface. Use the same seed and inputs to reproduce a run in the same runtime. The browser course is composed by src/grounds.js. Individual sections own local geometry, surface queries, forces and visual replay. The private Site source also includes the write-only logger endpoint, SQL and tests. Its deployment build uses python3 build.py followed by bash scripts/build.sh and node scripts/validate-artifact.mjs. Node 24 runs scripts/test-logs.mjs.
