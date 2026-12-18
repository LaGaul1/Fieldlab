# Fieldlab 21 · Running headless trials

From the extracted folder use Node.js 20 or newer. Everything runs locally. These commands read the same terrain, motor, trial harness and baked motion samples as the game. They do not upload playtest data.

| Command | Result |
| --- | --- |
| `node tests/benchmark.cjs --quick` | Compare paired default runs, adaptive and clip placement, mirrored brakes, locked supports and manual input sequences. |
| `node tests/benchmark.cjs --save` | Also sweep station limits at 8 m/s and update `reports/benchmark.md`. |
| `node tests/multistep.cjs` | Check repeated shoves, recovery steps, contact timing and repeatability. |
| `node tests/ragdoll.cjs` | Run the physical fall and recovery comparisons, including contact and repeatability checks. |
| `node tests/low-contacts.cjs` | Check pendulum and thrown-object contacts against lowered body poses. |
| `node tests/env.cjs` | Read JSON lines and return one JSON result per line. A Three.js legacy bundle warning may appear on stderr. |

## Quick start · Fall, inspect and stand

Run `node tests/env.cjs` from the extracted folder. Paste the following commands, one JSON object per line. This applies one sideways shove, holds the runner down for inspection, then asks the runner to stand and move forward.

```jsonl
{"op":"reset","station":"flat","knock":{"auto":false},"ragdoll":{"mode":"Active","height":1.25,"substeps":2}}
{"op":"step","action":{"fall":true,"ix":2.75},"ticks":200}
{"op":"observe"}
{"op":"step","action":{"rise":true},"ticks":240}
{"op":"step","action":{"z":-1},"ticks":120}
```

At tick 200, look for `state` equal to `Down` and find `firstContact` in the step response’s `changes` array. The next observation stays at tick 200. Inspect `rag.orientation` and `rag.contacts` while down. The rise command ends at tick 440 with one completed get-up. At tick 560 the runner is moving forward. Repeat from reset with `Passive` for comparison, preserving the shove and starting pose.

For a script, call `const request = require('./tests/env.cjs').createEnv()` and pass each command object to `request`. Each call returns the corresponding observation or station list. Each new environment has independent simulation state.

## Interactive control

Send each line below in order to try a high-contrast seam. The first line returns every station and control. A control is an array ordered as key, label, minimum, maximum, step, default, unit.

```jsonl
{"op":"list"}
{"op":"reset","station":"split","params":{"left":0.12,"right":1.2},"offset":0,"phase":0.5,"seed":2048,"adapt":true}
{"op":"step","action":{"z":-1,"speed":2.85},"ticks":240}
{"op":"step","action":{"z":-1,"speed":2.85},"ticks":76}
{"op":"step","action":{},"ticks":120}
{"op":"observe"}
```

Reset returns the initial observation and resolved config. The reset command accepts `runner`, `impact`, `knock` and `ragdoll` as top-level settings alongside the station-specific `params`. The list command only describes station controls. Unspecified station settings use their defaults. Valid station keys are `flat`, `rocks`, `holes`, `split`, `stones`, `rollers`, `mixed`, `chaos`, `gust`, `mud`, `drop`, `pendulum`. Set toggles to 0 or 1. Reset accepts lateral offset −2.5 to +2.5 m, phase 0–1, integer seed 0–2147483647, and an adaptive-placement boolean.

A step advances 1–240 ticks at 120 Hz. World coordinates use metres, Y up, negative Z forward and positive X right. Input axes X and Z range from −1 to +1. The motor limits their combined length to 1. Speed defaults to 2.85 m/s and accepts 0–8. An omitted axis is zero, so an empty action requests a stop. Only the first tick applies optional `jump: true` or a shove velocity change via `ix` and `iz` in m/s (each −5 to +5). Each step defaults to manual control. Send `auto: true` without `action` on each automatic step to let the selected route drive. An automatic step can end early and returns `done: true` when the route finishes. Reset to repeat it. Observe never advances the simulation. The command-line interface returns an error object for invalid input. The CommonJS API throws an error.

## Observations

