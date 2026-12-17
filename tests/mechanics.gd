extends SceneTree

const DT := 1.0/60
var failed := false
var out: FileAccess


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
	var b = lab.walker
	b.skin.stance.policy = 0 # Keep the historical 07 preview comparison isolated.
	var args := OS.get_cmdline_user_args()
	var path := args[0] if args.size() else "user://mechanics.csv"
	out = FileAccess.open(path,FileAccess.WRITE)
	if out == null:
		quit(1)
		return
	var header := "case,mode,frame,time,clip,root_x,root_y,root_z,pelvis_drop,reach_error,left_phase,right_phase"
	for name in ["pelvis","chest","head","lt","lk","la","lh","lb","rt","rk","ra","rh","rb","le","lw","re","rw"]:
		for axis in ["x","y","z"]:
			header += "," + name + "_" + axis
	out.store_line(header+",lh_gap,lb_gap,rh_gap,rb_gap,forecast_ms,stride_bias_cm,transfer_cm")
	lab._box(Vector3(36,0.2,4),Vector3(0,-0.1,15),Color.WHITE)
	lab._box(Vector3(4,0.2,12),Vector3(23,-0.1,0),Color.WHITE)
	lab.set_step_count(8)
	await physics_frame
	await physics_frame
	for role in ["walk","jog","slow","fast","up","down","ramp","paving","back","strafe","stop_turn_jump"]:
		var base := record(b,role,false)
		var corrected := record(b,role,true)
		check(base == corrected,role + " controller path diverged")
	out.close()
	print("Paired trajectories: ", ProjectSettings.globalize_path(path))
	quit(int(failed))


func record(b,role: String,enabled: bool) -> PackedVector3Array:
	var start := Vector3(-16,0.002,15)
	var speed := 1.0
	var length := 32.0
	var axis := Vector2.RIGHT
	b.skin.face_right = false
	match role:
		"slow": speed = 0.6
		"fast": speed = 1.5
		"jog": speed = 2.5
		"up","down","ramp","paving":
			start = Vector3(-4.8,0.002,0)
			length = 8.3
			if role == "ramp": start.z = -3.2
			if role == "paving": start.z = 3.2
			if role == "down":
				start = Vector3(3.5,2.402,0)
				axis = Vector2.LEFT
		"back","strafe":
			start = Vector3(4.8,0.002,15)
			b.skin.face_right = true
			axis = Vector2.LEFT
			speed = 2.5
			length = 9.6
			if role == "strafe":
				start = Vector3(23,0.002,4.8)
				axis = Vector2.UP
				length = 9.6
		"stop_turn_jump":
			start = Vector3(0,0.002,15)
			length = 5.0
	b.skin.assisted = true
	b.skin.stance.predictive = enabled
	b.reset(start)
	var s = b.skin.stance
	var sk: Skeleton3D = s.sk
	var path := PackedVector3Array()
	var ticks := roundi(length / speed / DT)
	var max_burial := 0.0
	var lengths := []
	for leg in s.legs:
		lengths.append([s.point(leg.thigh).distance_to(s.point(leg.calf)),s.point(leg.calf).distance_to(s.point(leg.foot))])
	for i in ticks:
		if role == "stop_turn_jump":
			axis = Vector2.RIGHT if i < 70 else (Vector2.ZERO if i < 105 or i > 250 else Vector2.LEFT)
		b.drive(axis * speed / b.SPEED,role == "stop_turn_jump" and i == 170,DT)
		path.append(b.position)
		if not b.grounded:
			check(s.legs[0].pivot == "" and s.legs[1].pivot == "","Anchor in air")
		var row := PackedStringArray([role,"on" if enabled else "off",str(i),str(i*DT),b.skin.state,str(b.position.x),str(b.position.y),str(b.position.z),str(s.drop),str(maxf(s.legs[0].error,s.legs[1].error)),s.legs[0].phase,s.legs[1].phase])
		var points := [s.point(sk.find_bone("pelvis")),s.point(sk.find_bone("spine_03")),s.point(sk.find_bone("Head"))]
		var gaps := PackedStringArray()
		for j in 2:
			var leg = s.legs[j]
			var hip: Vector3 = s.point(leg.thigh)
			var knee: Vector3 = s.point(leg.calf)
			var ankle: Vector3 = s.point(leg.foot)
			check(absf(hip.distance_to(knee)-lengths[j][0]) < 0.0001 and absf(knee.distance_to(ankle)-lengths[j][1]) < 0.0001,"Segment length changed")
			points.append_array([hip,knee,ankle])
			for tag in ["foot","ball"]:
				var p: Vector3 = s.marker(leg,tag)
				var gap: float = p.y-s.floor_y(p)
				check(is_finite(gap),"No ground " + role)
				max_burial = maxf(max_burial,-gap)
				gaps.append(str(gap))
				points.append(p)
		for side in ["l","r"]:
			points.append_array([s.point(sk.find_bone("lowerarm_"+side)),s.point(sk.find_bone("hand_"+side))])
		for p in points:
			check(p.is_finite(),"Non-finite pose")
			row.append_array([str(p.x),str(p.y),str(p.z)])
		var eta := 0.0
		var bias := 0.0
		for leg in s.legs:
			if leg.forecast:
				eta = 1000.0 * leg.eta
				bias = 100.0 * leg.stride
		out.store_line(",".join(row)+","+ ",".join(gaps)+",%.3f,%.2f,%.4f" % [eta,bias,s.preview.transfer.length()*100])
	if enabled and role in ["up","down","paving","ramp"]:
		print(role," peak intrusion cm ",max_burial*100)
		check(max_burial < 0.05,role+" excessive penetration")
	return path
