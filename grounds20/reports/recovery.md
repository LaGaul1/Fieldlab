# Fieldlab 19 comparison · Legacy double pushes

On split grip with 650 ms between pushes, a second push to the right took 367 ms to recover from. Reversing it took 1600 ms. The opposing push sent the runner across the seam onto lower grip. On baseline grip the recovery times were 367 ms for a right push and 367 ms for a left push.

All 23 runs finished. The simulation used 120 Hz, seed 2048, adaptive feet, phase 0.50, a centred start and a commanded speed of 2.85 m/s. Baseline grip was 0.95. Split grip was 0.12 on the left and 1.20 on the right. Slick used the baseline station with grip set to 0.30.

## Cutback

The runner reversed at 11 m and turned forward again at 5 m. Overshoot measures the greatest distance past each marker before turning back. The two entries in each column follow the order of the turns.

| Surface | Turn ticks | Overshoot (m) | Recovery (ms) |
| --- | ---: | ---: | ---: |
| Baseline | 486 / 817 | 0.40 / 0.45 | 842 / 758 |
| Split | 486 / 817 | 0.40 / 0.40 | 842 / 742 |
| Slick | 486 / 966 | 1.23 / 0.94 | 2333 / 1567 |

## Double push

The first push added 1.8 m/s to the right at 5 m. The second added the same speed to the right (0° relative) or left (180°). Each pair shares its first event. Peak offset is the largest absolute distance from the centre line over the whole run.

| Surface | Gap (ms) | Push ticks | First recovery | Second recovery (ms), right / left | Peak offset (m), right / left |
| --- | ---: | ---: | --- | ---: | ---: |
| Baseline | 100 | 233 / 245 | Interrupted | 483 / 367 | 0.71 / 0.17 |
| Baseline | 275 | 233 / 266 | Interrupted | 367 / 367 | 0.54 / 0.25 |
| Baseline | 650 | 233 / 311 | 367 ms | 367 / 367 | 0.52 / 0.25 |
| Split | 100 | 233 / 245 | Interrupted | 483 / 367 | 0.71 / 0.17 |
| Split | 275 | 233 / 266 | Interrupted | 367 / 958 | 0.54 / 0.25 |
| Split | 650 | 233 / 311 | 367 ms | 367 / 1600 | 0.52 / 0.62 |
| Slick | 100 | 233 / 245 | Interrupted | 1450 / 392 | 2.04 / 0.18 |
| Slick | 275 | 233 / 266 | Interrupted | 1292 / 667 | 1.76 / 0.40 |
| Slick | 650 | 233 / 311 | Interrupted | 983 / 983 | 1.21 / 0.58 |

## Reading the timer

Recovery requires 18 consecutive grounded ticks with balance below 0.24 and horizontal velocity error below 0.48 m/s. The timer includes that stability check. It can finish while the runner is still off centre. A new push before recovery interrupts the previous timer.

Two extra baseline runs checked custom turn marks at 9 m and 6 m and a 220 ms push gap rounded to 26 ticks (216.7 ms). Run `node tests/recovery.cjs --save` to repeat the trials and refresh this report.
