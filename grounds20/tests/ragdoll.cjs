'use strict'
// Run node tests/ragdoll.cjs [--save]. No renderer or wall clock.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {Trial,defaultConfig}=require('./env.cjs')
const HZ=120,seconds=t=>(t/HZ).toFixed(3),mm=x=>(x*1000).toFixed(2)
const joints=['Hip','Chest','Head',...['L','R'].flatMap(s=>
  ['hip','knee','ankle','toe','shoulder','elbow','wrist'].map(k=>s+' '+k))]
function points(p){
  const a=[p.hip,p.chest,p.head]
  for(const limb of [p.L,p.R])a.push(limb.hip,limb.knee,limb.ankle,limb.toe,limb.shoulder,limb.elbow,limb.wrist)
  return a.map(v=>[v.x,v.y,v.z])
}
function trial(station,options){
  const cfg=defaultConfig(station),manual=station==='flat'
  const rag=Object.assign(cfg.ragdoll,options)
  if(manual){cfg.mode='manual';cfg.knock.auto=false}
  const t=new Trial(cfg),label=station+' '+JSON.stringify(rag)
  const trace=createHash('sha256'),motion=createHash('sha256')
  const q={...rag,stretch:0,depth:0,sole:0,peak:0,first:'',parts:new Set(),hits:[],events:[]}
  let prev=points(t.frame.pose),sumSq=0,n=0
  function step(cmd){
    const f=t.step(cmd),at=label+' tick '+f.tick,p=points(f.pose),r=f.rag
    assert(f.tick<=HZ*(manual?16:32),at+' timeout')
    assert(p.every(v=>v.every(Number.isFinite))&&Number.isFinite(f.root.x+f.root.y+f.root.z+f.speed),at+' invalid pose')
    trace.update(JSON.stringify([f.tick,f.state,f.fallEvent,f.fall,f.rag,f.pose,f.root,f.velocity,f.contacts,f.impact,f.effects]))
    motion.update(JSON.stringify(p))
    if(f.effects.pendulum&&f.effects.hits){
      const {pendulum,ix,iy,iz,hitX,hitY,hitZ,hitPart,impulse,effectiveMass}=f.effects
      assert([hitX,hitY,hitZ,ix,iy,iz,impulse,effectiveMass].every(Number.isFinite)&&impulse>0,at+' invalid pendulum hit')
      assert.equal(f.impact?.impulse,impulse,at+' inconsistent impulse')
      q.hits.push({tick:f.tick,bob:pendulum,part:hitPart,point:[hitX,hitY,hitZ],dv:[ix,iy,iz],
        impulse,effectiveMass,reaction:f.impact.reaction,knockdown:f.fallEvent==='Knockdown'})
    }
    if(f.fallEvent){
      q.events.push(f.fallEvent)
      if(f.fallEvent==='Knockdown')q.begin??=f.tick
      if(f.fallEvent==='Down')q.down??=f.tick
      if(f.fallEvent==='Rising')q.rise??=f.tick
      if(f.fallEvent==='Get up')q.up??=f.tick
    }
    if(rag.mode==='Classic'||!f.fall)assert(!r,at+' unexpected physical diagnostics')
    else{
      assert(r&&r.mode===rag.mode,at+' missing physical diagnostics')
      assert(['Front','Back','Side'].includes(r.orientation),at+' invalid orientation')
      assert([r.stretch,r.depth,r.speed].every(v=>Number.isFinite(v)&&v>=0),at+' invalid solver metrics')
      assert(Array.isArray(r.contacts)&&r.contacts.every(v=>typeof v==='string'),at+' contacts')
      assert.equal(r.substeps,rag.substeps,at+' wrong step count')
      if(f.state!=='Rising'){
        q.stretch=Math.max(q.stretch,r.stretch)
        q.depth=Math.max(q.depth,r.depth)
        q.sole=Math.max(q.sole,...f.contacts.map(c=>c.penetration))
        if(!q.edge&&p.some(v=>Math.abs(v[0])>=2.95-1e-8))q.edge=f.tick
        if(!q.first&&r.first){
          assert(r.contacts.includes(r.first)&&!/Ankle|Toe/.test(r.first),at+' invalid first contact')
          q.first=r.first
          q.firstTick=f.tick
        }
        q.strike||=r.strike
        for(const part of r.contacts)q.parts.add(part)
      }
    }
    if(f.state==='Down'){
      assert(f.contacts.every(c=>!c.load)&&!f.feet.some(Boolean),at+' boot load while down')
      if(r)q.orientation=r.orientation
    }
    if(manual&&f.tick===q.begin+HZ)q.travel=f.pose.hip.x-q.startX
    if(f.fall||f.fallEvent==='Get up'){
      const measure=manual&&f.state==='Down'&&f.tick-q.down>HZ
      for(let i=0;i<p.length;i++){
        const [x,y,z]=p[i],a=prev[i],d=Math.hypot(x-a[0],y-a[1],z-a[2])
        if(d>q.peak)Object.assign(q,{peak:d,part:joints[i],tick:f.tick})
        if(measure){sumSq+=d*d;n++}
      }
    }
    prev=p
    return f
  }
  if(manual){
    for(let i=0;i<HZ;i++)step({})
    q.startX=t.frame.pose.hip.x
    const start=t.frame.pose.head.x-q.startX
    const hit=step({fall:true,ix:3.2})
    assert.equal(hit.fallEvent,'Knockdown',label)
    for(let i=0;i<24;i++)step({})
    q.lead=t.frame.pose.head.x-t.frame.pose.hip.x-start
    while(!q.down)step({})
    for(let i=0;i<2*HZ;i++)assert.equal(step({}).state,'Down',label+' early getup')
    assert.equal(n,HZ*joints.length,label+' rest window')
    q.rest=Math.sqrt(sumSq/n)
    assert(Number.isFinite(q.travel),label+' missing one-second travel')
    q.request=t.tick+1
    step({rise:true})
    while(!q.up)step({})
    assert.deepEqual(q.events,['Knockdown','Down','Rising','Get up'],label)
    assert(t.frame.grounded&&!t.frame.fall,label+' incomplete handoff')
    const z=t.frame.root.z
    for(let i=0;i<HZ;i++)step({z:-1,speed:2.85})
    assert(z-t.frame.root.z>1,label+' did not resume movement')
  }else{
    while(!t.done)step()
    const [graze,load]=q.hits
    assert(graze?.part==='L Hand'&&!graze.knockdown&&graze.reaction==='Step',label+' expected an upright hand graze')
    assert(load?.part==='L Shoulder'&&load.knockdown&&load.reaction==='Fall'&&q.begin===load.tick,
      label+' expected first knockdown from the shoulder impact')
    assert(graze.tick<load.tick&&graze.bob===load.bob&&graze.effectiveMass<load.effectiveMass&&
      graze.impulse<load.impulse,label+' hand and shoulder contact sequence')
    if(rag.mode!=='Classic')assert.equal(q.strike,load.part,label+' solver strike part')
    assert(t.stats.getups>0,label+' never stood')
  }
  if(rag.mode!=='Classic')assert(q.first&&q.strike&&q.parts.size,label+' no contact evidence')
  t.terrain.dispose()
  return {...q,ticks:t.tick,stats:t.stats,trace:trace.digest('hex'),motion:motion.digest('hex')}
}
const low=trial('flat',{height:.55}),high=trial('flat',{height:1.55})
assert.notEqual(low.strike,high.strike,'height did not select a different body part')
assert(Math.abs(low.lead-high.lead)>.001,'height did not affect upper body motion')
const steps=[trial('flat',{height:1.55,substeps:1}),high,trial('flat',{height:1.55,substeps:4})]
assert.equal(new Set(steps.map(q=>q.motion)).size,3,'substeps did not alter sampled motion')
assert(high.sole<.002,'nine-point shoe contact regressed at default substeps')
assert(steps[2].stretch<steps[0].stretch,'higher solver resolution should reduce peak link error')
const capture=trial('flat',{height:1.55,pace:'Capture'})
assert.equal(capture.down,high.down,'recovery pace affected the fall')
assert(capture.up-capture.rise>high.up-high.rise,'capture pace did not extend the rise')
const controls=[]
for(const [key,min,max] of [['drive',0,100],['grip',0,2]]){
  const rows=[min,max].map(value=>trial('flat',{height:1.55,[key]:value}))
  assert.notEqual(rows[0].motion,rows[1].motion,key+' did not affect pose')
  controls.push(...rows)
}
const swings=['Active','Passive','Classic'].map(mode=>{
  const run=trial('pendulum',{mode}),repeat=trial('pendulum',{mode})
  assert.equal(run.trace,repeat.trace,mode+' pendulum replay diverged')
  return run
})
const pair=swings[0].hits.slice(0,2)
for(const s of swings)assert.deepEqual(s.hits.slice(0,2),pair,s.mode+' hand or shoulder hit changed')
assert.equal(new Set(swings.map(s=>s.motion)).size,3,'response modes produced duplicate motion')
console.log('PASS · shove height, 1/2/4 substeps, drive and grip endpoints, rest motion, getups and three matched pendulum replays')
if(process.argv.includes('--save')){
  const row=values=>'| '+values.join(' | ')+' |'
  const report=[
    '# Fieldlab 20 · Ragdoll checks','',
    'The simulation ran at 120 Hz with seed 2048, phase 0.50 and adaptive feet. Unless varied below, the physical trials used Active mode, drive 55, soft limits 70, tension 35, recoil 45, grip 1, two substeps and Game timing. Run `node tests/ragdoll.cjs --save` to refresh these results.','',
    '## Equal shove at two heights','',
    'After one second standing still, the runner received a 3.2 m/s shove along positive X on level ground. This drill forces a fall to isolate the response to strike height. Head lead measures how far the head moved in the shove direction relative to the pelvis after 200 ms. A negative value means the pelvis moved farther. The runner stayed down for two seconds before the manual rise request.','',
    'First contact excludes the ankles and toes. Contact time runs from the shove to the first tick when another joint sphere came within 4 mm of the floor.','',
    '| Height (m) | Struck part | Head lead (mm) | First contact | Contact (s) | Orientation before rise | Time to Down (s) |',
    '| ---: | --- | ---: | --- | ---: | --- | ---: |',
    ...[low,high].map(q=>row([q.height,q.strike,mm(q.lead),q.first,seconds(q.firstTick-q.begin),q.orientation,seconds(q.down-q.begin)])),'',
    '## Solver resolution','',
    'The 1.55 m strike was repeated with only the substep count changed. The table shows the largest link length error and floor overlap while falling or down. Joint spheres and the separate nine-point sole samples cover different parts of the body. A clear ankle sphere can still leave a shoe edge below the floor.','',
    'Rest motion is the root mean square displacement per tick across 17 joint positions during the final second of the two-second hold. This includes slow sliding and jitter.','',
    '| Substeps per tick | Link error (mm) | Sphere overlap (mm) | Sole overlap (mm) | Rest motion (mm/tick) |',
    '| ---: | ---: | ---: | ---: | ---: |',
    ...steps.map(q=>row([q.substeps,mm(q.stretch),mm(q.depth),mm(q.sole),mm(q.rest)])),'',
    '## Drive and grip','',
    'These tests repeat the 1.55 m shove at each endpoint of one control. The surface grip stayed at 0.95. Travel measures the change in pelvis position along X in the first second after the shove.','',
    '| Drive | Body grip | Travel (m) | First contact | Orientation before rise | Rest motion (mm/tick) |',
    '| ---: | ---: | ---: | --- | --- | ---: |',
    ...[high,...controls].map(q=>row([q.drive,q.grip,q.travel.toFixed(3),q.first,q.orientation,mm(q.rest)])),'',
    ...(controls[2].edge?['With zero body grip, a joint reached the lane boundary '+seconds(controls[2].edge-controls[2].begin)+' s after impact. Later motion in that run includes the effect of the boundary.','']:[]),
    '## Recovery timing','',
    'Both 1.55 m trials received the same manual rise request. The clock below runs from the start of Rising to the Get up event. Each runner then travelled more than one metre in the next second under a 2.85 m/s forward command.','',
    '| Pace | Time to Down (s) | Request delay (s) | Rise (s) | Largest joint step (mm) | Joint and tick |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
    ...[high,capture].map(q=>row([q.pace,seconds(q.down-q.begin),seconds(q.rise-q.request),seconds(q.up-q.rise),mm(q.peak),q.part+' at '+q.tick])),'',
    '## Pendulum comparison','',
    'All three modes registered the same two initial contacts. The hand graze prompted a recovery step. The same bob struck the shoulder '+Math.round(1000*(pair[1].tick-pair[0].tick)/HZ)+' ms later and triggered the knockdown. The getup clock starts on the shoulder strike.','',
    '| Tick | Bob | Contact | Height (m) | Effective mass (kg) | Impulse (N·s) | Response |',
    '| ---: | ---: | --- | ---: | ---: | ---: | --- |',
    ...pair.map(h=>row([h.tick,h.bob,h.part,h.point[1].toFixed(3),h.effectiveMass,h.impulse.toFixed(2),h.reaction])),'',
    'Hit counts include the graze and subsequent contacts. Each mode reproduced its own poses, velocity, fall events, solver readings, contacts and hazard effects on a second run in this runtime.','',
    '| Mode | Outcome | Elapsed (s) | Hits | Knockdowns | Getups | Shoulder hit to first getup (s) |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...swings.map(q=>row([q.mode,q.stats.reason,seconds(q.ticks),q.hits.length,q.stats.knockdowns,q.stats.getups,seconds(q.up-q.begin)])),'',
    'Largest joint steps include the transition back to standing. These diagnostics cover simulation contacts and joint positions. They do not establish visual mesh clearance, biomechanical accuracy or injury risk.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/ragdoll.md'),report.join('\n'))
}
