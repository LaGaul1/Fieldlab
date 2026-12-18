'use strict'
// Run "node tests/benchmark.cjs" from anywhere. --save writes the Markdown report.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path')
const {createHash}=require('node:crypto')
const {Trial,defaultConfig,STATIONS,createEnv}=require('./env.cjs')
const names=Object.keys(STATIONS).slice(0,7), HZ=120, quick=process.argv.includes('--quick')
const failures=[]
const mm=x=>(x*1000).toFixed(1)
const show=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'–'
const pct=x=>(100*x).toFixed(1)+'%'
const count=(rows,fn)=>rows.filter(fn).length
const largest=(a,key)=>a.reduce((m,v)=>v[key]>m[key]?v:m)
function finite(arr,label,tick){
  for(const x of arr)if(!Number.isFinite(x))throw Error(label+' non-finite at tick '+tick)
}
function checkPose(pose,step,label){
  for(const segment of [pose.L,pose.R,[pose.hip,pose.chest,pose.head,pose.forward,pose.right]]){
    for(const p of Object.values(segment))if(!Number.isFinite(p.x+p.y+p.z))throw Error(label+' pose failed at '+step)
  }
}
// One headless traversal. The hash includes each simulation sample and the motion
// of independent objects. Only input, not renderer timing, advances the solver.
function one(cfg,label,{hash=false,trace=false}={}){
  const sim=new Trial(cfg),snap0=sim.terrain.snapshot()
  const digest=hash?createHash('sha256'):null
  const q={station:cfg.station,label,frames:[],hip:0,ankle:0,knee:0,shin:0,partial:0,depth:0,
    planted:0,moved:false,stats:sim.stats}
  let prev=sim.frame,activeFoot=-1,holdEnded=false
  while(!sim.done){
    const f=sim.step(),p=f.pose,tick=f.tick,stats=sim.stats,objs=sim.terrain.snapshot()
    assert(tick<=HZ*70,label+' missing automatic timeout')
    finite([f.root.x,f.root.y,f.root.z,f.balance,f.speed,f.phase,...objs],label,tick)
    checkPose(p,tick,label)
    assert(Math.abs(f.root.x)<=3&&f.root.z>=-16&&f.root.z<=14&&Math.abs(f.root.y)<5,label+' out of lane')
    q.moved ||= objs.some((value,i)=>value!==snap0[i])
    if(digest)digest.update(JSON.stringify([f,objs]))
    if(trace){
      q.frames.push({support:JSON.stringify(f.contacts.map((c,i)=>f.feet[i]?[c.mu,c.coverage,c.load]:null)),
        position:f.root.toArray(),pose:[...p.hip.toArray(),...p.chest.toArray(),...p.L.ankle.toArray(),...p.R.ankle.toArray()]})
    }
    if(stats.brakeTick===tick){
      q.release=prev.contacts.map(c=>c.load)
      activeFoot=q.release.findIndex(w=>w>.5)
      q.hold=0
    }
    if(activeFoot>=0&&!holdEnded){
      if(prev.contacts[activeFoot].load>0)q.hold++
      else holdEnded=true
    }
    function peak(key,v){
      if(v>q[key]){q[key]=v;q[key+'Tick']=tick}
    }
    peak('hip',p.hip.distanceTo(prev.pose.hip))
    for(let i=0;i<2;i++){
      const s=i?'R':'L',leg=p[s],c=f.contacts[i]
      finite([c.id,c.mu,c.load,c.coverage,c.slip,c.drift,c.penetration,c.vx,c.vz],label,tick)
      assert(c.load>=0&&c.load<=1.000001&&c.coverage>=0&&c.coverage<=1,label+' invalid foot fractions')
      if(f.feet[i]){q.planted++;if(c.coverage<.999)q.partial++}
      if(c.penetration>q.depth)q.depthSide=i?'right':'left'
      peak('depth',c.penetration)
      peak('ankle',leg.ankle.distanceTo(prev.pose[s].ankle))
      peak('knee',leg.knee.distanceTo(prev.pose[s].knee))
      peak('shin',Math.abs(leg.knee.distanceTo(leg.ankle)-.44))
    }
    prev=f
  }
  q.ticks=sim.tick
  q.digest=digest?.digest('hex')
  sim.terrain.dispose()
  return q
}
const standards=[],comparisons=[],limits=[],releases=[]
for(const name of names){
  const normal=one(defaultConfig(name),name,{hash:true})
  const again=one(defaultConfig(name),name+' repeat',{hash:true})
  assert.equal(normal.digest,again.digest,name+' changed during deterministic replay')
  standards.push(normal)
  const clip=defaultConfig(name)
  clip.adapt=false
  const comparison=one(clip,name+' clip')
  comparisons.push(comparison)
  if(normal.stats.reason!=='Finished')failures.push(name+' stopped short')
  if(['rollers','stones'].includes(name)){
    const lock=defaultConfig(name)
    lock.params.locked=1
    const fixed=one(lock,name+' locked')
    assert(!fixed.moved,name+' moved while locked')
    if(!normal.moved)failures.push(name+' never moved in default trial')
  }
}
function runBrake(phase){
  const batch=[]
  for(const name of ['Baseline','Low left','Low right']){
    const cfg=defaultConfig(name==='Baseline'?'flat':'split')
    cfg.runner.route='Brake';cfg.runner.phase=phase
    if(name==='Low right')[cfg.params.left,cfg.params.right]=[cfg.params.right,cfg.params.left]
    batch.push(one(cfg,name,{trace:true}))
  }
  return batch
}
releases.push(...runBrake(.5))
const phases=[runBrake(0), runBrake(.25), releases, runBrake(.75)]
for(const group of phases){
  assert(group.every(r=>r.stats.reason==='Braked'),'expected three settled brake tests')
  assert(group.every(r=>r.stats.brakeTick===group[0].stats.brakeTick),'braking ticks differ')
}
assert(Math.abs(releases[1].stats.stopDistance-releases[2].stats.stopDistance)>.01,'grip reversal no longer changes the response')
function firstDiff(a,b,key){
  const n=Math.min(a.frames.length,b.frames.length)
  for(let i=0;i<n;i++){
    const u=a.frames[i][key],v=b.frames[i][key]
    if(key==='support'?u!==v:u.some((x,j)=>Math.abs(v[j]-x)>1e-6))return i+1
  }
  return '–'
}
function exerciseAdapters(){
  const a=createEnv(),b=createEnv()
  for(const station of names){
    for(const q of [
      {op:'reset',station,seed:717},
      {op:'step',ticks:182,action:{z:-1,speed:5.2}},
      {op:'step',ticks:1,action:{jump:true,x:.5,z:.1}},
      {op:'step',ticks:120,action:{ix:.4,z:-1}},
      {op:'observe'}
    ]){
      const p=a(q),other=b(q)
      assert.deepStrictEqual(p,other)
      if(q.action?.jump)assert(!p.grounded)
      if(q.op==='step')assert(p.tick>0&&Number.isFinite(p.stats.travel)&&p.stats.travel>0)
    }
  }
  assert.throws(()=>a({op:'step',ticks:0}))
  assert.throws(()=>a({op:'reset',station:'rollers',params:{count:0}}))
  assert.throws(()=>a({op:'step',action:{speed:Infinity}}))
}
exerciseAdapters()
if(!quick)for(const name of names){
  const controls=STATIONS[name].controls
  function stress(label,params){
    const c=defaultConfig(name)
    c.runner.speed=8
    Object.assign(c.params,params)
    limits.push(one(c,name+' '+label))
  }
  for(const [key,,min,max] of controls){
    stress(key+'='+min,{[key]:min})
    stress(key+'='+max,{[key]:max})
  }
  for(const end of [2,3])stress(end===2?'all min':'all max',Object.fromEntries(controls.map(c=>[c[0],c[end]])))
}
const out=[]
const say=(...lines)=>out.push(...lines)
const table=(headers,rows)=>{
  const row=r=>'| '+r.join(' | ')+' |'
  say('',row(headers),row(headers.map(()=>'---')),...rows.map(row),'')
}
const def=defaultConfig('flat')
say('# Fieldlab 17 · Locomotion results','',
'Headless simulation at '+HZ+' Hz using the shared browser motor and terrain code. Run `node tests/benchmark.cjs` from the extracted kit. Append `--save` to refresh this report or `--quick` to skip the sweep.',
'',
'## Default traversals','',
'Seed '+def.seed+', commanded speed '+def.runner.speed+' m/s, phase '+def.runner.phase+', centred start. The first 4 m are the approach. The runner releases forward input at 21 m and waits for a stop. All seven pairs were identical on repeat, comparing SHA-256 over the full frame and dynamic object snapshot sequence within this runtime.')
table(['Station','Outcome','Time (s)','Planted','Partial','Slip (m)','Peak ankle (mm/tick)','Peak hip (mm/tick)'],
standards.map(q=>[STATIONS[q.station].name,q.stats.reason,show(q.ticks/HZ),pct(q.planted/(2*q.ticks)),q.planted?pct(q.partial/q.planted):'–',show(q.stats.slip[0]+q.stats.slip[1],3),mm(q.ankle),mm(q.hip)]))
say('Planted is the fraction of all foot samples marked planted. Partial is the fraction of those planted samples with fewer than nine sole probes near the top support, including intentional heel and toe roll. Slip adds the horizontal motion of both sole pivots relative to the supporting surface over successive planted ticks. It can include deliberate sliding. A low slip score with few plants deserves inspection. Peak joint distances are 1/120 s changes in the world frame.',
'','### Adaptive placement comparison','',
'Each station also ran with adaptive foot placement disabled. The command, route and terrain settings stayed constant. Contact changes can alter speed and the exact path. Depth measures the deepest sampled point of either sole below the current surface over the entire run, including swing. A reading of zero only describes the sampled points.')
table(['Station','Adaptive depth (mm)','Clip depth (mm)','Clip result'],
standards.map((q,i)=>[STATIONS[q.station].name,mm(q.stats.peakDepth),mm(comparisons[i].stats.peakDepth),comparisons[i].stats.reason]))
say('## Same stride, opposite traction','',
'The Brake route releases input after 7 m. Only the surface differs. Baseline has uniform grip 0.95. The split has grip 0.12 on one side and 1.20 on the other. Load estimates refer to the pose immediately before release, which supplies traction for the first braking tick.')
table(['Surface','Release tick','Load L / R','Stop (m)','First support change','First root shift','First pose shift'],
releases.map((q,i)=>[q.label,q.stats.brakeTick,q.release.map(pct).join(' / '),show(q.stats.stopDistance,3),...['support','position','pose'].map(k=>i?firstDiff(releases[0],q,k):'–')]))
say('Change ticks compare each split run to the uniform baseline. Support includes planted grip, coverage and estimated load. Root and pose changes require a coordinate to differ by more than 0.001 mm. Pose checks cover the pelvis, chest and ankles. Stop is the final forward displacement after release. These are outputs of this contact model.',
  '','### Change the starting phase','',
  'A foot carrying all the load on the release tick can be just about to lift. Compare the first and last rows, then compare the two rows in the middle. The remaining stance time influences which side needs grip most. Stance duration counts consecutive ticks of load on the initially dominant foot in the flat run.')
