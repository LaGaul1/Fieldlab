extends SceneTree
var failed := false

func _initialize():
	run.call_deferred()

func check(ok: bool):
	if not ok:
		failed = true
		push_error("Crowd control regression")

func press(lab,code: Key):
	var key := InputEventKey.new()
	key.keycode = code
	key.pressed = true
	lab._unhandled_key_input(key)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	press(lab,KEY_F9)
	var p = lab.population
	await physics_frame
	await physics_frame
	for i in 18:
		lab._physics_process(1.0/60)
	check(p.actors.size()==24 and lab.walker.samples==18)
	check(lab.walker.tracker.ready and lab.walker.tracker.velocity.size()==9)
	for variant in [0,1,2]:
		press(lab,KEY_T)
		lab._physics_process(1.0/60)
		check(p.variant==variant and p.actors[0].interpolate==(variant==2))
		check((p.actors[0].deck!=null)==(variant>0))
	press(lab,KEY_BRACKETLEFT)
	check(p.budget==2000)
	press(lab,KEY_BRACKETRIGHT)
	press(lab,KEY_U)
	lab._physics_process(1.0/60)
	check(p.mix==[1,24,0,0,0,0])
	press(lab,KEY_U)
	press(lab,KEY_N)
	await physics_frame
	for i in 25:
		lab._physics_process(1.0/60)
	check(p.actors.size()==49 and p.adaptive)
	var npc = p.actors[-1]
	npc.reset(p.START+Vector3(25,0,0))
	for i in 14:
		lab._physics_process(1.0/60)
	check(npc.detail==5 and not npc.skin.visible)
	npc.reset(p.START+Vector3(1,0,1))
	for i in 7:
		lab._physics_process(1.0/60)
	check(npc.detail<5 and npc.skin.visible)
	press(lab,KEY_F9)
	check(lab.population==null and lab.walker.position==lab.START and not lab.walker.tracker.ready)
	if not failed:
		print("PASS population, controls, culling, re-entry and tracker reset")
	quit(int(failed))
