# Fieldlab · Ragdolls, impacts and getting up

**Working engineering notes · 18 December 2026**

Build 21 adds [multi-step recovery](../reports/multistep.md), repeated shove tests and [sustained contact correction](../reports/impact.md). See [single-step controls](../reports/balance.md) and [matched falls](../reports/ragdoll.md) for the current measurements. The research and results below describe the original build 19 baseline.

Start with one reproducible question. If the same lateral blow lands at the hip and then at the shoulder, do the torso rotation, contact order and recovery change? Hold approach speed, gait phase, footing, impulse and seed fixed. Save the pair even if the answer is disappointing.

## Why the existing system needs another layer

Fieldlab 18 moves a traction-limited root and poses the limbs from authored trajectories. Its prone and supine routines can brace, lie still, get up, and restart on a second blow. A hard hit selects a trajectory before the body lands. That makes the runner easy to control but leaves little room for the terrain or a second impact to dictate the landing.

Keep the existing solver as a control. Add a physical body with inertia and contacts. Give it adjustable assistance from the prior motion. Decide how to stand using the pose that survives the fall. Make contact, recovery and return of movement three independently observable events.

## Findings and design consequences

| Question | Evidence | Fieldlab experiment |
| --- | --- | --- |
| Why does gait phase matter? | Hof, Vermerris and Gjaltema observed lateral balance corrections through both ankle action and placement of the next step [1]. | Hold the strike fixed and rotate through four initial gait phases. Record which boot is loaded, lateral excursion and the next planted step. |
| Should the hands be cosmetic? | In unexpected experimental falls, Hsiao and Robinovitch observed coordinated upper-limb and pelvis contacts [2]. Borrelli and colleagues found that the approach to impact changed with fall height [3]. | Record time of first wrist contact relative to the pelvis, elbow bend, and head clearance. Test both directions. Avoid a fixed hand-first rule. |
| Why can a roll help? | Ha and Liu simulated the management of linear and angular momentum across contacts during landing and rolling [4]. | Preserve incoming motion. Compare distributed contact against stopping immediately at impact. A deliberate roll is a separate skill to test later. |
| How should a rise be measured? | Floor-rise video analysis separates positioning, support, elevation and stabilization [5]. Tao and colleagues found multiple learned solutions to rising, including different strategies from prone and supine [6]. | Measure time to settle, initiation of rise, foot loading, return to standing and the first controlled step separately. Compare a new strike early and late in the rise. |
| Which part should be simulated? | Position-based dynamics projects constraints on predicted positions [7]. XPBD adds compliance with accumulated multipliers [8]. Rigid-body XPBD also represents rotational inertia and contacts [9]. | Begin with weighted joint particles and distance constraints. Measure the errors before committing to a more expensive rigid-link model. Call a distance-only particle solver what it is. |
| How much computation per frame? | Macklin and colleagues found a benefit to smaller steps over more iterations per long step in several XPBD examples [10]. | At a fixed 120 Hz game clock compare 1, 2 and 4 substeps on the same contacts. Measure runtime, penetration, stretch and rest jitter. This result depends on the solver and scene. |
| How strongly should animation fight physics? | Tan, Liu and Turk derive stable tracking control [11]. Epic exposes separate position, rotation, damping and force limits in physical animation [12]. | Keep the same impact and taper the drive from active to passive. Bound the correction. Track target error and overcorrection. A bounded spring alone does not implement the stable PD paper. |
| How should control return? | Epic demonstrates capturing a simulated pose and blending it into a get-up animation [13]. | Save the settled body pose and align the recovery to the actual pelvis and trunk. Check the largest joint jump across both transitions. |

The human studies are limited to their subjects, surfaces and protocols. They suggest useful observations. They do not set universal impact thresholds, predict injury or establish a safe way for people to fall. All thresholds here are game settings.

## Implementation checklist

