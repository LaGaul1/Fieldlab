extends SceneTree

# Offline forks only. Every branch starts from a replayed, checked prefix.
# The score is recorded before issuing the command, never used in the
# outcome calculation. See tests/analyze.py for the matching derivative filter.
const DT := 1.0 / 60
const TICKS := 18
const PAD := 6 # 3 for binomial smoothing, 3 for centered derivatives
const PHASES := 12
const ACTIONS := ["forward", "stop", "left", "right", "reverse", "jump"]
const INPUTS := [Vector2.RIGHT, Vector2.ZERO, Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]
const FILTER := [1, 6, 15, 20, 15, 6, 1]
var failed := false
var rows := 0
var out: FileAccess
var heldout := false
var ablation := false
var velocity_only := false
var confirmation := false


func _initialize():
	run.call_deferred()


func check(ok: bool, message: String):
	if not ok and not failed:
		push_error(message)
		failed = true


func run():
	var args := OS.get_cmdline_user_args()
	velocity_only = "--velocity" in args
	heldout = "--heldout" in args
	ablation = "--ablation" in args
	confirmation = "--confirm" in args
	var smoke := "--smoke" in args
	var destination := "user://options.csv"
	if args.size() and not args[0].begins_with("--"):
		destination = args[0]
	out = FileAccess.open(destination,FileAccess.WRITE)
	if not out:
		push_error("Cannot open " + destination)
		quit(1)
		return
	out.store_line("policy,terrain,gait,phase_id,start_tick,phase,action,score,action_score,radius_m,ankle_accel_rms,ankle_jerk_rms,slip_cm,slip_pairs,near_pct,burial_cm,reach_cm,progress_cm,first_cm,yaw90_tick,first_yaw_pct,vx_l,vy_l,vz_l,radial_l,vx_r,vy_r,vz_r,radial_r")
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(8)
	lab._box(Vector3(30,0.2,8),Vector3(0,-0.1,15),Color.WHITE)
	await physics_frame
	await physics_frame
	for condition in [["flat","walk"],["flat","jog"],["stairs","walk"]]:
		for phase_id in range(1 if smoke else PHASES):
			compare(lab.walker,condition[0],condition[1],phase_id)
			if failed:
				out.close()
				quit(1)
				return
	out.close()
	print("PASS: ",rows," checked response branches, ",TICKS," ticks each. ",ProjectSettings.globalize_path(destination))
	quit()


func compare(body, terrain: String, gait: String, phase_id: int):
	var start := Vector3(-4.62,0.002,0) if terrain == "stairs" else Vector3(-6,0.002,15)
	var speed := 1.0 if gait == "walk" else 2.5
	var strength: float = speed / body.SPEED
	# Sample an entire cycle after the initial blend, using the native J-off rates.
	var cycle := (1.333333 * 0.94) if gait == "walk" else (0.933333 * 4.65 / speed)
	var warmup := 38 + roundi((phase_id+(0.25 if confirmation else (0.5 if heldout else 0.0))) * cycle / (PHASES * DT))
	var solver = body.skin.stance
	var controls := []
	for policy in ([0] if velocity_only else ([0,1,2,3,4,5] if ablation else [0,1,2,4,5])):
		# 3 isolates the fixed visual turn without search. 4 isolates economy pose search. 5 uses radius only.
		body.skin.turn_override = 31.4 if policy == 3 else -1.0
		var prefix := PackedVector3Array()
		var scores := PackedFloat64Array()
		for action in ACTIONS.size():
			solver.policy = [0,1,2,0,4,3][policy]
			body.reset(start)
			var ankles := [PackedVector3Array(), PackedVector3Array()]
			for tick in warmup:
				body.drive(Vector2.RIGHT * strength,false,DT)
				if tick >= warmup - PAD - 1:
					capture(solver,ankles)
			check(body.grounded and body.skin.state == gait,"Incorrect approach")
			var phase: float = body.skin.player.current_animation_position / body.skin.player.current_animation_length
			var origin: Vector3 = body.position
			solver.evaluate_now()
			var snapshot := PackedFloat64Array(solver.options.scores)
			snapshot.append(solver.options.score)
			check(snapshot.size() == ACTIONS.size()+1,"Expected six option scores")
			for value in snapshot:
				check(is_finite(value) and value>=0 and value<=100,"Invalid option score")
			var pose := PackedVector3Array([origin,solver.point(solver.pelvis)])
			for leg in solver.legs:
				for part in ["thigh","calf","foot","ball"]:
					pose.append(solver.point(leg[part]))
			if action == 0:
				prefix = pose
				scores = snapshot
			else:
				for i in pose.size():
					check(pose[i].distance_to(prefix[i]) < 0.00001,"Pre-command pose changed across forks")
				for i in scores.size():
					check(absf(scores[i]-snapshot[i]) < 0.001,"Pre-command scores changed across forks")
			if failed:
				return
			var radius: float = solver.options.radius
			var input: Vector2 = INPUTS[action] * strength
			var path := PackedVector3Array()
			var features: Array = body.tracker.features()
			var result := measure(body,ankles,origin,input,action == 5,path)
			if policy == 0:
				controls.append(path)
			else:
				for i in path.size():
					check(path[i].distance_to(controls[action][i]) < 0.00001,"Physical path differs across policies")
			var row := [policy,terrain,gait,phase_id,warmup,phase,ACTIONS[action],scores[-1],scores[action],radius]
			row.append_array(result)
			row.append_array(features)
			out.store_csv_line(PackedStringArray(row))
			rows += 1


