extends Node3D

# Physics owns motion. The actor observes actual displacement, including
# wall stops, and never writes the position of its CharacterBody3D parent.
const ACTOR := preload("res://motion/actor.scn")
var assisted := true
var stance
var trial_jog := false
var face_right := false
var player: AnimationPlayer
# Override only in the ablation test. A negative value uses branch readiness.
var turn_override := -1.0
var yaw_rate := 0.0
var response := 0.0
var last_direction := Vector2.ZERO
var state := ""
var elapsed := 0.0
var airborne := 0.0


func _ready() -> void:
	var actor := ACTOR.instantiate()
	add_child(actor)
	actor.scale = Vector3.ONE * (1.7 / 1.829)
	player = actor.get_node("AnimationPlayer")
	player.add_animation_library("kay",preload("res://motion/lateral.tres"))
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	stance = preload("res://motion/stance.gd").new(get_parent())
	reset_pose()


func reset_pose() -> void:
	stance.clear()
	yaw_rate = 0
	response = 0
	last_direction = Vector2.ZERO
	airborne = 0
	elapsed = 0
	rotation.y = PI / 2
	state = "idle"
	player.play(state, 0.0)
	player.seek(0, true)


func update_pose(displacement: Vector3, supported: bool, vertical_speed: float, delta: float) -> void:
	if stance.recovery and assisted and supported and state in ["walk","jog"] and Vector2(displacement.x,displacement.z).length()<=0.04*delta:
		stance.begin_stop()
	stance.restore()
	var planar := Vector2(displacement.x, displacement.z)
	var speed := planar.length() / delta
	update_facing(planar,speed,delta)
	var next := "idle"
	if not supported:
		airborne += delta
		next = "takeoff" if vertical_speed > 0 and airborne < 0.21 else "air"
	else:
		if airborne > 0.09 or (state == "land" and elapsed < (0.15 if speed > 0.04 else 0.4)):
			next = "land"
		elif speed > 0.04:
			next = "jog" if speed > (1.55 if state == "jog" else 1.75) else "walk"
			if face_right:
				if absf(planar.y) > absf(planar.x):
					next = "kay/left" if planar.y < 0 else "kay/right"
				elif planar.x < 0:
					next = "kay/back"
		airborne = 0
	if next != state:
		state = next
		elapsed = 0
		player.play(state, 0.07 if state in ["land","takeoff"] else 0.13)
	elapsed += delta
	match state:
		"kay/back": player.speed_scale = clampf(speed / 1.4, 0.4, 1.8)
		"kay/left", "kay/right": player.speed_scale = clampf(speed / 2.5, 0.4, 1.5)
		"walk": player.speed_scale = clampf(speed / 0.94, 0.35, 1.8)
		"jog": player.speed_scale = clampf(speed / (5.6 if trial_jog else 4.65), 0.35, 1.5)
		"takeoff": player.speed_scale = 2.5
		"land": player.speed_scale = 2.4
		_: player.speed_scale = 1.0
	player.advance(delta)
	if assisted:
		stance.apply(state,supported,delta,displacement,player)
	else:
		stance.clear()

# An abrupt turn starts now. The visual root can rotate independently
# from collision. Use the last complete prediction, never a future input.
func update_facing(planar: Vector2, speed: float, dt: float):
	var direction := planar.normalized() if speed > 0.04 else Vector2.ZERO
	var abrupt := last_direction != Vector2.ZERO and last_direction.dot(direction) < 0.94
	last_direction = direction
	if direction == Vector2.ZERO or face_right or not assisted or not stance.predictive:
		response = 0.0
		yaw_rate = 0.0
		if face_right:
			rotation.y = lerp_angle(rotation.y, PI/2, 1-exp(-18*dt))
		elif direction != Vector2.ZERO:
			rotation.y = lerp_angle(rotation.y,atan2(direction.x,direction.y),1-exp(-18*dt))
		return
	var goal := atan2(direction.x,direction.y)
	var angle := angle_difference(rotation.y,goal)
	if abrupt:
		yaw_rate = 0.0
		response = 0.0
		if turn_override >= 0:
			response = turn_override
		elif stance.policy == 3:
			response = 29.6 + 3.6*stance.radius_reserve
		elif stance.policy == 1 or stance.policy == 2:
			response = 29.6 + 3.6*stance.options.turn_reserve
	if response == 0.0 or absf(angle) < 0.002:
		rotation.y = lerp_angle(rotation.y,goal,1-exp(-18*dt))
		response = 0.0
		yaw_rate = 0.0
		return
	# Closed form of a critically damped angular spring, no buffered frames.
	if yaw_rate * angle < 0:
		yaw_rate = 0.0
	var slope := response*angle - yaw_rate
	var decay := exp(-response*dt)
	var remaining := (angle+slope*dt)*decay
	yaw_rate = (yaw_rate+response*slope*dt)*decay
	rotation.y += angle - remaining

func change_mode(mode: int):
	stance.clear()
	stance.policy = mode
	response = 0.0
	yaw_rate = 0.0
