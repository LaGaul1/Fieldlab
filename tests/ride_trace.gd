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
	b.skin.stance.recovery = not "--original" in OS.get_cmdline_user_args()
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("mode,tick,x,y,z,deck_x,deck_y,aboard,clip,left_x,left_y,left_z,right_x,right_y,right_z,drift_cm,carry_x")
	for mode in [3,2]:
		f.mode = mode
		f.reset()
		var probe = preload("res://motion/contact.gd").new(b)
		for tick in 480:
			await physics_frame
			var axis := Vector2.ZERO
			if tick>=60 and tick<120: axis = Vector2.UP*0.4
			if tick>=120 and tick<180: axis = Vector2.DOWN*0.4
			if tick>=320: axis = Vector2.RIGHT
			f.step(axis,tick==210,DT)
			probe.sample(DT,b.grounded)
			var peak := 0.0
			for m in probe.marks.values():
				if m.down: peak = maxf(peak,m.drift)
			var row := [mode,tick,b.position.x,b.position.y,b.position.z,f.deck.position.x,f.deck.position.y+0.15,int(b.ride.aboard),b.skin.state]
			var s = b.skin.stance
			for leg in s.legs:
				var a: Vector3 = s.point(leg.foot)
				row.append_array([a.x,a.y,a.z])
			row.append_array([peak*100,b.ride.inherited.x])
			out.store_csv_line(PackedStringArray(row))
			if (tick<210 or tick>295) and not b.ride.aboard:
				push_error("Unexpected detachment "+str(tick))
				quit(1)
				return
			if tick>=20 and tick<60 and peak>0.02:
				push_error("Platform motion counted as slip")
				quit(1)
				return
	out.close()
	f.close()
	print("PASS deck-local contact and replay")
	quit()
