extends Node3D

const MAX_STEPS := 8
var steps: Array[StaticBody3D] = []
var walker := preload("res://walker.gd").new()
var status := Label.new()


func _ready() -> void:
	var camera := Camera3D.new()
	add_child(camera)
	camera.position = Vector3(7, 6, 10)
	camera.look_at(Vector3.UP)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 10.5
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-50, -30, 0)
	sun.shadow_enabled = true
	_box(Vector3(11, 0.2, 5), Vector3(0, -0.1, 0), Color("425875"))
	add_child(walker)
	add_child(status)
	status.position = Vector2(28, 24)
	status.add_theme_font_size_override("font_size", 20)
	set_step_count(4)


func set_step_count(count: int) -> bool:
	if count < 0 or count > MAX_STEPS:
		return false
	while steps.size() > count:
		var old: StaticBody3D = steps.pop_back()
		remove_child(old)
		old.queue_free()
	while steps.size() < count:
		var i := steps.size()
		var height := (i + 1) * 0.3
		var tint := Color("39bfb6") if i % 2 == 0 else Color("78dcd0")
		steps.append(_box(Vector3(1, height, 2), Vector3(i - 3.5, height / 2, 0), tint))
	walker.position = walker.START
	status.text = "FIELDLAB   /   02     Stair traversal     ·     %d / %d\n" % [count, MAX_STEPS]
	status.text += "← Remove     → Add     R Reset     Space Clear     A / D Walk     Home Restart"
	return true


func _physics_process(delta: float) -> void:
	var axis := int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A))
	walker.walk(axis, delta)


func _unhandled_key_input(event: InputEvent) -> void:
	if event.is_pressed() and not event.is_echo():
		match event.keycode:
			KEY_HOME: walker.position = walker.START
			KEY_RIGHT: set_step_count(steps.size() + 1)
			KEY_LEFT: set_step_count(steps.size() - 1)
			KEY_R: set_step_count(4)
			KEY_SPACE: set_step_count(0)


func _box(size: Vector3, center: Vector3, tint: Color) -> StaticBody3D:
	var body := StaticBody3D.new()
	body.position = center
	var visual := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	var material := StandardMaterial3D.new()
	material.albedo_color = tint
	mesh.material = material
	visual.mesh = mesh
	body.add_child(visual)
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	collider.shape = shape
	body.add_child(collider)
	add_child(body)
	return body
