extends SceneTree
# Sample the shipped Fieldlab clips in runner-local millimetres.
func _initialize(): run.call_deferred()

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var body = lab.walker
	var skin = body.skin
	skin.rotation.y = 0
	var player = skin.player
	var sk = skin.stance
	var clips := {}
	for clip in ["idle","walk","jog","air","takeoff","land"]:
		var frames := []
		player.play(clip,0.0)
		var length: float = player.get_animation(clip).length
		for i in 60:
			player.seek(i*length/60,true)
			var points := []
			for bone in ["pelvis","neck_01","Head","upperarm_l","lowerarm_l","hand_l","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","ball_l","thigh_r","calf_r","foot_r","ball_r"]:
				var p: Vector3 = sk.point(sk.sk.find_bone(bone))-body.position
				points.append_array([roundi(p.x*1000),roundi(p.y*1000),roundi(p.z*1000)])
			frames.append(points)
		clips[clip] = frames
	var f := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	f.store_string(JSON.stringify(clips))
	f.close()
	quit()
