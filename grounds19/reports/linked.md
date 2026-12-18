# Connected course checks · Build 19

The runner used adaptive feet, seed 2048, phase 0.50 and a centred start. Each default run matched its repeat in a SHA-256 comparison of the frames and moving-object snapshots within Node.

| Start and route | At 2.85 m/s | At 5.20 m/s | Observation at 2.85 m/s |
| --- | ---: | ---: | --- |
| Chaos deck | 8.38 s | 5.54 s | 3 shocks |
| Updraft | 8.31 s | 5.96 s | 6.77 m above the deck, 3.51 s aloft, 2 landings |
| Mud pit | 9.74 s | 6.14 s | 10 hits from 11 launches |
| Breakaway | 8.31 s | 5.38 s | 23 drops, 18 under load |
| Pendulums | 11.03 s | 5.34 s | 2 hits, one fall and one completed get-up |
| Rock garden to final finish | 62.38 s | 45.78 s | 3 shocks, 6.78 m peak height, 10 projectile hits, 12 losses of support, no pendulum hits |

All six routes finished at both speeds. A 171 m gauntlet at sprint speed reached the weights at a different phase from a fresh sprint start. The runner took six strikes during the gauntlet and dodged every weight from the fresh start.

## What changed

Both deep, off-centre panel crossings that timed out in build 17 now finish. The solver checks the entire sampled sole before rejecting support at a seam. A genuine hole beneath one shoe still leaves it unloaded. See [footing](footing.md) and [hazard limits](limits.md).

The default pendulum run previously took 8.66 seconds. The first weight now knocks the runner down at tick 257. Control returns at tick 574 with Active bracing. The Classic baseline returned at tick 603. With impact knockdowns disabled the crossing still takes 8.66 seconds. The [physical comparison](ragdoll.md) checks the three modes. The Classic [knockdown report](knockdown.md) covers thresholds, manual get-ups and interruptions. The [recovery report](recovery.md) compares the previous cutback and double-push cases.

Run `node tests/linked.cjs` for the connected checks and `node tests/presets.cjs` for the selectable experiments. These simulation diagnostics cannot detect every visible mesh overlap.