table(['Phase','Flat load L / R','Remaining stance (ms)','Flat stop (m)','Low left stop (m)','Low right stop (m)'],
  phases.map(([baseline,l,r],i)=>[show(i/4),baseline.release.map(pct).join(' / '),show(baseline.hold*1000/HZ,1),...[baseline,l,r].map(q=>show(q.stats.stopDistance,3))]))
if(limits.length){
  say('','## Endpoint sweep','',
  'Each control went to its minimum and maximum in isolation, then all controls went to their minima and maxima together. The command was 8 m/s in every case. There were '+limits.length+' trials. All checked samples had finite values, with the root staying inside the lane. A trial can remain numerically stable and still fail to traverse a barrier.')
  table(['Station','Finished / attempts','Peak ankle (mm/tick)','Peak knee (mm/tick)','Peak hip (mm/tick)','Shin error (mm)','Penetration (mm)'],
    names.map(s=>{
      const a=limits.filter(q=>q.station===s)
      return [STATIONS[s].name,count(a,q=>q.stats.reason==='Finished')+' / '+a.length,...['ankle','knee','hip','shin'].map(k=>mm(largest(a,k)[k])),mm(Math.max(...a.map(q=>q.stats.peakDepth)))]
    }))
  const bad=limits.filter(q=>q.stats.reason!=='Finished')
  if(bad.length)say('The unfinished trials were '+bad.map(q=>q.label+' ('+q.stats.reason.toLowerCase()+')').join(', ')+'.','')
  const clipped=limits.filter(q=>q.depth>.001)
  if(clipped.length){
    say('The following cases had more than 1 mm of sampled penetration. The ticks below identify the peak in each run.')
    table(['Configuration','Foot','Tick','Depth (mm)','Outcome'],
      clipped.map(q=>[q.label,q.depthSide,q.depthTick,mm(q.depth),q.stats.reason]))
  }
  const worst=largest(limits,'ankle'),knee=largest(limits,'knee')
  say('Inspect the largest ankle change in '+worst.label+' at tick '+worst.ankleTick+' ('+mm(worst.ankle)+' mm). Inspect the largest knee change in '+knee.label+' at tick '+knee.kneeTick+' ('+mm(knee.knee)+' mm). Fast swings, contact changes and reach clamping can all show up in these numbers. Shin error compares the knee-to-ankle distance to 440 mm. Penetration is the deepest sampled sole point below terrain, including in swing.')
}
say('','## Scope','',
'The runner uses a procedural support model. Contact probes cover a sparse sole. Motion between probes, visible mesh overlap and rendering smoothness are outside this test. Joint movement, load and grip are diagnostic estimates. They have no validation against human motion capture. The manual adapter test compared paired runs with movement, jump and shove on all seven stations. The locked stone and roller trials left their dynamic snapshots unchanged.')
if(failures.length)say('','Review required for '+failures.join(', ')+'.')
const text=out.join('\n')+'\n'
console.log(text)
if(process.argv.includes('--save')&&!quick){
  const dir=path.resolve(__dirname,'../reports')
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'benchmark.md'),text)
}
if(failures.length)process.exitCode=1
