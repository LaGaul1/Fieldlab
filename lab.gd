extends Node3D

const MAX_STEPS := 8
const START := Vector3(-4.8, 0.002, 0)
const COUNTS := [1,10,25,50,100,250]
var group_index := 2
var population
var ferry
var split_lab
var camera := Camera3D.new()
var close_view := false
const Contact := preload("res://motion/contact.gd")
var probe
var overlay := Label.new()
var jumping := false
var steps: Array[StaticBody3D] = []
var walker := preload("res://walker.gd").new()
var status := Label.new()
var show_options := false
var readout := Label.new()


func _ready() -> void:
	add_child(camera)
	camera.position = Vector3(0, 13, 11)
	camera.look_at(Vector3.UP)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 12.5
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-50, -30, 0)
	sun.shadow_enabled = true
	_box(Vector3(12, 0.2, 10), Vector3(0, -0.1, 0), Color("425875"))
	_terrain()
	add_child(walker)
	add_child(status)
	status.position = Vector2(20, 16)
	status.add_theme_font_size_override("font_size", 15)
	add_child(overlay)
	add_child(readout)
	readout.position = Vector2(28,100)
	readout.add_theme_font_size_override("font_size",16)
	readout.add_theme_color_override("font_color",Color("87f2d4"))
	readout.add_theme_constant_override("outline_size",5)
	overlay.position = Vector2(28,100)
	overlay.add_theme_font_size_override("font_size",17)
	overlay.add_theme_color_override("font_color",Color("ffda90"))
	overlay.add_theme_constant_override("outline_size",5)
	set_step_count(4)


func restart():
	if split_lab:
		split_lab.reset()
	elif population and population.crossing:
		population.crossing.start(population)
	elif ferry:
		ferry.reset()
	else:
		walker.reset(START if not population else population.START)
	if probe:
		probe = Contact.new(walker)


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
	restart()
	return true


func _terrain() -> void:
	# Upper lane: a ramp with a level landing. Lower lane: uneven paving.
	var angle := atan(1.5 / 4.0)
	var ramp := _box(Vector3(4.0 / cos(angle), 0.2, 2), Vector3(-1, 0.75, -3.2), Color("749ae9"))
	ramp.rotation.z = angle
	ramp.position -= ramp.transform.basis.y * 0.1
	_box(Vector3(3, 1.5, 2), Vector3(2.5, 0.75, -3.2), Color("5879bc"))
	var heights := [0.12, 0.31, 0.17, 0.43, 0.65, 0.39, 0.21, 0.09]
	for i in heights.size():
		var h: float = heights[i]
		_box(Vector3(1, h, 2), Vector3(i - 3.5, h / 2, 3.2), Color("ca8558") if i % 2 else Color("ebb780"))


