extends SceneTree

var failed := false
var cases := 0
var active := 0
var longest := 0.0
var jump_delta := 0.0


func _initialize():
	run.call_deferred()


func check(ok: bool, label: String):
	if not ok and not failed:
		push_error(label)
		failed = true


func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(0)
	lab._box(Vector3(40,0.2,12),Vector3(0,-0.1,15),Color.WHITE)
	await physics_frame
	await physics_frame
	var body = lab.walker
	var s = body.skin.stance
	var args := OS.get_cmdline_user_args()
	if args.has("--single"): s.policy = 0
	if args.has("--economy"): s.policy = 1
	if args.has("--full"): s.policy = 2
	if args.has("--radius"): s.policy = 3
	print("Interrupting ",s.MODES[s.policy])
	for speed in [1.0,2.5]:
		var forward: Vector2 = Vector2.RIGHT * speed / body.SPEED
		for step in [0,6,12,18,24,30,36,42,48,54,60,66,72,78,84,90,96,102]:
			for command in ["reverse","brake","turn","jump","speed","diagonal"]:
				body.reset(Vector3(-6,0.002,15))
				for tick in 30+step:
					body.drive(forward,false,1.0/60)
				var next := forward
				match command:
					"reverse": next = -forward
					"brake": next = Vector2.ZERO
					"turn": next = forward.rotated(PI/2)
					"diagonal": next = forward.rotated(PI/4)
					"speed": next = Vector2.RIGHT * (1.0 if speed < 2 else 0.4)
				var before: Vector3 = body.position
				if s.legs[0].forecast or s.legs[1].forecast:
					active += 1
				body.drive(next,command=="jump",1.0/60)
				var dx: Vector3 = body.position-before
				check(s.options.adjustment.is_zero_approx() and s.options.target.is_zero_approx(),"Stale multi-pose target " + command)
				var error: float = (Vector2(dx.x,dx.z)-next*body.SPEED/60).length()
				if command == "jump":
					# move_and_slide includes depenetration on takeoff. Compare
					# the jump against actual physics from this same starting pose.
					check(dx.y>0 and not body.grounded and dx.x>0,"Takeoff delayed")
					check(not s.legs[0].forecast and not s.legs[1].forecast,"Stale aerial target")
					s.predictive = false
					body.reset(before)
					body.drive(next,true,1.0/60)
					jump_delta = maxf(jump_delta,dx.distance_to(body.position-before))
					check(jump_delta < 0.00001,"Preview changed takeoff")
					s.predictive = true
				else:
					longest = maxf(longest,error)
					check(error < 0.00001,"Input delayed " + command)
				for leg in s.legs:
					check(not leg.forecast and leg.stride == 0,"Stale landing " + command)
					check(leg.shift.length()<0.0001,"Stale shift " + command)
				for tick in 4:
					body.drive(next,false,1.0/60)
					for leg in s.legs:
						if leg.forecast:
							check(s.preview.heading.dot(Vector3(next.x,0,next.y).normalized())>0.99,"Old heading")
				cases += 1
	check(active>35,"Interruptions missed preview windows")
	# Drive into an obstacle with unchanged input. Use actual motion to veto intent.
	lab.set_step_count(4)
	await physics_frame
	await physics_frame
	body.reset(Vector3(0.6,0.002,0))
	for tick in 55:
		body.drive(Vector2.LEFT,false,1.0/60)
	check(body.position.x>0.22 and body.position.x<0.24,"Expected wall")
	check(s.options.adjustment.is_zero_approx() and not s.options.valid,"Blocked multi-pose forecast")
	check(s.preview.confidence==0 and not s.legs[0].forecast and not s.legs[1].forecast,"Blocked prediction")
	# Check a changing direction each tick, including analog input under full speed.
	body.reset(Vector3(0,0.002,15))
	for i in 240:
		var cmd := Vector2.RIGHT.rotated(i*0.07) * (0.7 + 0.25*sin(i*0.1))
		var start: Vector3 = body.position
		body.drive(cmd,false,1.0/60)
		var delta: Vector3 = body.position-start
		check((Vector2(delta.x,delta.z)-cmd*body.SPEED/60).length()<0.00001,"Analog response")
	print("Max jump difference from control: ",jump_delta," m")
	if not failed:
		print("PASS: ",cases," interruptions, ",active," during forecasts, max first-tick error ",longest," m, wall and 240 analog samples")
	quit(int(failed))
