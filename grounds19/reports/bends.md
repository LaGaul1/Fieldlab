# Fieldlab 19 · Passive joint response

Under the same pendulum strike, raising limb recoil from 0% to 100% changed wrist travel relative to the ankles from 312 to 449 mm in the first 100 ms. The runner stood back up and finished the course at all seven settings.

## Matched strike

Bob 1 hit the left hip at a height of 1.057 m on tick 257. Its speed was 4.456 m/s. The strike changed the runner’s velocity by 2.370 m/s. The incoming pose, velocity, impact point and impulse matched across settings.

The simulation used the default pendulum course, seed 2048, a 2.85 m/s approach, Passive mode, two substeps and 120 ticks per second. Settings are percentages in the order Soft limits, Resting tension and Limb recoil. The first row uses the defaults. Each pair below it changes one control and holds the other two at their defaults.

## Arm and leg motion

| Limits / tension / recoil | Relative travel (mm) | Knee bend at 200 ms (°) | Peak elbow bend (°) | First contact | Time to stand (s) |
| --- | ---: | ---: | ---: | --- | ---: |
| 70 / 35 / 45 | 390 | 65.5 | 112.5 | Left Knee | 2.700 |
| 0 / 35 / 45 | 390 | 65.4 | 114.9 | Left Knee | 2.700 |
| 100 / 35 / 45 | 390 | 65.6 | 111.6 | Left Knee | 2.700 |
| 70 / 0 / 45 | 390 | 67.7 | 126.5 | Hip | 2.700 |
| 70 / 100 / 45 | 392 | 62.8 | 97.1 | Left Knee | 2.708 |
| 70 / 35 / 0 | 312 | 73.3 | 95.6 | Left Knee | 2.750 |
| 70 / 35 / 100 | 449 | 66.8 | 138.6 | Hip | 2.700 |

Travel projects the change in mean wrist position relative to mean ankle position onto the horizontal strike direction, from the last pre-impact frame to 100 ms after the hit. A straight joint has zero bend. The knee column shows the greater bend on either side at 200 ms. Elbow bend is the maximum on either side before rising. First contact excludes ankles and toes. Time to stand starts at impact and ends when standing resumes.

## Torso contact with the floor

| Limits / tension / recoil | Pelvis (ms) | Pelvis speed (m/s) | Upper torso | Upper torso (ms) | Upper speed (m/s) |
| --- | ---: | ---: | --- | ---: | ---: |
| 70 / 35 / 45 | 317 | 4.22 | Chest | 900 | 2.19 |
| 0 / 35 / 45 | 317 | 4.23 | Chest | 875 | 2.26 |
| 100 / 35 / 45 | 317 | 4.22 | Right Shoulder | 875 | 2.68 |
| 70 / 0 / 45 | 317 | 4.20 | Left Shoulder | 867 | 0.74 |
| 70 / 100 / 45 | 325 | 4.30 | Right Shoulder | 917 | 4.17 |
| 70 / 35 / 0 | 317 | 4.25 | Chest | 925 | 1.71 |
| 70 / 35 / 100 | 317 | 4.17 | Left Shoulder | 875 | 3.56 |

Each time marks the first floor contact between the strike and the start of the rise for one group of joint spheres. The pelvis includes the central and side hip spheres. The upper torso includes the chest and both shoulders. Downward speed uses the change in height between the last two ticks before contact. It cannot establish impact force or injury risk.

## Repeatability and impulse check

Each trial ran twice. Hashes of the sampled motion, contacts, solver readings and fall events matched within this Node runtime. The largest recorded difference between the intended and actual centre-of-mass velocity immediately after impulse redistribution was 6.68e-16 m/s, within the 10⁻¹² m/s numerical tolerance. This check precedes gravity, joint constraints and floor friction.

These tests compare simulation responses. They do not validate human movement against video or motion capture. Run `node tests/bends.cjs --save` to repeat them and refresh this report.
