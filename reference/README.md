# From force limits to animation curves

This experiment asks whether a stationary character can arrest one forward shove with zero or one step. A planar model tests alternative landing points offline. The game can read one short center-of-mass (COM) curve and its landing cue without running the search.

For an instantaneous change in forward speed of **0.95 m/s**, a friction coefficient of 0.75 allows a 47 cm step landing after 267 ms. At 0.25 no candidate settles within the limits. A failed trial means this controller ran out of options. It cannot predict a human fall.

## Reproduce

From this directory with Python 3 and NumPy installed, run the commands below. Using an output directory outside the Godot project keeps the raw CSVs out of its importer.

    python bake.py ../../traces
    python verify.py > ../../traces/verification.json

The first command regenerates response.json and both CSV splits. The second compares the checked-in response table with the regenerated trajectories, checks every candidate's pressure and friction bounds, and prints metrics. Use a normal Python interpreter with assertions enabled. All trials are deterministic. The recorded run used Python 3.12 and 64-bit floating point.

## Mechanical assumptions

The experiment constrains a 75 kg point mass to move at a fixed height h of 0.90 m with gravity g of 9.81 m/s². Its initial horizontal position is zero and its initial velocity equals the shove speed. An equivalent pressure point p represents the net support force. The equations are

    x'' = (g / h)(x - p)
    Fx = mass × x''
    Fz = mass × g
    |x - p| ≤ μ h

Each 240 Hz control interval holds p constant. The solver integrates the resulting differential equation in closed form. It constrains p to the foot support interval and the friction limit at both ends of the interval. The absolute offset |x − p| is convex within an interval so the endpoint checks cover its interior. If even one interval admits no legal action, the trajectory stops. The solver does not continue with an invented sliding force.

The original foot supports pressure from −10 cm to +13 cm. After landing the front boundary extends by the step length. Both feet then provide support at the same friction coefficient. The model holds p at zero for a 75 ms reaction delay. A step uses maximum available braking while the foot is airborne. Landing follows a minimum swing of 150 ms or length divided by 2.5 m/s, whichever is longer, rounded up to the common 120 Hz timing grid. These timings are design assumptions.

Once the chosen support is available, a critically damped controller with rate 5.8 per second seeks a horizontal COM position equal to 80% of the step length. It clamps the requested pressure to feasible bounds. The search chooses the shortest settling action among staying put and lengths of 15 to 65 cm in 2 cm increments. A pass requires position within 22 mm of the goal and speed within 0.08 m/s throughout the last 100 ms of a 1.5 s trial.

This is a narrow mechanical reference. It omits vertical dynamics, lateral loading, angular momentum, a joint and torque model, collision geometry, slip after loss of grip, and subsequent steps. Contact placement and reaction timing are prescribed. Solver convergence tests numerical consistency. Human or robotic accuracy would need independent motion and force measurements.

## Compression and checks

| Test | Result |
|---|---:|
| Grid scenarios × actions | 81 × 27 |
| Grid scenarios settled | 59 |
| Same action and outcome at 240 and 480 Hz | 81 / 81 |
| COM position RMS difference between those rates, settled trials | 0.106 mm |
| COM RMS error decoding settled 20 Hz grid curves by linear interpolation at 240 Hz | 0.168 mm |
| Largest absolute position error in that decode | 0.969 mm |
| Table size | 48,330 bytes |
| Nearest grid action category on 130 unseen inputs | 124 / 130 |
| Nearest grid COM RMS error when both settle | 22.886 mm |

The holdout set uses midpoints between adjacent table speeds at five friction coefficients, two of which also fall between table entries. The nearest-entry baseline resolves ties toward the lower input. It missed five required steps by predicting a hold and one possible step by predicting failure. This is a separate approximation test, independent of the game's input mapping. Errors are much larger between operating conditions than between time samples. Sampling more finely near policy changes deserves priority over increasing the 20 Hz curve rate. All position errors describe the point mass, independent of rendered skeleton movement.

## Data contract

- response.json stores rows indexed first by grips and then speeds in m/s. Each cell gives step and peak in metres, time to land in seconds, ok for success, and end as the last valid simulation time. Curve samples are [x in metres, velocity in m/s] every 50 ms from zero through 1.5 s. Time and step are zero for both holds and failures. Gate the animation on ok first. Failed cells store a no-step diagnostic with frozen padding after end. A failure does not specify a fall trajectory.
- grid_actions.csv and holdout_actions.csv contain one row per candidate. Join by split and case, retaining all 27 alternatives. The chosen flag identifies the shortest settled action or the diagnostic no-step action when none settles. Outcomes distinguish settled, unsettled at the horizon and contact_limit.
- grid_states.csv and holdout_states.csv contain only the chosen action's actual trajectory up to last_tick. Each row pairs the pre-action state with pressure and initial horizontal force for the next interval. The final row leaves both action columns blank. Tick duration is 1/240 s. No padded rows enter these files.
- For imitation, use the grid split only, with initial speed and friction as inputs and the chosen length, timing and feasibility as targets. Keep every alternative of a case in the same split. For feedback control include time, per-tick position, velocity and the intended landing when predicting pressure. This dataset supports synthetic policy tests on a flat surface. It contains no navigation maps or real-world observations.
