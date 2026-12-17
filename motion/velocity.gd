extends RefCounted

# Root-relative, world-aligned velocities in m/s. Only past observations.
var joints := PackedInt32Array()
var previous := PackedVector3Array()
var velocity := PackedVector3Array()
var ready := false

func reset():
	previous.clear()
	ready = false
	velocity.fill(Vector3.ZERO)

func observe(s,dt: float):
	if joints.is_empty():
		joints.append(s.pelvis)
		for leg in s.legs:
			for key in ["thigh","calf","foot","ball"]:
				joints.append(leg[key])
		velocity.resize(joints.size())
	ready = not previous.is_empty()
	previous.resize(joints.size())
	for i in joints.size():
		var p: Vector3 = s.point(joints[i])-s.actor.global_position
		if ready:
			velocity[i] = (p-previous[i])/dt
		previous[i] = p

func features() -> Array:
	var result := []
	for i in [3,7]:
		var v := velocity[i]
		result.append_array([v.x,v.y,v.z])
		var radial := previous[i].slide(Vector3.UP)
		result.append(v.dot(radial.normalized()))
	return result
