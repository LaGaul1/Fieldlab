# Fieldlab
Human AI collaborative creation engine.

## 01 · Stair test

Open project.godot in Godot 4.8 and press F5. Right adds a step, Left removes one, Space clears the platform and R restores four steps.

The keyboard and the automated test both call set_step_count(count) on the lab scene. Counts outside 0–8 are rejected. Each column is one metre deep along X and the rise is 30 cm.

Run from the project root with Godot on PATH.

    godot --headless --script tests/smoke.gd

The test checks initial state and count limits, then casts eight downward rays after each resize to 8, 3, 0 and 4 steps. Empty columns must hit the platform. A failure exits with code 1. This checks geometry and collision removal. The traversal test below exercises movement separately.

## 02 · Stair traversal

Hold D to climb and A to descend. Home returns the amber walker to the start.
Changing the stairs also resets the walker so new geometry cannot trap it.
For a quick test press Space, walk across the flat platform, then add eight
steps and hold D until the walker stops. Hold A to return.

The walker uses a flat box collider beneath a capsule visual. Each physics
tick it checks clearance above, sweeps horizontally and finds support within
34 cm of its starting height. A larger drop stops movement. This prototype
isolates straight-line contact with the actual stairs. It has no falling,
jumping, diagonal input or animation smoothing.

    godot --headless --fixed-fps 60 --script tests/traversal.gd

This checks progress, height at every tread center, return to the platform,
the upper edge stop and reset after clearing the stairs.
