extends SceneTree

const DT := 1.0/60
const ACTIONS := ["forward","stop","left","right","reverse","jump"]
var output: FileAccess
var failed := false


func _initialize():
	run.call_deferred()


func run():
	var args := OS.get_cmdline_user_args()
	var path := "user://potential.csv" if args.is_empty() else args[0]
	output = FileAccess.open(path,FileAccess.WRITE)
	if not output:
		quit(1)
		return
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(8)
	lab._box(Vector3(22,0.2,4),Vector3(0,-0.1,15),Color.WHITE)
	await physics_frame
	await physics_frame
	var header := "case,policy,frame,time,clip,root_x,root_y,root_z,pelvis_drop,reach_error,left_phase,right_phase"
	for name in ["pelvis","chest","head","lt","lk","la","lh","lb","rt","rk","ra","rh","rb","le","lw","re","rw"]:
		header += ","+name+"_x,"+name+"_y,"+name+"_z"
	header += ",lh_gap,lb_gap,rh_gap,rb_gap,score," + ",".join(ACTIONS)
	for name in ACTIONS:
		header += ","+name+"_x,"+name+"_y,"+name+"_z"
	output.store_line(header+",adjust_x,adjust_y,adjust_z")
	for label in ["walk","jog","stairs","paving","ramp"]:
		var start := Vector3(-4.8,0.002,0)
		var speed := 1.0
		match label:
			"walk": start = Vector3(-6,0.002,15)
			"jog":
				start = Vector3(-8,0.002,15)
				speed = 2.5
			"paving": start.z = 3.2
			"ramp": start.z = -3.2
		var base := PackedVector3Array()
		for policy in 3:
			var b = lab.walker
			b.skin.stance.policy = policy
			b.reset(start)
			for i in range(-24,360):
				b.drive(Vector2.RIGHT * speed / b.SPEED,false,DT)
				if i < 0:
					continue
				if policy == 0:
					base.append(b.position)
				elif b.position != base[i]:
					push_error("Controller path mismatch")
					quit(1)
					return
				write_pose(b,label,policy,i)
	output.close()
	if not failed:
		print("PASS: 5400 post-solve observations at 60 Hz, identical root paths")
	quit(int(failed))


func write_pose(body,label: String,policy: int,tick: int):
	var s = body.skin.stance
	var sk: Skeleton3D = s.sk
	body.skin.stance.evaluate_now()
	var opt = s.options
	var row := [label,policy,tick,tick*DT,body.skin.state,body.position.x,body.position.y,body.position.z,
		s.drop,maxf(s.legs[0].error,s.legs[1].error),s.legs[0].phase,s.legs[1].phase]
	var points := [s.point(s.pelvis),s.point(sk.find_bone("spine_03")),s.point(sk.find_bone("Head"))]
	var gaps := []
	for leg in s.legs:
		points.append_array([s.point(leg.thigh),s.point(leg.calf),s.point(leg.foot)])
		for part in ["foot","ball"]:
			var p: Vector3 = s.marker(leg,part)
			points.append(p)
			gaps.append(p.y-s.floor_y(p))
	for side in ["l","r"]:
		points.append_array([s.point(sk.find_bone("lowerarm_"+side)),s.point(sk.find_bone("hand_"+side))])
	for p in points:
		row.append_array([p.x,p.y,p.z])
	row.append_array(gaps)
	row.append(opt.score)
	var mean := 0.0
	var low := 100.0
	for v in opt.scores:
		mean += v/6.0
		low = minf(low,v)
		row.append(v)
	if not opt.valid or absf(opt.score - (0.75*mean + 0.25*low))>0.0001:
		failed = true
		push_error("Bad option score")
	for p in opt.endpoints:
		row.append_array([p.x,p.y,p.z])
	var offset: Vector3 = opt.adjustment
	row.append_array([offset.x,offset.y,offset.z])
	output.store_csv_line(PackedStringArray(row))