- `tick`, `state`, `root`, `velocity`, `grounded`, `speed` and `phase` describe the runner. Speed is horizontal. A grounded root may briefly have no planted foot during running.
- `pose` contains hip, chest, head, forward and right, plus left and right limb groups `L` and `R`. Each has hip, knee, ankle, toe, sole normal, shoulder, elbow and wrist. Position vectors are in world coordinates.
- `feet` contains two plant flags, left then right. `contacts` uses the same order. For each foot, `id` identifies the dominant sampled surface, `mu` is the mean sampled friction coefficient, `coverage` is the fraction of nearby supporting probes, `normal` is a surface direction and `point` is the mean probe position. `target` is the planned ankle position. While the foot swings, the probe describes the surface beneath it. Check the plant flag before treating a probe as loaded.
- `load` is the estimated load share. `vx` and `vz` give horizontal surface velocities including rotation. `slip` is estimated horizontal speed of the sole pivot relative to support in m/s, `drift` is the integrated distance in metres and `penetration` is the maximum sampled depth in metres. Heel or toe roll alone can reduce coverage.
- `balance` measures disturbance on a 0–1 scale. `twist` and `stepCount` are additional motor diagnostics. `probes` holds nine world-aligned terrain samples around the root with height, grip, surface ID and horizontal surface velocity. Positive IDs refer to the stone and roller bodies, which can be locked.
- `stats` includes accumulated horizontal `travel`, peak speed `peak`, `peakBalance`, `peakDepth` and per-foot `plants` (sample counts), `slip` (metres) and `peakSlip` (m/s). Automatic routes also set `brakeTick`, signed forward `stopDistance` and completion `reason`. These three fields have no automatic trigger in manual mode.

## Impact response

Use the same route and seed to compare how the runner responds to a strike. The commands below walk through the first pendulum. Send the same sequence again with `enabled` set to `false` to compare the earlier knockdown threshold.

```jsonl
{"op":"reset","station":"pendulum","seed":2048,"impact":{"enabled":true,"reach":0.42,"delay":0.18,"brace":55,"hands":false}}
{"op":"step","action":{"z":-1},"ticks":240}
{"op":"step","action":{"z":-1},"ticks":240}
```

| Field under `impact` | Default | Allowed values |
| --- | --- | --- |
| `enabled` | true | Boolean. False selects the earlier threshold test. |
| `reach` | 0.42 | 0.10–0.80 m of recovery reach |
| `delay` | 0.18 | 0.08–0.45 s of response delay |
| `brace` | 55 | 0–100 for bracing strength |
| `hands` | false | Boolean. True reaches forward near pendulums to push the bob. |
| `steps` | 3 | Integer 1–6. Maximum attempted steps in one recovery sequence. |
| `cadence` | 0.24 | 0.14–0.45 s. Planned duration of each follow-up swing. |
| `settle` | 0.40 | 0.15–1.20 m/s. Residual speed above which a supported landing can lead to another step. |

Inspect the step response’s `changes` array for contacts between the first and last ticks. A strike keeps its `effects` snapshot on the change. When supplied, `hitPart` and `hitX`, `hitY`, `hitZ` identify the body part and world-space contact in metres. The contact normal uses `nx`, `ny`, `nz`. `effectiveMass` is in kg, `closing` is the closing speed in m/s and `impulse` is in N·s. When available, `approach` gives the nonnegative bob velocity component along the contact normal in m/s.

The current `impact` object is available on each observation while a response is active. It is also copied into `changes` on impact and whenever the reaction, recovery step status, index or assigned foot changes. An explicit `impact: null` indicates no active response on that tick. Other changes can omit the field.

- `reaction` identifies Touch, Brace, Step, Stumble or Fall. `age` is seconds since the hit and starts at zero. `part` gives the target.
- `impulse` and `closing` describe the hit. `dv` is the magnitude of the velocity change in m/s. `torque` is the magnitude of angular impulse about the whole-body center of mass in N·m·s.
- `margin` is a signed distance in metres. Positive values are inside the current support or planned planting reach. `grip` reports the model’s traction coefficient. `foot` is `L`, `R` or an empty string when no foot is assigned.

When an extra step is attempted, `step` records Reaching and then Planted, Missed or Failed. The planned ankle position is `target` in world coordinates. The model computes `margin` as the effective support `edge` plus the available step `extension` minus the estimated `demand`, all in metres. A positive margin is a prediction. Check the landing result independently.

## Repeated shoves and recovery steps

Use a low-grip surface and a single sideways pulse to see several steps after a single disturbance. Then reverse the shove twice during recovery.

