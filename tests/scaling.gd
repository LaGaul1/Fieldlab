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
	out.store_line("count,round,mode,tick,us,hits,L0,L1,L2,L3,L4,L5")
	var worst := 0.0
	if "--mixed" in args:
		for i in [-1,1]:
			lab._box(Vector3(0.4,2.0,5),sim.START+Vector3(i*4.75,1,0),Color.WHITE)
	for count in ([100] if "--quick" in args or "--mixed" in args or "--live" in args else [1,10,25,50,100,250]):
		var ref := PackedVector3Array()
		var order := [0,1,2,2,1,0]
		for r in (3 if "--quick" in args else order.size()):
			var mode: int = order[r]
			sim.target_share = 1.0 if mode==0 else 0.66
			sim.accelerated = mode>0
			sim.smooth = mode==2
			sim.setup(lab,count)
			await physics_frame
			await physics_frame
			var cursor := 0
			var times := []
			for i in 180:
				if "--live" in args:
					await physics_frame
				var hits: int = sim.deck.hits
				var us: int = sim.step(lab.walker,lab.camera,Vector2.RIGHT*(0.4 if i<90 else -0.4),i==62,1.0/60)
				for b in [lab.walker]+sim.actors:
					if r==0:
						ref.append(b.position)
					else:
						var diff: Vector3 = (b.position-ref[cursor]).abs()
						worst = maxf(worst,diff.y)
						if diff.x>0.00001 or diff.z>0.00001 or diff.y>0.00001 or (b.slot==0 and diff!=Vector3.ZERO):
							print("FAIL ",i," ",b.slot," ",diff," ",b.position," vs ",ref[cursor])
							quit(1)
							return
					cursor += 1
				if i>=60:
					times.append(us)
					out.store_csv_line(PackedStringArray([count,r,mode,i,us,sim.deck.hits-hits]+sim.mix))
			times.sort()
			out.flush()
			print(count," ",mode," p50 ",times[60]," p95 ",times[114]," ",sim.mix," hits ",sim.deck.hits)
	sim.close()
	out.close()
	print("PASS worst vertical delta m ",worst)
	quit()
