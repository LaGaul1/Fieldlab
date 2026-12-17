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
	var b = f.brain
	var s = f.hero.skin.stance
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("speed,policy,first_shift_m,first_step_m,first_miss_m,steps,peak_error_m,min_margin_m")
	for speed in [0.1,0.16,0.25,0.32,0.50,0.60,-0.25,-0.50]:
		for policy in [1,2]:
			f.reset()
			b.policy = policy
			await physics_frame
			await physics_frame
			var shift := -1.0
			var step := -1.0
			var miss := -1.0
			var peak := 0.0
			var low := INF
			for i in 450:
				await physics_frame
				var v: float = speed*smoothstep(0,0.75,i*DT-0.5)
				b.acceleration = (v-b.speed)/DT
				b.speed = v
				f.distance += v*DT
				f.surfaces[1].position.x = f.distance
				f.surfaces[1].force_update_transform()
				f.hero.drive(Vector2.ZERO,false,DT)
				var x := absf(f.distance)
				if shift<0 and b.state=="Shift": shift = x
				if step<0 and b.state=="Step": step = x
				peak = maxf(peak,s.legs[1].error)
				if miss<0 and peak>0.005: miss = x
				low = minf(low,b.supported_margin)
				if x>=0.55: break
			out.store_csv_line(PackedStringArray([speed,policy,shift,step,miss,b.steps,peak,low]))
	out.close()
	f.close()
	quit()
