# Fieldlab 20 · Locomotion results

Headless simulation at 120 Hz using the shared browser motor and terrain code. Run `node tests/benchmark.cjs` from the extracted kit. Append `--save` to refresh this report or `--quick` to skip the sweep.

## Default traversals

Seed 2048, commanded speed 2.85 m/s, phase 0.5, centred start. The first 4 m are the approach. The runner releases forward input at 21 m and waits for a stop. All seven pairs were identical on repeat, comparing SHA-256 over the full frame and dynamic object snapshot sequence within this runtime.

| Station | Outcome | Time (s) | Planted | Partial | Slip (m) | Peak ankle (mm/tick) | Peak hip (mm/tick) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | Finished | 8.31 | 36.1% | 32.1% | 0.000 | 53.7 | 27.1 |
| Rock garden | Finished | 8.43 | 33.6% | 59.1% | 0.013 | 101.7 | 56.0 |
| Foot traps | Finished | 8.31 | 35.8% | 38.6% | 0.000 | 70.2 | 45.7 |
| Split grip | Finished | 8.31 | 36.1% | 32.1% | 0.000 | 53.7 | 27.1 |
| Loose stones | Finished | 8.32 | 34.5% | 37.6% | 0.178 | 95.8 | 49.1 |
| Rollers | Finished | 8.30 | 34.5% | 35.3% | 0.024 | 100.0 | 39.0 |
| Mixed trail | Finished | 8.31 | 34.5% | 48.4% | 0.094 | 107.5 | 47.5 |

Planted is the fraction of all foot samples marked planted. Partial is the fraction of those planted samples with fewer than nine sole probes near the top support, including intentional heel and toe roll. Slip adds the horizontal motion of both sole pivots relative to the supporting surface over successive planted ticks. It can include deliberate sliding. A low slip score with few plants deserves inspection. Peak joint distances are 1/120 s changes in the world frame.

### Adaptive placement comparison

Each station also ran with adaptive foot placement disabled. The command, route and terrain settings stayed constant. Contact changes can alter speed and the exact path. Depth measures the deepest sampled point of either sole below the current surface over the entire run, including swing. A reading of zero only describes the sampled points.

| Station | Adaptive depth (mm) | Clip depth (mm) | Clip result |
| --- | --- | --- | --- |
| Baseline | 0.0 | 0.0 | Finished |
| Rock garden | 0.0 | 172.4 | Finished |
| Foot traps | 0.0 | 241.4 | Finished |
| Split grip | 0.0 | 0.0 | Finished |
| Loose stones | 0.0 | 160.8 | Finished |
| Rollers | 0.0 | 181.2 | Finished |
| Mixed trail | 0.0 | 253.8 | Finished |

## Same stride, opposite traction

The Brake route releases input after 7 m. Only the surface differs. Baseline has uniform grip 0.95. The split has grip 0.12 on one side and 1.20 on the other. Load estimates refer to the pose immediately before release, which supplies traction for the first braking tick.

| Surface | Release tick | Load L / R | Stop (m) | First support change | First root shift | First pose shift |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | 317 | 0.0% / 100.0% | 0.695 | – | – | – |
| Low left | 317 | 0.0% / 100.0% | 1.477 | 195 | 336 | 336 |
| Low right | 317 | 0.0% / 100.0% | 0.719 | 195 | 317 | 317 |

Change ticks compare each split run to the uniform baseline. Support includes planted grip, coverage and estimated load. Root and pose changes require a coordinate to differ by more than 0.001 mm. Pose checks cover the pelvis, chest and ankles. Stop is the final forward displacement after release. These are outputs of this contact model.

### Change the starting phase

A foot carrying all the load on the release tick can be just about to lift. Compare the first and last rows, then compare the two rows in the middle. The remaining stance time influences which side needs grip most. Stance duration counts consecutive ticks of load on the initially dominant foot in the flat run.

| Phase | Flat load L / R | Remaining stance (ms) | Flat stop (m) | Low left stop (m) | Low right stop (m) |
| --- | --- | --- | --- | --- | --- |
| 0.00 | 100.0% / 0.0% | 16.7 | 0.695 | 0.719 | 1.477 |
| 0.25 | 0.0% / 100.0% | 433.3 | 0.323 | 0.323 | 1.084 |
| 0.50 | 0.0% / 100.0% | 16.7 | 0.695 | 1.477 | 0.719 |
| 0.75 | 100.0% / 0.0% | 433.3 | 0.323 | 1.084 | 0.323 |


## Endpoint sweep

Each control went to its minimum and maximum in isolation, then all controls went to their minima and maxima together. The command was 8 m/s in every case. There were 102 trials. All checked samples had finite values, with the root staying inside the lane. A trial can remain numerically stable and still fail to traverse a barrier.

| Station | Finished / attempts | Peak ankle (mm/tick) | Peak knee (mm/tick) | Peak hip (mm/tick) | Shin error (mm) | Penetration (mm) |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | 10 / 10 | 150.0 | 171.9 | 91.1 | 0.0 | 0.0 |
| Rock garden | 13 / 14 | 156.8 | 176.9 | 102.4 | 0.0 | 57.2 |
| Foot traps | 15 / 16 | 152.7 | 191.6 | 90.8 | 0.0 | 67.3 |
| Split grip | 14 / 14 | 133.0 | 134.9 | 70.2 | 0.0 | 0.0 |
| Loose stones | 16 / 16 | 153.0 | 193.2 | 90.5 | 0.0 | 57.2 |
| Rollers | 14 / 16 | 150.4 | 176.0 | 93.3 | 0.0 | 4.3 |
| Mixed trail | 14 / 16 | 156.8 | 180.9 | 90.8 | 0.0 | 144.0 |

The unfinished trials were rocks all max (time limit), holes all max (time limit), rollers radius=0.4 (time limit), rollers all max (time limit), mixed roller=0.4 (time limit), mixed all max (time limit).

The following cases had more than 1 mm of sampled penetration. The ticks below identify the peak in each run.

| Configuration | Foot | Tick | Depth (mm) | Outcome |
| --- | --- | --- | --- | --- |
| rocks height=0.65 | left | 487 | 57.2 | Finished |
| holes all max | left | 219 | 67.3 | Time limit |
| stones radius=0.18 | right | 564 | 57.2 | Finished |
| rollers count=16 | left | 353 | 4.3 | Finished |
| mixed height=0.6 | left | 210 | 60.2 | Finished |
| mixed all max | right | 142 | 144.0 | Time limit |

Inspect the largest ankle change in mixed height=0.6 at tick 191 (156.8 mm). Inspect the largest knee change in stones radius=0.18 at tick 262 (193.2 mm). Fast swings, contact changes and reach clamping can all show up in these numbers. Shin error compares the knee-to-ankle distance to 440 mm. Penetration is the deepest sampled sole point below terrain, including in swing.

## Scope

The runner uses a procedural support model. Contact probes cover a sparse sole. Motion between probes, visible mesh overlap and rendering smoothness are outside this test. Joint movement, load and grip are diagnostic estimates. They have no validation against human motion capture. The manual adapter test compared paired runs with movement, jump and shove on all seven stations. The locked stone and roller trials left their dynamic snapshots unchanged.
