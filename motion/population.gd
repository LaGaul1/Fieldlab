extends RefCounted

const START := Vector3(0,0.002,28)
const COST := [200,165,75,10,4,0]
const PERIOD := 6
var neighbors = preload("res://motion/neighbors.gd").new()
var crossing
var interactions := false
var player_body
var variant := 2
var accelerated := true
var target_share := 0.66
var smooth := true
var deck = preload("res://motion/clearance.gd").new()
var actors := []
var floor_body
var adaptive := true
var budget := 2500.0
var allowance := 2300.0
var average := 0.0
var tick := 0
var mix := [1,0,0,0,0,0]
var changes := 0
var priority := {} # Optional per-slot interaction and importance in [0,1].
var hidden := {}

func setup(lab,count: int):
	close()
	player_body = lab.walker
	player_body.collision_mask = 3 if interactions else 1
	floor_body = lab._box(Vector3(62,0.2,40),Vector3(0,-0.1,28),Color("304762"))
	deck.setup(floor_body,lab.walker)
	lab.walker.reset(START)
	for i in range(1,count):
		var b = preload("res://walker.gd").new()
		b.slot = i
		b.deck = deck if accelerated else null
		b.interpolate = smooth
		b.collision_layer = 2
		b.collision_mask = 3 if interactions else 1
		lab.add_child(b)
		var ring := ceili((sqrt(1.0+i)-1.0)/2)
		var offset := i-(2*ring-1)*(2*ring-1)
		var edge := 2*ring
		var x := offset%edge-ring
		var v: Vector2 = [Vector2(x,-ring),Vector2(ring,x),Vector2(-x,ring),Vector2(-ring,-x)][offset/edge]
		b.reset(START+Vector3(v.x*1.9,0,v.y*1.55))
		actors.append(b)
	tick = 0
	average = 0
	changes = 0
	allowance = maxf(0,budget*target_share-COST[0])

func start_crossing(lab,index: int):
	interactions = true
	setup(lab,3)
	crossing = preload("res://motion/crossing.gd").new()
	crossing.index = index
	crossing.start(self)
	mix = [1,2,0,0,0,0]

func close():
	crossing = null
	if is_instance_valid(player_body):
		player_body.collision_mask = 1
	for b in actors:
		b.free()
	actors.clear()
	hidden.clear()
	if is_instance_valid(floor_body):
		floor_body.free()

func assign(b,level: int):
	changes += int(b.detail != level)
	b.detail = level
	mix[level] += 1

func allocate(hero,cam: Camera3D):
	mix = [1,0,0,0,0,0]
	if not adaptive:
		for b in actors:
			assign(b,1)
		return
	var ranked := []
	var size := cam.get_viewport().get_visible_rect().size
	var available := allowance
	for b in actors:
		var pos: Vector3 = b.global_position
		var rel: Vector3 = pos-hero.global_position
		var future: Vector3 = rel + (Vector3(b.velocity)-hero.velocity)*0.5
		var on_screen := false
		var height := 0.0
		if not cam.is_position_behind(pos+Vector3.UP):
			var bottom := cam.unproject_position(pos)
			var top := cam.unproject_position(pos+Vector3.UP*1.7)
			height = top.distance_to(bottom)
			on_screen = Rect2(Vector2.ZERO,size).grow(height*0.65+12).has_point((top+bottom)*0.5)
		hidden[b.slot] = 0 if on_screen else hidden.get(b.slot,0)+1
		var flags: Vector2 = priority.get(b.slot,Vector2.ZERO).clamp(Vector2.ZERO,Vector2.ONE)
		if hidden[b.slot] >= 2 and rel.length()>3 and flags.x<0.5 and flags.y<0.5:
			assign(b,5)
			continue
		var near := 1.0-clampf(rel.length()/16,0,1)
		var urgency := clampf(b.velocity.length()/2.5,0,1)
		var score := 25*near+20*minf(1,height/(size.y*0.22))+15*int(on_screen)+15*flags.x+10*urgency+10*flags.y+5*(1-clampf(future.length()/16,0,1))
		# Small incumbent bonus avoids constant reordering at a cutoff.
		ranked.append([score+maxi(0,4-b.detail)*1.5,b])
		available -= COST[4]
	ranked.sort_custom(func(a,b): return a[0]>b[0])
	for entry in ranked:
		var wanted := 1 if entry[0]>=58 else (2 if entry[0]>=43 else (3 if entry[0]>=28 else 4))
		while wanted<4 and COST[wanted]-COST[4]>available:
			wanted += 1
		available -= COST[wanted]-COST[4]
		assign(entry[1],wanted)

func step(hero,cam: Camera3D,axis: Vector2,jump: bool,dt: float) -> int:
	var start := Time.get_ticks_usec()
	hero.drive(axis,jump,dt)
	if interactions:
		hero.force_update_transform()
	if crossing:
		crossing.step(self,dt)
		var cost := Time.get_ticks_usec()-start
		average = lerpf(average,cost,0.08)
		tick += 1
		return cost
	if accelerated and not actors.is_empty():
		deck.refresh(hero)
	if tick%PERIOD==0:
		allocate(hero,cam)
	if interactions:
		neighbors.begin([hero]+actors)
	for b in actors:
		var sign_x := 1.0 if ((tick+17*b.slot)%240)<120 else -1.0
		var command: float = sign_x*(0.4 if b.slot%3 else 1.0)
		if interactions:
			command = neighbors.limit(b,command,dt)
		b.drive(Vector2(command,0),false,dt)
		if interactions and b.global_position.distance_squared_to(hero.global_position)<4.0:
			b.force_update_transform()
	var us := Time.get_ticks_usec()-start
	average = float(us) if tick==0 else lerpf(average,us,0.08)
	tick += 1
	if adaptive and tick%12==0:
		var error := budget*target_share-average
		if absf(error)>budget*0.05:
			allowance = clampf(allowance+0.65*error,0,maxf(0,budget*target_share-COST[0]))
	return us

# Keep current physical positions when switching comparisons live.
func cycle_variant():
	variant = (variant+1)%3
	accelerated = variant>0
	smooth = variant==2
	target_share = 0.66 if accelerated else 1.0
	allowance = maxf(0,budget*target_share-COST[0])
	for b in actors:
		b.deck = deck if accelerated else null
		b.interpolate = smooth
