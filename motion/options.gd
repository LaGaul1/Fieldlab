extends RefCounted

# Short-horizon kinematic estimates. No queues, no input filter and no
# writes to the controller. Index order is shared with the CSV exporters.
const NAMES := ["Forward","Stop","Left","Right","Reverse","Jump"]
const LOOK := 0.16
const INTERVAL := 1.0/15.0
var score := 0.0
var scores := PackedFloat64Array([0,0,0,0,0,0])
var endpoints := PackedVector3Array()
var evaluations := 0
var searches := 0
var rays := 0
var adjustment := Vector3.ZERO
var target := Vector3.ZERO
var cooldown := 0.0
var last_heading := Vector3.ZERO
var last_speed := 0.0
var last_policy := -1
var last_clip := ""
var turn_reserve := 0.0
var sweep := PackedFloat64Array()
var radius := 0.0
var best_gain := 0.0
var valid := false

# Scratch geometry is rebuilt for each sample, once for all candidate poses.
var shifts := PackedVector3Array()
var braces := PackedVector3Array()
var terrain := PackedFloat64Array()
var hips := PackedVector3Array()
var ankles := PackedVector3Array()
var support := PackedFloat64Array()
var reaches := PackedFloat64Array()
var root := Vector3.ZERO
var speed := 0.0
var forward := Vector3.ZERO
var lateral := Vector3.ZERO
var extent := 0.0


func _init():
	for v in [endpoints,shifts,braces,terrain,sweep]:
		v.resize(6)
	for v in [hips,ankles,support,reaches]:
		v.resize(2)


func reset():
	valid = false
	adjustment = Vector3.ZERO
	target = Vector3.ZERO
	last_heading = Vector3.ZERO
	cooldown = 0.0
	last_policy = -1
	last_clip = ""
	best_gain = 0.0
	turn_reserve = 0.0
	score = 0.0
	scores.fill(0.0)


func sample(s, after_solve: bool, transfer: Vector3):
	root = s.actor.global_position
	speed = s.preview.velocity.length()
	forward = s.preview.heading
	if forward.is_zero_approx():
		forward = s.sk.global_transform.basis.z.normalized()
	lateral = forward.cross(Vector3.UP)
	extent = speed*LOOK
	for j in 2:
		var leg: Dictionary = s.legs[j]
		hips[j] = s.point(leg.thigh) + transfer
		ankles[j] = s.point(leg.foot) if after_solve else leg.target
		reaches[j] = leg.reach
		var heel: Vector3 = s.marker(leg,"foot")
		var ball: Vector3 = s.marker(leg,"ball")
		var low := heel if heel.y < ball.y else ball
		if not after_solve:
			low += ankles[j] - s.point(leg.foot)
		var gap := absf(low.y - s.floor_y(low))
		rays += 1
		support[j] = 1.0-smoothstep(0.01,0.23,gap)
	# RMS radius about the controller yaw axis. A turn sweeps a chord
	# of 2 r sin(theta/2) if the feet rotate rigidly with the model.
	radius = sqrt(0.5*((ankles[0]-root).slide(Vector3.UP).length_squared() + (ankles[1]-root).slide(Vector3.UP).length_squared()))
	var recenter := maxf(0,radius-0.1)
	var distances := [0.0,recenter,sqrt(2.0)*radius,sqrt(2.0)*radius,2.0*radius,recenter]
	var directions := [forward,Vector3.ZERO,-lateral,lateral,-forward,forward]
	for i in 6:
		var displacement: Vector3 = directions[i] * extent
		var destination := root + displacement
		var usable := 1.0
		if i == 5:
			var rise: float = s.actor.JUMP_SPEED*LOOK - 0.5*s.actor.GRAVITY*LOOK*LOOK
			destination.y += rise
			var head := root + Vector3.UP*1.68
			var q := PhysicsRayQueryParameters3D.create(head,head+displacement+Vector3.UP*rise)
			q.exclude = [s.actor.get_rid()]
			if not s.actor.get_world_3d().direct_space_state.intersect_ray(q).is_empty():
				usable = 0.0
			rays += 1
		elif i != 1:
			var y: float = s.floor_y(destination)
			rays += 1
			if not is_finite(y) or absf(y-root.y) > s.actor.STEP+0.006:
				usable = 0.0
			else:
				destination.y = y
		endpoints[i] = destination
		terrain[i] = usable
		sweep[i] = exp(-float(distances[i])/0.60)
		# The trailing leg need only cover the initial weight transfer.
		shifts[i] = (destination-root)*0.5 if i != 5 else Vector3.ZERO
		# Braking needs the contact ahead, acceleration needs it behind.
		braces[i] = (s.preview.velocity*LOOK-displacement)*0.42
	evaluations += 1


