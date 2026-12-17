extends RefCounted

# Quiet stance on two coplanar surfaces. Track each ankle in its own
# contact frame. All distances are in metres and all times in seconds.
const LOOK := 0.18
const FLIGHT := 0.27
const SHIFT := 0.055
const STEP := 0.012
const HALF := Vector2(0.105,0.052)
const NAMES := ["Hold only","Shift only","Shift + step"]
var policy := 2
var enabled := false
var supports := []
var anchors := PackedVector3Array()
var home := PackedVector3Array()
var speed := 0.0
var acceleration := 0.0
var offset := Vector3.ZERO
var state := "Free"
var reserve := 0.0
var margin := 0.0
var reach := 0.0
var fixed_load := 0.5
var flight := 0.0
var lift_point := Vector3.ZERO
var risk_time := 0.0
var sustained := true
var supported_margin := 0.0
var steps := 0
var demand := Vector2.ZERO
var fixed := Vector3.ZERO
var moving := Vector3.ZERO
var reason := "none"

var armed := false

func clear():
	supports.clear()
	anchors.clear()
	home.clear()
	state = "Free"
	offset = Vector3.ZERO
	flight = 0
	fixed_load = 0.5
	risk_time = 0
	armed = false
	reason = "none"

func ground(b,p: Vector3):
	var q := PhysicsRayQueryParameters3D.create(p+Vector3.UP*0.26,p-Vector3.UP*0.32)
	q.exclude = [b.get_rid()]
	var h: Dictionary = b.get_world_3d().direct_space_state.intersect_ray(q)
	return h.get("collider")

func acquire(s) -> bool:
	var base: Vector3 = s.actor.global_position
	for j in 2:
		var ankle: Vector3 = s.point(s.legs[j].foot)
		var surface = ground(s.actor,ankle)
		if not surface or surface.get_meta("split",-1)!=j:
			clear()
			return false
		# Start in a square stance facing +X, with each ankle under its hip.
		var neutral := Vector3(base.x-0.05,ankle.y,base.z+(-0.125 if j==0 else 0.125))
		if ground(s.actor,neutral)!=surface:
			clear()
			return false
		home.append(neutral)
		supports.append(surface)
		anchors.append(surface.to_local(neutral))
	return true

# Signed clearance from a point to the edges of the convex hull of
# identical axis-aligned sole rectangles. Positive is inside.
func clearance(p: Vector2,a: Vector2,b: Vector2) -> float:
	var r := (p-(a+b)*0.5)
	var span := (b-a)*0.5
	var m := minf(HALF.x+absf(span.x)-absf(r.x),HALF.y+absf(span.y)-absf(r.y))
	var n := span.orthogonal().normalized()
	if not n.is_zero_approx():
		m = minf(m,HALF.dot(n.abs())-absf(r.dot(n)))
	return m

func solve(s,dt: float) -> Vector3:
	if supports.is_empty() and not acquire(s):
		return Vector3.ZERO
	if not is_instance_valid(supports[0]) or not is_instance_valid(supports[1]):
		clear()
		return Vector3.ZERO
	fixed = supports[0].to_global(anchors[0])
	moving = supports[1].to_global(anchors[1])
	if ground(s.actor,fixed)!=supports[0] or ground(s.actor,moving)!=supports[1]:
		clear()
		return Vector3.ZERO

	var ahead := speed*LOOK + clampf(acceleration,-2,2)*LOOK*LOOK*0.5
	var nominal := (home[0]+home[1])*0.5
	var a := Vector2(fixed.x,fixed.z)
	var b := Vector2(moving.x+ahead,moving.z)
	# A fraction of horizontal substrate acceleration is transmitted to
	# the body under the initial equal-load assumption (h*a/g).
	demand = Vector2(nominal.x-0.5*0.85*acceleration/9.81,nominal.z)
	margin = clearance(demand,a,b)
	var hip: Vector3 = s.point(s.legs[1].thigh)
	reach = s.legs[1].reach-(hip+Vector3.DOWN*0.095).distance_to(moving+Vector3.RIGHT*ahead)
	reserve = minf(margin,reach)
	var unloading := 0.0
	if policy>0:
		unloading = smoothstep(SHIFT,STEP,reserve)
	# Short pulses can cross a threshold twice. Accumulate continuous
	# exposure only during double support. A reach emergency bypasses it.
	if reserve<STEP and flight<=0:
		risk_time += dt
	else:
		risk_time = 0
	if policy==2 and reserve<STEP and not armed and flight<=0 and (not sustained or risk_time>=0.10 or reach<=0.0):
		armed = true
		reason = "reach" if reach<margin else "support"
	if armed and reserve>SHIFT:
		armed = false
		reason = "none"
	if armed or flight>0:
		unloading = 1
	# Move the pelvis over the stationary contact before releasing the other.
	var target := (fixed-nominal)*unloading
	target.y = 0
	target.x -= clampf(acceleration*0.008,-0.025,0.025)*(1-unloading) if policy>0 else 0.0
	offset = offset.move_toward(target,dt*0.85)
	fixed_load = clampf(0.5-offset.z/(moving.z-fixed.z),0,1)
	# Re-evaluate the current support region using the applied shift.
	var pressure := Vector2(nominal.x+offset.x-0.85*(1-fixed_load)*acceleration/9.81,nominal.z+offset.z)
	supported_margin = clearance(pressure,a,a if flight>0 else Vector2(moving.x,moving.z))
	state = "Shift" if fixed_load>0.53 or unloading>0.06 else "Stand"
	if armed and flight<=0 and fixed_load>=0.94:
		lift_point = moving
		flight = FLIGHT
		armed = false
		steps += 1
	if flight>0:
		supported_margin = clearance(pressure,a,a)
		state = "Step"
		flight = maxf(0,flight-dt)
		var t := 1-flight/FLIGHT
		var landing := home[1]-Vector3.RIGHT*clampf(speed*0.10,-0.055,0.055)
		var v := Vector3.RIGHT*speed*FLIGHT
		moving = lift_point.lerp(landing,smoothstep(0,1,t))+v*t*(1-t)*(1-2*t)
		moving.y += 0.078*16*t*t*(1-t)*(1-t)
		if flight==0:
			anchors[1] = supports[1].to_local(landing)
			reason = "none"
	for j in 2:
		var leg: Dictionary = s.legs[j]
		leg.pivot = ""
		leg.shift = Vector3.ZERO
		leg.target = fixed if j==0 else moving
		leg.phase = "swing" if j==1 and flight>0 else "plant"
	return offset
