# Fieldlab 16 playtest logs

The hosted build sends simulated movement, input commands, pose data and settings to its private D1 database through the same-origin POST endpoint. The browser has no log retrieval endpoint. File mode sends nothing. Turning off logging pauses new recording and saves the preference on that device when browser storage is available. Previously queued packets still retry. No raw keyboard, microphone, account, camera or location information is collected by this recorder.

For an investigation, inspect the private database tables in this order.

1. **playtests** has one row per recorded run. Compare the station, seed, runner settings, mode, devices and the build number. A page load creates a session. A course reset starts a fresh run within it. Compare latest against received to check packet completeness. Totals cover recorded simulation time. Jumps count requests. Distance is horizontal root travel. Peak slip counts planted feet only.
2. **intervals** contains one numbered packet per simulated second plus short packets at interruptions. Sort by run and seq. Each covers the ticks from last_tick − ticks + 1 through last_tick inclusive. Sequences with zero ticks are standalone flags. Search flag_tick to locate an issue, including one flagged later in replay. Inspect neighboring events and the approximate render fps at packet end.
3. **poses** contains one row every eight recorded ticks and the final pose of shorter packets. Look on either side of an event. A marker can fall between pose samples. All three tables have decreasing integer keys to keep recently inserted rows first in the database viewer. Use the tick and sequence numbers for chronology.

## Recover a movement sequence

Instantiate Trial from the saved config for the same build. For every contiguous recorded tick from 1, apply the newest control record starting on or before the tick. Each record contains tick, movement X, movement Z, commanded speed in m/s, jump bit, shove X and shove Z in m/s. Pass these to Trial.step as x, z, speed, jump, ix and iz respectively. Each packet repeats its initial command. Treat gaps as missing data, including logging toggles. Confirm the resulting trajectory against measured poses. Dynamic object transforms are regenerated from the seed and inputs and may diverge across runtimes.

Events are compact arrays beginning with tick and name. The brake event records the prior root Z in millimetres, then left load, left grip, right load and right grip scaled by 1000 immediately before the first tick of released movement. Slip marks a planted relative speed above 200 mm/s. Sink marks estimated penetration above 10 mm. Snap marks an ankle change above 115 mm in one tick. Object includes side and support ID. These are diagnostic leads, not grading criteria. The event list is capped at 48 plus one flag per packet. Controls retain every recorded change at 120 Hz.

## Decode a pose

World axes are XYZ with Y up and initial travel toward negative Z. Bits have values 1 for left planted, 2 for right planted, 4 for grounded and 8 for adaptive placement. Vectors use XYZ in millimetres. Unit vectors, gait phase and estimated disturbance use a scale of 1000.

- Body packs hip, chest, head and forward.
- Each limb packs hip, knee, ankle, toe, shoulder, elbow and wrist.
- Each foot packs support ID, grip coefficient, estimated load fraction, sole coverage, relative slip speed, drift, penetration, support velocity X and Z, surface normal XYZ, support point XYZ and predicted landing XYZ. Except for the support ID, divide every value by 1000 for SI units or unscaled fractions. Positive IDs identify simulated objects. During swing the contact fields describe a sampled surface, so check planted bits before interpreting support.

## Reliability

The browser queues packets before sending. Acknowledged packets leave local storage. Pending packets retry after connectivity returns or on a future visit in the same browser. Keep the tab open when storage is unavailable. At 512 queued packets, recording suspends until the backlog subsides. Rejected payloads with a 400 or 413 response are retained separately in local storage when possible and skipped in subsequent retries. Force-closing a page can lose the final unsealed fraction of a second. Duplicate deliveries do not increment counts.

Run `node scripts/test-logs.mjs` in the site source root with Node 24. It exercises the browser recorder in a VM and the Worker route against an in-memory SQLite database, without accessing private data.

## Connected events

config.course stores the active precision preset and all three downstream presets. Origins are Z = 0, −30, −60 and −90. The spawn is 10 m above the origin along positive Z. Zone records include the current section key. Throw counts launches. Hit carries count and XYZ velocity change times 1000. Shock carries plate ID and XZ velocity change times 1000. Updraft carries bank and lift acceleration times 1000 at upward threshold crossing. Apex carries root height in mm. The brake event's load and grip values come from the pose immediately before release. A single projectile response can create a short airborne interval.
