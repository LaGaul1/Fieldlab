# Fieldlab 21 playtest logs

The hosted build sends simulated movement, input commands, pose data and settings to its private D1 database through the same-origin POST endpoint. The browser has no log retrieval endpoint. File mode sends nothing. Turning off logging pauses new recording and saves the preference on that device when browser storage is available. Previously queued packets still retry. No raw keyboard, microphone, account, camera or location information is collected by this recorder.

## Inspect a flag

Start with **flag_traces**. Group by run and seq and read rows in ascending part order. The marker is flag_tick. Every row includes the starting station, tick range and up to eight observations from the 120 ticks before to 120 ticks after the marker, inclusive. Replay flags immediately use the available recorded history. Live flags fill in as future packets arrive. Runs that started or stopped near the marker, paused logging and delivery gaps can shorten the trace. A marker with no recorded observations nearby remains visible in intervals.

- **path** arrays contain relative tick, movement state, pose bits, root XYZ in mm, horizontal speed in mm/s, disturbance and gait phase.
- **feet** arrays contain relative tick, left ankle Y in mm, left contact, right ankle Y in mm and right contact. Each contact contains support ID, grip, load, slip speed and penetration in the same units as the full pose.
- **events** use absolute ticks and the same event records as intervals. Match their first value to flag_tick. The flag itself is implicit. An unusual event longer than 200 characters shows its tick and name here, with the full detail retained in intervals and packet_parts.

## Locate longer runs

For a broader investigation, inspect the remaining private database tables in this order.

1. **playtests** has one row per recorded run. Compare the station, seed, runner settings, mode, devices and the build number. A page load creates a session. A course reset starts a fresh run within it. Compare latest against received to check packet completeness. Totals cover recorded simulation time. Jumps count requests. Distance is horizontal root travel. Peak slip counts planted feet only.
2. **intervals** contains one numbered packet per simulated second plus short packets at interruptions. Sort by run and seq. Each covers the ticks from last_tick − ticks + 1 through last_tick inclusive. Sequences with zero ticks are standalone flags. Search flag_tick to locate an issue, including one flagged later in replay. Inspect neighboring events and the approximate render fps at packet end.
3. **poses** contains one row every eight recorded ticks and the final pose of shorter packets. Look on either side of an event. A marker can fall between pose samples. All tables have decreasing integer keys to keep recently inserted rows first in the database viewer. Use the tick and sequence numbers for chronology.

4. **packet_parts** holds overflow fields so the viewer can display every numeric input without truncation. The first controls and events arrays live in intervals. For control_parts or event_parts greater than one, select the same run and seq here with field equal to controls or events, then append the parsed data arrays in ascending part order starting at 2. The combined records preserve the original numerical precision. If playtests.config contains only a parts count, concatenate the raw data strings for the run with seq 0 and field config in ascending part order starting at 1, then parse the resulting JSON once.

## Recover a movement sequence

Instantiate Trial from the saved config for the same build. For every contiguous recorded tick from 1, apply the newest control record starting on or before the tick. Each record contains tick, movement X, movement Z, commanded speed in m/s, jump bit, shove X and shove Z in m/s, fall bit and rise bit. For that tick, pass the values to Trial.step as x, z, speed, jump, ix, iz, fall and rise respectively. Treat the three bits as booleans. Older seven-value records omit the last two bits. Default both to false when decoding them. Each packet repeats its initial command. Treat gaps as missing data, including logging toggles. Confirm the resulting trajectory against measured poses. Dynamic object transforms are regenerated from the seed and inputs and may diverge across runtimes.

Events are compact arrays beginning with tick and name. The brake event records the prior root Z in millimetres, then left load, left grip, right load and right grip scaled by 1000 immediately before the first tick of released movement. The brake marker arms once movement input reaches 20% and speed reaches 0.10 m/s outside idle and knockdown. The marker fires at or below 5% input if the preceding tick still had at least 0.10 m/s of motion outside idle. Releasing the stick, entering knockdown or a gap in recording disarms it. This only filters annotations. Slip marks a planted relative speed above 200 mm/s. Sink marks estimated penetration above 10 mm. Snap marks an ankle change above 115 mm in one tick. Object includes side and support ID. These are diagnostic leads, not grading criteria. Event-heavy intervals close early at 24 or more events, with room for a burst of events on the same tick. Controls retain every recorded change at 120 Hz.

