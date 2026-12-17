# Headless agent on the playable course

Run with Node 20 or newer. The interface executes the same runner, height function, sampled clips and response table as the browser. It needs no canvas, server, API key or random seed. It does not launch a learning agent. A policy, script or human supplies actions.

After the browser build, set THREE_PATH to the Three.js r160 file and CLIPS_PATH to the generated clips JSON passed to build.py. The examples assume both are in the project root.

```sh
export THREE_PATH="$PWD/three.min.js"
export CLIPS_PATH="$PWD/clips.json"
node demo/env.cjs --check
node demo/env.cjs
```

Send one JSON object per line to stdin. Read one result per line from stdout. Keep stderr separate because Three.js can emit a deprecation warning. To run in process, call the exported createEnv() once per independent environment. Its return value is a function accepting the same command objects.

```jsonl
{"op":"reset","lane":"stairs"}
{"op":"step","action":{"z":-1},"ticks":180}
{"op":"observe"}
{"op":"step","action":{"jump":true,"x":1,"sprint":true},"ticks":45}
{"op":"reset","lane":"flat","kick":0.95,"grip":0.25}
{"op":"step","action":{"shove":true},"ticks":25}
{"op":"step","action":{"x":-1}}
```

## Control loop

- Reset selects stairs, flat or ramp. The default is flat. Each starts at z = 12 m, facing negative Z. Lane centres are −6, 0 and +6 m on X. One idle initialization tick provides a valid pose at observation zero. Reset also accepts adapt (default true), grip (0.25, 0.50 or 0.75) and kick (forward speed change in m/s from the speeds in reference/response.json). Grip and kick affect the stationary shove only.
- Step runs 1 to 240 fixed ticks at 120 Hz, default one. X and Z inputs are world axes from −1 to +1 with combined magnitude capped at one. Omitted axes are zero. Flags default to false. Hold walk or sprint for the interval. Jump and shove apply once at the first tick. A shove requires stillness and a flat landing area. Movement and jump can interrupt recovery on a later command.
- Observe reads current state without advancing. Invalid JSON or a malformed command produces an error object on the CLI. In-process calls throw for invalid commands.
- Each episode targets a 0.45 m horizontal radius at the same X and z = −12 m. The first grounded arrival sets reached and firstArrival even if a repeated action carries the runner past the goal. The environment runs until you choose to reset it. Progress is the change in horizontal goal distance, positive when getting closer. Choose your own reward and episode length.

## Observations and limits

The result carries the tick, applied action and events from this interval. Root positions are in metres as [x,y,z] with Y up. Velocity is the controller velocity in m/s. Its vertical component excludes stair snapping. During a shove, read push.travel or difference root positions for curve displacement. The push.ok flag is the offline solver's outcome. Hide it and the future step length from any policy evaluated on predicting recovery.

The probes array samples floor Y on a 3 × 3 grid around the root, with 0.45 m spacing. Rows advance from negative Z to positive Z, columns from negative X to positive X. Null marks samples outside the playable boundary. The centre sample equals floor. PeakFloor records the highest surface below the root so far.

Pose contains hip, chest, head, unit forward and right vectors plus named L and R joint positions for the limbs. Planted flags are left then right. Events distinguish jump, plant, land, goal, shove, rejected, interrupted and finished. Event ticks use the episode clock. To record training examples, save reset and every step response, using single ticks for full temporal detail.

The navigation tests use the real-time gameplay controller. Gravity, steering, ground contact and visual foot constraints are simplified. The higher-rate planar model only contributes precomputed stationary push curves. This interface cannot provide real contact torques or articulated rigid-body ground truth.

## Smoke test

The --check flag runs paired deterministic rollouts of the three straight routes and compares their full observations. It also checks firm and low grip, a one-tick jump override and rejection of an invalid action interval without advancing time. In this build, all three routes reach the goal at tick 997. Both raised lanes reach 1.20 m and return to zero. This checks traversal under the current speed rules, without estimating the difficulty of autonomous route selection.
