# Fieldlab 19 · Footing after a stop

The runner restarted without a jump in all 160 tests. Both full crossings at 0.85 m depth and half-metre offsets finished within 30 seconds. Those two runs reached the time limit in build 17.

## Restart from rest

The ankle centre can look straight through a seam while the heel and toe rest on a panel. The motor now checks all nine sole probes before rejecting a large downward step at rest. If the toes meet a high wall or the ground is out of reach, the foot searches up to 18 cm around its standing position. A diagonal approach to a wide channel checks the outer edge of the shoe for a second point of support.

Each row combines five starting points on seams, intersections and panel interiors, four directions (forward, back, right and diagonally left), and two weak panel settings (0% and 82%). The runner stood still for half a second, then received a 2.85 m/s command. Times are the slowest observed in each group. The longer delays include waiting for panels to rise.

| Depth (m) | Gap (m) | Restarts | First 1 cm (ms) | First 45 cm (s) | Peak overlap (mm) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0.21 | 0.04 | 40 | 58 | 0.68 | 0.0 |
| 0.21 | 0.38 | 40 | 58 | 0.55 | 0.0 |
| 0.85 | 0.04 | 40 | 58 | 2.14 | 0.0 |
| 0.85 | 0.38 | 40 | 58 | 2.40 | 0.0 |

## Deep crossings

Positive support losses and a low root height confirm that panels still released underfoot and the runner descended with them.

| Offset (m) | Finish (s) | Support losses | Lowest root (m) | Peak overlap (mm) |
| ---: | ---: | ---: | ---: | ---: |
| -0.5 | 22.82 | 7 | -0.85 | 0.0 |
| 0.5 | 20.77 | 6 | -0.85 | 0.0 |

## Contact controls

Both shoes carried weight for two seconds over a 4 cm seam on locked panels. With an 80 cm wide, 85 cm deep opening under one shoe, that shoe carried zero load for a full second. The test repeated with the opening on the other side.

The simulation used adaptive feet, seed 2048 and 120 ticks per second. Overlap covers the sampled sole points only. Run `node tests/footing.cjs --save` to repeat these checks and refresh this report.
