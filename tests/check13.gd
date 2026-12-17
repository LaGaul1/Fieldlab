extends SceneTree
const DT := 1.0/60
var failed := false

func _initialize(): run.call_deferred()

func check(ok: bool,label: String):
	if not ok and not failed:
		failed = true
		push_error(label)

func press(lab,key):
	var e := InputEventKey.new()
	e.keycode = key
	e.pressed = true
	lab._unhandled_key_input(e)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	press(lab,KEY_F6)
	var r = lab.split_lab
	verify_cache(r)
	await physics_frame
	lab._physics_process(DT)
	check("Adaptive" in lab.status.text,"HUD")
	press(lab,KEY_O)
	press(lab,KEY_L)
	check(r.policy==0 and r.mode==5,"controls")
	r.policy = 6
	var cases := 0
	for mode in 8:
		r.mode = mode
		for cmd in [Vector2.LEFT,Vector2.RIGHT,Vector2.UP,Vector2.DOWN,Vector2.ZERO]:
			r.reset()
			while r.tick < (12 if mode!=6 else 18):
				await physics_frame
				r.step(Vector2.ZERO,false,DT)
			var start: Vector3 = r.hero.position
			await physics_frame
			r.step(cmd,cmd==Vector2.ZERO,DT)
			var dx: Vector3 = r.hero.position-start
			check(not r.enabled and r.feet.is_empty() and not r.hand and not r.landed,"stale contact")
			if cmd==Vector2.ZERO: check(dx.y>0 and not r.hero.grounded,"jump delay")
			else: check((Vector2(dx.x,dx.z)-cmd*2.5*DT).length()<0.00001,"input delay")
			cases += 1
	r.mode = 6
	r.reset()
	while r.tick<3:
		await physics_frame
		r.step(Vector2.ZERO,false,DT)
	r.rail.position.x += 1
	while r.tick<65:
		await physics_frame
		r.step(Vector2.ZERO,false,DT)
		check(not r.hand,"false contact")
	check(r.state=="Missed support / drop","lost support fallback")
	press(lab,KEY_F7)
	check(lab.split_lab.brain==lab.walker.skin.stance.balance,"F7")
	press(lab,KEY_F6)
	press(lab,KEY_F8)
	check(not lab.walker.skin.stance.balance,"teardown")
	print(cases," interruptions and support loss")
	quit(int(failed))

func verify_cache(r):
	# Independently step all options, then compare against the inverse table.
	for mm in range(0,331,2):
		var x := mm*0.001
		var viable := []
		for mask in 64:
			var e := x
			for i in 60:
				e += r.K*(e-minf(3*e,r.capacity(mask,i)))
				if e>r.LIMIT: break
			if e<=r.GOAL:
				var cost := 0
				for j in 6:
					if mask&(1<<j): cost += r.COST[j]
				viable.append([mask,cost])
		for allowed in 64:
			var best := 64
			var least := 100
			for v in viable:
				if (v[0]&allowed)==v[0] and v[1]<least:
					least = v[1]
					best = v[0]
			check(r.choose(x,allowed)==best,"planner mismatch")
	print("10624 planner comparisons")
