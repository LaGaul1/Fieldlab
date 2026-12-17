extends RefCounted

# One rigid deck in the platform lab. Layer 4 is reserved for the
# carrier. The walking and jumping velocities are relative to that carrier.
var deck: StaticBody3D
var aboard := false
var previous := Transform3D.IDENTITY
var spin := 0.0
var inherited_spin := 0.0
var surface_velocity := Vector3.ZERO
var inherited := Vector3.ZERO
var carried := Vector3.ZERO
var clipped := false

func reset():
	spin = 0.0
	inherited_spin = 0.0
	aboard = false
	surface_velocity = Vector3.ZERO
	inherited = Vector3.ZERO
	carried = Vector3.ZERO
	clipped = false
	if is_instance_valid(deck):
		previous = deck.global_transform

func before(b: CharacterBody3D,dt: float):
	carried = Vector3.ZERO
	clipped = false
	if not is_instance_valid(deck) or not deck.is_inside_tree():
		aboard = false
		surface_velocity = Vector3.ZERO
		return
	var now := deck.global_transform
	var change := now * previous.affine_inverse()
	var yaw := change.basis.get_euler().y
	spin = yaw/dt
	var shift := now.origin-previous.origin
	if now.basis!=Basis.IDENTITY or previous.basis!=Basis.IDENTITY:
		# Carry the point on the plane below the centre of the upright box.
		# The downhill corners require an extra clearance on sloped decks.
		var contact := b.global_position
		contact.y -= base_clearance(previous.basis.y)
		var goal := change*contact
		goal.y += base_clearance(now.basis.y)
		shift = goal-b.global_position
	previous = deck.global_transform
	surface_velocity = shift/dt
	if not aboard:
		return
	b.skin.rotation.y += yaw
	if shift.is_zero_approx():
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
			leg.anchor = change*Vector3(leg.anchor)

func after(b,dt: float):
	var was := aboard
	aboard = false
	if is_instance_valid(deck) and b.grounded:
		var hit := KinematicCollision3D.new()
		aboard = b.test_move(b.global_transform,Vector3.DOWN*0.008,hit,0.001) and hit.get_collider()==deck and hit.get_normal().y>0.7
	if was and not b.grounded:
		# This tick already applied the carrier displacement. Add its
		# velocity only to subsequent flight ticks, once at separation.
		inherited_spin = spin if not clipped else 0.0
		inherited = Vector3(carried.x,0,carried.z)/dt if not clipped else Vector3.ZERO
		if not clipped:
			b.velocity.y += surface_velocity.y
	elif b.grounded:
		inherited_spin = 0.0
		inherited = Vector3.ZERO
	if was!=aboard:
		b.skin.stance.clear()

func base_clearance(normal: Vector3) -> float:
	return 0.23*(absf(normal.x)+absf(normal.z))/maxf(normal.y,0.01)
