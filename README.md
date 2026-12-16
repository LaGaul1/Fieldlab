# Fieldlab
Human AI collaborative creation engine.

## 01 · Stair test

Open project.godot in Godot 4.8 and press F5. Right adds a step, Left removes one, Space clears the platform and R restores four steps.

The keyboard and the automated test both call set_step_count(count) on the lab scene. Counts outside 0–8 are rejected. Each column is one metre deep along X and the rise is 30 cm.

Run from the project root with Godot on PATH.

    godot --headless --script tests/smoke.gd

The test checks initial state and count limits, then casts eight downward rays after each resize to 8, 3, 0 and 4 steps. Empty columns must hit the platform. A failure exits with code 1. This checks geometry and collision removal. Character traversal and visual quality need separate tests.
