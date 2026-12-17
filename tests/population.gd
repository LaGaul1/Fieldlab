extends SceneTree

func _initialize():
	run.call_deferred()

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.camera.position += Vector3(0,0,28)
	var sim = preload("res://motion/population.gd").new()
	# Reproduce the 09 comparison. The updated test is scaling.gd.
	sim.accelerated = false
	sim.smooth = false
	sim.target_share = 1.0
	var floor_only := "--floor" in OS.get_cmdline_user_args()
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("count,round,adaptive,tick,us,L0,L1,L2,L3,L4,L5,updates,allowance")
	for count in [1,10,25,50,100,250]:
		var reference := PackedVector3Array()
		for r in (2 if floor_only else 4):
			sim.adaptive = r==1 or r==2
			sim.setup(lab,count)
			await physics_frame
			await physics_frame
			var times := []
			var cursor := 0
			var samples := 0
			for i in 180:
				var axis := Vector2.RIGHT*0.4 if i<90 else Vector2.LEFT*0.4
				var us: int
				if floor_only:
					sim.mix = [1,0,0,0,0,count-1]
					var start := Time.get_ticks_usec()
					lab.walker.drive(axis,i==62,1.0/60)
					for b in sim.actors:
						b.detail = 5
						var sign_x := 1.0 if ((i+17*b.slot)%240)<120 else -1.0
						b.drive(Vector2(sign_x*(0.4 if b.slot%3 else 1.0),0),false,1.0/60)
					us = Time.get_ticks_usec()-start
				else:
					us = sim.step(lab.walker,lab.camera,axis,i==62,1.0/60)
				var current: int = lab.walker.samples
				for b in [lab.walker]+sim.actors:
					if r==0:
						reference.append(b.position)
					elif b.position != reference[cursor]:
						push_error("Root mismatch")
						quit(1)
						return
					cursor += 1
					if b.slot != 0:
						current += b.samples
				if lab.walker.samples!=i+1 or sim.mix.reduce(func(a,b):return a+b)!=count:
					quit(1)
					return
				if i>=60:
					times.append(us)
					out.store_csv_line(PackedStringArray([count,r,2 if floor_only else int(sim.adaptive),i,us]+sim.mix+[current-samples,sim.allowance]))
				samples = current
			times.sort()
			print(count," mode ",sim.adaptive," median us ",times[60]," ",sim.mix)
			out.flush()
	sim.close()
	out.close()
	print("PASS matched movement across all populations")
	quit()