1. **Enter once.** Save the previous two poses, infer joint velocities, clamp pose discontinuities and preserve the incoming centre-of-mass motion. Keep units explicit. A velocity change Δv in m/s corresponds to an impulse J = m Δv in N·s. With lever arm r, the angular impulse is r × J. If the root has already received Δv, distribute only relative changes to the limbs. Compare the mass-weighted velocity before and after. Rapier's force and impulse documentation is a useful cross-check [14].
2. **Solve constraints.** Predict motion under external forces. Enforce bone lengths and torso shape, bound joint folding, and resolve contact. Reconstruct velocity from the corrected positions. Keep neighboring masses within a workable range and inspect stretched joints individually [15]. High solver iteration counts cannot repair incompatible constraints.
3. **Use the real support.** Sample the surface beneath the head, pelvis, wrists, knees and feet. Resolve depth along the surface normal. Limit friction relative to the moving surface. Track displaced body parts, avoid free acceleration from a support and keep gaps real.
4. **Separate passive and active motion.** A passive mode has no animation drive during the fall. Gravity, damping, limits, collisions and constraints remain. Active motion adds a bounded pull toward a pose. A get-up requires an active transition even if the fall was passive.
5. **Choose recovery from evidence.** Use trunk and shoulder orientation against world up, contact and residual speed. Avoid a direction flip while lying on the side. Allow an early input to queue. Check a second strike while rising. If the body is still tumbling, show why recovery is waiting.
6. **Make failure inspectable.** Record solver mode, hit location, commanded and measured speed, initial gait phase, support, contact times, worst joint error and any fallback. Compare replay hashes within one runtime. A deterministic failure remains a failure.

## Validation order

| Pair | Hold fixed | Inspect first |
| --- | --- | --- |
| No impulse / same hit with drive off | Initial body pose, level floor | Spurious motion and total velocity change |
| Shoulder / pelvis strike | Impulse vector, phase, mass | Signed torso rotation and first body part down |
| Active / passive | Body, release time, contact radii | Wrist timing, peak head approach and final orientation |
| High / low return sweep | Release angle and timing | Miss above a prone body, then one hit at a low contact |
| Dry / low grip | Initial velocity, horizontal floor | Stopping distance and energy gained at rest |
| Front / back / side | Speed and available floor | Recovery selection, plant drift, return of control |
| Stable / second blow during rise | First hit and hold time | Loss of support, re-entry, no duplicate impulse |
| Continuous floor / seam / deep panel | Runner and approach | Penetration, unsupported feet and restart without jumping |

Keep tests against the previous build. Do not exchange a working controller for a better-looking fall that cannot stand back up. Track incomplete runs alongside completion times. For reference motion, compare event order and normalized joint paths before fitting a controller. Joint numbering, scale, coordinate conventions and data rights must be checked independently.

## Reading list

