# Fieldlab 04 | One controller, multiple motion sources

## 1. Compatibility gate

A candidate must have traceable redistribution terms, accessible data,
a known coordinate system and an identified target rig. Preserve the
original bytes and notices. The three collected subsets carry CC0 notices.
The files below are the subsets inspected, not the complete publishers'
catalogues. Paths are relative to MotionSources.

| Rank | Input and source location | Godot 4.8 result | Decision |
| --- | --- | --- | --- |
| 1 | [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), [optimized Standard GLB and notice](https://github.com/Seyamalam/blood-league-kickoff/tree/aa02a4e6d8337a0604d2da131bcbbeb1f01badf0/public/assets/vendor/quaternius) | 43 records including a pose, 65 bones, skinned mannequin, +Z forward | Use as the common target. Store universal-animation-library.glb as Quaternius/Universal.glb and LICENSE-ANIMATIONS.txt as LICENSE.txt. |
| 2 | [Kay Lousberg, KayKit](https://kaylousberg.itch.io/kaykit-character-animations), [medium GLBs](https://github.com/GeorgeQLe/assets-kaykit-3d-characters/tree/af08a62d3669370ec4636ae6314b38cdcd5dd759/assets/kaykit/character-animations-1.1/Animations/gltf/Rig_Medium) | 139 records in eight files, eight repeated T-pose entries. 23 bones, +Z forward, shorter limbs. | Map 18 joints. Keep all eight GLBs and LICENSES/KayKit-CC0-License.txt together in KayKit/. |
| 3 | [KinemIQ v1.0 GLB release](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0) | 35 individual clips. Godot generated transform tracks with no Skeleton3D in the clip-only files. A separate mannequin is provided. | Keep as alternate exports. Flatten the GLB directory into KinemIQ/ beside README.txt and the mannequin. The supplied readme credits Quaternius as the motion source. |

The source archive includes all 45 GLBs, notices and checksums. Its
KinemIQ mannequin is excluded from the motion count. The same SHA256SUMS
is checked into the project. Match the exact bytes if fetching from upstream.
The GitHub branch carries the compiled subset plus the source inventory.

## 2. Quality gate

The CSV records each file and clip, duration, track and bone counts,
selected role, maximum local rotation and position difference between
the first and last keys, and source SHA-256. Bone count describes the
imported scene. Zero means no Skeleton3D was generated. End differences
are useful for loops. They do not measure artistic quality, velocity
continuity, or horizontal foot slip. Non-looping actions can have large
end differences by design.

| Clip | Measured endpoint result | Disposition |
| --- | --- | --- |
| Quaternius Walk_Loop | 0° and 0 m to reported precision | Native walk |
| Quaternius Jog_Fwd_Loop | 0.648° and 0 m | Native jog |
| Quaternius Idle_Loop | 0.390° and 0.12 mm | Native idle |
| KayKit Walking_Backwards and Running_Strafe_Left / Right | 0° and 0 m on each source | Transferred for evaluation |
| KinemIQ Walk_forwards | 4.364° and 1.3565 m | Inspect translating tracks before any in-place conversion |
| KinemIQ Run_sprint | 21.660° and 5.67402 m | Defer. Prefer the native sprint loop for the next trial. |

217 catalog entries = 9 live roles + 9 reference records + 199 held
for evaluation. The 208 non-reference records include variants and
shared source material. No uniqueness claim is made.

## 3. Runtime and conversion

The walker is the sole authority for world position. The visual driver
uses measured displacement and support to choose a state. Its yaw tracks
movement unless F locks facing. Speed scales are initial estimates and
the clips crossfade without gait phase matching. The flight window comes
from physics, so only part of each takeoff and landing clip plays.

The offline importer selects six clips and renames them to stable semantic
roles. The second importer samples KayKit poses at 30 Hz, computes changes
relative to global rest transforms and resolves them in target parent
order. Unmapped segments inherit their parent. The lowest ankle or toe
relative to rest sets the vertical offset in root-local axes. This flat
floor approximation can remove the airborne portion of a running stride.
It does not solve terrain contact. Only use this converter on the named
rig pair. Future profiles should explicitly define axes, rest pose, units,
joint mapping, scale and root motion policy before sharing a target library.

### Rebuild in a disposable checkout

Unpack MotionSources beside the project. Verify the source inventory
before conversion. Run from the project directory, with Godot 4.8 on PATH.

    (cd ../MotionSources && sha256sum -c SHA256SUMS)
    godot --headless --script motion/build.gd -- "$PWD/../MotionSources"
    godot --headless --script motion/retarget.gd -- "$PWD/../MotionSources"
    godot --headless --fixed-fps 60 --script tests/animation.gd

The first pass expects this 217-record snapshot. Review the count and
mappings when adding sources. Run the three movement suites in README.md
as well. The animation suite checks live state selection, real ankle
movement, controller displacement and transferred foot height within
3.5 cm of the rest-based floor proxy after blending on flat ground.

## 4. Prioritized work

1. **Measure contact.** Repeat flat-lane runs at analog speeds and record
   each foot in world coordinates. Mark support windows using toe and heel
   height and velocity. Target under 3 cm of horizontal drift per planted
   interval. Review slow motion from the side before approving any clip.
2. **Improve blending.** Match left and right support phases across speeds.
   Try the native sprint and crouch loops after the controller exposes those
   states. Test reversals and diagonals, where dominant-axis selection can pop.
3. **Adapt to terrain.** Cast under heel and toe, solve pelvis height and
   two-bone legs within reach, and preserve swing clearance. Replay all eight
   stair counts, both slope directions and uneven paving. Record penetration,
   knee instability and missed landings. Keep collision independent of IK.
4. **Acquire gaps selectively.** Capture side and front views of real stair
   ascent and descent, abrupt stops, pivots and short recovery steps. Add only
   examples that improve measured or observed failures. Record source rights
   and confidence for inferred joints. Keep gameplay actions with their own
   displacement, such as climbing, separate from in-place cycles.
5. **Review with Rivet.** Compare free steering and F-locked motion in close
   view. Log action, terrain, direction, speed, frame and visible fault.
   Defer a larger pose-search database until these contact tests are stable.
