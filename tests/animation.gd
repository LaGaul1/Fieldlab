extends SceneTree

var failed := false
var seen := {}


func _initialize():
	run.call_deferred()


func check(ok: bool, label: String):
	if not ok:
		failed = true
		push_error(label)


func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(0)
	var body = lab.walker
	var driver = body.skin
	var sk: Skeleton3D = driver.find_children("*","Skeleton3D",true,false)[0]
	check(sk.get_bone_count() == 65, "Unexpected skeleton")
	var foot := sk.find_bone("foot_l")
	var ankle_heights := []
	for tick in 180:
		await physics_frame
		var x := 0.4 if tick < 90 else (1.0 if tick < 115 else 0.0)
		body.drive(Vector2(x,0),tick == 115,1.0/60)
		seen[driver.state] = true
		if tick < 90:
			ankle_heights.append(sk.get_bone_global_pose(foot).origin.y)
		check(driver.player.current_animation == driver.state, "Player binding")
	check(ankle_heights.max() - ankle_heights.min() > 0.15, "Foot never swings")
	for role in ["idle","walk","jog","takeoff","air","land"]:
		check(seen.has(role), "Missing " + role)
	check(absf(body.position.x - (-4.8 + 152.5/60)) < 0.01, "Animation changed travel")
	check(driver.state == "idle", "Idle after landing")
	driver.face_right = true
	for role in ["kay/back","kay/left","kay/right"]:
		var axis: Vector2 = {"kay/back":Vector2.LEFT,"kay/left":Vector2.UP,"kay/right":Vector2.DOWN}[role]
		var anim: Animation = driver.player.get_animation(role)
		check(anim.get_track_count() == 19, "Missing mapped tracks")
		var lo := INF
		var hi := -INF
		for tick in 66:
			await physics_frame
			body.drive(axis,false,1.0 / 60)
			check(driver.state == role, "Incorrect direction")
			if tick < 12:
				continue
			var ankle := sk.get_bone_global_pose(foot).origin
			lo = minf(lo,ankle.y)
			hi = maxf(hi,ankle.y)
			var floor_gap := INF
			for bone in ["foot_l","foot_r","ball_l","ball_r"]:
				var i := sk.find_bone(bone)
				floor_gap = minf(floor_gap,sk.get_bone_global_pose(i).origin.y - sk.get_bone_global_rest(i).origin.y)
			check(absf(floor_gap) < 0.035, "Sole offset " + str(floor_gap))
		print(role, " ankle range ", lo, " to ", hi)
		check(hi - lo > 0.025, "Static ankle")
	if not failed:
		print("PASS: six native and three retargeted states, skeletal playback and physics authority")
	quit(int(failed))