func rate_pose(offset: Vector3, publish: bool) -> float:
	var total := 0.0
	var lowest := 100.0
	var feet0 := hips[0] + offset - ankles[0]
	var feet1 := hips[1] + offset - ankles[1]
	for i in 6:
		var best := 0.0
		var other := 0.0
		for j in 2:
			var v := feet0 if j == 0 else feet1
			var distance := v.length()
			var remaining := reaches[j] - (v + shifts[i]).length()
			var reserve := smoothstep(-0.10,0.10,remaining)
			var d := v + braces[i]
			var lever := sqrt(d.x*d.x + d.z*d.z)
			var placement := 1.0 - smoothstep(0.02,0.52,lever)
			var leg_value := (0.55*reserve + 0.45*placement)*(0.18 + 0.82*support[j])
			if i == 5:
				# Jump uses current leg compression and proximity to support,
				# rather than asking a stretched leg to stay on the ground in air.
				var compression := smoothstep(0.0,0.13,reaches[j]-distance)
				leg_value = (0.55*compression + 0.45*placement)*support[j]
			other = minf(best,leg_value)
			best = maxf(best,leg_value)
		var weight := 0.58 if i == 5 else 0.78
		var contact := best*weight + other*(1.0-weight)
		var value := 100.0*terrain[i]*(0.30*contact + 0.70*sweep[i])
		if publish:
			scores[i] = value
		total += value
		lowest = minf(lowest,value)
	return 0.75*total/6.0 + 0.25*lowest


# Diagnostic only. Don't alter policy timing, targets or cached control state.
func inspect_pose(s):
	if s.last_clip == "":
		valid = false
		return
	sample(s,true,Vector3.ZERO)
	score = rate_pose(Vector3.ZERO,true)
	valid = true


func update(s, mode: int, transfer: Vector3, dt: float) -> Vector3:
	var heading: Vector3 = s.preview.heading
	var magnitude: float = s.preview.velocity.length()
	if s.preview.cancelled or not s.predictive or magnitude < 0.08 or mode == 0:
		reset()
		return adjustment
	cooldown -= dt
	var fresh: bool = last_policy != mode or heading.dot(last_heading) < 0.98 or absf(magnitude-last_speed)>0.18 or s.last_clip != last_clip
	if mode == 2 or fresh or cooldown <= 0.00001:
		sample(s,false,transfer)
		last_heading = heading
		last_speed = magnitude
		last_policy = mode
		last_clip = s.last_clip
		cooldown = INTERVAL
		score = rate_pose(Vector3.ZERO,true)
		valid = true
		turn_reserve = minf(scores[2],minf(scores[3],scores[4]))/100.0
		target = Vector3.ZERO
		best_gain = 0
		searches += 1
		# Stay near the native pose unless compromise is worth the motion.
		var choices := [Vector3.DOWN*0.022,forward*0.022,-forward*0.022]
		if mode == 2:
			for axis in [lateral,-lateral,forward,-forward]:
				choices.append(axis*0.022+Vector3.DOWN*0.022)
			choices.append(lateral*0.022)
			choices.append(-lateral*0.022)
		for choice in choices:
			var merit: float = rate_pose(choice,false) - score - 285.0*choice.length_squared()
			searches += 1
			if merit > best_gain:
				best_gain = merit
				target = choice
	adjustment = adjustment.lerp(target*s.preview.confidence,1.0-exp(-15.0*dt))
	return adjustment