## Trace an impact

Read `config.impact` for the response model. The defaults enable 0.42 m reach, 0.18 s delay and 55 bracing strength. The `hands` setting defaults to false. Enable it to reach forward near pendulums and push. Setting `enabled` to false selects the previous knockdown threshold. Older packets can omit the entire object.

For multi-step recovery, `steps` limits each sequence to 1–6 attempts (default 3). The planned duration of each follow-up swing is `cadence`, 0.14–0.45 s (default 0.24). If the runner lands with residual speed above `settle`, 0.15–1.20 m/s (default 0.40), the solver may plan another step.

The following events use SI units, rounded to six decimal places. A dash means no measurement or no foot assignment.

| Event | Fields after tick and event name |
| --- | --- |
| **Strike** | Body part, impulse (N·s), closing speed (m/s), effective mass (kg), normal XYZ, world contact XYZ (m), optional nonnegative bob velocity along the normal (m/s) |
| **Impact** | Reaction, body part, impulse (N·s), closing speed (m/s), speed change magnitude (m/s), angular impulse magnitude (N·m·s), margin (m), grip, foot, age (s) |
| **Reaction** | Same fields as Impact when the reaction changes or recording resumes mid-response |
| **Catch** | Recovery step status, foot, age (s), target XYZ (m), support edge (m), demand (m), possible extension (m), step index, step budget, residual speed (m/s) |
| **Catch held** | Same fields as Catch when a fresh impact leaves the current plan unchanged |
| **Reaction end** | Last recorded reaction before the response cleared |

Count **Catch** records with status Reaching to find planned steps. Match each to Planted, Missed or Failed by tick order, index and foot. The first step has index 1. Planted can last a single tick before the next reach. Older Catch records end at extension. The extra fields at array offsets 11–13 record the current index, configured maximum and remaining speed along the disturbance. A new hit resets the response age even during an active reach. **Catch held** preserves the target and current measurements without counting an additional step.

For `config.runner.route` equal to `Pulse test`, the first scheduled shove occurs at tick 121. The number of pulses is `pulses` (1–8, default 3). Spacing is `gapMs` (100–1500 ms) rounded to ticks. Each pulse changes speed by `kick` m/s. The first angle is `angle` in degrees. Add `second` degrees for each subsequent pulse. Use the recorded commands for replay, including the zero values after each pulse. **shove** records each nonzero request.

A Catch can change status while its reaction label stays the same. Compare the target with the sampled ankle and planted flag. Each age-zero response starts an Impact, even if another hit just produced the same reaction. Positive margin indicates the runner is inside the current or planned planting reach. The angular impulse is measured about the whole-body center of mass. Use the original **hit** event’s count to total collisions. Strike is the contact detail for that tick and Impact is the runner’s response. A single collision can produce all three. An impact response may also arise from manual input.

## Inspect a knockdown

Use config.knock to reproduce the enabled setting, impact threshold, hold duration in seconds and automatic rising setting. Check the control bits to distinguish a requested fall or rise from the resulting motion.

- **Knockdown**, **Down**, **Hit again**, **Rising** and **Get up** carry the tick, event name, current phase or upright state, cause, unscaled impact power, fall timer in milliseconds and support label. When the completed get-up frame has already cleared the fall state, its impact details and timer come from the preceding recorded tick.
- **Fall phase** records a newly observed phase without an explicit transition event, for example when logging resumes mid-fall. Count only Knockdown events as confirmed new falls.
- Inspect the states in path and the body and limb positions in poses. Flag traces include each transition within their recorded window. A manual command can be ignored by the controller, so compare command and event ticks.

## Compare recovery models

Read config.ragdoll for mode (Active, Passive or Classic), drive from 0 to 100, grip from 0 to 2, substeps, playback pace (Game or Capture) and strike height in metres. Active and Passive also share three controls, each from 0 to 100. The default soft limit setting (soft) is 70, rest tension (tension) is 35 and limb impact (spin) is 45. Set all three to zero to reproduce the baseline while holding the other controls constant. Build 18 did not record ragdoll settings. The motion and control record formats remain unchanged.

