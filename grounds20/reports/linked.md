# Connected course checks · Build 20

The runner used adaptive feet, seed 2048, phase 0.50 and a centred start. Each default run matched its repeat in a SHA-256 comparison of frames and moving-object snapshots within Node.

| Start and route | At 2.85 m/s | At 5.20 m/s | Observation at 2.85 m/s |
| --- | ---: | ---: | --- |
| Chaos deck | 8.42 s | 5.56 s | 3 shocks |
| Updraft | 8.31 s | 5.96 s | 6.77 m above the deck, 3.51 s aloft, 2 landings |
| Mud pit | 9.98 s | 6.45 s | 11 hits from 11 launches |
| Breakaway | 8.31 s | 5.38 s | 23 drops, 18 under load |
| Pendulums | 11.11 s | 5.34 s | 3 contacts, one fall and one completed get-up |
| Rock garden to final finish | 62.30 s | 36.23 s | 3 shocks, 6.78 m peak height, 10 projectile hits, 11 losses of support, no pendulum hits |

All six routes finished at both speeds. The 171 m gauntlet at sprint speed led to one pendulum hit. Starting at the pendulums at the same speed let the runner avoid all four weights. Arrival time determines the swing phase.

The first weight touched the hand at tick 254 and struck the shoulder at tick 257. In Active mode control returned 328 ticks after the shoulder impact. See [ragdoll checks](ragdoll.md) for the same approach in three body modes and [balance](balance.md) for a mass sweep. The [legacy knockdown](knockdown.md) and [double push](recovery.md) reports retain the comparison settings.

Run `node tests/linked.cjs` for the connected checks and `node tests/presets.cjs` for the 36 selectable experiments. Finishing means the test reached its programmed end. The [precision sweep](benchmark.md) records six timeouts under extreme settings, including 144 mm of sampled sole penetration on the maximum mixed trail.
