extends RefCounted

# Poses are read in world metres. Only the visual skeleton is modified.
var preview := preload("res://motion/preview.gd").new()
var predictive := true
const MODES := ["Single", "Economy", "Full", "Radius", "Direct"]
var balance
var policy := 4
var recovery := false
var settling := 0.0
var first_swing := 0
var from_feet := PackedVector3Array()
var radius_reserve := 0.0
var options := preload("res://motion/options.gd").new()
var sk: Skeleton3D
var actor: CharacterBody3D
var legs := []
var saved := {}
var pelvis: int
var drop := 0.0
var last_clip := ""


func _init(body: CharacterBody3D):
	actor = body
	sk = body.find_children("*","Skeleton3D",true,false)[0]
	pelvis = sk.find_bone("pelvis")
	for side in ["l","r"]:
		var leg := {"offset":0.0 if side=="l" else 0.5}
		for part in ["thigh","calf","foot","ball"]:
			leg[part] = sk.find_bone(part + "_" + side)
		for part in ["foot","ball"]:
			var rest := sk.get_bone_global_rest(leg[part])
			leg[part+"_offset"] = rest.basis.inverse() * Vector3(0,-rest.origin.y,-0.04 if part == "foot" else 0.0)
		legs.append(leg)
	clear()


func restore():
	for i in saved:
		if i == pelvis:
			sk.set_bone_pose_position(i,saved[i])
		else:
			sk.set_bone_pose_rotation(i,saved[i])
	saved.clear()


func clear():
	restore()
	drop = 0
	settling = 0.0
	preview.reset()
	options.reset()
	radius_reserve = 0.0
	last_clip = ""
	for leg in legs:
		leg.pivot = ""
		leg.shift = Vector3.ZERO
		leg.lift = 0.0
		leg.phase = "free"
		leg.forecast = false
		leg.stride = 0.0
		leg.preview_shift = Vector3.ZERO
		leg.error = 0.0
		leg.previous = null


func point(i: int) -> Vector3:
	return sk.global_transform * sk.get_bone_global_pose(i).origin


func marker(leg: Dictionary, part: String) -> Vector3:
	return sk.global_transform * (sk.get_bone_global_pose(leg[part]) * leg[part+"_offset"])


func floor_y(p: Vector3) -> float:
	var q := PhysicsRayQueryParameters3D.create(p + Vector3.UP * 0.65,p + Vector3.DOWN * 2.5)
	q.exclude = [actor.get_rid()]
	var h := actor.get_world_3d().direct_space_state.intersect_ray(q)
	return -INF if h.is_empty() else h.position.y


func plan(leg: Dictionary, clip: String, delta: float, travel: Vector3):
	var heel := marker(leg,"foot")
	var ball := marker(leg,"ball")
	var base := sk.global_position.y
	if predictive:
		preview.predict(self,leg,clip,heel)
	var ankle := point(leg.foot)
	var low := minf(heel.y,ball.y) - base
	var speed := Vector3(travel.x,0,travel.z).length() / delta
	# Use authored motion relative to the body, before any visible adjustment.
	var local := ankle - sk.global_position
	var rel: Vector3 = Vector3.ZERO if leg.previous == null else (local - leg.previous) / delta
	leg.previous = local
	var returning := rel.dot(Vector3(travel.x,0,travel.z).normalized()) < -0.12 * speed
	var supported: bool = clip in ["walk","jog","idle"] and (returning or clip == "idle" or (clip == "walk" and (rel.y < -0.08 or leg.pivot != "")))
	var eligible: bool = supported and low < (0.046 if leg.pivot != "" else 0.026)
	var pivot: String = "ball" if leg.pivot == "ball" or ball.y < base + 0.027 else "foot"
	if eligible:
		if leg.pivot != pivot:
			leg.anchor = (ball if pivot == "ball" else heel) + leg.shift
			leg.pivot = pivot
		var shift: Vector3 = leg.anchor - (ball if pivot == "ball" else heel)
		shift.y = 0
		if shift.length() > 0.16:
			eligible = false
		else:
			leg.shift = shift
	if not eligible:
		leg.pivot = ""
		if predictive and leg.forecast:
			leg.shift -= leg.preview_shift
		leg.shift = leg.shift.move_toward(Vector3.ZERO,delta * 1.25)
	leg.preview_shift = Vector3.ZERO
	leg.phase = ("toe" if pivot == "ball" else "heel") if eligible else "swing"
	var h := heel + Vector3(leg.shift)
	var b := ball + Vector3(leg.shift)
	var ground := maxf(floor_y(h) - h.y,floor_y(b) - b.y)
	# Near a riser, a reach-limited ankle can land on the opposite tread.
	var edge := Vector3(travel.x,0,travel.z).normalized() * 0.085
	if clip == "walk":
		for side in [edge,-edge]:
			var nearby := maxf(floor_y(h+side)-h.y,floor_y(b+side)-b.y)
			if nearby > ground + 0.065:
				ground = nearby
	if not is_finite(ground) or ground < -0.40 or ground > 0.41:
		ground = 0.0
		leg.pivot = ""
		leg.phase = "free"
		leg.shift = Vector3.ZERO
	var lift := ground if eligible else maxf(ground,0.0)
	if absf(ground + low) < 0.012:
		# Allow the authored heel roll on level ground.
		lift = maxf(ground,0.0)
	# Anticipate the edge of a higher tread during the swing.
	if not eligible and clip == "walk" and speed > 0:
		var ahead := floor_y(b + Vector3(travel.x,0,travel.z).normalized() * 0.12) - b.y
		if ahead > 0 and ahead < 0.39:
			lift = maxf(lift,ahead + 0.018)
	if predictive and not eligible:
		var before: Vector3 = leg.shift
		lift = preview.prepare(leg,heel,ball,lift,clip)
		leg.preview_shift = leg.shift - before
	leg.lift = move_toward(leg.lift,lift,delta * 3.8)
	leg.target = ankle + Vector3(leg.shift) + Vector3.UP * float(leg.lift)
	var hip := point(leg.thigh)
	var knee := point(leg.calf)
	leg.reach = hip.distance_to(knee) + knee.distance_to(ankle) - 0.002


