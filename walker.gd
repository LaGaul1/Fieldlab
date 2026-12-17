extends CharacterBody3D

const SPEED := 2.5
const STEP := 0.34
const MARGIN := 0.001
const GRAVITY := 18.0
const JUMP_SPEED := 5.6
const FLOOR_Y := 0.707107 # 45 degrees
var tracker = preload("res://motion/velocity.gd").new()
var detail := 0
var last_detail := -1
var slot := 0
var clock := 0
var pending := 0.0
var samples := 0
const PERIOD := [1,1,2,4,12,0]
var deck
var ride
var interpolate := false
var grounded := false
var guard_edges := false
var skin := preload("res://motion/driver.gd").new()


func _ready() -> void:
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.46, 1.7, 0.46)
	collider.shape = shape
	collider.position.y = 0.85
	add_child(collider)
	floor_max_angle = deg_to_rad(45)
	floor_snap_length = 0.005
	add_child(skin)


func reset(at: Vector3) -> void:
	global_position = at
	if ride: ride.reset()
	velocity = Vector3.ZERO
	grounded = false
	skin.position.y = 0.0
	skin.reset_pose()
	tracker.reset()
	clock = 0
	pending = 0
	last_detail = -1
	samples = 0


# Input is world X/Z. Magnitude below one preserves analog speed.
func drive(input: Vector2, jump: bool, delta: float) -> void:
	var wish := input.limit_length() * SPEED
	if ride:
		wish += Vector2(ride.inherited.x,ride.inherited.z)
	velocity.x = wish.x
	velocity.z = wish.y
	if deck and grounded and not jump and velocity.y==0 and deck.clear_path(global_position,velocity*delta):
		var start := global_position
		global_position = start+velocity*delta
		skin.position.y = move_toward(skin.position.y,0.0,3.5*delta)
		animate_step(global_position-start,delta)
		return
	if velocity.y <= 0:
		var probe := KinematicCollision3D.new()
		grounded = test_move(global_transform, Vector3.DOWN * 0.006, probe, MARGIN) and probe.get_normal().y >= FLOOR_Y
	var start := global_position
	if grounded and jump:
		grounded = false
		velocity.y = JUMP_SPEED
	if grounded:
		velocity.y = 0
		var motion := velocity * delta
		if not motion.is_zero_approx():
			grounded = _walk(motion)
		if grounded:
			skin.position.y -= global_position.y - start.y
	else:
		velocity.y -= GRAVITY * delta
		move_and_slide()
		grounded = is_on_floor()
	skin.position.y = move_toward(skin.position.y, 0.0, 3.5 * delta)
	var travel := global_position-start
	if ride:
		var in_flight: bool = not ride.aboard and not grounded
		ride.after(self,delta)
		# Free spin follows the deck until the player requests a heading.
		if not input.is_zero_approx():
			ride.inherited_spin = 0
		elif in_flight and ride.inherited_spin!=0:
			skin.rotation.y += ride.inherited_spin*delta
			travel = Vector3.UP*travel.y
	animate_step(travel,delta)


func animate_step(displacement: Vector3, dt: float):
	clock += 1
	var changed := last_detail != detail
	if changed:
		if slot > 0:
			skin.stance.clear()
			skin.assisted = detail <= 2
			skin.stance.predictive = detail <= 1
			skin.visible = detail < 5
		tracker.reset()
		pending = 0
		last_detail = detail
	if detail == 5:
		return
	pending += dt
	if not changed and (clock+slot)%PERIOD[detail] != 0:
		# Let Godot interpolate authored tracks between decision ticks.
		# Consume elapsed time once, even when a tier changes mid-cycle.
		if interpolate and detail>=3 and (clock+slot)%(2 if detail==3 else 4)==0:
			var planar := Vector2(displacement.x,displacement.z)
			skin.update_facing(planar,planar.length()/dt,pending)
			skin.elapsed += pending
			skin.player.advance(pending)
			pending = 0.0
		return
	# Root motion always ran this tick. Use its latest velocity, not an
	# average that could cancel a reversal between animation samples.
	skin.update_pose(displacement*(pending/dt),grounded,velocity.y,pending)
	if detail == 0:
		tracker.observe(skin.stance,pending)
	pending = 0.0
	samples += 1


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
