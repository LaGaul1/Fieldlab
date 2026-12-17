extends RefCounted

# A shared one-tick certificate for the axis-aligned population deck.
# Invalid geometry or an unexpected collider forces ordinary body sweeps.
var query := PhysicsShapeQueryParameters3D.new()
var floor_body: StaticBody3D
var floor_shape: CollisionShape3D
var bounds: Rect2
var original: Transform3D
var dimensions: Vector3
var valid := false
var player := Vector3.ZERO
var hits := 0
var blocked: Array[Rect2] = []

func setup(deck: StaticBody3D,hero: CharacterBody3D):
	floor_body = deck
	floor_shape = deck.find_children("*","CollisionShape3D",false,false)[0]
	original = floor_shape.global_transform
	dimensions = floor_shape.shape.size
	var extent := Vector2(dimensions.x,dimensions.z)
	bounds = Rect2(Vector2(original.origin.x,original.origin.z)-extent/2,extent).grow(-0.26)
	var box := BoxShape3D.new()
	box.size = Vector3(dimensions.x+0.1,2.6,dimensions.z+0.1)
	query.shape = box
	query.transform = Transform3D(Basis.IDENTITY,original.origin+Vector3.UP*(dimensions.y/2+0.95))
	query.collision_mask = 1
	query.exclude = [deck.get_rid(),hero.get_rid()]
	hits = 0

func refresh(hero: CharacterBody3D):
	valid = false
	player = hero.global_position
	if not is_instance_valid(floor_shape) or not floor_shape.is_inside_tree() or floor_shape.disabled:
		return
	if floor_shape.global_transform!=original or original.basis!=Basis.IDENTITY or floor_body.collision_layer!=1:
		return
	if not floor_shape.shape is BoxShape3D or floor_shape.shape.size!=dimensions or floor_body.get_shape_owners().size()!=1:
		return
	blocked.clear()
	var overlaps := hero.get_world_3d().direct_space_state.intersect_shape(query,33)
	if overlaps.size()>=33:
		return
	for hit in overlaps:
		var obj = hit.collider
		if not obj is StaticBody3D:
			return
		var owner: int = obj.shape_find_owner(hit.shape)
		var node = obj.shape_owner_get_owner(owner)
		if not node is CollisionShape3D or not node.shape is BoxShape3D:
			return
		var size: Vector3 = node.shape.size
		var aabb: AABB = node.global_transform * AABB(-size/2,size)
		var rect := Rect2(aabb.position.x,aabb.position.z,aabb.size.x,aabb.size.z)
		blocked.append(rect.grow(0.26))
	valid = true

func clear_path(pos: Vector3,motion: Vector3) -> bool:
	if not valid or absf(pos.y-original.origin.y-dimensions.y/2)>0.00012:
		return false
	var start := Vector2(pos.x,pos.z)
	var end := start+Vector2(motion.x,motion.z)
	if not bounds.has_point(start) or not bounds.has_point(end):
		return false
	# Conservative planar separation for both 46 cm boxes, including
	# motion this tick. Ignore height so jumps cannot bypass this veto.
	if start.distance_to(Vector2(player.x,player.z)) < 0.75+motion.length():
		return false
	for obstacle in blocked:
		if obstacle.has_point(start) or obstacle.has_point(end) or obstacle.intersects(Rect2(start,end-start).abs().grow(0.001)):
			return false
	hits += 1
	return true
