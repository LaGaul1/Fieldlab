extends SceneTree

const DT := 1.0/60
var failed := false


func _initialize():
	run.call_deferred()


func check(ok: bool, message: String):
	if not ok and not failed:
		push_error(message)
		failed = true


func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(0)
	# Jog parallel to a drop on the right. Leave room for the controller.
	lab._box(Vector3(16,0.2,3),Vector3(0,-0.10,15),Color.WHITE)
	lab._box(Vector3(2,0.1,3),Vector3(-1,2.05,15),Color.WHITE)
	await physics_frame
	await physics_frame
	var b = lab.walker
	var s = b.skin.stance
	var opt = s.options
	b.reset(Vector3(-3,0.002,16.18))
	for tick in 40:
		b.drive(Vector2.RIGHT,false,DT)
	s.evaluate_now()
	check(opt.scores[2]>0 and opt.scores[3]==0,"Right drop not distinguished from left")
	check(opt.scores[5]==0 and opt.scores[0]>0,"Ceiling did not veto only jump on this route")
	for tick in 60:
		b.drive(Vector2.RIGHT,false,DT)
	s.evaluate_now()
	check(opt.scores[5]>0 and opt.scores[3]==0,"Failed to recover jump in open space")
	var key := InputEventKey.new()
	key.pressed = true
	key.keycode = KEY_B
	lab._unhandled_key_input(key)
	lab.display_scores(s,true)
	check("Potential" in lab.readout.text and "Reverse" in lab.readout.text,"Missing HUD values")
	for mode in [0,1,2,3,4]:
		b.drive(Vector2.LEFT,false,DT)
		key.keycode = KEY_M
		lab._unhandled_key_input(key)
		check(s.policy==mode and b.skin.response==0 and opt.adjustment.is_zero_approx(),"Mode retained old turn")
		# Extra measurements must leave animation and scheduling unchanged.
		var baseline := PackedVector3Array()
		for debug in [false,true]:
			b.reset(Vector3(-3,0.002,15))
			var actual := PackedVector3Array()
			var start: int = opt.evaluations
			for i in 90:
				b.drive(Vector2.RIGHT if i<60 else Vector2.UP,false,DT)
				if debug:
					lab.display_scores(s,true)
				for leg in s.legs:
					actual.append(s.point(leg.foot))
				actual.append(s.point(s.pelvis))
			if debug:
				check(actual == baseline,"Observing changed the animation")
			else:
				baseline = actual
				var samples: int = opt.evaluations-start
				check(samples == [0,23,89,0,23][mode],"Unexpected forecast cadence "+str(samples))
	key.keycode = KEY_B
	lab._unhandled_key_input(key)
	check(not lab.show_options and lab.readout.text.is_empty(),"HUD did not hide")
	if not failed:
		print("PASS: drop, headroom, forecast cadence, live switches and identical animation with HUD")
	quit(int(failed))
