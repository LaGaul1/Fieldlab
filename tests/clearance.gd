extends SceneTree
const DT := 1.0/60
var failed := false
func _initialize():
	run.call_deferred()

func check(ok: bool,why: String):
	if not ok:
		failed = true
		push_error(why)

func run():
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	var p = preload("res://motion/population.gd").new()
	p.setup(lab,2)
	var b = p.actors[0]
	var d = p.deck
	var h = lab.walker
	await physics_frame
	await physics_frame
	for i in 12:
		p.step(h,lab.camera,Vector2.ZERO,false,DT)
	check(d.valid and d.hits>0,"Unused deck")
	check(not d.clear_path(h.position,Vector3.RIGHT),"Player veto")
	check(not d.clear_path(Vector3(30.7,0,28),Vector3.RIGHT),"Edge veto")
	var n: int = d.hits
	b.drive(Vector2.RIGHT,true,DT)
	check(d.hits==n and b.velocity.y>0 and not b.grounded,"Jump")
	var wall = lab._box(Vector3(0.05,2,2),Vector3(4,1,28),Color.WHITE)
	await physics_frame
	await physics_frame
	d.refresh(h)
	check(not d.clear_path(Vector3(3,0,28),Vector3.RIGHT*2),"Thin obstacle")
	check(d.clear_path(Vector3(8,0,28),Vector3.RIGHT),"Distant wall")
	b.reset(Vector3(3,0.002,28))
	for i in 40:
		b.drive(Vector2.RIGHT,false,DT)
	check(b.position.x>3.70 and b.position.x<3.75,"Stopped at wall")
	wall.free()
	await physics_frame
	d.refresh(h)
	check(d.clear_path(Vector3(3,0,28),Vector3.RIGHT*2),"Removed wall")
	p.floor_body.position.y -= 0.5
	d.refresh(h)
	check(not d.valid,"Moved deck")
	p.floor_body.position.y += 0.5
	p.floor_body.free()
	d.refresh(h)
	check(not d.valid,"Removed deck")
	p.close()
	if not failed:
		print("PASS clearance and collision fallback")
	quit(int(failed))
