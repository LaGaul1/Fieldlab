extends RefCounted

# Rigid local offsets from the bind pose. Track each marker independently
# so rolling from heel to ball does not count as sliding across the sole.
const ENTER := 0.025
const EXIT := 0.04
const MIN_TIME := 0.10
var marks := {}
var skeleton: Skeleton3D
var body: CharacterBody3D
var time := 0.0
var events := []
var last := {}
var samples := 0
var supported := 0
var missed := 0
var deepest := 0.0


func _init(walker: CharacterBody3D):
	body = walker
	skeleton = body.find_children("*","Skeleton3D",true,false)[0]
	for side in ["l","r"]:
		for part in ["foot","ball"]:
			var idx := skeleton.find_bone(part + "_" + side)
			var rest := skeleton.get_bone_global_rest(idx)
			var offset := Vector3(0,-rest.origin.y,-0.04 if part == "foot" else 0.0)
			var label: String = side + ("_heel" if part == "foot" else "_ball")
			marks[label] = {"index":idx,"offset":rest.basis.inverse() * offset,
				"down":false,"armed":false,"gap":INF,"drift":0.0}


func sample(delta: float, grounded: bool):
	time += delta
	var space := body.get_world_3d().direct_space_state
	var hit_any := false
	for key in marks:
		var m: Dictionary = marks[key]
		var point: Vector3 = skeleton.global_transform * (skeleton.get_bone_global_pose(m.index) * m.offset)
		var ray := PhysicsRayQueryParameters3D.create(point + Vector3.UP * 0.65,point + Vector3.DOWN * 1.0)
		ray.exclude = [body.get_rid()]
		var hit := space.intersect_ray(ray)
		var gap: float = INF if hit.is_empty() else point.y - hit.position.y
		if hit.is_empty():
			missed += 1
		deepest = maxf(deepest,-gap)
		var surface := 0
		if not hit.is_empty() and hit.collider.has_meta("carrier"):
			surface = hit.collider.get_instance_id()
			point = hit.collider.to_local(point)
		if m.get("surface",0)!=surface:
			update_marker(key,Vector2.ZERO,INF,false)
		m.surface = surface
		update_marker(key,Vector2(point.x,point.z),gap,grounded)
		hit_any = hit_any or m.down
	samples += 1
	if hit_any:
		supported += 1


func update_marker(key: String, planar: Vector2, gap: float, grounded: bool):
	var m: Dictionary = marks[key]
	m.gap = gap
	# Severely buried points are invalid for estimating planted slip.
	var valid := grounded and gap >= -EXIT and gap <= (EXIT if m.down else ENTER)
	if valid:
		if not m.down:
			m.anchor = planar
			m.start = time
			m.drift = 0.0
		if planar.distance_to(m.anchor) >= m.drift:
			m.peak = planar - m.anchor
			m.drift = m.peak.length()
		m.end = time
	else:
		if m.down and m.armed and m.end - m.start >= MIN_TIME - 0.00001:
			last = {"marker":key,"start":m.start,"duration":m.end-m.start,"cm":m.drift*100,"x_cm":m.peak.x*100,"z_cm":m.peak.y*100}
			events.append(last)
			if events.size() > 512:
				events.pop_front()
		m.armed = true
	m.down = valid
