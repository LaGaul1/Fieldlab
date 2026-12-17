extends SceneTree
const DT := 1.0/60
func _initialize():
	run.call_deferred()

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var f = preload("res://motion/split.gd").new()
	f.setup(lab)
	var s = f.hero.skin.stance
	var b = f.brain
	b.sustained = not "--instant" in OS.get_cmdline_user_args()
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("mode,policy,tick,distance,speed,accel,state,load,margin,reach,steps,reason,err_l,err_r,pelvis_x,pelvis_y,pelvis_z,left_x,left_y,left_z,right_x,right_y,right_z,knee_lx,knee_ly,knee_lz,knee_rx,knee_ry,knee_rz,us,supported_margin")
	for mode in 6:
		for policy in 3:
			f.mode = mode
			b.policy = policy
			f.reset()
			await physics_frame
			await physics_frame
			for i in 300:
				await physics_frame
				var start := Time.get_ticks_usec()
				f.step(Vector2.ZERO,false,DT)
				var us := Time.get_ticks_usec()-start
				var row := [mode,policy,i,f.distance,b.speed,b.acceleration,b.state,b.fixed_load,b.margin,b.reach,b.steps,b.reason,s.legs[0].error,s.legs[1].error]
				for bone in [s.pelvis,s.legs[0].foot,s.legs[1].foot,s.legs[0].calf,s.legs[1].calf]:
					var pt: Vector3 = s.point(bone)-f.ORIGIN
					row.append_array([pt.x,pt.y,pt.z])
				row.append(us)
				row.append(b.supported_margin)
				out.store_csv_line(PackedStringArray(row))
				if b.state=="Free" or f.hero.position!=f.ORIGIN or not f.hero.grounded:
					print("FAIL ",mode," ",policy," ",i," ",b.state," ",f.hero.position)
					quit(1)
					return
			print(mode," ",policy," steps ",b.steps)
	out.close()
	f.close()
	quit()
