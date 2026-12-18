# Fieldlab 20 · Ragdoll checks

The simulation ran at 120 Hz with seed 2048, phase 0.50 and adaptive feet. Unless varied below, the physical trials used Active mode, drive 55, soft limits 70, tension 35, recoil 45, grip 1, two substeps and Game timing. Run `node tests/ragdoll.cjs --save` to refresh these results.

## Equal shove at two heights

After one second standing still, the runner received a 3.2 m/s shove along positive X on level ground. This drill forces a fall to isolate the response to strike height. Head lead measures how far the head moved in the shove direction relative to the pelvis after 200 ms. A negative value means the pelvis moved farther. The runner stayed down for two seconds before the manual rise request.

First contact excludes the ankles and toes. Contact time runs from the shove to the first tick when another joint sphere came within 4 mm of the floor.

| Height (m) | Struck part | Head lead (mm) | First contact | Contact (s) | Orientation before rise | Time to Down (s) |
| ---: | --- | ---: | --- | ---: | --- | ---: |
| 0.55 | L Knee | -47.96 | Hip | 0.375 | Back | 0.383 |
| 1.55 | Chest | 181.74 | Hip | 0.367 | Back | 0.375 |

## Solver resolution

The 1.55 m strike was repeated with only the substep count changed. The table shows the largest link length error and floor overlap while falling or down. Joint spheres and the separate nine-point sole samples cover different parts of the body. A clear ankle sphere can still leave a shoe edge below the floor.

Rest motion is the root mean square displacement per tick across 17 joint positions during the final second of the two-second hold. This includes slow sliding and jitter.

| Substeps per tick | Link error (mm) | Sphere overlap (mm) | Sole overlap (mm) | Rest motion (mm/tick) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 13.94 | 0.00 | 1.01 | 0.03 |
| 2 | 8.87 | 0.00 | 0.04 | 0.06 |
| 4 | 5.12 | 0.00 | 0.00 | 0.03 |

## Drive and grip

These tests repeat the 1.55 m shove at each endpoint of one control. The surface grip stayed at 0.95. Travel measures the change in pelvis position along X in the first second after the shove.

| Drive | Body grip | Travel (m) | First contact | Orientation before rise | Rest motion (mm/tick) |
| ---: | ---: | ---: | --- | --- | ---: |
| 55 | 1 | 1.182 | Hip | Back | 0.06 |
| 0 | 1 | 1.209 | R Wrist | Front | 0.03 |
| 100 | 1 | 1.161 | Hip | Back | 0.10 |
| 55 | 0 | 2.470 | Hip | Back | 7.23 |
| 55 | 2 | 1.106 | Hip | Back | 0.05 |

With zero body grip, a joint reached the lane boundary 0.750 s after impact. Later motion in that run includes the effect of the boundary.

## Recovery timing

Both 1.55 m trials received the same manual rise request. The clock below runs from the start of Rising to the Get up event. Each runner then travelled more than one metre in the next second under a 2.85 m/s forward command.

| Pace | Time to Down (s) | Request delay (s) | Rise (s) | Largest joint step (mm) | Joint and tick |
| --- | ---: | ---: | ---: | ---: | --- |
| Game | 0.375 | 0.000 | 1.433 | 62.69 | L elbow at 173 |
| Capture | 0.375 | 0.000 | 2.833 | 62.69 | L elbow at 173 |

## Pendulum comparison

All three modes registered the same two initial contacts. The hand graze prompted a recovery step. The same bob struck the shoulder 25 ms later and triggered the knockdown. The getup clock starts on the shoulder strike.

| Tick | Bob | Contact | Height (m) | Effective mass (kg) | Impulse (N·s) | Response |
| ---: | ---: | --- | ---: | ---: | ---: | --- |
| 254 | 1 | L Hand | 1.033 | 5 | 38.61 | Step |
| 257 | 1 | L Shoulder | 1.313 | 75 | 160.16 | Fall |

Hit counts include the graze and subsequent contacts. Each mode reproduced its own poses, velocity, fall events, solver readings, contacts and hazard effects on a second run in this runtime.

| Mode | Outcome | Elapsed (s) | Hits | Knockdowns | Getups | Shoulder hit to first getup (s) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Active | Finished | 11.108 | 3 | 1 | 1 | 2.733 |
| Passive | Finished | 11.133 | 3 | 1 | 1 | 2.758 |
| Classic | Finished | 11.275 | 3 | 1 | 1 | 2.883 |

Largest joint steps include the transition back to standing. These diagnostics cover simulation contacts and joint positions. They do not establish visual mesh clearance, biomechanical accuracy or injury risk.
