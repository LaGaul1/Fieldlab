# Fieldlab 17 · Hazard limits

Each row starts at 2.85 m/s on the centre line unless marked with adaptive feet and seed 2048. The clock, terrain and runner reset between trials. Losses count release ticks under load. Hits count pendulum contacts. Peak clip is the largest sampled sole penetration. A timeout means the automatic runner did not cross within 30 seconds.

## Breakaway

| Settings | Result | Time (s) | Drops | Losses | Hits | Interrupted | Peak clip (mm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Weak tiles 0 % | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Weak tiles 100 % | Finished | 8.46 | 27 | 16 | 0 | 15 | 0.0 |
| Trip load 1 % | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Trip load 100 % | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Release delay 0 ms | Finished | 8.31 | 18 | 18 | 0 | 15 | 0.0 |
| Release delay 800 ms | Finished | 8.31 | 14 | 0 | 0 | 0 | 0.0 |
| Drop depth 0.05 m | Finished | 8.45 | 23 | 23 | 0 | 20 | 0.0 |
| Drop depth 0.85 m | Finished | 8.45 | 23 | 13 | 0 | 12 | 0.0 |
| Reset delay 0.1 s | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Reset delay 6 s | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Panel gap 0 m | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Panel gap 0.38 m | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Panel grip 0.05 μ | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| Panel grip 2 μ | Finished | 8.31 | 23 | 19 | 0 | 16 | 0.0 |
| All minimum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| All maximum | Finished | 8.36 | 0 | 0 | 0 | 0 | 0.0 |
| Depth 0.85 m at offset -0.5 m | Time limit | 30.00 | 22 | 19 | 0 | 22 | 46.6 |
| Depth 0.85 m at offset 0.5 m | Time limit | 30.00 | 22 | 20 | 0 | 28 | 46.6 |
| Depth 0.85 m at offset 1.25 m | Finished | 8.37 | 15 | 15 | 0 | 13 | 0.0 |

18 of 20 runs finished.

## Pendulums

| Settings | Result | Time (s) | Drops | Losses | Hits | Interrupted | Peak clip (mm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | Finished | 8.66 | 0 | 0 | 2 | 0 | 0.0 |
| Strike height 0.48 m | Finished | 8.66 | 0 | 0 | 2 | 0 | 0.0 |
| Strike height 1.95 m | Finished | 8.62 | 0 | 0 | 3 | 0 | 0.0 |
| Bob mass 0 kg | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Bob mass 110 kg | Finished | 9.35 | 0 | 0 | 4 | 1 | 0.0 |
| Arm length 2.4 m | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Arm length 3.25 m | Finished | 8.48 | 0 | 0 | 4 | 0 | 0.0 |
| Release angle 0 ° | Finished | 9.40 | 0 | 0 | 4 | 0 | 0.0 |
| Release angle 51 ° | Finished | 8.60 | 0 | 0 | 3 | 0 | 0.0 |
| Time offset 0 s | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Time offset 4 s | Finished | 8.30 | 0 | 0 | 4 | 0 | 0.0 |
| Sweep angle -24 ° | Finished | 8.61 | 0 | 0 | 3 | 0 | 0.0 |
| Sweep angle 24 ° | Finished | 8.61 | 0 | 0 | 2 | 0 | 0.0 |
| Floor grip 0.05 μ | Finished | 9.18 | 0 | 0 | 3 | 0 | 0.0 |
| Floor grip 1.6 μ | Finished | 8.66 | 0 | 0 | 2 | 0 | 0.0 |
| All minimum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| All maximum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |

17 of 17 runs finished.

Use `node tests/limits.cjs --save` to regenerate this table. A runner can finish with visible overlap. The pendulum frames and cables have no collision.
