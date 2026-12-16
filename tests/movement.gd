extends SceneTree

const LAB := preload("res://lab.tscn")
const DT := 1.0 / 60
var body
var failures := 0


func _initialize() -> void:
	run.call_deferred()


func check(ok: bool, label: String) -> void:
	if not ok:
		failures += 1
		push_error("%s at %s" % [label, body.position])


func travel(axis: Vector2, frames: int) -> void:
	for tick in frames:
		await physics_frame
		body.drive(axis, false, DT)


func run() -> void:
	var lab = LAB.instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	body = lab.walker
	await physics_frame
	for lane in [-3.2, 3.2]:
		var start := Vector3(-4.75, 0.002, lane)
		body.reset(start)
		for direction in [1, -1]:
			var stable := true
			for i in 192:
				await physics_frame
				var before: Vector3 = body.position
				body.drive(Vector2(direction, 0), false, DT)
				stable = stable and body.grounded and absf(body.position.y - before.y) <= 0.34
				stable = stable and (body.position.x - before.x) * direction > 0.04
			check(stable, "Continuous support and progress on lane %s" % lane)
			if direction == 1:
				var height := 1.5 if lane < 0 else 0.09
				check(absf(body.position.y - height) < 0.01, "Lane endpoint")
		check(body.position.distance_to(start) < 0.01, "Lane round trip")
	body.reset(Vector3(-0.5, 1.202, 0))
	await travel(Vector2.RIGHT, 24)
	check(not body.grounded and body.position.y < 1.2, "Free fall")
	await travel(Vector2.ZERO, 40)
	check(body.grounded and absf(body.position.y) < 0.005, "Landing")
	body.reset(Vector3(1, 0.002, 0))
	await travel(Vector2.LEFT, 48)
	check(body.position.x > 0.22 and body.position.x < 0.25, "Tall wall blocks")
	await travel(Vector2(-1, 1), 20)
	check(body.position.z > 0.55 and body.position.x > 0.22, "Wall slide")
	lab.set_step_count(0)
	body.reset(Vector3.ZERO + Vector3.UP * 0.002)
	await travel(Vector2(1, 1), 24)
	check(absf(Vector2(body.position.x, body.position.z).length() - 1) < 0.01, "Diagonal speed")
	await physics_frame
	body.drive(Vector2.ZERO, true, DT)
	await travel(Vector2.ZERO, 17)
	check(not body.grounded and body.position.y > 0.7, "Jump")
	body.drive(Vector2.ZERO, true, DT)
	check(body.velocity.y < 1.0, "No second jump in air")
	await travel(Vector2.ZERO, 36)
	check(body.grounded and body.position.y < 0.005, "Jump landing")
	# A 1.8 m opening admits the 1.7 m walker but prevents a full jump.
	lab._box(Vector3(2, 0.2, 1), Vector3(0, 1.9, 0), Color.WHITE)
	body.reset(Vector3(-2, 0.002, 0))
	await travel(Vector2.RIGHT, 48)
	check(absf(body.position.x) < 0.01, "Low clearance")
	await physics_frame
	body.drive(Vector2.ZERO, true, DT)
	await travel(Vector2.ZERO, 3)
	check(body.position.y < 0.105 and body.velocity.y <= 0, "Ceiling collision")
	await travel(Vector2.ZERO, 20)
	check(body.grounded, "Land under ceiling")
	# Steeper than 45 degrees. Its base meets the platform near x = 2.
	var steep: StaticBody3D = lab._box(Vector3(2, 0.1, 1), Vector3(2.5, 0.866, 0), Color.WHITE)
	steep.rotation.z = deg_to_rad(60)
	body.reset(Vector3(1.4, 0.002, 0))
	await travel(Vector2.RIGHT, 48)
	check(body.position.x < 1.9 and body.position.y < 0.01, "Reject steep ramp")
	if failures == 0:
		print("PASS: ramp, uneven paving, falls, wall, diagonal speed, jump, headroom and steep slope")
	quit(int(failures > 0))
