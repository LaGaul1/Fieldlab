extends RefCounted

# Two equal-speed walkers. A owns priority. B yields if their future paths
# intersect, then resumes as soon as its intended velocity would be clear.
const ANGLES := [45,90,135]
const SPEED := 1.6
var index := 1
var origin := Vector3.ZERO
var yielding := false
var paused := 0
var closest := INF
var complete := false
var forecast := true

func heading() -> Vector2:
	return Vector2.RIGHT.rotated(deg_to_rad(ANGLES[index]))

func start(p):
	origin = p.START
	p.player_body.reset(origin+Vector3(-3.6,0,3.6))
	var h := heading()
	p.actors[0].reset(origin-Vector3.RIGHT*3)
	p.actors[1].reset(origin-Vector3(h.x,0,h.y)*3)
	for b in p.actors:
		b.deck = null
		b.detail = 1
	yielding = false
	paused = 0
	closest = INF
	complete = false

func step(p,dt: float):
	var a = p.actors[0]
	var b = p.actors[1]
	var x: Vector3 = a.position-origin
	var y: Vector3 = b.position-origin
	var h := heading()
	var done_a := x.x>=3.0
	var done_b := Vector2(y.x,y.z).dot(h)>=3.0
	var va := Vector2.ZERO if done_a else Vector2.RIGHT*SPEED
	var vb := Vector2.ZERO if done_b else h*SPEED
	var r := Vector2(y.x-x.x,y.z-x.z)
	var v := vb-va
	var t := clampf(-r.dot(v)/maxf(v.length_squared(),0.001),0,1.1)
	yielding = forecast and t>0 and (r+v*t).length()<(0.82 if yielding else 0.72)
	if yielding: paused += 1
	a.drive(va/a.SPEED,false,dt)
	a.force_update_transform()
	b.drive(Vector2.ZERO if yielding else vb/b.SPEED,false,dt)
	b.force_update_transform()
	closest = minf(closest,a.position.distance_to(b.position))
	complete = done_a and done_b
