extends SceneTree
const DT := 1.0/60
var failed := false
func _initialize():
	run.call_deferred()

func check(ok: bool,msg: String):
	if not ok and not failed:
		push_error(msg)
		failed = true

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var f = preload("res://motion/ferry.gd").new()
	f.setup(lab)
	var b = f.hero
	var r = b.ride
	var out := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	out.store_line("mode,tick,deck_x,deck_y,actor_x,actor_y,aboard,drift_mm,ankle_x,ankle_y")
	for mode in [3,0,1,2]:
		f.mode = mode
		f.reset()
		var worst := 0.0
		var origin: Vector3 = b.position-f.deck.position
		var s = b.skin.stance
		for i in 540:
			await physics_frame
			f.step(Vector2.ZERO,false,DT)
			var drift: float = (b.position-f.deck.position-origin).length()
			worst = maxf(worst,drift)
			var ankle: Vector3 = s.point(s.legs[0].foot)-f.deck.position
			out.store_csv_line(PackedStringArray([mode,i,f.deck.position.x,f.deck.position.y,b.position.x,b.position.y,int(r.aboard),1000*drift,ankle.x,ankle.y]))
			check(r.aboard and f.passenger.ride.aboard and drift<0.001 and b.skin.state=="idle","Lost support mode %d tick %d drift %f" % [mode,i,drift])
		print("Mode ",mode," maximum error m ",worst)
	out.close()
	f.close()
	quit(int(failed))
