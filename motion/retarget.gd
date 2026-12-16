extends SceneTree

# Both source and target have +Z forward, +Y up and a T rest pose.
# Preserve global rest-relative motion, then solve local rotations in
# parent order. Extra spine and shoulder bones inherit from their parent.
const CLIPS := {"back":"Walking_Backwards","left":"Running_Strafe_Left","right":"Running_Strafe_Right"}


func _initialize():
	run.call_deferred()


func run():
	var args := OS.get_cmdline_user_args()
	if args.size() != 1:
		quit(1)
		return
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	if doc.append_from_file(args[0].path_join("KayKit/Rig_Medium_MovementAdvanced.glb"),state) != OK:
		quit(1)
		return
	var src := doc.generate_scene(state)
	var dst := preload("res://motion/actor.scn").instantiate()
	root.add_child(src)
	root.add_child(dst)
	var source: Skeleton3D = src.find_children("*","Skeleton3D",true,false)[0]
	var target: Skeleton3D = dst.get_node("Armature/Skeleton3D")
	var player: AnimationPlayer = src.find_children("*","AnimationPlayer",true,false)[0]
	var mapping := {"pelvis":"hips","spine_01":"spine","spine_03":"chest","Head":"head"}
	var sides := {"thigh":"upperleg","calf":"lowerleg","foot":"foot","ball":"toes",
		"upperarm":"upperarm","lowerarm":"lowerarm","hand":"hand"}
	for side in ["l","r"]:
		for bone in sides:
			mapping[bone + "_" + side] = sides[bone] + "." + side
	var ids := {}
	for name in mapping:
		if target.find_bone(name) < 0 or source.find_bone(mapping[name]) < 0:
			push_error("Bone missing: " + name)
			quit(1)
			return
		ids[target.find_bone(name)] = source.find_bone(mapping[name])
	var library := AnimationLibrary.new()
	for role in CLIPS:
		player.play(CLIPS[role])
		var anim := Animation.new()
		anim.length = player.get_animation(CLIPS[role]).length
		anim.loop_mode = Animation.LOOP_LINEAR
		var tracks := {}
		for i in ids:
			var track := anim.add_track(Animation.TYPE_ROTATION_3D)
			anim.track_set_path(track,"Armature/Skeleton3D:" + target.get_bone_name(i))
			tracks[i] = track
		var height := anim.add_track(Animation.TYPE_POSITION_3D)
		anim.track_set_path(height,"Armature/Skeleton3D:pelvis")
		var frames := roundi(anim.length * 30)
		for frame in range(frames + 1):
			var time := anim.length * frame / frames
			player.seek(time,true)
			target.reset_bone_poses()
			for i in target.get_bone_count():
				if not ids.has(i):
					continue
				var j: int = ids[i]
				var change := source.get_bone_global_pose(j).basis * source.get_bone_global_rest(j).basis.inverse()
				var parent := target.get_bone_global_pose(target.get_bone_parent(i)).basis
				var local := parent.inverse() * change * target.get_bone_global_rest(i).basis
				var rotation := local.orthonormalized().get_rotation_quaternion()
				target.set_bone_pose_rotation(i,rotation)
				anim.rotation_track_insert_key(tracks[i],time,rotation)
			# Estimate the supporting sole on flat ground from rest offsets.
			var offset := INF
			for bone in ["foot_l","foot_r","ball_l","ball_r"]:
				var i := target.find_bone(bone)
				offset = minf(offset,target.get_bone_global_pose(i).origin.y - target.get_bone_global_rest(i).origin.y)
			var pelvis := target.get_bone_rest(target.find_bone("pelvis")).origin
			anim.position_track_insert_key(height,time,pelvis - target.get_bone_global_rest(target.find_bone("root")).basis.inverse() * Vector3.UP * offset)
		library.add_animation(role,anim)
		print(role, " : ", frames, " intervals, ", tracks.size(), " mapped bones")
	var err := ResourceSaver.save(library,"res://motion/lateral.tres")
	quit(int(err != OK))