1. Hof, Vermerris and Gjaltema, 2010. [Balance responses to lateral perturbations in human treadmill walking](https://pubmed.ncbi.nlm.nih.gov/20639427/).
2. Hsiao and Robinovitch, 1998. [Common protective movements govern unexpected falls from standing height](https://pubmed.ncbi.nlm.nih.gov/9596532/).
3. Borrelli and colleagues, 2020. [Protective arm movements are modulated with fall height](https://pubmed.ncbi.nlm.nih.gov/31898976/).
4. Ha and Liu, 2012. [Falling and Landing Motion Control for Character Animation](https://faculty.cc.gatech.edu/~sha9/projects/ha2012flm/index.html).
5. Schwickert and colleagues, 2016. [Model development to study strategies of younger and older adults getting up from the floor](https://pubmed.ncbi.nlm.nih.gov/26130427/).
6. Tao, Wilson, Gou and van de Panne, 2022. [Learning to Get Up](https://tianxintao.github.io/get_up_control/).
7. Müller and colleagues, 2007. [Position Based Dynamics](https://www.cs.toronto.edu/~jacobson/seminar/mueller-et-al-2007.pdf).
8. Macklin, Müller and Chentanez, 2016. [XPBD](https://mmacklin.com/xpbd.pdf).
9. Müller and colleagues, 2020. [Detailed Rigid Body Simulation with Extended Position Based Dynamics](https://matthias-research.github.io/pages/publications/PBDBodies.pdf).
10. Macklin and colleagues, 2019. [Small Steps in Physics Simulation](https://mmacklin.com/smallsteps.pdf).
11. Tan, Liu and Turk, 2011. [Stable Proportional-Derivative Controllers](https://faculty.cc.gatech.edu/~turk/my_papers/stable_pd.pdf).
12. Epic Games. [Physical animation drive settings](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Utilities/Struct/MakePhysicalAnimationData?lang=en-US).
13. Epic Games. [Animation pose snapshots](https://dev.epicgames.com/documentation/unreal-engine/animation-pose-snapshot-in-unreal-engine).
14. Rapier. [Rigid bodies, forces and impulses](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/).
15. Unity. [Joint and ragdoll stability](https://docs.unity3d.com/6000.0/Documentation/Manual/RagdollStability.html).

## Research asset audit

Of the sources below, Fieldlab includes only **three hip elevation curves and their durations** derived from CMU recordings. The kit ships no raw recordings, model weights or third-party physics engine from this survey.

### Included motion reference

The [CMU Graphics Lab trial index](https://mocap.cs.cmu.edu/search.php?subjectnumber=140) identifies the three starting poses. [cgspeed](https://sites.google.com/a/cgspeed.com/cgspeed/motion-capture) converted the motion to BVH. The extraction used the [PinglyMotion mirror at commit c042442](https://github.com/pingledingle-tech/PinglyMotion/tree/c042442cf31151f30dc529fd2f542c5d16a4f45f/library/cmu). The mirror identifies the exact conversion used. [CMU's terms](https://mocap.cs.cmu.edu/) permit research and inclusion in commercial products, prohibit direct resale of the data even after conversion, and ask users to avoid crawling the database.

CMU requests the following acknowledgment.

> The data used in this project was obtained from mocap.cs.cmu.edu.
> The database was created with funding from NSF EIA-0196217.

| Initial pose | File | Lift frames, zero-based | Lift time | Elevation at halfway |
| --- | --- | ---: | ---: | ---: |
| Front, face down | `cmu_140_01.bvh` | 57–125 | 2.27 s | 55.4% |
| Side | `cmu_140_03.bvh` | 88–177 | 2.97 s | 25.6% |
| Back, face up | `cmu_140_08.bvh` | 71–156 | 2.83 s | 28.1% |

### Reproducing a sample

From the kit root, run `node tests/mocap.cjs` to check the bundled curves. For a source comparison, place the three named files from the pinned mirror in a separate folder and run `node tests/mocap.cjs path/to/folder`. The [extraction script](../tests/mocap.cjs) verifies SHA-256 hashes, checks the starting orientation and recomputes all 33 values. Add `--save` only when regenerating [rise-reference.js](../src/rise-reference.js).

For the front trial, the 68 intervals between frames 57 and 125 each last 0.033333 seconds. The fifth interval of ten ends at frame 91. Its filtered hip height is 0.5539 of the way from the lift's initial height to its final height. This gives a concrete check on both the clock and interpolation.

The [measurement report](../reports/mocap.md) lists every sample. The method skips the neutral frame, filters hip Y and isolates sustained elevation from 2% to 98% of the measured range. A monotone fit smooths brief dips, changing the side trial by up to 3.46% of its lift. The conversion samples at about 30 Hz versus 120 Hz in the original index. One performer's planned rises offer timing references for elevation only. Early repositioning, balance after standing, contact forces and responses to an unexpected hit need separate tests.

### Motion and model options reviewed

| Source | Terms and decision |
| --- | --- |
| [KinemIQ free-game-animations](https://huggingface.co/datasets/Kinemiq/free-game-animations) | The 35-clip pack uses CC0 1.0 and includes get-up and hit reactions retargeted from Quaternius. Keep it for a potential authored animation comparison. The wider library includes separately licensed motion capture. |
| [CMRobot MotionDecode](https://huggingface.co/datasets/CMRobot/MotionDecode) | The [ChingMu terms](https://huggingface.co/datasets/CMRobot/MotionDecode/blob/main/LICENSE.md) require attribution and allow academic research, personal study and noncommercial prototyping. Commercial distribution requires written permission. Excluded from this kit. |
| [NVIDIA Metatron-v1](https://huggingface.co/nvidia/Metatron-v1) | The G1 robot recovery model offers a possible controller comparison. Its weights use the NVIDIA Open Model License, its source code uses Apache 2.0 and the training clips have separate rights. The repository provides no human training clips to measure. |
| [Ubisoft La Forge LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset) | The dataset uses [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/). This restricts commercial use and sharing adapted material. Excluded from retargeting and redistribution here. |

### Physics comparisons for a later trial

| Engine | Paired test to run |
| --- | --- |
| [Rapier JS](https://github.com/dimforge/rapier) · Apache 2.0 | Set up a two-link arm with a [revolute joint motor](https://rapier.rs/javascript3d/classes/RevoluteImpulseJoint.html). Hold mass, inertia, starting angle and wrist impulse fixed. Vary [stiffness and damping](https://www.rapier.rs/docs/user_guides/javascript/joints/) and record peak angular error, overshoot and time to settle. |
| [Jolt powered rig](https://github.com/jrouwe/JoltPhysics/blob/master/Samples/Tests/Rig/PoweredRigTest.cpp) · [MIT](https://github.com/jrouwe/JoltPhysics) | Use the [ragdoll API](https://jrouwe.github.io/JoltPhysics/class_ragdoll.html) to compare motor-driven pose tracking against kinematic playback of the same target pose. Apply the same shoulder strike and compare the actual torso angle, contact order and wrist deflection. |

These are proposed comparisons. Record engine versions, time step, substeps, collision shapes and drive settings before comparing outcomes.

## Fieldlab 19 implementation and decisions

The practical decision is to keep three responses on one test course. **Classic** with Game timing preserves the build 18 comparison. **Passive** lets momentum, gravity, surface contact and joint behavior determine the fall. **Active** adds a drive toward bracing poses. Both physical modes use an assisted get-up. The initial setting is Active at 55% bracing, two solver steps per 120 Hz tick, normal body grip and Game timing. These are tunable design choices.

### What the video changed

The supplied demonstration *Improving ragdolls forever* suggested three separable changes. The positions below refer to the supplied copy. The demonstration gives visual hypotheses. The experiments below measure our implementation.

| Video time | Idea | Fieldlab control and check |
| --- | --- | --- |
| 0:48–1:04 | Slow a limb before it reaches its end stop. | **Soft limits** increases damping for movement toward a limit. Compare at 0% and 100% and inspect the peak angular bend. Hard distance limits still guard against extreme folds. |
| 1:05–1:31 | Even a passive limb can relax toward a resting angle. | **Resting tension** adds a weak spring and damping around chosen elbow, knee, hip, shoulder, ankle and neck angles. Change this separately from animation bracing. |
| 6:23–6:53 | The arms and legs can respond differently to a blow when the feet resist. | **Limb recoil** redistributes velocity across the arms and legs using impact height and foot proximity to the floor. Compare wrist displacement relative to ankle displacement at 100 ms. |
| 5:55–6:23 | Tumbling down steps exposes limb and terrain failures. | A future stair descent should vary tread depth, edge radius and drop height while recording head, shoulder and hand contacts. The current rock test covers uneven support. |

The recoil term models an effect with deterministic impulses. Its mean is removed by mass so the runner does not get a second translational kick. This checks linear momentum at the instant the field is applied. It makes no guarantee about angular momentum after contact or energy conservation by the drive.

### How a strike becomes a fall

1. The existing threshold rates the severity of the strike. If the runner loses balance, 17 mass points inherit the last pose, joint motion and motor velocity. The nearest regions to the contact get most of the differential kick. Pendulums and thrown objects provide a world-space contact. A commanded shove uses the height control. Simultaneous throws use the strongest contact location with the combined velocity change.
2. The solver integrates gravity, external acceleration, joint resistance and optional bracing. Relative bracing has zero mean acceleration. Six position correction passes per substep enforce link lengths, folding restrictions, partial self-contact and ground clearance. Nine samples per shoe check heel, edges and toe. This is a position-based particle model with angular resistance. Twisting an individual link around its own axis has no independent rotational inertia.
3. The first non-foot contact is a joint sphere within 4 mm of terrain. If several qualify in the same tick, the first in the joint list wins. The remaining contacts stay visible. A hip, shoulder, chest or head contact can begin the Down state after 0.20 s. A 1.6 s grounded fallback prevents a permanently suspended transition.
4. Recovery waits for a grounded runner, the minimum hold, an automatic or queued request and 75 ms of low motion with contact. The low-motion test uses mass-weighted RMS speed below 0.7 m/s. After 1.6 s down the motion gate relaxes. Strong impacts delay the attempt or restart a fall. The game never treats a queued input as proof of recovery.
5. The shoulder axis and trunk determine which way the chest faces. A vertical component within ±0.48 selects side timing. The direction at the transition chooses a face-down or face-up target and its heading. Side starts roll into one of those two routines. For Capture, the measured hip curve drives a time warp of the authored pose, regularized by 22% uniform progress to traverse flat portions. The final 22% blends toward the standing solver. The control trajectory is assisted and does not require a load-bearing wrist or knee to succeed.

### Results to reproduce

Use seed 2048 in the supplied kit. Values below are simulation outputs. They do not predict injury or establish anatomical accuracy.

| Comparison | Measured outcome | Interpretation |
| --- | --- | --- |
| Same pendulum, three modes | First strike at tick 257 in every mode. Control returned after 2.642 s Active, 2.700 s Passive and 2.883 s Classic. Repeated traces matched within the same runtime. | The same incoming hit can produce different contact orders. Active hit hip-first and rose from the back. Passive hit left knee-first and rose from the front. Both stood. |
| Same 3.2 m/s horizontal shove from rest at 0.55 m and 1.55 m | After 200 ms the head trailed the pelvis by 48 mm for the lower shove and led it by 182 mm for the upper shove. Both landed hip-first. | Height changed the rotation before it changed the eventual support. The Quick run push pair uses a moving start and is a separate test. |
| Passive, only limb recoil changes | At 0% and 100% the wrists travelled 312 and 449 mm relative to the ankles in the first 100 ms. The largest immediate mean velocity error across the seven settings was below 10⁻¹⁵ m/s. | A visible difference can be measured without adding a second net kick. |
| Passive, only resting tension changes | From 0% to 100% the peak elbow bend changed from 126.5° to 97.1°. First contact changed from hip to left knee. | A relaxation term can influence the whole landing. Greater tension is not automatically better. |
| One, two and four solver substeps | Peak link error on the upper shove fell from 13.94 to 8.87 to 5.12 mm. With two substeps, correcting the shoe footprint reduced peak overlap during fall and rest from 28.11 mm to 0.04 mm. | A zero reading on joint spheres alone missed a shoe edge. Compare the sole and sphere metrics separately. |
| Capture quick runs | Front took 272 ticks, back 340 and side 356 from the start of Rising to handoff. The side test used a 5.2 m/s approach on rocks and a 1.55 m shove height. | All three orientations selected the expected clock. This checks selection and duration, not the quality of the intervening poses. |

Run the commands in the kit root. The reports live beside the tests.

- `node tests/ragdoll.cjs --save` measures matched shoves, surface grip, link errors, repeated pendulum runs and handoff.
- `node tests/bends.cjs --save` compares seven joint settings twice each.
- `node tests/handoff.cjs` checks both physical modes after a jump, an interrupted rise, a held pose and a second blow. It checks all three captured durations.
- `node tests/presets.cjs` checks all 25 Quick runs, including the landing selected by each of the last three.
- `node tests/limits.cjs --save` covers 20 breakaway and 17 pendulum settings. All finished. The separate precision terrain sweep retains six timeouts at extreme settings. The maximum mixed trail still permits 144 mm of sampled shoe overlap.

### Next questions

1. Can the runner recover on a moving belt if the intended palm support is missing? Test load and drift at each wrist before permitting the pelvis to rise. Compare against the assisted handoff.
2. Can a side landing pick the better roll using clearance on both sides? Start with the repeatable side quick run and add a block next to either shoulder.
3. Are the same poses still plausible with signed elbow and knee hinges and explicit twist bounds? Compare a powered rigid-link implementation against these traces. Flag any improvement that also increases failed get-ups.
4. How often do hits on a moving or partially supported foot trigger an avoidable fall? Vary gait phase and grip with the threshold held fixed, then compare against a balance-based trigger.
