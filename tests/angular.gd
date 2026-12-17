extends SceneTree
const DT := 1.0/60
func _initialize():
	run.call_deferred()
func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var f = preload("res://motion/ferry.gd").new()
	f.setup(lab)
	var b = f.hero
	var failed := false
	for mode in [4,5]:
		f.mode = mode
		f.reset()
		var worst := 0.0
		for i in 540:
			await physics_frame
			f.step(Vector2.ZERO,false,DT)
			var p: Vector3 = b.position
			p.y -= b.ride.base_clearance(f.deck.basis.y)
			var error: float = (f.deck.to_local(p)-Vector3(-1,0.152,0)).length()
			worst = maxf(worst,error)
			if not b.ride.aboard or not f.passenger.ride.aboard or error>0.003:
				print("FAIL ",i," ",mode," ",error," ",b.position)
				quit(1)
				return
		print(mode," max local error m ",worst)
		await physics_frame
		f.step(Vector2.ZERO,true,DT)
		var v: Vector3 = b.ride.inherited
		var a: float = b.ride.inherited_spin
		var x: Vector3 = b.position
		var initial: float = b.skin.rotation.y
		if mode==4 and (absf(v.length()-0.78)>0.005 or absf(a-0.78)>0.005):
			failed = true
		await physics_frame
		f.step(Vector2.ZERO,false,DT)
		if ((b.position-x)/DT-v).slide(Vector3.UP).length()>0.002:
			failed = true
		if mode==4 and absf(angle_difference(initial,b.skin.rotation.y)-a*DT)>0.0001:
			failed = true
		print("Launch ",v," spin ",a)
	f.close()
	quit(int(failed))
