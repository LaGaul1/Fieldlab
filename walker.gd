extends CharacterBody3D

const SPEED := 2.5
const STEP := 0.34
const START := Vector3(-4.8, 0.002, 0)
const MARGIN := 0.001


func _ready() -> void:
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.46, 1.7, 0.46)
	collider.shape = shape
	collider.position.y = 0.85
	add_child(collider)
	var visual := MeshInstance3D.new()
	var mesh := CapsuleMesh.new()
	mesh.radius = 0.23
	mesh.height = 1.7
	var material := StandardMaterial3D.new()
	material.albedo_color = Color("ffad42")
	mesh.material = material
	visual.mesh = mesh
	visual.position.y = 0.85
	add_child(visual)
	position = START


# A grounded, single-axis test. Only commit the motion if all three
# sweeps succeed. The flat sole keeps tread edges from acting like ramps.
func walk(axis: float, delta: float) -> void:
	var motion := Vector3.RIGHT * clampf(axis, -1, 1) * SPEED * delta
	if motion.is_zero_approx():
		return
	var pose := global_transform
	var lift := Vector3.UP * STEP
	if test_move(pose, lift, null, MARGIN):
		return
	pose.origin += lift
	if test_move(pose, motion, null, MARGIN):
		return
	pose.origin += motion
	var floor_hit := KinematicCollision3D.new()
	if not test_move(pose, -2 * lift, floor_hit, MARGIN):
		return
	if floor_hit.get_normal().y < 0.99:
		return
	global_position = pose.origin + floor_hit.get_travel()
