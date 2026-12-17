extends SceneTree
const DT := 1.0/60
var failed := false

func _initialize():
	run.call_deferred()

func check(ok: bool,msg: String):
	if not ok and not failed:
		push_error(msg)
		failed = true

func press(lab,code: Key):
	var key := InputEventKey.new()
	key.keycode = code
	key.pressed = true
	lab._unhandled_key_input(key)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	press(lab,KEY_F8)
	var b = lab.walker
	var f = lab.ferry
	for mode in [0,1,2,3]:
		f.mode = mode
		for warm in [12,105,218]:
			f.reset()
			for i in warm:
				await physics_frame
				f.step(Vector2.ZERO,false,DT)
			for input in [Vector2.RIGHT,Vector2.LEFT,Vector2.UP,Vector2.DOWN]:
				var old: Vector3 = b.position-f.deck.position
				await physics_frame
				f.step(input,false,DT)
				var rel: Vector3 = b.position-f.deck.position-old
				check((Vector2(rel.x,rel.z)-input*2.5*DT).length()<0.00001,"Input delayed")
			await physics_frame
			f.step(Vector2.ZERO,true,DT)
			check(not b.grounded and b.velocity.y>0 and not b.ride.aboard,"Takeoff delayed")
			var inherited: Vector3 = b.ride.inherited
			check(absf(inherited.x-b.ride.surface_velocity.x)<0.0001,"Incorrect launch speed")
			var start: Vector3 = b.position
			await physics_frame
			f.step(Vector2.LEFT,false,DT)
			check(absf((b.position.x-start.x)/DT-inherited.x+2.5)<0.001,"Flight control")
			for i in 85:
				await physics_frame
				f.step(Vector2.ZERO,false,DT)
			check(b.grounded and b.ride.aboard and b.ride.inherited.is_zero_approx(),"Reboarding mode %d warm %d" % [mode,warm])
		f.reset()
		for i in 140:
			await physics_frame
			f.step(Vector2.RIGHT,false,DT)
			check(f.passenger.position.x-b.position.x>=0.459,"Riders overlapped %d at %s %s" % [i,b.position,f.passenger.position])
		check(f.passenger.position.x-b.position.x<0.48,"No body contact")
		f.reset()
		var left := false
		for i in 170:
			await physics_frame
			f.step(Vector2.DOWN if i<78 else Vector2.ZERO,false,DT)
			if not b.grounded:
				left = true
		check(left and b.grounded and not b.ride.aboard and b.position.y<0.01,"Step off")
		print("Checked mode ",mode)
	f.mode = 2
	f.reset()
	for i in 66:
		await physics_frame
		f.step(Vector2.UP*0.4 if i<60 else Vector2.ZERO,false,DT)
	check(b.skin.stance.settling>0,"Recovery did not begin")
	var before: Vector3 = b.position-f.deck.position
	await physics_frame
	f.step(Vector2.DOWN,false,DT)
	check(b.skin.stance.settling==0 and absf((b.position-f.deck.position-before).z-2.5*DT)<0.00001,"Recovery delayed input")
	press(lab,KEY_O)
	check(not b.skin.stance.recovery,"Recovery switch")
	press(lab,KEY_F9)
	check(lab.ferry==null and b.ride==null and b.collision_mask==3,"F9 transition")
	press(lab,KEY_I)
	check(b.collision_mask==1,"Ghost mode")
	press(lab,KEY_F9)
	check(b.ride==null and b.position==lab.START,"Restore")
	if not failed: print("PASS reversal, jump, momentum, reboarding, contact, dismount, controls")
	quit(int(failed))
