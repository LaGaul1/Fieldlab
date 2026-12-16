extends SceneTree

const LAB := preload("res://lab.tscn")


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	var lab = LAB.instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var body = lab.walker
	for count in range(9):
		lab.set_step_count(count)
		await physics_frame
		await physics_frame
		for direction in [1, -1]:
			for index in range(count):
				var tread: int = index + 1 if direction == 1 else count - index - 1
				var x := tread - 4.5
				if not await cross_to(body, x, tread * 0.3):
					return
		if not await cross_to(body, -4.8, 0.0):
			return
		if count == 0 and not await cross_to(body, 4.8, 0):
			return
		if count == 0 and not await cross_to(body, -4.8, 0):
			return
	# Continue past the final tread toward a drop larger than STEP.
	if not await cross_to(body, 3.5, 2.4):
		return
	body.guard_edges = true
	for tick in range(40):
		await physics_frame
		body.drive(Vector2.RIGHT, false, 1.0 / 60)
	if body.position.x < 4.0 or body.position.x > 4.24 or absf(body.position.y - 2.4) > 0.005:
		push_error("Unsupported edge at %s" % body.position)
		quit(1)
		return
	lab.set_step_count(0)
	if body.position != lab.START:
		push_error("Resize failed to reset walker")
		quit(1)
		return
	print("PASS: flat crossing and 1-8 stairs in both directions, edge stop and reset")
	quit()


func cross_to(body, x: float, y: float) -> bool:
	for tick in range(300):
		await physics_frame
		var dx: float = x - body.position.x
		if absf(dx) < 0.001:
			if absf(body.position.y - y) < 0.005:
				return true
			break
		var before: Vector3 = body.position
		body.drive(Vector2(signf(dx), 0), false, minf(1.0 / 60, absf(dx) / body.SPEED))
		if absf(body.position.y - before.y) > 0.34 or absf(x - body.position.x) >= absf(dx):
			break
	push_error("Expected (%s, %s), got %s" % [x, y, body.position])
	quit(1)
	return false
