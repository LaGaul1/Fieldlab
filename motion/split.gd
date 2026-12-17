extends RefCounted
const ORIGIN := Vector3(0,0.002,-42)
const MODES := ["Slow","Moderate","Fast","Reverse","Pulse","Still"]
var mode := 1
var brain = preload("res://motion/balance.gd").new()
var hero
var surfaces := []
var elapsed := 0.0
var distance := 0.0

func setup(lab):
	hero = lab.walker
	hero.skin.stance.balance = brain
	for i in 2:
		var surface = lab._box(Vector3(10,0.2,3),Vector3(0,-0.1,ORIGIN.z+(1.5 if i else -1.5)),Color("1a918c" if i else "445a7b"))
		surface.set_meta("split",i)
		surface.set_meta("carrier",true)
		for k in range(-18,19):
			var mark := MeshInstance3D.new()
			var mesh := BoxMesh.new()
			mesh.size = Vector3(0.012,0.002,0.22 if k%4 else 0.55)
			mark.mesh = mesh
			mark.position = Vector3(k*0.25,0.1,(-1 if i else 1)*1.12)
			surface.add_child(mark)
		surfaces.append(surface)
	reset()

func reset():
	brain.clear()
	brain.steps = 0
	brain.speed = 0
	brain.acceleration = 0
	brain.enabled = true
	elapsed = 0
	distance = 0
	surfaces[1].position.x = 0
	surfaces[1].force_update_transform()
	hero.reset(ORIGIN)

func close():
	hero.skin.stance.balance = null
	for surface in surfaces:
		surface.free()

func profile(t: float) -> float:
	if mode==5 or t<=0: return 0.0
	var v: float = [0.06,0.20,0.42,0.25,0.29][mode]
	var end := 0.46 if mode==4 else 2.6
	var ramp := 0.18 if mode==4 else 0.55
	var forward := smoothstep(0,ramp,t)-smoothstep(end,end+ramp,t)
	var reverse := smoothstep(1.1,1.65,t)-smoothstep(2.20,2.75,t)
	return v*(forward-2*reverse if mode==3 else forward)

func step(axis: Vector2,jump: bool,dt: float):
	var speed := profile(elapsed-0.75)
	brain.acceleration = (speed-brain.speed)/dt
	brain.speed = speed
	distance += speed*dt
	surfaces[1].position.x = distance
	surfaces[1].force_update_transform()
	if jump or not axis.is_zero_approx() or not hero.skin.assisted:
		brain.enabled = false
		brain.clear()
	hero.drive(axis,jump,dt)
	elapsed += dt