func _physics_process(delta: float) -> void:
	var axis := Vector2(
		int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A)),
		int(Input.is_physical_key_pressed(KEY_S)) - int(Input.is_physical_key_pressed(KEY_W)))
	var pad := Vector2(Input.get_joy_axis(0, JOY_AXIS_LEFT_X), Input.get_joy_axis(0, JOY_AXIS_LEFT_Y))
	if pad.length() > 0.18 and axis == Vector2.ZERO:
		axis = pad.normalized() * inverse_lerp(0.18, 1.0, minf(pad.length(), 1.0))
	if Input.is_physical_key_pressed(KEY_SHIFT):
		axis *= 0.4
	var jump := Input.is_physical_key_pressed(KEY_SPACE) or Input.is_joy_button_pressed(0, JOY_BUTTON_A)
	walker.skin.face_right = Input.is_physical_key_pressed(KEY_F)
	if split_lab:
		split_lab.step(axis,jump and not jumping,delta)
		if not close_view:
			var focus: Vector3 = walker.position+Vector3.UP*0.88
			camera.position = focus+Vector3(3.6,2.8,4.7)
			camera.look_at(focus)
			camera.size = 3.4
	elif ferry:
		ferry.step(axis,jump and not jumping,delta)
		if not close_view:
			var focus: Vector3 = ferry.ORIGIN+Vector3.UP*0.65
			camera.position = focus+Vector3(0,7,11)
			camera.look_at(focus)
			camera.size = 10.5
	elif population:
		population.step(walker,camera,axis,jump and not jumping,delta)
		if not close_view:
			var centre: Vector3 = population.START if population.crossing else walker.position
			camera.position = centre + Vector3(0,13,11)
			camera.look_at(centre + Vector3.UP)
	else:
		walker.drive(axis, jump and not jumping, delta)
	jumping = jump
	if walker.position.y < -4:
		restart()
	if probe:
		probe.sample(delta,walker.grounded)
		var lines := PackedStringArray()
		for key in probe.marks:
			var mark: Dictionary = probe.marks[key]
			lines.append("%s  %s" % [key, "%.1f cm" % (100 * mark.drift) if mark.down else "—"])
		overlay.text = "Near-ground drift   ·   " + "    ".join(lines)
		if not probe.last.is_empty():
			overlay.text += "\nLast complete interval    %s    %.1f cm    %.2f s" % [probe.last.marker,probe.last.cm,probe.last.duration]
	if close_view:
		var target := walker.position + Vector3.UP
		camera.position = target + Vector3(2, 2, 6)
		camera.look_at(target)
		camera.size = 4.5
	status.text = "FIELDLAB   /   13      %d stairs     ·     %s     ·     Edge guard %s     ·     Height %.2f m\n" % [
		steps.size(), walker.skin.state.capitalize(), "ON" if walker.guard_edges else "OFF", walker.position.y]
	var solver = walker.skin.stance
	var active: bool = walker.skin.assisted and solver.predictive
	status.text = status.text.trim_suffix("\n") + ("     ·     H Preview on\n" if active else "     ·     H Preview off\n")
	if probe and active:
		for i in 2:
			var leg: Dictionary = solver.legs[i]
			if leg.forecast:
				overlay.text += "\n%s landing in %.0f ms    Stride bias %+.0f cm" % ["Left" if i == 0 else "Right",1000*leg.eta,100*leg.stride]
	status.text += "K Legs %s   P Drift   J Jog %s   " % ["on" if walker.skin.assisted else "off","trial" if walker.skin.trial_jog else "original"]
	status.text += "WASD Move   F Face   Shift Walk   Space Jump   V View   G Guard   ←→ Steps   C Clear   R Reset   Home Start"
	status.text += "\nM Mode   %s     ·     B Pose scores %s" % [solver.MODES[solver.policy], "on" if show_options else "off"]
	status.text += "     ·     F6 Recovery   F7 Balance     ·     F8 Platform     ·     F9 Population"
	if split_lab and split_lab.has_method("choose"):
		var r = split_lab
		status.text += "\nL %s   O %s    ·    %s    ·    Error %.1f cm   %s" % [
			r.MODES[r.mode],r.POLICIES[r.policy],r.state,100*r.error,"Hand contact" if r.hand else "Home replay"]
	elif split_lab:
		var br = split_lab.brain
		status.text += "\nL %s   O %s    ·    %s    ·    Fixed load %.0f%%    ·    Forecast %+.1f cm    ·    Steps %d" % [
			split_lab.MODES[split_lab.mode],br.NAMES[br.policy],br.state,br.fixed_load*100,br.reserve*100,br.steps]
		if not br.enabled:
			status.text += "   Home to retry"
	if ferry:
		var r = walker.ride
		status.text += "\nL %s     ·     %s     ·     Deck X %+.2f   Y %+.2f m/s     ·     Air carry %+.2f m/s" % [
			ferry.MODES[ferry.mode],"Riding" if r.aboard else "Detached",r.surface_velocity.x,r.surface_velocity.y,r.inherited.x]
		status.text += "    O Recovery %s" % ("on" if walker.skin.stance.recovery else "off")
	if population and population.crossing:
		var c = population.crossing
		status.text += "\nY Crossing %d°   ·   %s   ·   Yield %.2f s   ·   Home Replay   N Crowd" % [
			c.ANGLES[c.index],"Done" if c.complete else ("Yielding" if c.yielding else "Moving"),c.paused/60.0]
	elif population:
		status.text += "\nT %s   N %d   U %s   [ ] %.1f ms   Avg %.2f ms   L0–5 %s" % [
			["Sweeps","Shared","Shared + smooth"][population.variant],COUNTS[group_index],"Auto" if population.adaptive else "All",population.budget/1000,
			population.average/1000,str(population.mix)]
	if population and not population.crossing:
		status.text += "   Y Crossing   I Contacts %s" % ("on" if population.interactions else "off")
	readout.position.y = 120 if population or ferry or split_lab else 100
	overlay.position.y = readout.position.y + (75 if show_options else 0)
	if show_options:
		display_scores(solver,active)


func display_scores(solver,active: bool):
	if not active or solver.last_clip not in ["walk","jog"] or solver.preview.velocity.length() < 0.08:
		readout.text = "Walk or jog to measure the pose" if active else "Enable legs (K) and preview (H) to measure the pose"
		return
	# Add a diagnostic sample after IK only when requested.
	solver.evaluate_now()
	var opt = solver.options
	var parts := PackedStringArray()
	for i in opt.NAMES.size():
		parts.append("%s %.1f" % [opt.NAMES[i],opt.scores[i]])
	readout.text = "Potential %.1f / 100     ·     Ankle radius %.1f cm     ·     Lookahead %.0f ms\n%s" % [
		opt.score,100*opt.radius,1000*opt.LOOK,"     ".join(parts)]
	if walker.tracker.ready:
		var v = walker.tracker.velocity
		readout.text += "\nAnkle speed relative to root    L %.2f    R %.2f m/s" % [v[3].length(),v[7].length()]


