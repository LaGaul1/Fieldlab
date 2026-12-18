# Connected course checks · Build 16

Default seed 2048, starting phase 0.50, adaptive feet, 2.85 m/s. The test hashed every frame and moving-object state. Each row matched its repeat exactly in one Node runtime.

| Route | Time | Result |
| --- | ---: | --- |
| Chaos deck | 8.38 s | 3 shocks |
| Updraft | 8.31 s | 6.77 m peak above the deck, 3.51 s aloft, 2 landings |
| Mud pit | 9.74 s | 10 hits from 11 launches |
| Rock garden through mud finish | 41.34 s | 3 shocks, 6.78 m peak, 10 hits from 11 launches |

The four routes also finished at a commanded 5.2 m/s. A stationary target in the basin received 18 hits over 12 seconds at the default cadence. Maximum lift with 8 m reach and continuous power reached 11.38 m in the separate air test. These are game simulation outputs. The number of landings includes short airborne transitions such as projectile impulses and dropping off a ledge.

Run node tests/linked.cjs for the connected tests. Separate tests cover disabled lift, extreme settings, animated geometry, collision and replay. The precision report isolates seven surfaces and tests 102 extreme combinations at 8 m/s.
