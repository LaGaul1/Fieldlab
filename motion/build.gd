extends SceneTree

# Offline import. Keep source bundles outside res:// so the editor doesn't
# import all of the research material on every clean checkout.
const STATES := {
	"idle": "Idle_Loop", "walk": "Walk_Loop", "jog": "Jog_Fwd_Loop",
	"takeoff": "Jump_Start", "air": "Jump_Loop", "land": "Jump_Land"
}
var rows := []
var failed := false


func _initialize():
	run.call_deferred()


func run():
	var args := OS.get_cmdline_user_args()
	if args.size() != 1:
		push_error("Pass the MotionSources directory after --")
		quit(1)
		return
	for pack in ["Quaternius", "KinemIQ", "KayKit"]:
		var folder := args[0].path_join(pack)
		var files := DirAccess.get_files_at(folder)
		if files.is_empty():
			push_error("Missing pack " + pack)
			quit(1)
			return
		for file in files:
			if file.ends_with(".glb") and file != "KinemIQ_Mannequin.glb":
				inspect_pack(pack, folder.path_join(file))
	if failed or rows.size() != 217:
		push_error("Unexpected import results: %d records" % rows.size())
		quit(1)
		return
	var out := FileAccess.open("res://motion/catalog.csv", FileAccess.WRITE)
	out.store_csv_line(["pack","file","clip","seconds","tracks","bones","role","max_end_angle_deg","max_end_delta_m","sha256"])
	for row in rows:
		out.store_csv_line(row)
	print("Catalogued ", rows.size(), " clips including poses and variants")
	quit()


func inspect_pack(pack: String, path: String):
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	if doc.append_from_file(path, state) != OK:
		failed = true
		return
	var scene := doc.generate_scene(state)
	root.add_child(scene)
	var skeletons := scene.find_children("*","Skeleton3D",true,false)
	var players := scene.find_children("*","AnimationPlayer",true,false)
	if players.size() != 1:
		failed = true
		print("No single player: ", path)
		scene.free()
		return
	var player: AnimationPlayer = players[0]
	var bones: int = 0 if skeletons.is_empty() else skeletons[0].get_bone_count()
	var digest := FileAccess.get_sha256(path)
	for clip in player.get_animation_list():
		var anim := player.get_animation(clip)
		var angle := 0.0
		var gap := 0.0
		for i in anim.get_track_count():
			var last := anim.track_get_key_count(i) - 1
			if last < 0:
				continue
			var a = anim.track_get_key_value(i,0)
			var b = anim.track_get_key_value(i,last)
			match anim.track_get_type(i):
				Animation.TYPE_ROTATION_3D:
					angle = maxf(angle, rad_to_deg(a.angle_to(b)))
				Animation.TYPE_POSITION_3D:
					gap = maxf(gap, a.distance_to(b))
		var role: String = "reserve"
		if pack == "KayKit":
			role = {"Walking_Backwards":"kay/back","Running_Strafe_Left":"kay/left","Running_Strafe_Right":"kay/right","T-Pose":"reference"}.get(clip,"reserve")
		if clip == "A_TPose":
			role = "reference"
		if pack == "Quaternius" and clip in STATES.values():
			role = STATES.find_key(clip)
		rows.append([pack,path.get_file(),clip,"%.4f" % anim.length,str(anim.get_track_count()),str(bones),role,"%.3f" % angle,"%.5f" % gap,digest])
	if pack == "Quaternius":
		var lib := player.get_animation_library("")
		for clip in lib.get_animation_list():
			if clip not in STATES.values():
				lib.remove_animation(clip)
		for role in STATES:
			var name: String = STATES[role]
			var anim := lib.get_animation(name)
			anim.loop_mode = Animation.LOOP_LINEAR if role in ["idle","walk","jog","air"] else Animation.LOOP_NONE
			lib.rename_animation(name,role)
		var packed := PackedScene.new()
		if packed.pack(scene) != OK or ResourceSaver.save(packed,"res://motion/actor.scn",ResourceSaver.FLAG_COMPRESS) != OK:
			failed = true
	scene.free()
