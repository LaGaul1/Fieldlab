extends RefCounted

# One translating deck in the platform lab. Layer 4 is reserved for the
# carrier. The walking and jumping velocities are relative to that carrier.
var deck: StaticBody3D
var aboard := false
var previous := Vector3.ZERO
var surface_velocity := Vector3.ZERO
var inherited := Vector3.ZERO
var carried := Vector3.ZERO
var clipped := false

func reset():
	aboard = false
	surface_velocity = Vector3.ZERO
	inherited = Vector3.ZERO
	carried = Vector3.ZERO
	clipped = false
	if is_instance_valid(deck):
		previous = deck.global_position

func before(b: CharacterBody3D,dt: float):
	carried = Vector3.ZERO
	clipped = false
	if not is_instance_valid(deck) or not deck.is_inside_tree():
		aboard = false
		surface_velocity = Vector3.ZERO
		return
	var shift := deck.global_position-previous
	previous = deck.global_position
	surface_velocity = shift/dt
	if not aboard or shift.is_zero_approx():
		return
	var mask := b.collision_mask
	b.collision_mask = mask & ~4
	var start := b.global_position
	var impact := b.move_and_collide(shift,false,0.001)
	b.collision_mask = mask
	carried = b.global_position-start
	clipped = impact!=null
	for leg in b.skin.stance.legs:
		if leg.pivot!="":
			leg.anchor += shift

func after(b,dt: float):
	var was := aboard
	aboard = false
	if is_instance_valid(deck) and b.grounded:
		var hit := KinematicCollision3D.new()
		aboard = b.test_move(b.global_transform,Vector3.DOWN*0.008,hit,0.001) and hit.get_collider()==deck and hit.get_normal().y>0.7
	if was and not b.grounded:
		# This tick already applied the carrier displacement. Add its
		# velocity only to subsequent flight ticks, once at separation.
		inherited = Vector3(carried.x,0,carried.z)/dt if not clipped else Vector3.ZERO
		if not clipped:
			b.velocity.y += surface_velocity.y
	elif b.grounded:
		inherited = Vector3.ZERO
	if was!=aboard:
		b.skin.stance.clear()
