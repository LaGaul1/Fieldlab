# Fieldlab 21 · Passive joint response

Under the same pendulum strike, raising limb recoil from 0% to 100% changed wrist travel relative to the ankles from 409 to 466 mm in the first 100 ms. The runner stood back up and finished the course at all seven settings.

## Matched pendulum contacts

Bob 1 grazed the left hand and triggered a recovery step. It struck the left shoulder 33 ms later, knocking the runner down. All times below start at the shoulder strike. Both contacts matched across settings, including point and impulse. The pose and velocity immediately before the shoulder hit also matched.

| Tick | Part | Contact height (m) | Bob speed (m/s) | Impulse (N·s) | Applied Δv (m/s) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 254 | Left Hand | 1.033 | 4.413 | 38.61 | 0.512 |
| 258 | Left Shoulder | 1.303 | 4.063 | 156.08 | 2.081 |

The simulation used the default pendulum course, seed 2048, a 2.85 m/s approach, Passive mode, two substeps and 120 ticks per second. Settings are percentages in the order Soft limits, Resting tension and Limb recoil. The first row uses the defaults. Each pair below it changes one control and holds the other two at their defaults.

## Arm and leg motion

| Limits / tension / recoil | Relative travel (mm) | Knee bend at 200 ms (°) | Peak elbow bend (°) | First contact | Time to stand (s) |
| --- | ---: | ---: | ---: | --- | ---: |
| 70 / 35 / 45 | 437 | 52.3 | 153.3 | Left Wrist | 2.883 |
| 0 / 35 / 45 | 437 | 52.2 | 150.3 | Left Wrist | 2.883 |
| 100 / 35 / 45 | 437 | 52.3 | 154.3 | Left Wrist | 2.883 |
| 70 / 0 / 45 | 437 | 53.0 | 146.7 | Left Wrist | 2.867 |
| 70 / 100 / 45 | 437 | 51.4 | 154.3 | Left Wrist | 2.875 |
| 70 / 35 / 0 | 409 | 54.0 | 154.4 | Left Wrist | 2.983 |
| 70 / 35 / 100 | 466 | 50.9 | 154.5 | Left Wrist | 2.858 |

Travel projects the change in mean wrist position relative to mean ankle position onto the horizontal strike direction, from the last pre-impact frame to 100 ms after the hit. A straight joint has zero bend. The knee column shows the greater bend on either side at 200 ms. Elbow bend is the maximum on either side before rising. First contact excludes ankles and toes. Time to stand starts at impact and ends when standing resumes.

## Torso contact with the floor

| Limits / tension / recoil | Pelvis (ms) | Pelvis speed (m/s) | Upper torso | Upper torso (ms) | Upper speed (m/s) |
| --- | ---: | ---: | --- | ---: | ---: |
| 70 / 35 / 45 | 542 | 1.92 | Chest | 675 | 1.82 |
| 0 / 35 / 45 | 542 | 1.87 | Chest | 683 | 1.73 |
| 100 / 35 / 45 | 550 | 1.78 | Chest | 683 | 1.90 |
| 70 / 0 / 45 | 533 | 2.53 | Left Shoulder | 483 | 3.03 |
| 70 / 100 / 45 | 533 | 2.91 | Right Shoulder | 517 | 3.23 |
| 70 / 35 / 0 | 600 | 1.30 | Right Shoulder | 717 | 2.39 |
| 70 / 35 / 100 | 533 | 2.69 | Right Shoulder | 650 | 1.46 |

Each time marks the first floor contact between the strike and the start of the rise for one group of joint spheres. The pelvis includes the central and side hip spheres. The upper torso includes the chest and both shoulders. Downward speed uses the change in height between the last two ticks before contact. It cannot establish impact force or injury risk.

## Repeatability and impulse check

Each trial ran twice. Hashes of the sampled motion, contacts, solver readings and fall events matched within this Node runtime. The largest difference between intended and actual centre-of-mass velocity after impulse redistribution was 5.51e-14 m/s, below the 10⁻¹² m/s tolerance.

For the shoulder strike, the target angular momentum equals the pre-impact angular momentum plus the cross product of the lever arm from the centre of mass and the impulse. After spin correction the largest residual was 1.10e-14 kg·m²/s, below the 10⁻¹⁰ kg·m²/s tolerance. Both checks precede gravity, joint constraints and floor friction.

These tests compare simulation responses. They do not validate human movement against video or motion capture. Run `node tests/bends.cjs --save` to repeat them and refresh this report.
