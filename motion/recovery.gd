extends RefCounted

# Forward capture error in metres, at the project's 60 Hz physics tick.
# Equivalent support offsets and disruption costs are game tuning values.
const CAP := [0.060,0.045,0.032,0.024,0.190,0.320]
const DELAY := [0,3,4,6,15,9]
const COST := [1,3,4,5,18,28]
const PART := ["Ankle","Hip","Spine","Arms","Step","Brace"]
const K := 3.4/60.0
const LIMIT := 0.33
const GOAL := 0.005
const ORIGIN := Vector3(0,0.002,-55)
const MODES := ["Tap","Nudge","Push","Surge","Stumble","Shove","Same + rail","Overload + rail"]
const KICKS := [0.04,0.082,0.12,0.14,0.18,0.22,0.22,0.30]
const POLICIES := ["Passive","Ankle","Hip added","Spine added","Arms added","Step added","Adaptive"]
const FALL := 64
var mode := 4
var policy := 6
var hero
var floor_body
var rail
var enabled := false
var tick := -30
var error := 0.0
var mask := 0
var state := "Ready"
var feet := PackedVector3Array()
var cache := []
var hand := false
var landed := false
var contact_error := -1.0
var plan_us := 0
var sway := 0.0
var effort := 0.0
var fall_tick := -1
var joints := []
var spine: int

func capacity(bits: int,i: int) -> float:
	var total := 0.0
	for j in 6:
		if bits & (1<<j) and i>=DELAY[j]:
			total += CAP[j]
	return total

func _init():
	# Invert x' = max((1-2K)x, (1+K)x-K*capacity) from the terminal
	# tolerance. This gives the exact largest starting error for each mask.
	for bits in 64:
		var bound := GOAL
		for i in range(59,-1,-1):
			bound = minf(LIMIT,minf(bound/(1-2*K),(bound+K*capacity(bits,i))/(1+K)))
		var cost := 0
		for j in 6:
			if bits & (1<<j): cost += COST[j]
		cache.append([cost,bits,bound])
	cache.sort_custom(func(a,b):return a[0]<b[0] or (a[0]==b[0] and a[1]<b[1]))

func choose(x: float,allowed: int) -> int:
	for choice in cache:
		if (choice[1] & allowed)==choice[1] and x<=choice[2]:
			return choice[1]
	return FALL

func describe(bits: int) -> String:
	if bits==FALL: return "Drop"
	if not bits: return "Passive"
	var names := PackedStringArray()
	for i in 6:
		if bits & (1<<i): names.append(PART[i])
	return "+".join(names)

func setup(lab):
	hero = lab.walker
	hero.skin.stance.balance = self
	var sk = hero.skin.stance.sk
	spine = sk.find_bone("spine_01")
	for side in ["l","r"]:
		joints.append([sk.find_bone("upperarm_"+side),sk.find_bone("lowerarm_"+side),sk.find_bone("hand_"+side)])
	floor_body = lab._box(Vector3(10,0.2,6),Vector3(0,-0.1,-55),Color("304964"))
	rail = lab._box(Vector3(0.06,0.06,1.6),Vector3(0.42,1.14,-55),Color("ffad52"))

func reset():
	hero.reset(ORIGIN)
	rail.visible = mode>=6
	rail.collision_layer = 1 if rail.visible else 0
	enabled = true
	tick = -30
	error = 0
	mask = 0
	state = "Ready"
	feet.clear()
	hand = false
	landed = false
	contact_error = -1
	plan_us = 0
	sway = 0
	effort = 0
	fall_tick = -1

func close():
	hero.skin.stance.balance = null
	floor_body.free()
	rail.free()

func step(axis: Vector2,jump: bool,dt: float):
	if jump or not axis.is_zero_approx() or not hero.skin.assisted:
		enabled = false
		state = "Free"
		feet.clear()
		hand = false
		landed = false
		mask = 0
		error = 0
	hero.drive(axis,jump,dt)

func solve(s,_dt: float) -> Vector3:
	tick += 1
	if tick<0: return Vector3.ZERO
	if tick==0:
		for leg in s.legs: feet.append(leg.target)
		error = KICKS[mode]
		var start := Time.get_ticks_usec()
		var allowed := ((1<<policy)-1) & (63 if rail.visible else 31)
		mask = choose(error,allowed)
		plan_us = Time.get_ticks_usec()-start
		state = describe(mask)
		if mask==FALL: fall_tick = tick
	var drop := smoothstep(0,28,tick-fall_tick) if fall_tick>=0 else 0.0
	var swing := smoothstep(0,15,tick) if mask&16 else 0.0
	var goal := Vector3(0.31,feet[1].y,feet[1].z)
	s.legs[0].target = feet[0]
	s.legs[1].target = feet[1].lerp(goal,swing)+Vector3.UP*0.095*sin(PI*swing)
	effort = minf(1,error/0.06)*smoothstep(0,7,tick)*(1-drop)
	sway = lerpf(sway,minf(error,0.13)*(1-drop),0.18)
	var shift := sway + 0.055*swing - (0.056*effort if mask&2 else 0.0)
	return Vector3(shift-0.085*drop,-0.31*drop,0)

func pitch(s,bone: int,angle: float):
	var sk = s.sk
	s.saved[bone] = sk.get_bone_pose_rotation(bone)
	var axis: Vector3 = sk.global_transform.basis.inverse()*Vector3.BACK
	s.rotate_bone(bone,Basis(axis.normalized(),angle)*sk.get_bone_global_pose(bone).basis)

func reach(s,a,target: Vector3):
	var shoulder: Vector3 = s.point(a[0])
	var u: float = shoulder.distance_to(s.point(a[1]))
	var v: float = s.point(a[1]).distance_to(s.point(a[2]))
	var dir := (target-shoulder).normalized()
	var d := clampf(target.distance_to(shoulder),absf(u-v)+0.002,u+v-0.002)
	var along := (u*u-v*v+d*d)/(2*d)
	var pole := (Vector3.DOWN+Vector3.LEFT*0.35).slide(dir).normalized()
	for j in 2: s.saved[a[j]] = s.sk.get_bone_pose_rotation(a[j])
	s.aim(a[0],a[1],shoulder+dir*along+pole*sqrt(maxf(0,u*u-along*along)))
	s.aim(a[1],a[2],shoulder+dir*d)

func finish(s):
	if tick<0: return
	var drop := smoothstep(0,28,tick-fall_tick) if fall_tick>=0 else 0.0
	var angle := -sway*1.3-0.72*drop
	if mask&4: angle += 0.34*effort
	pitch(s,spine,angle)
	for a in joints:
		if mask&32 and a==joints[0]:
			var goal: Vector3 = rail.global_position+Vector3(-0.03,0,-0.18)
			var blend := smoothstep(0,9,tick)*(1-smoothstep(60,78,tick))
			reach(s,a,s.point(a[2]).lerp(goal,blend))
			contact_error = s.point(a[2]).distance_to(goal)
			hand = rail.visible and contact_error<0.008 and tick>=9 and tick<60
		elif mask&8 or mask==FALL:
			pitch(s,a[0],1.25*effort+0.52*drop)
	landed = bool(mask&16) and tick>=15 and s.legs[1].error<0.008
	if mask==FALL: return
	var active := mask
	if not hand: active &= ~32
	if not landed: active &= ~16
	var control := minf(capacity(active,tick),3*error)
	error += K*(error-control)
	if error>LIMIT or (tick==59 and error>GOAL):
		fall_tick = tick
		mask = FALL
		state = "Missed support / drop"
		hand = false
		landed = false
	elif tick>=59: state = "Recovered"
