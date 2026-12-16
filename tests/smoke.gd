extends SceneTree

const LAB := preload("res://lab.tscn")


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	var lab = LAB.instantiate()
	root.add_child(lab)
	if lab.steps.size() != 4 or lab.set_step_count(-1) or lab.set_step_count(9):
		return fail("Initial state or bounds")
	for count in [8, 3, 0, 4]:
		if not lab.set_step_count(count) or lab.steps.size() != count:
			return fail("Resize to %d" % count)
		await physics_frame
		await physics_frame
		for i in range(8):
			var start := Vector3(i - 3.5, 4, 0)
			var ray := PhysicsRayQueryParameters3D.create(start, start + Vector3.DOWN * 5)
			var hit: Dictionary = lab.get_world_3d().direct_space_state.intersect_ray(ray)
			var expected := (i + 1) * 0.3 if i < count else 0.0
			if hit.is_empty() or absf(hit.position.y - expected) > 0.001:
				return fail("Collision at column %d with %d steps" % [i, count])
	print("PASS: stair bounds, resize and 32 collision probes")
	quit()


func fail(reason: String) -> void:
	push_error(reason)
	quit(1)
