# Fieldlab 19 · Classic · Knockdown checks

These trials use the same 120 Hz motor as the game. Run `node tests/fall.cjs --save` to repeat them. All start at phase 0.50 on the centre line with seed 2048 and adaptive feet. The command speed is 2.85 m/s.

## Pendulum contacts

The first default impact arrived on tick 257. The paired run with knockdowns disabled matched that first contact. Zero bob mass removed all strikes. The second default run reproduced the same sequence of poses, motion, fall states, events, contacts and hazard effects in this runtime.

| Condition | Result | Time (s) | Impacts | Knockdowns | Hit again | Getups |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Default | Finished | 11.275 | 2 | 1 | 0 | 1 |
| Disabled | Finished | 8.658 | 2 | 0 | 0 | 0 |
| Zero mass | Finished | 8.308 | 0 | 0 | 0 | 0 |
| Threshold 3.2 | Finished | 11.517 | 4 | 1 | 0 | 1 |
| Threshold 4.0 | Finished | 8.658 | 2 | 0 | 0 | 0 |
| Light bob | Finished | 8.325 | 4 | 0 | 0 | 0 |
| Heavy bob | Finished | 11.292 | 1 | 1 | 0 | 1 |
| Slick floor | Finished | 14.100 | 1 | 1 | 0 | 1 |

Raising the threshold from 1.15 to 3.2 delayed the fall from the first strike on tick 257 until the second strike on tick 429. At 4.0 the runner resisted both strikes.

The light and heavy bobs weigh 4 kg and 110 kg. The slick condition uses grip 0.05. The default uses a 24 kg bob and grip 0.95. A repeated hit can interrupt recovery. Finishing the route alone does not establish pose quality.

## Commanded falls on level ground

The first and third runs start from rest. The other two start in motion. In both manual runs the body stayed down for two seconds, including one second of forward input. The rise request and jump command each started the recovery on the command tick. Boot loads stayed zero while down.

| Recovery | Fall (s) | Hold (s) | Rise (s) | Travel in next second (m) | Largest joint step (mm) | Peak limb error (mm) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Get up | 0.650 | 2.008 | 1.433 | 2.35 | 62.4 (L elbow) | 0.0 |
| Jump command | 0.650 | 2.008 | 1.525 | 2.35 | 76.0 (R wrist) | 0.0 |
| Automatic | 0.650 | 0.850 | 1.433 | 2.35 | 62.4 (L elbow) | 0.0 |
| Long hold | 0.650 | 1.500 | 1.525 | 2.35 | 76.0 (R wrist) | 0.0 |

A separate interrupted trial applied a 3.5 m/s lateral shove while down, then a forward shove of the same size 65 ticks into the rise. The first shove restarted the rest timer. The second started a new fall. The runner completed one getup after two knockdowns.

The joint step is the largest world-space displacement in one simulation tick between fall initiation and completion of the rise, including both transitions. Limb error is the largest change from the reference length of a thigh, shin, upper arm or forearm. These checks cover joint centres. Mesh contact and human biomechanics require separate validation.
