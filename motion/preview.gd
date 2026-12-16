extends RefCounted

# Rolling visual preview. No movement commands, deferred input or queued steps.
const HORIZON := 0.26
var previous := Vector3.ZERO
var heading := Vector3.ZERO
var confidence := 0.0
var velocity := Vector3.ZERO
var cycle := 0.0
var period := 0.0
var cancelled := false
var transfer := Vector3.ZERO
var forecasts := 0
var adjusted := 0


func reset():
	previous = Vector3.ZERO
	velocity = Vector3.ZERO
	heading = Vector3.ZERO
	confidence = 0
	transfer = Vector3.ZERO
	cancelled = false


func begin(clip: String, delta: float, movement: Vector3, player: AnimationPlayer):
	velocity = Vector3(movement.x,0,movement.z) / delta
	heading = velocity.normalized()
	var alignment := previous.normalized().dot(heading)
	cancelled = previous.length() > 0.04 and (alignment < 0.94 or absf(previous.length()-velocity.length()) > 0.35)
	if cancelled or clip == "idle" or velocity.length() < 0.08:
		confidence = 0
	else:
		confidence = minf(1.0,confidence + delta * 10.0) * clampf(alignment,0,1)
	previous = velocity
	cycle = player.current_animation_position / maxf(0.001,player.current_animation_length)
	period = player.current_animation_length / maxf(0.1,player.speed_scale)


func predict(solver, leg: Dictionary, clip: String, heel: Vector3):
	leg.forecast = false
	leg.stride = 0.0
	leg.eta = 0.0
	if confidence <= 0.0 or clip not in ["walk","jog"]:
		return
	# Contact phases from the native clips, half a cycle apart.
	var walk := clip == "walk"
	var phase := fposmod(cycle - float(leg.offset),1.0)
	var eta := fposmod((0.95 if walk else 0.04) - phase,1.0)*period
	if eta > HORIZON:
		return
	var base: Vector3 = solver.sk.global_position
	var side := heading.cross(Vector3.UP)
	var predicted := base + velocity*eta
	var lead := 0.225 if walk else 0.21
	var nominal := predicted + heading*lead + side*(heel-base).dot(side)
	var best := INF
	var target := nominal
	# Prefer a level support patch under both ends of the foot. A shorter
	# step costs less than an equally long extension near the reach limit.
	for bias in [0.0,-0.08,0.08]:
		var candidate := nominal + heading*float(bias)
		var h: float = solver.floor_y(candidate)
		var b: float = solver.floor_y(candidate + heading * 0.17)
		if not is_finite(h) or not is_finite(b) or absf(h-base.y) > 0.37 or absf(h-b)>0.36:
			continue
		var cost := absf(bias) + 2.0 * absf(h-b) + maxf(0,bias)*0.15
		if cost < best:
			best = cost
			target = candidate
			target.y = maxf(h,b)
			leg.stride = bias
	if not is_finite(best):
		return
	leg.forecast = true
	leg.landing = target
	leg.eta = eta
	forecasts += 1
	if leg.stride != 0:
		adjusted += 1


func prepare(leg: Dictionary, heel: Vector3, ball: Vector3, lift: float, clip: String) -> float:
	if not leg.forecast:
		return lift
	var target: Vector3 = leg.landing
	var weight := confidence * smoothstep(0.0,HORIZON,HORIZON-float(leg.eta))
	var height := target.y - minf(heel.y,ball.y)
	if height > 0 and height < 0.38 and clip == "walk":
		lift = maxf(lift,weight * (height + 0.018))
	# Blend into the predicted strike before the anchor takes over.
	if clip == "walk":
		var bias := float(leg.stride) * weight
		var span := minf(0.16*period,HORIZON)
		var t := clampf(1.0 - float(leg.eta)/span,0,1)
		# Cubic swing offset, zero initial velocity. Approach the strike
		# with negative relative velocity to counter the moving controller.
		var ease := 1.55*velocity.length()*span*t*t*(1-t) + 0.018*smoothstep(0,1,t)
		leg.shift += heading*(bias + ease*confidence)
	return lift


func lean(legs: Array,delta: float) -> Vector3:
	var desired := Vector3.ZERO
	for leg in legs:
		if leg.forecast:
			var amount := sin(PI*float(leg.eta)/HORIZON)
			# Bias toward the supporting leg during swing, taper by landing.
			var side := heading.cross(Vector3.UP)
			desired += side * (1.0 if leg.offset == 0.0 else -1.0) * amount * confidence * 0.012
	transfer = transfer.lerp(desired,1.0-exp(-18*delta))
	return transfer