```jsonl
{"op":"reset","station":"flat","params":{"grip":0.12},"runner":{"route":"Pulse test","pulses":1,"kick":1.1,"angle":90},"impact":{"steps":3,"cadence":0.24,"settle":0.40}}
{"op":"step","auto":true,"ticks":240}
{"op":"reset","station":"flat","params":{"grip":0.12},"runner":{"route":"Pulse test","pulses":3,"kick":0.9,"angle":90,"gapMs":275,"second":180}}
{"op":"step","auto":true,"ticks":240}
```

Look in `changes` for `shove` with the applied `ix` and `iz` in m/s. The first run has one shove at tick 121 and three alternating plants. The second has shoves at ticks 121, 154 and 187. Each new hit resets `impact.age` to zero. A light hit can leave the same foot reaching for the same target.

- `impact.index` starts at 1 for the first planned step. Zero means there is no plan. `impact.budget` is the configured sequence limit.
- `impact.residual` gives the estimated remaining speed along the disturbance direction in m/s. Check it at each plant. When `impact.continuing` is true, the next step is queued. The Planted result remains visible for one tick before the next Reaching event.
- `stats.steps` counts planned recovery steps, `stats.catches` counts successful plants, `stats.missed` counts missed and failed attempts and `stats.longestChain` gives the highest step index reached.

For `runner.route` set to `Pulse test`, use `pulses` from 1 through 8 (default 3) and a nonzero `kick` up to 4 m/s. An omitted kick defaults to zero in the headless API. Set `gapMs` to 100–1500 ms (default 275) and `angle` and `second` to −180° through 180°. The first pulse points along `angle` (default 90°). Zero points forward and 90° points right. Each later pulse adds `second` (default 180°) to the previous heading. Pulse spacing rounds to the nearest 120 Hz tick. Use `second` of 0 for repeated pushes in one direction.

## Fall and recovery settings

All fields under `ragdoll` are optional. Keys and values are case-sensitive.

| Field | Default | Accepted values and effect |
| --- | --- | --- |
| `mode` | `Active` | `Active` assists the pose during falls. `Passive` removes this drive while falling and down. Both use assisted rises. `Classic` uses the earlier animated fall. |
| `drive` | 55 | 0–100. Strength of Active pose assistance. |
| `soft` | 70 | 0–100. Resistance near joint limits. |
| `tension` | 35 | 0–100. Tendency of bent joints to return toward a resting angle. |
| `spin` | 45 | 0–100. Limb response to an impact. |
| `grip` | 1 | 0–2. Multiplier on the ground grip sampled by the body. |
| `substeps` | 2 | 1, 2 or 4 solver updates per 120 Hz game tick. |
| `pace` | `Game` | `Game` uses faster authored rise timing. `Capture` applies timing and pelvis-height curves derived from motion capture. |
| `height` | 1.25 | 0.4–1.8 m above the root. A fallback for impacts such as manual shoves. A measured impact point or strike height takes precedence. |

Set `soft`, `tension` and `spin` to zero together for the baseline in either physical mode. Joint limits and length constraints still apply. To test one effect, change only that control on the next reset. Use `knock` to adjust knockdown and recovery settings separately from the physical pose.

### Reading body contacts

During a physical fall, `rag` contains the solver diagnostics. Its value is `null` in headless observations when standing or using Classic. In direct `Trial` frames it can be absent. The top-level `contacts` still describes the two soles.

- `rag.strike` and `rag.point` give the most recent impact target and world-space position. `rag.contacts` lists body samples within 4 mm of the surface or penetrating it. `rag.first` is the first contact excluding ankles and toes. `rag.firstAt` is the elapsed solver time in seconds when this contact was recorded.
- The step response reports this first contact once in `changes`, even across multiple step calls. The entry includes absolute `tick`, body label `firstContact`, elapsed `firstContactMs` rounded to milliseconds and simultaneous body labels in `contacts`. Check these changes when the last tick of the batch has already returned to standing.
- `orientation` reports Front, Back or Side and retains the orientation used to begin the rise. `faceY` is the vertical component of the torso-facing vector. `settled` measures consecutive seconds with contact and body speed below 0.7 m/s.
- `rag.speed` is the mass-weighted root mean square of body point speeds in m/s. `stretch` is the largest absolute link-length error in metres. `depth` is the largest sampled body penetration in metres. These are instantaneous game diagnostics. For peak values, advance one tick at a time and keep the maximum. They do not estimate impact force or injury.

## Reproduce an automatic run

This CommonJS snippet uses the same harness as the benchmark. Run it from the root of the extracted folder. For custom control pass an action object to `step` instead of letting the route drive. Use a fresh Trial for each run.

