# Fieldlab 21 · Single-step comparison

Standing shoves use a one-step budget. The test runs at 120 Hz with seed 2048 and adaptive feet. Run `node tests/balance.cjs --save` to repeat the trials and refresh this report.

## Shoves from rest

Each trial settled for one second on the adjustable flat surface at z = 4.5 m. One positive X velocity change followed, with no further movement input. Grip was 0.95 and strike height 1.25 m. The rows are sampled responses. Transitions may occur between the tested values.

| Shove (m/s) | Reaction | Margin (mm) | Peak travel (mm) | Recovery (ms) | Stable stop (ms) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0.02 | Touch | 614 | 0 | 142 | 242 |
| 0.075 | Touch | 595 | 1 | 142 | 250 |
| 0.08 | Brace | 594 | 1 | 142 | 250 |
| 0.25 | Brace | 535 | 5 | 142 | 267 |
| 0.55 | Brace | 432 | 19 | 150 | 300 |
| 0.65 | Brace | 398 | 26 | 167 | 308 |
| 0.7 | Step · Planted | 381 | 30 | 542 | 642 |
| 0.75 | Step · Planted | 364 | 34 | 542 | 642 |
| 0.9 | Step · Planted | 312 | 48 | 542 | 642 |
| 1 | Step · Planted | 278 | 59 | 542 | 642 |
| 1.25 | Step · Planted | 192 | 90 | 542 | 642 |
| 1.5 | Step · Planted | 106 | 129 | 542 | 658 |
| 1.6 | Stumble · Planted | 72 | 146 | 667 | 767 |
| 1.75 | Stumble · Planted | 20 | 174 | 667 | 767 |
| 1.85 | Stumble · Failed | -14 | 1054 | 3292 | 3392 |
| 1.95 | Stumble · Failed | -49 | 1067 | 3292 | 3392 |
| 2 | Stumble · Failed | -72 | 1044 | 3292 | 3392 |
| 2.05 | Fall | -96 | 694 | 2808 | 2908 |
| 2.5 | Fall | -304 | 898 | 2800 | 2900 |
| 3 | Fall | -535 | 1125 | 2792 | 2892 |
| 4 | Fall | -997 | 1526 | 2775 | 2875 |

Margin is estimated support including available reach minus the projected disturbance. Negative values indicate a predicted shortfall. The initial reaction and any subsequent step outcome are shown together.

Peak travel measures horizontal root displacement from the starting point. Recovery is the first recorded Recovered event. A stable stop requires 30 consecutive grounded ticks with speed below 0.04 m/s, balance below 0.24, a loaded foot and no ongoing fall. Both clocks start at the shove. A dash indicates that an event was absent.

## Corrective foot placement

Each row repeats the 1.00 m/s shove with only the named change. The baseline uses 0.42 m reach, 180 ms delay and 55% bracing. The reverse row points along negative X.

| Change | Reaction | Foot | Proposed (mm) | Lift (mm) | Travel (mm) | Miss (mm) | Loaded (ms) | Stable stop (ms) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | Step · Planted | R | 234 | 78 | 234 | 0 | 258 | 642 |
| Reverse | Step · Planted | L | 236 | 78 | 236 | 0 | 258 | 642 |
| Grip 0.12 | Stumble · Planted | R | 323 | 78 | 323 | 0 | 258 | 1433 |
| Grip 1.80 | Step · Planted | R | 234 | 78 | 234 | 0 | 258 | 642 |
| Height 0.45 m | Step · Planted | R | 138 | 78 | 138 | 0 | 258 | 642 |
| Height 1.75 m | Step · Planted | R | 294 | 78 | 294 | 0 | 258 | 642 |
| Reach 0.10 m | Stumble · Planted | R | 103 | 78 | 103 | 0 | 258 | 767 |
| Reach 0.80 m | Step · Planted | R | 234 | 78 | 234 | 0 | 258 | 642 |
| Delay 80 ms | Step · Planted | R | 171 | 78 | 171 | 0 | 192 | 575 |
| Delay 450 ms | Step · Planted | R | 402 | 78 | 402 | 0 | 425 | 808 |
| Brace 0% | Step · Planted | R | 271 | 78 | 271 | 0 | 258 | 642 |
| Brace 100% | Step · Planted | R | 210 | 78 | 210 | 0 | 258 | 642 |

Proposed and travel are horizontal distances from the pre-hit ankle position to the target and actual first loaded landing, respectively. Lift is the peak rise above the initial ankle height. The loaded clock ends when the selected foot carries weight after an unloaded interval. Miss is its remaining horizontal distance from the original target at that tick.

## After the foot lands

Two extra runs use the same 1.10 m/s shove and change only grip. The runner can reach the target and still fall. The speed column measures motion along the shove direction on the last tick before the controller judges the step. Each time is measured from the original hit.

| Grip | Outcome | Loaded (ms) | Check (ms) | Speed (m/s) | Fall (ms) | Standing (ms) | Stable stop (ms) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.20 | Stumble · Failed | 258 | 300 | 0.53 | 300 | 3167 | 3408 |
| 0.22 | Stumble · Planted | 258 | 300 | 0.47 | – | – | 1067 |

## Moving pendulums

Each setting ran twice. Per-tick poses, velocity, contact data, reactions and hazard effects matched between repeats in this runtime. The first four trials vary bob mass. The final two trials change the approach speed and lateral offset.

| Bob (kg) | Speed (m/s) | Offset (m) | First tick | First reaction | Hits | Falls | Getups | Outcome |
| ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- |
| 1 | 2.85 | 0.00 | 254 | Brace | 6 | 0 | 0 | Finished |
| 4 | 2.85 | 0.00 | 254 | Brace | 7 | 0 | 0 | Finished |
| 24 | 2.85 | 0.00 | 254 | Step | 3 | 1 | 1 | Finished |
| 90 | 2.85 | 0.00 | 254 | Step | 3 | 1 | 1 | Finished |
| 24 | 5.20 | 0.50 | 252 | Touch | 3 | 0 | 0 | Finished |
| 24 | 1.35 | -0.50 | 498 | Stumble | 4 | 0 | 0 | Finished |

The first contact can graze an arm before the bob reaches the body. The table below selects the largest transferred velocity change in each run.

| Bob (kg) | Speed (m/s) | First contact | Peak tick | Peak contact | Impulse (N·s) | Velocity change (m/s) | Reaction |
| ---: | ---: | --- | ---: | --- | ---: | ---: | --- |
| 1 | 2.85 | Left Hand | 254 | Left Hand | 11.72 | 0.16 | Brace |
| 4 | 2.85 | Left Hand | 258 | Left Shoulder | 32.08 | 0.43 | Step |
| 24 | 2.85 | Left Hand | 258 | Left Shoulder | 156.08 | 2.08 | Fall |
| 90 | 2.85 | Left Hand | 257 | Left Shoulder | 313.84 | 3.66 | Fall |
| 24 | 5.20 | Right Hand | 358 | Right Forearm | 54.51 | 0.69 | Step |
| 24 | 1.35 | Spine | 890 | Spine | 102.66 | 1.37 | Step |

## Checks

All checks passed across 34 stationary shoves and 12 pendulum runs.

The results describe this simulation and do not establish human balance limits.
