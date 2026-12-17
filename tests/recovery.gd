extends SceneTree
const DT := 1.0/60
func _initialize(): run.call_deferred()

func press(lab,key):
	var event := InputEventKey.new()
	event.keycode = key
	event.pressed = true
	lab._unhandled_key_input(event)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	press(lab,KEY_F6)
	var r = lab.split_lab
	var s = r.hero.skin.stance
	var f = FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	var header := PackedStringArray(["trial","policy","mode","frame","kick","plan","state","error","hand","landed","wrist_error","foot_error","us","plan_us"])
	var bones := ["pelvis","neck_01","Head","upperarm_l","lowerarm_l","hand_l","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","ball_l","thigh_r","calf_r","foot_r","ball_r"]
	for name in bones:
		for axis in ["x","y","z"]: header.append(name+"_"+axis)
	f.store_csv_line(header)
	await physics_frame
	for trial in 3:
		for index in 7:
			r.policy = (index+trial*3)%7
			for mode in r.MODES.size():
				r.mode = mode
				r.reset()
				var plan := ""
				for i in 120:
					await physics_frame
					var t := Time.get_ticks_usec()
					r.step(Vector2.ZERO,false,DT)
					var elapsed := Time.get_ticks_usec()-t
					if r.tick<0: continue
					if r.tick==0: plan = r.describe(r.mask)
					var row := PackedStringArray([trial,r.policy,mode,r.tick,r.KICKS[mode],plan,r.state,r.error,int(r.hand),int(r.landed),r.contact_error,maxf(s.legs[0].error,s.legs[1].error),elapsed,r.plan_us])
					if trial==0:
						for name in bones:
							var pos: Vector3 = s.point(s.sk.find_bone(name))-r.ORIGIN
							for j in 3: row.append("%.5f"%pos[j])
					else: row.resize(header.size())
					f.store_csv_line(row)
				if trial==0 and r.policy==6: print(mode," ",plan," ",r.state," ",r.error)
	f.close()
	quit()
