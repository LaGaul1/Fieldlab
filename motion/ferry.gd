extends RefCounted

const ORIGIN := Vector3(0,2.4,-22)
const MODES := ["Shuttle","Lift","Combined","Park","Turntable","Tilt"]
var mode := 2
var deck: StaticBody3D
var base: StaticBody3D
var elapsed := 0.0
var passenger
var hero
var saved_mask := 1

func setup(lab):
	hero = lab.walker
	saved_mask = hero.collision_mask
	base = lab._box(Vector3(21,0.2,12),Vector3(0,-0.1,-22),Color("364962"))
	deck = lab._box(Vector3(5.8,0.3,3.8),ORIGIN-Vector3.UP*0.15,Color("27afa6"))
	deck.set_meta("carrier",true)
	deck.collision_layer = 4
	for x in [-2.7,-1.35,0.0,1.35,2.7]:
		var stripe := MeshInstance3D.new()
		var mesh := BoxMesh.new()
		mesh.size = Vector3(0.045,0.004,3.78)
		stripe.mesh = mesh
		stripe.position = Vector3(x,0.15,0)
		deck.add_child(stripe)
	passenger = preload("res://walker.gd").new()
	passenger.collision_layer = 2
	lab.add_child(passenger)
	for b in [hero,passenger]:
		b.collision_mask = 7
		b.skin.stance.recovery = true
		b.ride = preload("res://motion/ride.gd").new()
		b.ride.deck = deck
	reset()

func reset():
	elapsed = 0
	deck.basis = Basis.IDENTITY
	deck.global_position = ORIGIN-Vector3.UP*0.15
	deck.force_update_transform()
	hero.reset(ORIGIN+Vector3(-1,0.002,0))
	passenger.reset(ORIGIN+Vector3(1,0.002,0))

func step(axis: Vector2,jump: bool,dt: float):
	if elapsed>0:
		var x := 3*sin(elapsed*0.8) if mode in [0,2] else 0.0
		var y := 0.9*(1-cos(elapsed*1.4)) if mode in [1,2] else 0.0
		if mode==4:
			deck.basis = Basis(Vector3.UP,0.78*elapsed)
		elif mode==5:
			deck.basis = Basis(Vector3.BACK,deg_to_rad(7)*sin(elapsed*1.1))
		deck.global_position = ORIGIN+Vector3(x,y,0)-deck.basis.y*0.15
		deck.force_update_transform()
	# Move riders as a group before resolving independent movement.
	var together: bool = hero.ride.aboard and passenger.ride.aboard
	if together:
		hero.add_collision_exception_with(passenger)
		passenger.add_collision_exception_with(hero)
	hero.ride.before(hero,dt)
	passenger.ride.before(passenger,dt)
	if together:
		axis = slide_input(axis,dt)
	hero.force_update_transform()
	passenger.force_update_transform()
	hero.drive(axis,jump,dt)
	passenger.drive(Vector2.ZERO,false,dt)
	if together:
		hero.remove_collision_exception_with(passenger)
		passenger.remove_collision_exception_with(hero)
	elapsed += dt

func close():
	hero.ride = null
	hero.skin.stance.recovery = false
	hero.collision_mask = saved_mask
	passenger.free()
	deck.free()
	base.free()

func slide_input(axis: Vector2,dt: float) -> Vector2:
	# Subtract common carry. Collider axes remain world aligned. Sweep the player
	# against the stationary passenger's expanded footprint in that frame.
	var local: Vector3 = hero.global_position-passenger.global_position
	var p := Vector2(local.x,local.z)
	var travel: Vector2 = axis.limit_length()*hero.SPEED*dt
	const EXTENT := 0.462
	for i in 2:
		if absf(travel[i])<0.000001 or p[i]*travel[i]>=0:
			continue
		var allowed := maxf(0,absf(p[i])-EXTENT)
		if allowed>=absf(travel[i]):
			continue
		var j := 1-i
		var crossing := p[j]+travel[j]*allowed/absf(travel[i])
		if absf(crossing)<=EXTENT:
			travel[i] = signf(travel[i])*allowed
	return travel/(hero.SPEED*dt)
