# Connected course checks · Build 17

The same 120 Hz solver runs in the game and in the Node tests. The runner used adaptive feet, seed 2048, phase 0.50 and a centred start. Each default run matched its repeat in a SHA-256 comparison of all frames and moving-object snapshots.

| Start and route | At 2.85 m/s | At 5.20 m/s | Observation at 2.85 m/s |
| --- | ---: | ---: | --- |
| Chaos deck | 8.38 s | 5.54 s | 3 shocks |
| Updraft | 8.31 s | 5.96 s | 6.77 m above the deck, 3.51 s aloft, 2 landings |
| Mud pit | 9.74 s | 6.14 s | 10 hits from 11 launches |
| Breakaway | 8.31 s | 5.38 s | 23 drops, 19 under load |
| Pendulums | 8.66 s | 5.34 s | 2 hits from opposite sides |
| Rock garden to final finish | 62.38 s | 35.85 s | 3 shocks, 6.78 m peak height, 10 projectile hits, 12 losses of support, no pendulum hits |

All six routes finished at both speeds. The full course starts 171 m before the automatic brake point. Pendulums keep swinging during the approach through the other sections. At sprint speed the runner dodged every weight on an isolated start and took two hits in the full course.

## Separating a drop from a fall

With release set to 60 ms, 19 of 23 panel drops happened under a loaded foot. Another event interrupted 16 of the resulting recovery windows. With release set to 400 ms, 14 panels still dropped but none took support away. All other settings were identical. The foot controller unloads the affected foot as soon as the latch releases.

At maximum depth the original cross of five body probes could fit entirely within two intersecting seams. A centred run timed out with 555 mm of measured overlap. Sampling the edges of the footprint let the runner bridge the seams in 8.45 s with zero sampled overlap. The individual sole probes still see the gaps.

**Remaining failure** — With depth 0.85 m and offset ±0.50 m the runner repeatedly waits for the panels to rise. Both cases timed out and reached 46.6 mm of sampled penetration. Watch the rim during descent. See [hazard limits](limits.md) for all settings and [recovery trials](recovery.md) for the push and cutback experiments.

Run `node tests/linked.cjs` for the connected checks, `node tests/presets.cjs` for the selectable experiments and `node tests/limits.cjs --save` for the extremes. These are simulation diagnostics. A clean probe result can still miss visible mesh overlap.
