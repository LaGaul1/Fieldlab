# Hip elevation during three floor rises

Halfway through the measured lift, the hip had covered **55% of its rise from the front**, **28% from the back** and **26% from the side**. The front trial shows a rapid initial push and a pause near mid-height. In both other trials, over half the elevation occurs in the final fifth of the lift.

| Starting pose | CMU trial | BVH frames | Lift frames | Duration (s) | Largest smoothing change |
| --- | --- | ---: | ---: | ---: | ---: |
| Front, face down | 140_01 | 209 | 57–125 | 2.27 | 0.00% |
| Back, face up | 140_08 | 226 | 71–156 | 2.83 | 0.86% |
| Side | 140_03 | 257 | 88–177 | 2.97 | 3.46% |

Frame numbers start at zero. Duration counts the intervals between the listed frames. The last column measures the largest adjustment made by the monotone fit as a percentage of hip travel.

## How to use the curves

The entries in `RISE_REFERENCE` give fractions of hip elevation at equal time intervals. Scale elapsed time by the corresponding `RISE_SECONDS` value. Interpolate between samples and map the result to the runner's own resting and standing hip heights. A pose track with its own timing can reach the same height at a different fraction of its run time.

| Lift time | Front | Back | Side |
| ---: | ---: | ---: | ---: |
| 0% | 0.0000 | 0.0000 | 0.0000 |
| 10% | 0.1387 | 0.0402 | 0.0275 |
| 20% | 0.3077 | 0.0776 | 0.0651 |
| 30% | 0.4480 | 0.0991 | 0.1283 |
| 40% | 0.5242 | 0.1906 | 0.2209 |
| 50% | 0.5539 | 0.2805 | 0.2562 |
| 60% | 0.5705 | 0.3564 | 0.3604 |
| 70% | 0.6101 | 0.3653 | 0.3717 |
| 80% | 0.6818 | 0.4787 | 0.3756 |
| 90% | 0.8543 | 0.7645 | 0.6974 |
| 100% | 1.0000 | 1.0000 | 1.0000 |

## Measurement

1. Each BVH starts with a neutral frame in which every rotation is zero. Skip it. The skeleton has its spine along +Y and toes toward +Z. Applying the hip's X, Z, Y rotations in channel order confirms the facing direction at frame 1 and an upright hip at the end. Use the root's second channel, `Yposition`, for elevation.
2. Apply a centered five-frame median, shortening the window at the boundaries. Use the lowest filtered value as the floor pose and the median of the last 15 filtered values as standing height. This handles the preparatory roll in the side trial and the overshoot near standing.
3. Begin just after the last frame below 2% of this range. End at the first of six consecutive frames at or above 98%. These cutoffs isolate the lift from setup and settling. They are analysis choices. Each converted frame lasts 0.033333 s.
4. Rescale this interval's endpoints to zero and one. Fit the intervening frames with equal-weight isotonic regression, which averages adjacent reversals. This flattens a dip in the side trial. Sample the fit by linear interpolation at tenths of elapsed time and round to four decimals.

These clips cover one performer's planned rises. The measured interval excludes early turns and late balance corrections. The conversion reduces the original 120 Hz capture to about 30 Hz and gives all three first poses the same hip Y value. Relative timing avoids interpreting that offset as physical height. The curves contain no contact forces, support labels or joint rotations. Testing reaction to a hit, foot loading and return to walking requires separate measures.

## Verification and credits

Run `node tests/mocap.cjs` for the bundled checks. For a full comparison, place `cmu_140_01.bvh`, `cmu_140_08.bvh` and `cmu_140_03.bvh` in a separate folder and run `node tests/mocap.cjs path/to/folder`. The script checks the source SHA-256 hashes and recomputes every sample. Add `--save` to regenerate `src/rise-reference.js`. The raw clips are excluded from this kit.

The [CMU Graphics Lab motion capture database](https://mocap.cs.cmu.edu/) was funded by NSF EIA-0196217. The [subject 140 index](https://mocap.cs.cmu.edu/search.php?subjectnumber=140) identifies each trial and its original frame rate. [cgspeed](https://sites.google.com/a/cgspeed.com/cgspeed/motion-capture) converted the recordings to BVH. The files used here came from [PinglyMotion's pinned CMU collection](https://github.com/pingledingle-tech/PinglyMotion/tree/c042442cf31151f30dc529fd2f542c5d16a4f45f/library/cmu). CMU permits research and inclusion in commercial products and prohibits direct resale of the data, including converted versions.
