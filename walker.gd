extends CharacterBody3D

const SPEED := 2.5
const STEP := 0.34
const MARGIN := 0.001
const GRAVITY := 18.0
const JUMP_SPEED := 5.6
const FLOOR_Y := 0.707107 # 45 degrees
var grounded := false
var guard_edges := false
var skin := MeshInstance3D.new()


func _ready() -> void:
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.46, 1.7, 0.46)
	collider.shape = shape
	collider.position.y = 0.85
	add_child(collider)
	floor_max_angle = deg_to_rad(45)
	floor_snap_length = 0.005
	var mesh := CapsuleMesh.new()
	mesh.radius = 0.23
	mesh.height = 1.7
	var material := StandardMaterial3D.new()
	material.albedo_color = Color("ffad42")
	mesh.material = material
	skin.mesh = mesh
	skin.position.y = 0.85
	add_child(skin)


func reset(at: Vector3) -> void:
	global_position = at
	velocity = Vector3.ZERO
	grounded = false
	skin.position.y = 0.85


# Input is world X/Z. Magnitude below one preserves analog speed.
func drive(input: Vector2, jump: bool, delta: float) -> void:
	var wish := input.limit_length() * SPEED
	velocity.x = wish.x
	velocity.z = wish.y
	if velocity.y <= 0:
		var probe := KinematicCollision3D.new()
		grounded = test_move(global_transform, Vector3.DOWN * 0.006, probe, MARGIN) and probe.get_normal().y >= FLOOR_Y
	var start_y := global_position.y
	if grounded and jump:
		grounded = false
		velocity.y = JUMP_SPEED
	if grounded:
		velocity.y = 0
		var motion := velocity * delta
		if not motion.is_zero_approx():
			grounded = _walk(motion)
		if grounded:
			skin.position.y -= global_position.y - start_y
	else:
		velocity.y -= GRAVITY * delta
		move_and_slide()
		grounded = is_on_floor()
	skin.position.y = move_toward(skin.position.y, 0.85, 3.5 * delta)


# Sweep the full footprint. Reduce lift under ceilings, slide tangentially
# along obstacles, then check for a walkable landing before committing.
func _walk(motion: Vector3) -> bool:
	var pose := global_transform
	var hit := KinematicCollision3D.new()
	# Prefer a level path so a low overhang does not block a body that fits.
	var lift := Vector3.UP * STEP if test_move(pose, motion, hit, MARGIN) else Vector3.ZERO
	if lift.y > 0 and test_move(pose, lift, hit, MARGIN):
		lift = hit.get_travel()
	pose.origin += lift
	for pass_index in range(3):
		if not test_move(pose, motion, hit, MARGIN):
			pose.origin += motion
			break
		pose.origin += hit.get_travel()
		var wall := hit.get_normal()
		wall.y = 0
		if wall.length_squared() < 0.0001:
			break
		motion = hit.get_remainder().slide(wall.normalized())
		if motion.length_squared() < 0.000001:
			break
	var down := Vector3.DOWN * (lift.y + STEP)
	if test_move(pose, down, hit, MARGIN):
		var target := pose.origin + hit.get_travel()
		if hit.get_normal().y >= FLOOR_Y and absf(target.y - global_position.y) <= STEP:
			global_position = target
		return true
	if guard_edges:
		return true
	# No support within reach. Leave at the current height and start falling.
	global_position = pose.origin - lift
	return false
