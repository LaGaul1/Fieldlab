# Fieldlab 20 · Hazard limits

Each row starts at 2.85 m/s on the centre line unless marked with adaptive feet and seed 2048. The clock, terrain and runner reset between trials. Losses count release ticks under load. Hits count pendulum contacts. Peak clip is the largest sampled sole penetration. A timeout means the automatic runner did not cross within 30 seconds.

## Breakaway

| Settings | Result | Time (s) | Drops | Losses | Hits | Interrupted | Peak clip (mm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Weak tiles 0 % | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Weak tiles 100 % | Finished | 8.46 | 27 | 16 | 0 | 15 | 0.0 |
| Trip load 1 % | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Trip load 100 % | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Release delay 0 ms | Finished | 8.31 | 18 | 18 | 0 | 15 | 0.0 |
| Release delay 800 ms | Finished | 8.31 | 14 | 0 | 0 | 0 | 0.0 |
| Drop depth 0.05 m | Finished | 8.45 | 23 | 23 | 0 | 20 | 0.0 |
| Drop depth 0.85 m | Finished | 8.45 | 23 | 13 | 0 | 12 | 0.0 |
| Reset delay 0.1 s | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Reset delay 6 s | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Panel gap 0 m | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Panel gap 0.38 m | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Panel grip 0.05 μ | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| Panel grip 2 μ | Finished | 8.31 | 23 | 18 | 0 | 15 | 0.0 |
| All minimum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| All maximum | Finished | 8.35 | 16 | 0 | 0 | 0 | 0.0 |
| Depth 0.85 m at offset -0.5 m | Finished | 22.82 | 12 | 7 | 0 | 0 | 0.0 |
| Depth 0.85 m at offset 0.5 m | Finished | 20.77 | 12 | 6 | 0 | 0 | 0.0 |
| Depth 0.85 m at offset 1.25 m | Finished | 8.37 | 15 | 15 | 0 | 13 | 0.0 |

20 of 20 runs finished.

## Pendulums

| Settings | Result | Time (s) | Drops | Losses | Hits | Interrupted | Peak clip (mm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | Finished | 11.11 | 0 | 0 | 3 | 2 | 1.0 |
| Strike height 0.48 m | Finished | 10.92 | 0 | 0 | 3 | 1 | 1.0 |
| Strike height 1.95 m | Finished | 8.45 | 0 | 0 | 4 | 0 | 0.0 |
| Bob mass 0 kg | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Bob mass 110 kg | Finished | 11.21 | 0 | 0 | 2 | 1 | 0.3 |
| Restitution 0  | Finished | 10.91 | 0 | 0 | 3 | 2 | 0.3 |
| Restitution 0.8  | Finished | 11.16 | 0 | 0 | 3 | 2 | 0.3 |
| Arm length 2.4 m | Finished | 8.32 | 0 | 0 | 1 | 0 | 0.0 |
| Arm length 3.25 m | Finished | 8.42 | 0 | 0 | 7 | 3 | 0.0 |
| Release angle 0 ° | Finished | 8.57 | 0 | 0 | 7 | 3 | 0.0 |
| Release angle 51 ° | Finished | 10.93 | 0 | 0 | 3 | 2 | 0.3 |
| Time offset 0 s | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| Time offset 4 s | Finished | 8.38 | 0 | 0 | 6 | 2 | 0.0 |
| Sweep angle -24 ° | Finished | 10.82 | 0 | 0 | 3 | 2 | 0.3 |
| Sweep angle 24 ° | Finished | 11.08 | 0 | 0 | 3 | 2 | 0.3 |
| Floor grip 0.05 μ | Finished | 15.72 | 0 | 0 | 3 | 2 | 0.4 |
| Floor grip 1.6 μ | Finished | 11.11 | 0 | 0 | 3 | 2 | 0.4 |
| All minimum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |
| All maximum | Finished | 8.31 | 0 | 0 | 0 | 0 | 0.0 |

19 of 19 runs finished.

Use `node tests/limits.cjs --save` to regenerate this table. A runner can finish with visible overlap. The pendulum frames and cables have no collision.
