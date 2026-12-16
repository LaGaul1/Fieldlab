extends Node3D

# Physics owns motion. The actor observes actual displacement, including
# wall stops, and never writes the position of its CharacterBody3D parent.
const ACTOR := preload("res://motion/actor.scn")
var assisted := true
var stance
var trial_jog := false
var face_right := false
var player: AnimationPlayer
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
	airborne = 0
	elapsed = 0
	rotation.y = PI / 2
	state = "idle"
	player.play(state, 0.0)
	player.seek(0, true)


func update_pose(displacement: Vector3, supported: bool, vertical_speed: float, delta: float) -> void:
	stance.restore()
	var planar := Vector2(displacement.x, displacement.z)
	var speed := planar.length() / delta
	if face_right:
		rotation.y = lerp_angle(rotation.y, PI / 2, 1 - exp(-18 * delta))
	elif speed > 0.04:
		rotation.y = lerp_angle(rotation.y, atan2(planar.x, planar.y), 1 - exp(-18 * delta))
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
