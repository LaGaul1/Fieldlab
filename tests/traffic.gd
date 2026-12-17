extends SceneTree

func _initialize():
	run.call_deferred()

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.camera.position += Vector3(0,0,28)
	var sim = preload("res://motion/population.gd").new()
	var args := OS.get_cmdline_user_args()
	var out := FileAccess.open(args[0],FileAccess.WRITE)
	out.store_line("count,round,contacts,tick,us,slowed,stopped,overlaps,worst_m")
	for count in ([100] if "--quick" in args else [10,25,50,100,250]):
		for r in (2 if "--quick" in args else 4):
			sim.interactions = r in [1,2]
			sim.setup(lab,count)
			await physics_frame
			await physics_frame
			var times := []
			var all_bodies: Array = [lab.walker]+sim.actors
			var total := 0
			var slow := 0
			for i in 240:
				if "--live" in args: await physics_frame
				var us: int = sim.step(lab.walker,lab.camera,Vector2.RIGHT*(0.4 if i<120 else -0.4),false,1.0/60)
				# Independent sweep along X outside the timer.
				var points := PackedVector3Array()
				for b in all_bodies:
					points.append(b.position)
				points.sort()
				var overlap := 0
				var worst := 0.0
				for a in points.size():
					for j in range(a+1,points.size()):
						var d := (points[a]-points[j]).abs()
						if d.x>=0.46: break
						if d.z<0.46 and d.y<1.7:
							worst = maxf(worst,minf(0.46-maxf(d.x,d.z),1.7-d.y))
							if 0.46-maxf(d.x,d.z)>0.001:
								overlap += 1
				if overlap and sim.interactions:
					print("FAIL ",count," tick ",i," depth ",worst)
					quit(1)
					return
				if i>=60:
					times.append(us)
					total += overlap
					slow += sim.neighbors.slowed if sim.interactions else 0
					out.store_csv_line(PackedStringArray([count,r,int(sim.interactions),i,us,sim.neighbors.slowed if sim.interactions else 0,sim.neighbors.stops if sim.interactions else 0,overlap,worst]))
			out.flush()
			times.sort()
			print(count," ",sim.interactions," ",times[90]," ",times[171]," overlaps ",total," slowed ",slow)
			if sim.interactions and count>=50 and slow==0:
				quit(1)
				return
	sim.close()
	out.close()
	print("PASS traffic")
	quit()