func capture(solver, ankles: Array):
	for j in 2:
		ankles[j].append(solver.point(solver.legs[j].foot))


func contacts(solver) -> Array:
	var marks := []
	for leg in solver.legs:
		for part in ["foot","ball"]:
			var p: Vector3 = solver.marker(leg,part)
			var gap: float = p.y - solver.floor_y(p)
			check(p.is_finite() and is_finite(gap),"Invalid skeletal or ground sample")
			marks.append(Vector3(p.x,gap,p.z))
	return marks


func measure(body, ankles: Array, origin: Vector3, input: Vector2, jump: bool, path: PackedVector3Array) -> Array:
	var solver = body.skin.stance
	var goal := atan2(input.x,input.y)
	var initial := absf(angle_difference(body.skin.rotation.y,goal))
	var settled := -1
	var first_yaw := 0.0
	var prev := contacts(solver)
	var slip := 0.0
	var pairs := 0
	var near := 0
	var burial := 0.0
	var reach := 0.0
	for tick in TICKS + PAD:
		body.drive(input,jump and tick == 0,DT)
		if initial > 0.6 and not input.is_zero_approx() and settled < 0:
			var fraction := absf(angle_difference(body.skin.rotation.y,goal))/initial
			if tick == 0:
				first_yaw = 100.0*(1.0-fraction)
				check(first_yaw > 0.0,"Visual turn did not start on first tick")
			if fraction <= 0.10:
				settled = tick + 1
		capture(solver,ankles)
		if tick >= TICKS:
			continue
		path.append(body.position)
		var now := contacts(solver)
		var has_support := false
		for i in now.size():
			burial = maxf(burial,-now[i].y)
			if absf(now[i].y) <= 0.04:
				has_support = true
				if absf(prev[i].y) <= 0.04:
					var dx: Vector3 = now[i]-prev[i]
					slip += Vector2(dx.x,dx.z).length()
					pairs += 1
		if has_support:
			near += 1
		prev = now
		for leg in solver.legs:
			reach = maxf(reach,leg.error)
	# Use horizontal path length for stop as well as travel, so any
	# residual movement is visible. Jump additionally checks vertical takeoff.
	var travel: Vector3 = path[-1]-origin
	var first: Vector3 = path[0]-origin
	if jump:
		check(first.y > 0,"Jump did not launch")
	if input.is_zero_approx():
		check(travel.length() < 0.00001,"Stop drifted")
	var metrics := derivatives(ankles)
	# Slip is mean horizontal travel per consecutive near-ground marker
	# pair in cm. Blank if none were observed, especially during jumps.
	return [metrics.x,metrics.y,100*slip/pairs if pairs else "",pairs,100.0*near/TICKS,100*burial,100*reach,
		100*Vector2(travel.x,travel.z).length(),100*Vector2(first.x,first.z).length(),settled,first_yaw]


func derivatives(ankles: Array) -> Vector2:
	# Seven-tap binomial smoothing followed by centered finite differences.
	# Include the command boundary, using real samples from both sides.
	var a2 := 0.0
	var j2 := 0.0
	for series in ankles:
		var filtered := PackedVector3Array()
		for i in series.size()-6:
			var x := Vector3.ZERO
			for k in FILTER.size():
				x += series[i+k] * FILTER[k]
			filtered.append(x/64.0)
		for i in range(3,3+TICKS):
			var accel := (filtered[i+2]-2*filtered[i]+filtered[i-2]) / (4*DT*DT)
			var jerk := (filtered[i+3]-3*filtered[i+1]+3*filtered[i-1]-filtered[i-3]) / (8*DT*DT*DT)
			a2 += accel.length_squared()
			j2 += jerk.length_squared()
	check(is_finite(a2) and is_finite(j2),"Non-finite response")
	return Vector2(sqrt(a2/(2*TICKS)),sqrt(j2/(2*TICKS)))
