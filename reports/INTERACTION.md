# Fieldlab 11 · Riders and lane traffic

## Play the two tests

F8 starts the platform course. The player starts on the left and the
passenger on the right. Stand still and toggle P to inspect contact drift
relative to the surface. Use L to cycle combined translation, parked,
horizontal shuttle and lift. Home restarts the current motion. Walk with
Shift + W, reverse with Shift + S and try a jump as the deck changes
direction. Hold D to walk into the passenger. O toggles the recovery step
and restarts the trial. V zooms in. Repeat F8 to return.

F9 opens the crowd. I toggles body contact and resets the scene so
characters never start a contact trial inside each other. N changes count.
The player always receives current input. Crowds use the earlier adaptive
animation schedule and keep collision active at all detail levels.

## Moving reference frame

A 5.8 by 3.8 m platform follows a prescribed translation. One position
sample per tick gives both riders the same floor displacement. The carrier
is on layer 4. During carry it is excluded from the sweep, as is the other
rider when both have support. Normal walking uses the deck again. The
player's requested step is swept in deck coordinates against the expanded
passenger footprint. A blocked component can stop while the tangent
component continues. Both riders are translated before separate movement
to avoid comparing a new rider position with an old one.

The animation receives self-propelled travel after carry. Active foot
anchors move with the deck. Contact measurements transform heel and ball
positions into the hit surface's coordinates and end the interval on a
surface change. At separation the current tick has already supplied
carrier displacement. Subsequent flight ticks inherit its horizontal
velocity and the initial vertical velocity includes lift speed. Fresh
directional input remains additive. Landing clears inherited motion.

Across 540 idle ticks in each of four modes, the greatest player root
displacement relative to the floor was 0.0024 mm. This is numerical
position stability, not a measure of visible foot sliding. Twelve launch
tests covered three start times per mode, including airborne redirection
and reboarding. Separate tests checked blocking, dismount, ground landing
and immediate input during a recovery step.

This prototype handles a single rigid translating platform with a standing
passenger. It does not cover rotation, multiple moving supports, crushing,
or general moving obstacles. Use Home after leaving the deck.

## Recovery step

The platform trial alone enables this experimental visual correction.
At a grounded stop, save both ankle positions relative to the root before
restoring the previous leg solve. Return the higher foot first, then the
other, with 240 ms swings staggered by 200 ms. A smooth interpolation and
an arc up to 8.5 cm lead to the authored target. New movement interrupts
the correction immediately. The 440 ms window was tuned with these
replays. It needs testing on more rigs and unseen stride phases.

| Condition | Original peak ankle change | Recovery peak |
| --- | ---: | ---: |
| Release walking input, combined | 9.90 cm | 7.61 cm |
| Reach passenger, combined | 21.23 cm | 10.96 cm |
| Release walking input, parked | 9.90 cm | 7.61 cm |
| Reach passenger, parked | 14.44 cm | 13.60 cm |

Each peak is the maximum 3D root-relative movement of either ankle between
successive ticks in the first half second from idle entry. Playback used
identical controller positions and clip names in both versions. This metric
describes visual abruptness. Near-ground marker excursion in stops.csv is
a different measure. It can span a clip transition and can fall when a
foot is lifted. The earlier coverage and contact caveats still apply.

## Crowd cost

A spatial hash with 1.2 m cells limits neighbor checks. Scripted NPCs in
opposing X lanes reduce speed over the last 0.8 m of center separation.
Each move is capped at the remaining clearance above 0.464 m. Characters
use 0.46 m square footprints. Cell searches include a movement margin
and read updated positions for actors that have already moved. The player
uses engine collision checks and is included in the neighborhood snapshot.
The shared shortcut assumes these lane commands and a clear, flat deck.
This test permits queues and head-on stops. It does not plan detours or
resolve general free-direction crowd navigation. Update order can affect
who yields. Ghost mode disables NPC pair handling and restores 10 behavior.

| Actors | Median ms with contact | p95 ms | Ticks within 2.5 ms | Overlapping pair-ticks off → on |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 0.95 | 1.28 | 360 / 360 | 206 → 0 |
| 25 | 1.39 | 1.94 | 359 / 360 | 374 → 0 |
| 50 | 1.54 | 2.17 | 351 / 360 | 1734 → 0 |
| 100 | 1.54 | 2.02 | 358 / 360 | 3438 → 0 |
| 250 | 2.34 | 3.13 | 258 / 360 | 9564 → 0 |

Headless Godot 4.8 on Linux, fixed 60 Hz. Each count used off, on, on,
off order. A pass had 60 warm-up ticks and 180 measured ticks. Timers
covered the controller, crowd schedule, contact work and animation calls.
Physics frames advanced between samples, outside the timer. Rendering,
input collection, verification and CSV writes are excluded. Timing varies
with host load and adaptive detail. Contacts can change the workload by
stopping players or NPCs. A faster median in one run does not establish
that adding checks reduces cost. At 250 the p95 target is missed.

A separate X-sorted check compares upright boxes every tick outside the
timer. A pair counts once per tick with simultaneous vertical overlap and
more than 1 mm overlap on both horizontal axes. This is not a count of
unique encounters or a test of between-tick penetration.

## Reproduce from project root

Use Python 3 with pandas and NumPy. The data archive also includes the two
Python scripts. Run them with the extracted data folder as both input and
output for evaluation, then supply an HTML output path for the replay.

~~~sh
out=$(mktemp -d)
godot --headless --fixed-fps 60 --script tests/ferry.gd -- "$out/ferry.csv"
godot --headless --fixed-fps 60 --script tests/boarding.gd
godot --headless --fixed-fps 60 --script tests/ride_trace.gd -- "$out/original.csv" --original
godot --headless --fixed-fps 60 --script tests/ride_trace.gd -- "$out/trace.csv"
godot --headless --fixed-fps 60 --script tests/traffic.gd -- "$out/traffic.csv" --live
python tests/evaluate11.py "$out" "$out"
python tests/view11.py "$out" "$out/inspector.html"
~~~
