# Fieldlab 05 · Where feet slide

**Keep the original as the control.** J switches the jog playback divisor
from 4.65 to 5.60. Both use the same movement speed and the same clip.
At 2.5 m/s, median marker drift dropped 68%. The trial still exceeds our
3 cm goal and needs a visual cadence check. No foot locking is applied.

| Flat speed (m/s) | Original median (cm) | Trial median (cm) | Intervals, original / trial |
| --- | ---: | ---: | ---: |
| 0.60 | 8.61 | — | 99 |
| 1.00 | 7.41 | — | 99 |
| 1.50 | 5.51 | — | 98 |
| 2.00 | 10.91 | 4.28 | 28 / 23 |
| 2.25 | 11.60 | 4.15 | 25 / 23 |
| 2.50 | 12.58 | 4.04 | 17 / 23 |

These are repeated cycles in one deterministic 32 m traversal per setting.
The trial reduced drift at all three jog speeds. Time with at least one
near-ground marker stayed around 36% for both versions. The playback rate
also changes which intervals last long enough to count.

## Where to focus next

* **Strafes.** In separate 9.6 m runs at 2.5 m/s, left and right medians
  were 76.46 and 76.23 cm. Backpedaling measured 20.07 cm. An exploratory
  left/right swap increased both strafe medians to about 120 cm. Moving
  contact entry between 1.5 and 3.5 cm left both above 66 cm. The transferred
  clips force a low foot to the floor even during possible flight. Inspect
  original support timing before trying to lock these feet. Review
  lateral travel per cycle and pelvis motion on the source and target.
* **Stairs.** Peak estimated penetration into the surface under a marker
  was 25.4 cm up and 23.7 cm down. The ray can hit a higher tread while the
  body is still below it. These are visual marker errors, separate from
  the walker collider. Terrain placement needs swing clearance and leg reach
  tests before comparing planted drift. Uneven paving peaked at 15.7 cm.
* **Walking.** At 1 m/s compare heel and ball separately. Review frames
  near heel strike and toe lift to distinguish foot roll from sliding.

## Measurement contract

The headless test advances the controller and animation manually at 60 Hz
against static geometry after physics synchronization. It skips the first
0.4 s. Heel markers project 4 cm behind the ankle and ball markers lie
below the ball bones in rest pose. Rigid bone-local offsets follow the pose.
Four vertical rays exclude the walker. Each marker starts a candidate
contact within 2.5 cm of the surface and exits above 4 cm, below −4 cm or
on loss of body support. The first partial and final open intervals are
excluded. Intervals must last at least 100 ms. Counts are marker intervals,
so one footfall can contribute twice.

The statistic is the median of each interval's maximum horizontal distance
from its first world-space position. A synthetic 5 cm excursion that returns
to its origin checks that the metric catches out-and-back movement. The
JSON also records signed components at peak drift. Coverage includes short
and partial contacts. Penetration considers every sampled marker, including
those outside the contact band. Geometry alone cannot identify load-bearing
contact. No visual review or direct measurement of the mesh sole is implied.
