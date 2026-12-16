extends SceneTree

const Probe := preload("res://motion/contact.gd")
const DT := 1.0/60
var output := {}
var failed := false


func _initialize():
	run.call_deferred()


func check(ok: bool, label: String):
	if not ok:
		push_error(label)
		failed = true


func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(0)
	var b = lab.walker
	b.skin.assisted = false
	var test = Probe.new(b)
	# Return to the anchor after 5 cm of slip. Net displacement alone misses it.
	for i in 15:
		test.time = i * DT
		test.update_marker("l_heel",Vector2(0.05 if i == 7 else 0.0,0),0 if i in range(1,14) else 0.2,true)
	check(test.events.size() == 1 and absf(test.last.cm - 5) < 0.001,"Known excursion")
	await physics_frame
	await physics_frame
	var key := InputEventKey.new()
	key.pressed = true
	for code in [KEY_P,KEY_J,KEY_J,KEY_P]:
		key.keycode = code
		lab._unhandled_key_input(key)
		lab._physics_process(DT)
		check(lab.overlay.text.is_empty() == (lab.probe == null),"HUD toggle")
	check(not b.skin.trial_jog and lab.probe == null,"Restore original defaults")
	var start := Vector3(-4.8,0.002,0)
	lab._box(Vector3(36,0.2,4),Vector3(0,-0.1,15),Color.WHITE)
	await physics_frame
	await physics_frame
	for speed in [0.6,1.0,1.5,2.0,2.25,2.5]:
		measure(b,"flat_%.2f" % speed,Vector3(-16,0.002,15),Vector2.RIGHT,speed,32.0,false)
		if speed >= 2.0:
			b.skin.trial_jog = true
			measure(b,"trial_%.2f" % speed,Vector3(-16,0.002,15),Vector2.RIGHT,speed,32.0,false)
			b.skin.trial_jog = false
	measure(b,"back",Vector3(4.8,0.002,0),Vector2.LEFT,2.5,9.6,true)
	# A separate level runway outside the lab keeps the full lateral path clear.
	lab._box(Vector3(4,0.2,12),Vector3(12,-0.1,0),Color.WHITE)
	lab.set_step_count(8)
	await physics_frame
	await physics_frame
	measure(b,"left",Vector3(12,0.002,4.8),Vector2.UP,2.5,9.6,true)
	measure(b,"right",Vector3(12,0.002,-4.8),Vector2.DOWN,2.5,9.6,true)
	measure(b,"stairs_up",start,Vector2.RIGHT,1.0,8.3,false)
	measure(b,"stairs_down",Vector3(3.5,2.402,0),Vector2.LEFT,1.0,8.3,false)
	measure(b,"paving",Vector3(-4.8,0.002,3.2),Vector2.RIGHT,1.0,9.6,false)
	measure(b,"ramp",Vector3(-4.8,0.002,-3.2),Vector2.RIGHT,1.0,8.3,false)
	for speed in ["2.00","2.25","2.50"]:
		var a: Dictionary = output["flat_" + speed]
		var t: Dictionary = output["trial_" + speed]
		check(t.median_cm < a.median_cm and t.coverage_pct >= a.coverage_pct - 2.0,"Timing comparison " + speed)
	var path := "user://contacts.json"
	var args := OS.get_cmdline_user_args()
	if not args.is_empty():
		path = args[0]
	var out := FileAccess.open(path,FileAccess.WRITE)
	if out == null:
		quit(1)
		return
	out.store_string(JSON.stringify(output,"  "))
	out.close()
	print("Contact report ",ProjectSettings.globalize_path(path))
	quit(int(failed))


func measure(b, label: String, start: Vector3, axis: Vector2, speed: float, distance: float, locked: bool):
	b.reset(start)
	b.skin.face_right = locked
	var probe := Probe.new(b)
	var ticks := roundi(distance / speed / DT)
	for i in ticks:
		b.drive(axis * speed / b.SPEED,false,DT)
		if i >= 24:
			probe.sample(DT,b.grounded)
	var drift := []
	for event in probe.events:
		drift.append(event.cm)
	drift.sort()
	var median := 0.0
	if drift.size() > 0:
		median = (drift[drift.size() >> 1] + drift[(drift.size()-1) >> 1]) / 2.0
	var travel := Vector2(b.position.x-start.x,b.position.z-start.z).dot(axis)
	check(absf(travel-distance) < 0.03,label + " distance")
	check(probe.missed == 0,label + " missing floor")
	if label.begins_with("flat_") or label.begins_with("trial_") or locked:
		check(drift.size() >= 4,label + " insufficient contact intervals")
	var coverage := 100.0 * probe.supported / probe.samples
	output[label] = {"speed":speed,"distance":travel,"events":probe.events,"median_cm":median,
		"coverage_pct":coverage,"max_penetration_cm":probe.deepest*100,"samples":probe.samples}
	print("%s  n=%d  median=%.2f cm  coverage=%.1f%%  penetration=%.1f cm" % [label,drift.size(),median,coverage,100*probe.deepest])
