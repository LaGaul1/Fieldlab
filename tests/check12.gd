extends SceneTree
const DT := 1.0/60
var failed := false

func _initialize():
	run.call_deferred()

func check(ok: bool,label: String):
	if not ok and not failed:
		failed = true
		push_error(label)

func press(lab,key: Key):
	var e := InputEventKey.new()
	e.keycode = key
	e.pressed = true
	lab._unhandled_key_input(e)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	press(lab,KEY_F7)
	var f = lab.split_lab
	await physics_frame
	lab._physics_process(DT)
	check("Fixed load" in lab.status.text,"Balance readout")
	press(lab,KEY_O)
	check(f.brain.policy==0,"Policy toggle")
	press(lab,KEY_L)
	check(f.mode==2,"Motion toggle")
	f.brain.policy = 2
	var cases := 0
	for phase in ["Shift","Step"]:
		for cmd in [Vector2.RIGHT,Vector2.LEFT,Vector2.UP,Vector2.DOWN,Vector2.ZERO]:
			f.reset()
			for i in 200:
				await physics_frame
				f.step(Vector2.ZERO,false,DT)
				if f.brain.state==phase:
					break
			check(f.brain.state==phase,"Missed balance phase")
			var start: Vector3 = f.hero.position
			await physics_frame
			f.step(cmd,cmd==Vector2.ZERO,DT)
			var dx: Vector3 = f.hero.position-start
			check(f.brain.state=="Free" and not f.brain.enabled and f.brain.anchors.is_empty(),"Stale foot")
			if cmd==Vector2.ZERO: check(dx.y>0 and not f.hero.grounded,"Jump delayed")
			else: check((Vector2(dx.x,dx.z)-cmd*2.5*DT).length()<0.00001,"Input delayed")
			cases += 1
	print(cases," interruptions")
	press(lab,KEY_F9)
	check(not lab.split_lab and not lab.walker.skin.stance.balance,"Split teardown")
	for i in 3:
		press(lab,KEY_Y)
		var c = lab.population.crossing
		for j in 350:
			await physics_frame
			lab._physics_process(DT)
		print("Angle ",c.ANGLES[i]," closest ",c.closest," yield ticks ",c.paused," complete ",c.complete)
		check(c.complete and c.closest>0.66 and c.paused>0,"Crossing")
	press(lab,KEY_F7)
	press(lab,KEY_F8)
	press(lab,KEY_F8)
	check(not lab.ferry and lab.walker.position==lab.START,"Mode reset")
	quit(int(failed))
