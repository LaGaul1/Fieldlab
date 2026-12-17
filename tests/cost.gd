extends SceneTree

# Headless, synchronous CPU-side wall time of body.drive only. No rendering,
# physics-server frame advance, setup, input generation, file I/O or HUD in timer.
# Two balanced Latin squares, with the second in reverse serial order.
# Every mode occupies each slot twice and follows each other mode twice.
const DT := 1.0 / 60.0
const TICKS := 480
const ORDERS := [
	[0, 1, 4, 2, 3],
	[1, 2, 0, 3, 4],
	[2, 3, 1, 4, 0],
	[3, 4, 2, 0, 1],
	[4, 0, 3, 1, 2],
	[3, 2, 4, 1, 0],
	[4, 3, 0, 2, 1],
	[0, 4, 1, 3, 2],
	[1, 0, 2, 4, 3],
	[2, 1, 3, 0, 4]
]
const CASES := ["flat","stairs","turns"]
const MODES := ["baseline","economical","full","radius","direct"]
var failed := false
var records := []


func _initialize():
	run.call_deferred()


func run():
	var args := OS.get_cmdline_user_args()
	var quick := args.has("--quick")
	var path := "user://cost.csv"
	for arg in args:
		if arg != "--quick":
			path = arg
	var lab = preload("res://lab.tscn").instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab.set_step_count(8)
	lab._box(Vector3(16,0.2,12),Vector3(0,-0.1,15),Color.WHITE)
	await physics_frame
	await physics_frame
	var body = lab.walker
	body.skin.assisted = true
	body.skin.stance.predictive = true
	var starts := [Vector3(-4.8,0.002,15),lab.START,Vector3(0,0.002,15)]
	var scripts := []
	var paths := []
	for s in CASES.size():
		var inputs := PackedVector2Array()
		for tick in TICKS:
			# Same nominal 1 m/s in each course. 90 and 180 degree turns.
			var direction := Vector2.RIGHT
			if s == 2:
				var phases := [Vector2.RIGHT,Vector2.UP,Vector2.DOWN,Vector2.LEFT,
						Vector2.DOWN,Vector2.RIGHT,Vector2.LEFT,Vector2.UP]
				direction = phases[tick / 60]
			inputs.append(direction / body.SPEED)
		scripts.append(inputs)
		paths.append(PackedVector3Array())

	# Build exact reference paths while warming all modes. Keep the same
	# number of simulated ticks in each block, including the entry transition.
	var count := 90 if quick else TICKS
	for s in CASES.size():
		for policy in MODES.size():
			var warm := block(body, starts[s], scripts[s], count, policy)
			if policy == 0:
				paths[s] = warm.path
			check(warm.path == paths[s],"Path mismatch during warm-up")
		if not quick:
			var goals := [Vector3(3.2,0,15),Vector3(3.2,2.4,0),Vector3(0,0,15)]
			check(paths[s][-1].distance_to(goals[s])<0.01,"Course endpoint "+CASES[s])

	var rounds := 1 if quick else ORDERS.size()
	for r in rounds:
		for offset in CASES.size():
			var s := (offset+r) % CASES.size()
			for policy in ORDERS[r]:
				var row := block(body,starts[s],scripts[s],count,policy)
				check(row.path == paths[s],"Path mismatch at %s / %d" % [CASES[s],policy])
				row.erase("path")
				row.scenario = CASES[s]
				row.round_id = r
				row.policy = policy
				records.append(row)
	if failed:
		quit(1)
		return
	if quick:
		for policy in MODES.size():
			summary(null,"balanced",policy)
		if not failed:
			print("PASS benchmark smoke test. Use the full run to measure timing.")
		quit(int(failed))
		return
	var file := FileAccess.open(path,FileAccess.WRITE)
	if file == null:
		push_error("Cannot write " + path)
		quit(1)
		return
	file.store_line("scenario,policy,blocks,ticks,median_block_us_per_tick,p50_tick_us,p95_tick_us,paired_delta_us_per_tick,paired_delta_pct,median_frame_share_pct,forecasts_per_tick,branches_per_tick,rays_per_tick,candidates_per_tick")
	print(Engine.get_version_info().string,"  ",OS.get_name(),"  ",OS.get_processor_name())
	print("Times in microseconds. Elapsed wall time per body.drive at 60 Hz, one actor.")
	for scenario in CASES + ["balanced"]:
		for policy in MODES.size():
			summary(file,scenario,policy)
	file.close()
	print("Cost report ",ProjectSettings.globalize_path(path))
	quit(int(failed))


func block(body,start: Vector3,inputs: PackedVector2Array,n: int,policy: int) -> Dictionary:
	body.skin.stance.policy = policy
	body.reset(start)
	var stats = body.skin.stance.options
	var evaluations: int = stats.evaluations
	var queries: int = stats.rays
	var searches: int = stats.searches
	var samples := PackedInt64Array()
	var trajectory := PackedVector3Array()
	samples.resize(n)
	trajectory.resize(n)
	var total := 0
	for i in n:
		var axis := inputs[i]
		var begin := Time.get_ticks_usec()
		body.drive(axis,false,DT)
		var us := Time.get_ticks_usec()-begin
		samples[i] = us
		total += us
		trajectory[i] = body.position
	check(body.skin.stance.policy == policy,"Unexpected policy after reset")
	return {"samples":samples,"path":trajectory,"mean_us":float(total)/n,
		"forecasts":stats.evaluations-evaluations,"rays":stats.rays-queries,
		"candidates":stats.searches-searches}


func median(values: Array) -> float:
	values.sort()
	return 0.5*(values[(values.size()-1) >> 1]+values[values.size() >> 1])


func summary(file: FileAccess,scenario: String,policy: int):
	var samples := PackedInt64Array()
	var means := []
	var deltas := []
	var percentages := []
	var forecasts := 0
	var rays := 0
	var candidates := 0
	for row in records:
		if row.policy != policy or (scenario != "balanced" and row.scenario != scenario):
			continue
		samples.append_array(row.samples)
		means.append(row.mean_us)
		forecasts += row.forecasts
		rays += row.rays
		candidates += row.candidates
		for reference in records:
			if reference.policy == 0 and reference.scenario == row.scenario and reference.round_id == row.round_id:
				deltas.append(row.mean_us-reference.mean_us)
				percentages.append(100.0*(row.mean_us/reference.mean_us-1.0))
				break
	check(deltas.size()==means.size(),"Unpaired timing block")
	if policy in [1,2,4]:
		check(forecasts>0,"No forecasts during "+scenario+" / "+MODES[policy])
	samples.sort()
	var n := samples.size()
	var block_us := median(means)
	var p50 := 0.5*(samples[(n-1) >> 1]+samples[n >> 1])
	var p95 := samples[ceili(0.95*n)-1]
	var rate := 1.0/n
	var line := "%s,%s,%d,%d,%.3f,%.1f,%d,%.3f,%.2f,%.3f,%.4f,%.4f,%.4f,%.4f" % [
		scenario,MODES[policy],means.size(),n,block_us,p50,p95,median(deltas),
		median(percentages),100.0*block_us/(DT*1e6),forecasts*rate,6*forecasts*rate,rays*rate,candidates*rate]
	if file != null:
		file.store_line(line)
		print(line)


func check(ok: bool,why: String):
	if not ok and not failed:
		push_error(why)
		failed = true