func _unhandled_key_input(event: InputEvent) -> void:
	if event.is_pressed() and not event.is_echo():
		match event.keycode:
			KEY_F6, KEY_F7:
				if population:
					population.close()
					population = null
				if ferry:
					ferry.close()
					ferry = null
				close_view = false
				var whole: bool = event.keycode==KEY_F6
				var exiting = split_lab and split_lab.has_method("choose")==whole
				leave_split()
				if not exiting:
					split_lab = preload("res://motion/recovery.gd").new() if whole else preload("res://motion/split.gd").new()
					split_lab.setup(self)
				restart()
			KEY_F8:
				leave_split()
				if population:
					population.close()
					population = null
				close_view = false
				if ferry:
					ferry.close()
					ferry = null
					camera.position = Vector3(0,13,11)
					camera.look_at(Vector3.UP)
					camera.size = 12.5
				else:
					ferry = preload("res://motion/ferry.gd").new()
					ferry.setup(self)
				restart()
			KEY_O:
				if split_lab and split_lab.has_method("choose"):
					split_lab.policy = (split_lab.policy+1)%split_lab.POLICIES.size()
					restart()
				elif split_lab:
					split_lab.brain.policy = (split_lab.brain.policy+1)%3
					restart()
				elif ferry:
					walker.skin.stance.recovery = not walker.skin.stance.recovery
					restart()
			KEY_L:
				if split_lab:
					split_lab.mode = (split_lab.mode+1)%split_lab.MODES.size()
					restart()
				elif ferry:
					ferry.mode = (ferry.mode+1)%ferry.MODES.size()
					restart()
			KEY_Y:
				if population:
					var angle: int = (population.crossing.index+1)%3 if population.crossing else 0
					population.start_crossing(self,angle)
					restart()
			KEY_I:
				if population:
					population.interactions = not population.interactions
					population.setup(self,COUNTS[group_index])
					restart()
			KEY_F9:
				leave_split()
				if ferry:
					ferry.close()
					ferry = null
				close_view = false
				camera.size = 12.5
				if population:
					population.close()
					population = null
				else:
					population = preload("res://motion/population.gd").new()
					population.interactions = true
					population.setup(self,COUNTS[group_index])
				restart()
				camera.position = walker.position+Vector3(0,13,11) if population else Vector3(0,13,11)
				camera.look_at((walker.position if population else Vector3.ZERO)+Vector3.UP)
			KEY_N:
				if population:
					group_index = (group_index+1)%COUNTS.size()
					population.setup(self,COUNTS[group_index])
					restart()
			KEY_T:
				if population and not population.crossing:
					population.cycle_variant()
			KEY_U:
				if population and not population.crossing:
					population.adaptive = not population.adaptive
					population.allocate(walker,camera)
			KEY_BRACKETLEFT, KEY_BRACKETRIGHT:
				if population:
					population.budget = clampf(population.budget+(500 if event.keycode==KEY_BRACKETRIGHT else -500),500,10000)
					population.allowance = maxf(0,population.budget*population.target_share-200)
			KEY_M:
				var solver = walker.skin.stance
				walker.skin.change_mode((solver.policy+1)%solver.MODES.size())
				if probe:
					probe = Contact.new(walker)
			KEY_B:
				show_options = not show_options
				readout.text = ""
			KEY_V:
				close_view = not close_view
				if not close_view:
					camera.position = Vector3(0, 13, 11)
					camera.look_at(Vector3.UP)
					camera.size = 12.5
			KEY_HOME: restart()
			KEY_P:
				probe = null if probe else Contact.new(walker)
				overlay.text = ""
			KEY_H:
				walker.skin.stance.predictive = not walker.skin.stance.predictive
				walker.skin.stance.clear()
				if probe:
					probe = Contact.new(walker)
			KEY_K:
				walker.skin.assisted = not walker.skin.assisted
				walker.skin.stance.clear()
				if probe:
					probe = Contact.new(walker)
			KEY_J:
				walker.skin.trial_jog = not walker.skin.trial_jog
				if probe:
					probe = Contact.new(walker)
			KEY_RIGHT: set_step_count(steps.size() + 1)
			KEY_LEFT: set_step_count(steps.size() - 1)
			KEY_R: set_step_count(4)
			KEY_G: walker.guard_edges = not walker.guard_edges
			KEY_C: set_step_count(0)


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

func leave_split():
	if split_lab:
		split_lab.close()
		split_lab = null
		camera.position = Vector3(0,13,11)
		camera.look_at(Vector3.UP)
		camera.size = 12.5
