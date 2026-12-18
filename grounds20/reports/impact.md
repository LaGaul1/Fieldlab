# Fieldlab 20 · From contact to recovery

The pendulum and the runner both respond to a strike. A brush can move the hand and bob without costing the runner its footing. A second contact on the shoulder can still knock it down. The simulation advances at 120 Hz.

## Start with three comparisons

1. **Palm** starts both bodies at rest. Reaching forward alone starts the swing. The left hand takes 4.14 N·s at tick 19 and 0.81 N·s at tick 190. The 6 kg bob moves 18.02 cm sideways. Disabling the reach in the matched test leaves the bob still.
2. **Light, Full and Heavy** start from the same pose and phase. The 4 kg bob produces a peak velocity change of 0.43 m/s and the runner steps. With 24 kg, the left hand takes 38.61 N·s and starts a step. The shoulder takes 160.16 N·s 25 ms later and the runner falls. The 90 kg shoulder hit delivers 314.87 N·s. Both falls end in a get-up.
3. **Grip 0.22 and 0.20** apply a single 1.10 m/s lateral shove. In each run the recovery foot reaches the ground after 258 ms. At 300 ms the runner still moves at 0.47 and 0.53 m/s respectively in the shove direction. The slipperier case exceeds the 0.52 m/s residual-speed criterion with a negative support margin. The fall begins without a second hit. That cutoff is a tuning choice.

See [balance](balance.md) for measured sweeps, [ragdoll](ragdoll.md) for fall timing and [linked course](linked.md) for end-to-end checks.

## Contact and impulse

Each contact uses a sphere on the posed body. The velocity of that point includes arm or leg swing, with motion relative to the root limited to 6.5 m/s. Let **n** point from the bob toward the runner, **t** be the unit tangent to the swing, M the bob mass, m the effective mass at the body part and e the restitution setting.

    u = (v_bob − v_part) · n
    a = (n · t)²
    J = min(360, (1 + e) u / (1/m + a/M + (1 − a)/(2M)))
    Δv_runner = J n / 75
    Δω_bob = −J (n · t) / (M L)
    ΔH_runner = (contact − centre of mass) × (J n)

The impulse J is in N·s. L is the pendulum length. The final denominator term approximates pad compression across the hinge. Without it a sideways approach to a stationary hinged weight can reflect the runner off an effectively immovable surface. An extra cap limits rebound when the runner supplies most of the closing speed and the bob approaches slower than 1 m/s. A zero mass setting disables strikes. Separating contacts and closing speeds below 0.025 m/s produce no impulse.

| Contact | Effective mass |
| --- | ---: |
| Hand or wrist | 5 kg |
| Forearm or elbow | 10 kg |
| Upper arm | 15 kg |
| Ankle, foot or toe | 40 kg |
| Shoulder, trunk, head and remaining points | 75 kg |

These masses approximate how freely each link can move. The whole runner weighs 75 kg. Vertical transfer is limited for grounding, and the lane brake limits swing travel. An arm can yield locally while the trunk receives the smaller whole-body velocity change. On a physical fall the solver adjusts joint velocities to carry the angular impulse about the mass centre. Floor contact, the hinge, damping, active drive and the safety limits can all change momentum after transfer.

Only one closing contact per tick contributes a pendulum impulse. A bob that caught an arm may then strike a load-bearing part. Otherwise another strike requires clearance and 0.28 s between hits. Holding the same contact cannot add impulse every frame.

## Can the runner catch itself?

The balance model estimates how far the centre of mass will travel relative to the intended stride. It accounts for recent pushes, rotation, grip, flight time and reaction delay. Braking into a still pad contributes less to tipping than an equivalent hit from a moving weight. Distributed hits from mud projectiles and moving plates use factors of 0.46 and 0.44 in the balance estimate. Those factors leave the motor's velocity transfer intact.

The solver projects the loaded shoe edges along the disturbance, evaluates landing patches for both feet and estimates the extra support a step can provide. The displayed margin is the existing support plus reachable extension minus estimated demand. The minimum disturbance threshold is adjustable. A severe overload can trigger an immediate fall. Borderline cases attempt a step and check the actual foot, patch quality, target error and residual speed 42 ms after the planned landing.

The upright controller uses procedural gait, a compliant arm and an estimated support margin. The articulated fall and assisted recovery take over on knockdown. There is no finger-level grip, sustained wrist load or multi-step balance planner. Overlap can still occur at extreme settings. The measured limits describe this build alone.

## Reproduce

Use Node 20 or later from the kit root. The first test covers separating and stationary contacts, glances, hinge projection, moving limbs and follow-through. The next tests exercise the actual poses, repeated trials, momentum handoff and preset outcomes.

    node tests/transfer.cjs
    node tests/palm.cjs
    node tests/balance.cjs --save
    node tests/ragdoll.cjs --save
    node tests/presets.cjs

For frame-by-frame tests see the [simulation interface](../tests/AGENT-API.md). In the browser use **T**, **Events** and comma or period. Press **M** to flag an instant for inspection. Private hosting records gameplay when logging is on. Opening the offline file sends no logs.
