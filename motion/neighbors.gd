extends RefCounted

# One snapshot for the whole tick. Only the population lab's straight
# X lanes use this shortcut. General motion keeps ordinary body sweeps.
const CELL := 1.2
const GAP := 0.464
var buckets := {}
var slowed := 0
var stops := 0

func begin(actors: Array):
	buckets.clear()
	slowed = 0
	stops = 0
	for b in actors:
		var p: Vector3 = b.global_position
		var key := Vector2i(floori(p.x/CELL),floori(p.z/CELL))
		if not buckets.has(key):
			buckets[key] = []
		buckets[key].append(b)

func limit(b,axis: float,dt: float) -> float:
	var p: Vector3 = b.global_position
	var gap := 0.8
	var sign_x := signf(axis)
	# Include the margin a neighbor could have moved since binning.
	var reach: float = b.SPEED*dt
	var end := p.x+sign_x*gap
	var x0 := floori((minf(p.x,end)-reach)/CELL)
	var x1 := floori((maxf(p.x,end)+reach)/CELL)
	var z0 := floori((p.z-GAP-reach)/CELL)
	var z1 := floori((p.z+GAP+reach)/CELL)
	for z in range(z0,z1+1):
		for x in range(x0,x1+1):
			var group = buckets.get(Vector2i(x,z))
			if group == null:
				continue
			for other in group:
				if other == b:
					continue
				# Read current positions so two actors cannot consume
				# the same free space in one tick.
				var offset: Vector3 = other.global_position-p
				var ahead := offset.x*sign_x
				if ahead>0 and absf(offset.z)<GAP and absf(offset.y)<1.704:
					gap = minf(gap,ahead)
	if gap>=0.8:
		return axis
	var free := maxf(0,gap-GAP)
	var speed := minf(absf(axis),minf(free/reach,free*3.0))
	if free<0.005:
		speed = 0
		stops += 1
	if speed<absf(axis):
		slowed += 1
	return speed*sign_x