# On a supported stop, finish the more elevated foot first. Capture
# relative positions before the clip or the old IK solve is restored.
func begin_stop():
	from_feet.clear()
	for leg in legs:
		from_feet.append(point(leg.foot)-actor.global_position)
	first_swing = 0 if from_feet[0].y>from_feet[1].y else 1
	settling = 0.44

func recover(leg: Dictionary, index: int):
	var t := 0.44-settling
	var start := from_feet[index]
	var goal: Vector3 = leg.target-actor.global_position
	var distance := (goal-start).slide(Vector3.UP).length()
	var phase := clampf((t-(0.0 if index==first_swing else 0.20))/0.24,0,1)
	var arc := sin(phase*PI)*minf(0.085,distance*0.35)
	leg.target = actor.global_position+start.lerp(goal,smoothstep(0,1,phase))+Vector3.UP*arc

func apply(clip: String, grounded: bool, delta: float, travel: Vector3, player: AnimationPlayer):
	if not grounded or clip not in ["walk","jog","idle"]:
		clear()
		return
	if predictive:
		preview.begin(clip,delta,travel,player)
		if preview.cancelled:
			for leg in legs:
				leg.pivot = ""
				leg.shift = Vector3.ZERO
				leg.previous = null
	if last_clip != clip:
		for leg in legs:
			leg.pivot = ""
			leg.previous = null
	last_clip = clip
	saved[pelvis] = sk.get_bone_pose_position(pelvis)
	if clip!="idle":
		settling = 0.0
	settling = maxf(0,settling-delta)
	var lean := Vector3.ZERO
	var need := 0.0
	for leg in legs:
		for i in [leg.thigh,leg.calf,leg.foot]:
			saved[i] = sk.get_bone_pose_rotation(i)
		plan(leg,clip,delta,travel)
		if settling>0:
			recover(leg,0 if leg.offset==0.0 else 1)
	if balance and balance.enabled and clip=="idle":
		lean = balance.solve(self,delta)
	for leg in legs:
		var v := point(leg.thigh) + lean - Vector3(leg.target)
		var reach: float = leg.reach
		need = maxf(need,v.y - sqrt(maxf(0,reach*reach - v.x*v.x - v.z*v.z)))
	drop = move_toward(drop,minf(need,0.14),delta * 1.4)
	var parent := sk.get_bone_global_pose(sk.get_bone_parent(pelvis))
	var transfer := preview.lean(legs,delta) if predictive else Vector3.ZERO
	var desired := Vector3.DOWN * drop + transfer + lean
	if (policy == 1 or policy == 2 or policy == 4) and predictive:
		desired += options.update(self,policy,desired,delta)
	elif options.valid:
		options.reset()
	var local := (sk.global_transform.basis * parent.basis).inverse() * desired
	sk.set_bone_pose_position(pelvis,sk.get_bone_pose_position(pelvis) + local)
	for leg in legs:
		solve(leg)
	if balance and balance.enabled and clip=="idle" and balance.has_method("finish"):
		balance.finish(self)
	if policy == 3 and predictive:
		# The reversal chord is twice the current root-relative ankle radius.
		var a := (point(legs[0].foot)-actor.global_position).slide(Vector3.UP)
		var b := (point(legs[1].foot)-actor.global_position).slide(Vector3.UP)
		radius_reserve = exp(-2.0*sqrt(0.5*(a.length_squared()+b.length_squared()))/0.60)


func rotate_bone(i: int, global_basis: Basis):
	var parent := sk.get_bone_global_pose(sk.get_bone_parent(i)).basis
	sk.set_bone_pose_rotation(i,(parent.inverse()*global_basis).orthonormalized().get_rotation_quaternion())


func aim(i: int, child: int, target: Vector3):
	var origin := sk.get_bone_global_pose(i).origin
	var from := sk.get_bone_global_pose(child).origin - origin
	var to := sk.to_local(target) - origin
	rotate_bone(i,Basis(Quaternion(from.normalized(),to.normalized())) * sk.get_bone_global_pose(i).basis)


func solve(leg: Dictionary):
	var hip := point(leg.thigh)
	var knee := point(leg.calf)
	var ankle := point(leg.foot)
	var foot_basis := sk.get_bone_global_pose(leg.foot).basis
	var upper := hip.distance_to(knee)
	var lower := knee.distance_to(ankle)
	var ray := Vector3(leg.target) - hip
	var axis := ray.normalized()
	var distance := clampf(ray.length(),absf(upper-lower)+0.002,leg.reach)
	var along := (upper*upper - lower*lower + distance*distance)/(2*distance)
	var bend := (knee-hip).slide((ankle-hip).normalized()).slide(axis)
	var forward := sk.global_transform.basis.z.normalized().slide(axis)
	if bend.length() < 0.012 or bend.dot(forward) < 0:
		bend = forward
	var joint := hip + axis*along + bend.normalized()*sqrt(maxf(0,upper*upper-along*along))
	aim(leg.thigh,leg.calf,joint)
	aim(leg.calf,leg.foot,hip+axis*distance)
	rotate_bone(leg.foot,foot_basis)
	leg.error = point(leg.foot).distance_to(leg.target)


func evaluate_now():
	options.inspect_pose(self)
