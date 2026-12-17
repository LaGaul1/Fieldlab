extends SceneTree
func _initialize():
	run.call_deferred()

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var p = preload("res://motion/population.gd").new()
	p.setup(lab,2)
	await physics_frame
	await physics_frame
	var b = p.actors[0]
	b.deck = null
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("gait,tier,smooth,tick,x,y,z")
	for strength in [0.4,1.0]:
		for tier in [3,4]:
			for smooth in [false,true]:
				b.reset(p.START-Vector3.RIGHT*14)
				b.detail = tier
				b.interpolate = smooth
				for i in 288:
					b.drive(Vector2.RIGHT*strength,false,1.0/60)
					if i<48:
						continue
					var s = b.skin.stance
					var ankle: Vector3 = s.point(s.legs[0].foot)-b.global_position
					out.store_csv_line(PackedStringArray(["walk" if strength<1 else "jog",tier,int(smooth),i,ankle.x,ankle.y,ankle.z]))
	out.close()
	p.close()
	quit()
