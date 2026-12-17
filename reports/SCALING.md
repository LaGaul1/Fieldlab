# Fieldlab 10 · Shared clearance on static ground

The 100-character target was 2.5 ms for the movement and animation calls.
On the open deck, median time dropped by 68% from 4.376 to 1.420 ms.
On the two-wall course with an actual physics frame between samples, 238
of 240 ticks met the target. The remaining two illustrate why this is a
soft budget. These are elapsed times on this headless Linux host.

| Course | Actors | Sweeps median | Shared + smooth median | Shared + smooth p95 | Ticks within 2.5 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Open | 10 | 0.95 | 0.68 | 0.88 | 240/240 |
| Open | 25 | 2.26 | 1.00 | 1.31 | 240/240 |
| Open | 50 | 2.49 | 1.18 | 1.58 | 235/240 |
| Open | 100 | 4.38 | 1.42 | 1.87 | 239/240 |
| Open | 250 | 10.65 | 1.47 | 2.18 | 239/240 |
| Two walls | 100 | 4.53 | 1.34 | 2.02 | 235/240 |
| Two walls with physics frames | 100 | 4.79 | 1.40 | 1.92 | 238/240 |

## Where the savings come from

One box query per tick covers the population deck. The floor and player
are excluded from that query and checked separately. For static box
obstacles the system expands the world bounds by 26 cm to cover the NPC
footprint plus tolerance. It checks the envelope of the entire next move,
including its starting point. Near an edge, obstacle or player the ordinary
controller runs. The 60 Hz shortcut only applies to supported NPCs at the
known floor height, with zero vertical speed and no jump. The player
always runs the ordinary controller. The deck is checked again every tick.
An edited or missing floor, unsupported collider or more than 32 overlapping
shapes invalidates shared clearance. Use this only in the managed population
scene with its fixed box dimensions and collision layers. Other terrain
continues to use the existing sweeps. NPCs do not collide with one another.

T cycles these options while the population scene runs.

- Sweeps uses the 09 adaptive schedule and ordinary movement queries.
- Shared adds the deck check and aims at 66% of the selected time budget
  to reserve headroom for spikes. Both changes affect the timing comparison.
- Shared + smooth additionally samples interpolated animation tracks at
  30 Hz in L3 and 15 Hz in L4 while locomotion decisions remain at 15 and
  5 Hz. The animation clock consumes each interval once. Character movement
  still updates at 60 Hz. There is no extra interpolation on L2 or the player.

In the open 100-actor run 99.24% of NPC steps took the shortcut. In the
two-wall run that fell to 95.29%. Crowd detail remains adaptive. The
open 250-actor result included about 153 distant L4 actors on average
and many offscreen actors. It is not a benchmark of 250 detailed characters.

## How much stepping remains?

Over 240 recorded ticks per gait and level, the largest 3D change between
successive left ankle positions relative to the body fell as follows.

| Gait | Tier | Held poses | Extra clip samples |
| --- | --- | ---: | ---: |
| Jog | L3 | 23.8 cm | 13.0 cm |
| Jog | L4 | 57.0 cm | 23.8 cm |
| Walk | L3 | 13.2 cm | 6.6 cm |
| Walk | L4 | 37.1 cm | 13.2 cm |

This measures temporal stepping in a straight clip. L4 still holds the
pose for about three of four ticks. Ground sliding, perceived quality and
animation changes during turns require separate evaluation.

## Measurement protocol

Godot 4.8 headless at 60 Hz. Each mode gets two 180-tick passes with 60
warm-up ticks per pass. Mode order is 0,1,2,2,1,0 in the order shown above.
Every tick compares positions to the first pass. The player matched exactly.
NPC horizontal error was checked against 0.01 mm per axis and maximum
vertical deviation was under 0.001 mm from retaining the settled height.
The live test yields to the physics server between calls. The other tests
call the controller synchronously. All timers exclude drawing, HUD, file
writes and engine frame advance. These results do not predict total FPS.
The clearance test covers a thin obstacle, player proximity, edge, jump,
wall removal and moving or deleting the deck.

From the project root with Python, pandas and NumPy installed, run the
following. The standalone HTML inspector uses only the captured data.

~~~sh
out=$(mktemp -d)
godot --headless --fixed-fps 60 --script tests/clearance.gd
godot --headless --fixed-fps 60 --script tests/crowd_controls.gd
godot --headless --fixed-fps 60 --script tests/scaling.gd -- "$out/open.csv"
godot --headless --fixed-fps 60 --script tests/scaling.gd -- "$out/mixed.csv" --mixed
godot --headless --fixed-fps 60 --script tests/scaling.gd -- "$out/live.csv" --mixed --live
godot --headless --fixed-fps 60 --script tests/smoothing.gd -- "$out/smoothing.csv"
python tests/results10.py "$out" "$out"
python tests/view10.py "$out" "$out/inspector.html"
~~~