```js
const { Trial, defaultConfig } = require('./tests/env.cjs')
const cfg = defaultConfig('split')
cfg.runner.route = 'Brake'
cfg.runner.phase = 0.5
cfg.runner.brake = 7
const sim = new Trial(cfg)
while (!sim.done) {
  const f = sim.step()
  if (sim.stats.brakeTick === f.tick) console.log('Released on tick', f.tick)
}
console.log(sim.stats)
sim.terrain.dispose()
```

`Trial.frame` includes the current pose, feet, contacts, velocity, tick, elapsed seconds and motor state. `Trial.input` holds the most recent action. To compare two conditions, change just one control and retain the same seed, starting phase and action sequence. The endpoint suite is a numerical diagnostic. A stable trajectory can still contain visible errors.

## Connected course

For the full automatic route set cfg.runner.route = 'Gauntlet' before creating Trial. The manual JSON-lines interface always includes all six connected areas. For a Trial starting on precision terrain created directly in Node set cfg.course = [] to enable onward manual movement. The browser records the active precision station followed by chaos, gust, mud, drop and pendulum as six entries in config.course. Each entry carries station, params and seed.

Standard world-space starts are Z = 10, −20, −50, −80, −110 and −140. Stand test and Pulse test begin 5.5 m farther forward and Palm test begins 5 m farther forward. Sections are 30 m apart. The zone field identifies the current section. The effects object holds the most recent local force or impact data. Inspect stats.airTicks / 120, stats.peakHeight, stats.landings, stats.shocks, stats.shots and stats.hits. World height is measured from the deck datum. IDs are local to a section.

## Recovery experiments

In Node, import `experiments` and `experimentConfig` from the same module as Trial. Each row begins with the Quick run name. Pass its zero-based index to experimentConfig, set cfg.course to an empty array for the linked layout, then construct Trial. See tests/presets.cjs for a complete example.

The runner route `Cutback` uses cut and returnAt in metres. The route `Double push` uses kick in m/s, at in metres, angle in degrees, gapMs from 50 to 1500 milliseconds and second as an angle relative to the first. Set a nonzero kick to enable pushes. Intervals round to the nearest tick.

Inspect stats.drops, stats.losses, stats.swings, stats.recovered, stats.interrupted and stats.worstMs. Subtract swings from hits to count projectile hits alone. stats.eventCount counts all triggers. stats.events holds the most recent 300 with tick, zone, kind, outcome and elapsed ms. Open means still pending. Interrupted means another trigger arrived before 18 consecutive stable ticks. A step response includes trigger and recovery changes even if they occur between the first and last ticks of the batch.

Breakaway exposes drops, lossL, lossR, restores, active and armed. Pendulum contacts provide velocity impulse components, gate number, strikeHeight, bobSpeed and side. With impact response enabled, the pendulum uses moving body samples, including the hands. The legacy model uses an upright capsule approximation. Fallen poses expose collision spheres to pendulums and thrown objects. When available, `hitPart` identifies the contact and `hitX`, `hitY` and `hitZ` locate it. Frame effects are transient.

## Knockdowns

The reset command accepts an optional knock object. Fields include enabled and auto booleans, threshold from 0.30 through 6.00 and hold from 0.20 through 6.00 seconds. Defaults are true, true, 1.15 and 0.85. A step accepts the booleans fall and rise, each for a single tick. A jump while down also queues recovery. A rise request can wait for landing, a short settling period or a lock after a repeated hit.

```jsonl
{"op":"reset","station":"flat","knock":{"auto":false}}
{"op":"step","action":{"fall":true},"ticks":240}
{"op":"step","action":{"rise":true},"ticks":240}
{"op":"step","action":{"z":-1},"ticks":120}
```

Observe state, fall, fallEvent, and the changes array for intermediate phases. Fall data includes phase, support, cause, power and elapsed time in seconds. Stats include knockdowns, getups, downTicks and longestFallMs. A second fall while rising can make knockdowns exceed getups. The statistic `longestFallMs` counts from the first knockdown to the completed get-up, including any interruptions. The current `fall.time` restarts at a new knockdown.

For an automatic test, set cfg.runner.route to 'Fall drill'. The at, angle and kick controls define the forced impact distance, heading and velocity change. A zero kick in this drill uses 2.6 m/s. Use the Cross route for a control run with no forced fall.