These events describe game behavior and solver error. They cannot establish contact forces or injury risk.

- **Fall model** gives the selected mode at the start of a recorded fall.
- **Rag strike** gives the target body part and the reported orientation when the target first appears, changes or another hit arrives.
- **First contact** records the first contact beyond ankle and toe reported by the solver, elapsed milliseconds, the orientation, the total number of simultaneous contact labels and up to three of those labels. The tick marks the first recorded observation. The elapsed time uses the solver’s first contact timestamp when available and otherwise uses the fall timer. Logging gaps can delay the observation.
- **Rise orientation** gives the reported Front, Back or Side orientation at the beginning of the rise. A dash means no orientation was available.
- **Rag peaks** contains the observation tick, event name, start tick, Open or End, then three pairs of values and absolute ticks. The pairs give peak solver stretch in metres, peak sampled penetration in metres and peak reported speed in m/s, in that order. These maxima use every recorded motor tick, including ticks between pose samples. Open updates the running peaks when a packet closes. End marks completion. A trial that stops mid-fall may have only Open records. The recorder starts a fresh summary after a gap or a new knockdown. Classic runs without solver outputs have no measured peaks.

## Decode a pose

World axes are XYZ with Y up and initial travel toward negative Z. Bits have values 1 for left planted, 2 for right planted, 4 for grounded and 8 for adaptive placement. Vectors use XYZ in millimetres. Unit vectors, gait phase and estimated disturbance use a scale of 1000.

- Body packs hip, chest, head and forward.
- Each limb packs hip, knee, ankle, toe, shoulder, elbow and wrist.
- Each foot packs support ID, grip coefficient, estimated load fraction, sole coverage, relative slip speed, drift, penetration, support velocity X and Z, surface normal XYZ, support point XYZ and predicted landing XYZ. Except for the support ID, divide every value by 1000 for SI units or unscaled fractions. Positive IDs identify simulated objects. During swing the contact fields describe a sampled surface, so check planted bits before interpreting support.

## Reliability

The browser queues packets before sending. Acknowledged packets leave local storage. Pending packets retry after connectivity returns or on a future visit in the same browser. Keep the tab open when storage is unavailable. At 512 queued packets, recording suspends until the backlog subsides. Rejected payloads with a 400 or 413 response are retained separately in local storage when possible and skipped in subsequent retries. Force-closing a page can lose the final unsealed fraction of a second. Duplicate deliveries do not increment counts.

Run `node scripts/test-logs.mjs` in the site source root with Node 24. It exercises the browser recorder in a VM and the Worker route against an in-memory SQLite database, without accessing private data.

## Connected events

config.course stores the active precision preset and all five downstream presets. Origins are Z = 0, −30, −60, −90, −120 and −150. The spawn is 10 m along positive Z from the origin for standard routes, 4.5 m for Pulse test and Stand test, and 5 m for Palm test. Zone records include the current section key. Throw counts launches. Hit carries count and XYZ velocity change times 1000. Shock carries plate ID and XZ velocity change times 1000. Updraft carries bank and lift acceleration times 1000 at upward threshold crossing. Apex carries root height in mm. The brake event's load and grip values come from the pose immediately before release. A single projectile response can create a short airborne interval.


- **drops** carries the release count and latest panel ID. **lossL** and **lossR** record release under each supporting foot and the latest release ID for that tick. If multiple panels release at once, the ID can belong to a different panel. **restores** records the number of panels that have returned.
- **pendulum** carries gate number, hit count, strike height in mm, side (−1 left or +1 right) and absolute bob speed in mm/s. The paired **hit** record gives the impulse velocity change. Count each impact once.
- **trigger** starts a recovery assessment with its cause. **Recovered** carries elapsed milliseconds from the most recent trigger. A new trigger before recovery interrupts the earlier assessment. A run can end with a pending assessment.

The build 21 queue and preference use a separate local storage prefix from build 20. A replay after a logging gap can lack observations, even if the recording remains in the local browser's playback history.
