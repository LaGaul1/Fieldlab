# Fieldlab 21 · Recovery steps

At grip 0.12, a 1.10 m/s sideways shove led to a fall with one recovery step available. With up to three steps the runner stayed upright. Reversing the shove switched the first recovery foot.

## Matched grip sweep

Each run starts at rest on level ground, with seed 2048, phase 0.50 and adaptive feet. The shove occurs on tick 121 at 1.25 m height. Only the step budget changes within each pair. A dash in a landing sequence means that no loaded recovery landing was measured.

| Grip | One step | Landings | Up to three steps | Landings | Slip (mm) | Stable stop (ms) |
| ---: | --- | --- | --- | --- | ---: | ---: |
| 0.08 | Fall, got up | – | Fall, got up | – | 0 | 2942 |
| 0.10 | Fall, got up | R | Stayed up | R → L → R | 1772 | 1742 |
| 0.12 | Fall, got up | R | Stayed up | R → L → R | 1354 | 1525 |
| 0.16 | Fall, got up | R | Stayed up | R → L | 1001 | 1267 |
| 0.20 | Fall, got up | R | Stayed up | R → L | 734 | 1117 |
| 0.22 | Stayed up | R | Stayed up | R → L | 699 | 1067 |
| 0.35 | Stayed up | R | Stayed up | R | 344 | 825 |
| 0.95 | Stayed up | R | Stayed up | R | 0 | 642 |

Slip and stop refer to the three-step run. Slip sums both planted sole pivots relative to the surface from the shove until the first fall or the end of the run. A stable stop requires 30 consecutive grounded ticks below 0.04 m/s with balance below 0.24, a loaded foot and no ongoing step or fall. Stop time begins with the last shove.

## Foot motion at grip 0.12

Across the eight paired settings, the extra steps prevented 4 falls. The example below selects the longest measured recovery sequence and breaks ties by lower slip. Each landing requires an unloaded interval followed by positive contact load. Both recovery runs also check alternating feet, more than 10 mm lift and travel, and landing positions at least 30 mm apart.

In the rightward three-step trial the runner moved up to 525 mm from the start. The combined slip of the two planted soles reached 1354 mm. The largest ankle displacement in one tick was 39 mm.

| Direction and budget | Step | Foot | Lift (mm) | Travel (mm) | Loaded tick | Target error (mm) | Check tick | Speed at check (m/s) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Right · 1 | 1 | R | 78 | 369 | 152 | 0 | 157 | 0.76 |
| Right · 3 | 1 | R | 78 | 369 | 152 | 0 | 157 | 0.76 |
| Right · 3 | 2 | L | 78 | 326 | 186 | 0 | 191 | 0.42 |
| Right · 3 | 3 | R | 190 | 329 | 220 | 0 | 225 | 0.09 |
| Left · 3 | 1 | L | 78 | 372 | 152 | 0 | 157 | 0.76 |
| Left · 3 | 2 | R | 78 | 326 | 186 | 0 | 191 | 0.42 |
| Left · 3 | 3 | L | 116 | 320 | 220 | 0 | 225 | 0.09 |

Lift is the highest unloaded ankle position above its 95 mm standing height. Travel measures horizontal ankle displacement from the tick before that step to its first loaded contact. Target error is the distance to the proposed landing point in the horizontal plane. At the later check tick, the controller assesses the speed still present along the shove direction. The test compares this with the preceding frame’s root speed.

## Step settings

Each trial repeats the selected rightward shove. The budget is a maximum. Cadence and settling speed are configured values.

| Budget | Cadence (s) | Settle (m/s) | Landings | Outcome | Stable stop (ms) |
| ---: | ---: | ---: | --- | --- | ---: |
| 1 | 0.24 | 0.40 | R | Fall, got up | 3400 |
| 2 | 0.24 | 0.40 | R → L | Stayed up | 1517 |
| 3 | 0.24 | 0.40 | R → L → R | Stayed up | 1525 |
| 4 | 0.24 | 0.40 | R → L → R | Stayed up | 1525 |
| 5 | 0.24 | 0.40 | R → L → R | Stayed up | 1525 |
| 6 | 0.24 | 0.40 | R → L → R | Stayed up | 1525 |
| 3 | 0.14 | 0.40 | R → L → R | Stayed up | 1575 |
| 3 | 0.45 | 0.40 | R → L | Stayed up | 1692 |
| 3 | 0.24 | 0.15 | R → L → R | Stayed up | 1525 |
| 3 | 0.24 | 1.20 | R | Fall, got up | 3400 |

A separate six-step trial used grip 0.08, a 1.05 m/s shove, 0.14 s cadence and 0.15 m/s settling speed. The loaded sequence was R → L → R → L → R → L on ticks 152, 174, 196, 218, 240, 262. The total planted slip was 2021 mm.

## Repeated pushes

An extra 0.055 m/s tap on tick 155 preserved the original target and first landing. The tick 157 speed check increased by exactly 0.055 m/s within numerical tolerance. A tap on tick 157 itself delayed the check to tick 158 without restarting the step.

The first push points along positive X. Each subsequent direction adds the listed angle to the preceding one. Each sequence produced identical poses, contacts, responses, velocities and fall events on repeat in this Node runtime.

| Grip | Push (m/s) | Count | Gap (ms) | Turn (°) | Hit ticks | Falls | Stop after last hit (ms) |
| ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| 0.95 | 0.85 | 3 | 200 | 0 | 121, 145, 169 | 0 | 767 |
| 0.95 | 0.85 | 3 | 200 | 180 | 121, 145, 169 | 0 | 642 |
| 0.35 | 0.85 | 4 | 600 | 90 | 121, 193, 265, 337 | 0 | 750 |
| 0.95 | 0.02 | 8 | 1500 | 180 | 121, 301, 481, 661, 841, 1021, 1201, 1381 | 0 | 242 |

## Control runs

| Condition | Grip | Shove (m/s) | Step budget | Landings | Outcome |
| --- | ---: | ---: | ---: | --- | --- |
| Still | 0.12 | 0.00 | 3 | – | Stayed up |
| Touch | 0.12 | 0.02 | 3 | – | Stayed up |
| Falling disabled | 0.12 | 1.10 | 1 | R | Stayed up |
| Threshold 6 | 0.12 | 1.10 | 1 | R | Stayed up |
| Strong shove | 0.95 | 4.00 | 3 | – | Fall, got up |

## Velocity check

On a stationary flat floor with no drive command, braking can reduce speed along the previous velocity. The test subtracts each scheduled shove from the measured horizontal velocity, then checks the remainder against that braking constraint. Across 16447 upright ticks the largest discrepancy was 2.70e-14 m/s. This check excludes falls and the return to standing.

All checks passed across 41 runs.

These are simulated contacts and ankle trajectories. Run `node tests/multistep.cjs --save` to regenerate this report.
