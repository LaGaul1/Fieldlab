extends SceneTree
# Isolate execution by forcing the mask after the planning tick.
func _initialize(): run.call_deferred()
func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var r = preload("res://motion/recovery.gd").new()
	r.setup(lab)
	var f = FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	f.store_line("repeat,mask,response,frame,us")
	for trial in 12:
		for index in 8:
			var n := (index+trial*3)%8
			var bits := 0 if n==0 else 1<<(n-1)
			r.mode = 6
			r.reset()
			while r.tick<0:
				await physics_frame
				r.step(Vector2.ZERO,false,1.0/60)
			r.mask = bits
			r.error = 0.04
			r.fall_tick = 0 if bits==64 else -1
			for i in 30:
				await physics_frame
				var t := Time.get_ticks_usec()
				r.step(Vector2.ZERO,false,1.0/60)
				var us := Time.get_ticks_usec()-t
				f.store_csv_line(PackedStringArray([trial,bits,r.describe(bits),i+1,us]))
	r.close()
	f.close()
	quit()
