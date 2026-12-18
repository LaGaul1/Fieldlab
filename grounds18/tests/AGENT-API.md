# Fieldlab 18 · Running headless trials

From the extracted folder use Node.js 20 or newer. Everything runs locally. These commands read the same terrain, motor, trial harness and baked motion samples as the game. They do not upload playtest data.

| Command | Result |
| --- | --- |
| `node tests/benchmark.cjs --quick` | Compare paired default runs, adaptive and clip placement, mirrored brakes, locked supports and manual input sequences. |
| `node tests/benchmark.cjs --save` | Also sweep station limits at 8 m/s and update `reports/benchmark.md`. |
| `node tests/env.cjs` | Read JSON lines and return one JSON result per line. A Three.js legacy bundle warning may appear on stderr. |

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

Reset returns the initial observation and resolved config. Unspecified station settings use their defaults. Valid station keys are `flat`, `rocks`, `holes`, `split`, `stones`, `rollers`, `mixed`, `chaos`, `gust`, `mud`, `drop`, `pendulum`. Set toggles to 0 or 1. Reset accepts lateral offset −2.5 to +2.5 m, phase 0–1, integer seed 0–2147483647, and an adaptive-placement boolean.

A step advances 1–240 ticks at 120 Hz. World coordinates use metres, Y up, negative Z forward and positive X right. Input axes X and Z range from −1 to +1. The motor limits their combined length to 1. Speed defaults to 2.85 m/s and accepts 0–8. An omitted axis is zero, so an empty action requests a stop. Only the first tick applies optional `jump: true` or a shove velocity change via `ix` and `iz` in m/s (each −5 to +5). Manual mode continues until reset and records state and plant changes during a multi-tick command. Observe never advances the simulation. Invalid input returns an error.

## Observations

- `tick`, `state`, `root`, `velocity`, `grounded`, `speed` and `phase` describe the runner. Speed is horizontal. A grounded root may briefly have no planted foot during running.
- `pose` contains hip, chest, head, forward and right, plus left and right limb groups `L` and `R`. Each has hip, knee, ankle, toe, sole normal, shoulder, elbow and wrist. Position vectors are in world coordinates.
- `feet` contains two plant flags, left then right. `contacts` uses the same order. For each foot, `id` identifies the dominant sampled surface, `mu` is the mean sampled friction coefficient, `coverage` is the fraction of nearby supporting probes, `normal` is a surface direction and `point` is the mean probe position. `target` is the planned ankle position. While the foot swings, the probe describes the surface beneath it. Check the plant flag before treating a probe as loaded.
- `load` is the estimated load share. `vx` and `vz` give horizontal surface velocities including rotation. `slip` is estimated horizontal speed of the sole pivot relative to support in m/s, `drift` is the integrated distance in metres and `penetration` is the maximum sampled depth in metres. Heel or toe roll alone can reduce coverage.
- `balance` measures disturbance on a 0–1 scale. `twist` and `stepCount` are additional motor diagnostics. `probes` holds nine world-aligned terrain samples around the root with height, grip, surface ID and horizontal surface velocity. Positive IDs refer to the stone and roller bodies, which can be locked.
- `stats` includes accumulated horizontal `travel`, peak speed `peak`, `peakBalance`, `peakDepth` and per-foot `plants` (sample counts), `slip` (metres) and `peakSlip` (m/s). Automatic routes also set `brakeTick`, signed forward `stopDistance` and completion `reason`. These three fields have no automatic trigger in manual mode.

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

World-space starts are Z = 10, −20, −50, −80, −110 and −140. Sections are 30 m apart. The zone field identifies the current section. The effects object holds the most recent local force or impact data. Inspect stats.airTicks / 120, stats.peakHeight, stats.landings, stats.shocks, stats.shots and stats.hits. World height is measured from the deck datum. IDs are local to a section.

## Recovery experiments

In Node, import `experiments` and `experimentConfig` from the same module as Trial. Each row begins with the Quick run name. Pass its zero-based index to experimentConfig, set cfg.course to an empty array for the linked layout, then construct Trial. See tests/presets.cjs for a complete example.

The runner route `Cutback` uses cut and returnAt in metres. The route `Double push` uses kick in m/s, at in metres, angle in degrees, gapMs in milliseconds and second as an angle relative to the first. Set a nonzero kick to enable pushes. Intervals round to the nearest tick.

Inspect stats.drops, stats.losses, stats.swings, stats.recovered, stats.interrupted and stats.worstMs. Subtract swings from hits to count projectile hits alone. stats.eventCount counts all triggers. stats.events holds the most recent 300 with tick, zone, kind, outcome and elapsed ms. Open means still pending. Interrupted means another trigger arrived before 18 consecutive stable ticks. A step response includes trigger and recovery changes even if they occur between the first and last ticks of the batch.

Breakaway exposes drops, lossL, lossR, restores, active and armed. Pendulum contacts provide velocity impulse components, gate number, strikeHeight, bobSpeed and side. Strikes use a capsule collision proxy. Frame effects are transient.

## Knockdowns

The reset command accepts an optional knock object. Fields include enabled and auto booleans, threshold from 0.30 through 6.00 and hold from 0.20 through 6.00 seconds. Defaults are true, true, 1.15 and 0.85. A step accepts the booleans fall and rise, each for a single tick. A jump request while down also initiates recovery.

```jsonl
{"op":"reset","station":"flat","knock":{"auto":false}}
{"op":"step","action":{"fall":true},"ticks":200}
{"op":"step","action":{"rise":true},"ticks":200}
{"op":"step","action":{"z":-1},"ticks":120}
```

Observe state, fall, fallEvent, and the changes array for intermediate phases. Fall data includes phase, support, cause, power and elapsed time in seconds. Stats include knockdowns, getups, downTicks and longestFallMs. A second fall while rising can make knockdowns exceed getups. An interrupted rise keeps the original timer until the runner stands.

For an automatic test, set cfg.runner.route to 'Fall drill'. The at, angle and kick controls define the forced impact distance, heading and velocity change. A zero kick in this drill uses 2.6 m/s. Use the Cross route for a control run with no forced fall.
