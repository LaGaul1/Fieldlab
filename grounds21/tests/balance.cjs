'use strict'
// Run with node tests/balance.cjs [--save]. All impacts pass through Trial.step.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {Trial,defaultConfig}=require('./env.cjs')
const HZ=120,ms=n=>Math.round(1000*n/HZ),mm=n=>Math.round(1000*n)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const reactions=['Touch','Brace','Step','Stumble','Fall']
const failures=[]
function verify(ok,msg){if(!ok)failures.push(msg)}
function sample(f){
  for(const v of [f.root,f.velocity,f.pose.hip,f.pose.chest,f.pose.head,...['L','R'].flatMap(side=>{
    const a=f.pose[side]
    return [a.shoulder,a.elbow,a.wrist,a.hip,a.knee,a.ankle,a.toe]
  })])assert(Number.isFinite(v.x+v.y+v.z),'invalid pose or velocity on tick '+f.tick)
  assert(Number.isFinite(f.speed+f.balance)&&Math.abs(f.root.x)<3,'body outside lane or non-finite')
  if(!f.impact)return
  const a=f.impact
  assert(reactions.includes(a.reaction)&&['','L','R'].includes(a.foot),'unexpected reaction or foot')
  assert([a.age,a.dv,a.impulse,a.closing,a.torque,a.margin,a.grip].every(Number.isFinite),'invalid impact telemetry')
  if(a.target)assert(Number.isFinite(a.target.x+a.target.y+a.target.z))
}
function standing(dv,{grip=.95,height=1.25,...controls}={}){
  const c=defaultConfig('flat')
  c.mode='manual';c.params.grip=grip;c.ragdoll.height=height
  Object.assign(c.impact,{steps:1},controls)
  const t=new Trial(c)
  // z=10 is the approach, whose grip does not change with the test panel.
  t.motor.reset(0,4.5)
  for(let i=0;i<HZ;i++)t.step({})
  const before=t.frame
  assert(before.grounded&&before.contacts.every(v=>v.load>0&&Math.abs(v.mu-grip)<1e-8))
  const q={dv,grip,height,...c.impact,lift:0,shift:0,starts:0}
  const label=JSON.stringify({dv,grip,height,...controls})
  let steady=0
  for(let age=0;age<=10*HZ;age++){
    const prior=t.frame
    const f=t.step(age?{}:{ix:dv})
    sample(f)
    if(!age){
      const a=f.impact
      assert(a&&a.age===0,'no initial response '+label)
      q.hit=structuredClone(a)
      assert.equal(!!f.fall,a.reaction==='Fall','fall mismatch '+label)
      assert(Math.abs(a.dv-Math.abs(dv))<1e-8&&Math.abs(a.impulse-75*a.dv)<1e-7,'shove units '+label)
      assert(Math.abs(a.margin-a.edge-a.extension+a.demand)<1e-8,'inconsistent balance margin')
    }
    const a=q.hit
    if(f.impact?.age===0)q.starts++
    if(f.impact?.step){
      if(q.step==='Reaching'&&f.impact.step!=='Reaching'){
        q.checked=ms(age)
        q.speed=prior.velocity.x*Math.sign(dv)
      }
      q.step=f.impact.step
    }
    q.shift=Math.max(q.shift,distance(before.root,f.root))
    if(f.recoveryEvent==='Recovered')q.recovery??=ms(age)
    if(f.fallEvent==='Knockdown')q.fall??=ms(age)
    if(f.fallEvent==='Get up')q.up??=ms(age)
    // Measure the rendered ankle against the original proposal, separately
    // from the controller's reported target and from simple root travel.
    if(a.foot&&a.target&&q.land==null&&!f.fall&&f.impact){
      const i=a.foot==='L'?0:1,from=before.pose[a.foot].ankle,now=f.pose[a.foot].ankle
      q.plan=distance(from,a.target)
      q.lift=Math.max(q.lift,now.y-from.y)
      if(!f.feet[i]&&!f.contacts[i].load)q.free??=age
      if(q.free!=null&&f.feet[i]&&f.contacts[i].load>0){
        q.land=age
        q.moved=distance(from,now)
        q.miss=distance(now,a.target)
        q.signed=now.x-from.x
      }
    }
    const stopped=!f.fall&&f.grounded&&f.speed<.04&&f.balance<.24&&f.contacts.some(v=>v.load>0)
    steady=stopped?steady+1:0
    if(steady>=30)q.stable??=ms(age)
    if(age>=HZ&&steady>=30&&!f.impact)break
  }
  q.falls=t.stats.knockdowns
  q.stopped=steady>=30
  q.depth=t.stats.peakDepth
  t.terrain.dispose()
  verify(q.starts===1,'Repeated response to one shove '+label)
  verify(q.stopped,'No stable stop in 10 seconds '+label)
  verify(!q.falls||q.up!=null,'No getup '+label)
  verify(q.recovery!=null,'No recovery event '+label)
  if(q.step==='Planted')verify(aided(q),'Controller credited a landing without a foot lift and replant '+label)
  if(q.step==='Failed')verify(q.falls===1,'Failed recovery step did not trigger a fall '+label)
  if(q.hit.reaction==='Touch')verify(!q.falls,'Incidental contact caused a fall '+label)
  return q
}
function aided(q){return q.land!=null&&q.lift>.003&&q.moved>.005}
function pendulum(mass,speed=2.85,offset=0){
  const c=defaultConfig('pendulum')
  c.params.mass=mass
  Object.assign(c.runner,{speed,offset})
  const t=new Trial(c),hash=createHash('sha256'),hits=[]
  while(!t.done){
    const f=t.step()
    sample(f)
    assert(f.tick<=32*HZ,'unbounded pendulum traversal')
    if(f.effects.hits){
      const a=f.impact
      assert(a&&a.age===0,'missing pendulum reaction')
      assert(Math.abs(a.dv-Math.hypot(f.effects.ix,f.effects.iy,f.effects.iz))<1e-8)
      assert.equal(a.impulse,f.effects.impulse)
      if(a.reaction==='Touch')verify(f.fallEvent!=='Knockdown','Pendulum touch caused a fall')
      hits.push({tick:f.tick,bob:f.effects.pendulum,impact:structuredClone(a)})
    }
    hash.update(JSON.stringify([f.tick,f.state,f.root,f.velocity,f.pose,f.feet,f.contacts,f.impact,f.effects,f.fallEvent]))
  }
  const s=t.stats
  assert.equal(s.swings,hits.length)
  t.terrain.dispose()
  return {mass,speed,offset,hits,falls:s.knockdowns,ups:s.getups,reason:s.reason,ticks:t.tick,digest:hash.digest('hex')}
}

// Fixed samples on either side of each observed change in the response.
const sweep=[.02,.075,.08,.25,.55,.65,.70,.75,.90,1,1.25,1.5,1.6,1.75,1.85,1.95,2,2.05,2.5,3,4].map(v=>standing(v))
const mid=sweep.find(q=>q.dv===1)
verify(mid.hit.reaction==='Step','No corrective step in the 1 m/s control')
verify(sweep[0].hit.reaction==='Touch'&&!sweep[0].falls,'Smallest shove was not incidental')
verify(sweep.at(-1).falls===1,'Largest shove did not trigger a knockdown')
for(const r of reactions)verify(sweep.some(q=>q.hit.reaction===r),'Missed reaction '+r)
const left=standing(-mid.dv)
const controls=[
  ['Baseline',mid],['Reverse',left],
  ...[['Grip 0.12',{grip:.12}],['Grip 1.80',{grip:1.8}],
    ['Height 0.45 m',{height:.45}],['Height 1.75 m',{height:1.75}],
    ['Reach 0.10 m',{reach:.1}],['Reach 0.80 m',{reach:.8}],
    ['Delay 80 ms',{delay:.08}],['Delay 450 ms',{delay:.45}],
    ['Brace 0%',{brace:0}],['Brace 100%',{brace:100}]].map(([name,v])=>[name,standing(mid.dv,v)])
]
verify(mid.hit.foot!==left.hit.foot,'Opposite pushes selected the same foot')
for(const q of [mid,left]){
  verify(aided(q)&&q.miss<q.plan&&q.signed*q.dv>0,'Ankle failed to advance toward the target for '+q.dv+' m/s')
}
const value=(i,key)=>controls[i][1].hit[key]
verify(value(2,'grip')<value(3,'grip'),'Grip was unchanged')
verify(value(4,'torque')!==value(5,'torque'),'Height did not affect torque')
verify(value(6,'extension')<value(7,'extension'),'A longer reach did not extend support')
verify(value(8,'demand')!==value(9,'demand'),'Delay did not affect step demand')
verify(value(10,'margin')<value(11,'margin'),'Bracing did not increase the support margin')
verify(controls[8][1].land<controls[9][1].land,'Delay did not change the landing time')
const catches=[.20,.22].map(grip=>standing(1.10,{grip}))
for(const q of catches)verify(aided(q)&&q.miss<.01,'Catch comparison missed its target at grip '+q.grip)
verify(catches[0].step==='Failed'&&catches[0].fall>ms(catches[0].land)&&
  catches[0].up>catches[0].fall,'Expected a delayed fall after reaching the target on low grip')
verify(!catches[1].falls&&catches[1].step==='Planted','Expected a supported landing on higher grip')
const swings=[[1],[4],[24],[90],[24,5.2,.5],[24,1.35,-.5]].map(args=>{
  const q=pendulum(...args)
  assert.deepEqual(q,pendulum(...args),'pendulum replay '+args)
  verify(q.hits.length>0,'No pendulum strike at '+args)
  verify(q.reason==='Finished','Traversal '+args+' ended with '+q.reason)
  verify(!q.falls||q.ups>0,'Missing getup at '+args)
  return q
})
for(const q of swings.slice(1,4))assert.equal(q.hits[0].tick,swings[0].hits[0].tick)
verify(swings[0].falls===0,'Lightest bob knocked down the runner')
verify(swings[3].falls>0,'Heavy bob produced no knockdown')

const row=values=>'| '+values.join(' | ')+' |'
const mark=n=>n==null?'–':n
const mmCell=n=>n==null?'–':mm(n)
const format=x=>Number.isFinite(x)?x.toFixed(2):'–'
const label=q=>q.hit.reaction+(q.step?' · '+q.step:'')
const part=name=>name.replace(/^L /,'Left ').replace(/^R /,'Right ')
const peak=q=>q.hits.reduce((best,h)=>!best||h.impact.dv>best.impact.dv?h:best,null)
const report=[
  '# Fieldlab 21 · Single-step comparison','',
  'Standing shoves use a one-step budget. The test runs at 120 Hz with seed 2048 and adaptive feet. Run `node tests/balance.cjs --save` to repeat the trials and refresh this report.','',
  '## Shoves from rest','',
  'Each trial settled for one second on the adjustable flat surface at z = 4.5 m. One positive X velocity change followed, with no further movement input. Grip was 0.95 and strike height 1.25 m. The rows are sampled responses. Transitions may occur between the tested values.','',
  '| Shove (m/s) | Reaction | Margin (mm) | Peak travel (mm) | Recovery (ms) | Stable stop (ms) |',
  '| ---: | --- | ---: | ---: | ---: | ---: |',
  ...sweep.map(q=>row([q.dv,label(q),mm(q.hit.margin),mm(q.shift),mark(q.recovery),mark(q.stable)])),'',
  'Margin is estimated support including available reach minus the projected disturbance. Negative values indicate a predicted shortfall. The initial reaction and any subsequent step outcome are shown together.','',
  'Peak travel measures horizontal root displacement from the starting point. Recovery is the first recorded Recovered event. A stable stop requires 30 consecutive grounded ticks with speed below 0.04 m/s, balance below 0.24, a loaded foot and no ongoing fall. Both clocks start at the shove. A dash indicates that an event was absent.','',
  '## Corrective foot placement','',
  'Each row repeats the '+format(mid.dv)+' m/s shove with only the named change. The baseline uses 0.42 m reach, 180 ms delay and 55% bracing. The reverse row points along negative X.','',
  '| Change | Reaction | Foot | Proposed (mm) | Lift (mm) | Travel (mm) | Miss (mm) | Loaded (ms) | Stable stop (ms) |',
  '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...controls.map(([name,q])=>row([name,label(q),q.hit.foot||'–',mmCell(q.plan),q.plan==null?'–':mm(q.lift),mmCell(q.moved),mmCell(q.miss),q.land==null?'–':ms(q.land),mark(q.stable)])),'',
  'Proposed and travel are horizontal distances from the pre-hit ankle position to the target and actual first loaded landing, respectively. Lift is the peak rise above the initial ankle height. The loaded clock ends when the selected foot carries weight after an unloaded interval. Miss is its remaining horizontal distance from the original target at that tick.','',
  '## After the foot lands','',
  'Two extra runs use the same 1.10 m/s shove and change only grip. The runner can reach the target and still fall. The speed column measures motion along the shove direction on the last tick before the controller judges the step. Each time is measured from the original hit.','',
  '| Grip | Outcome | Loaded (ms) | Check (ms) | Speed (m/s) | Fall (ms) | Standing (ms) | Stable stop (ms) |',
  '| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...catches.map(q=>row([format(q.grip),label(q),q.land==null?'–':ms(q.land),mark(q.checked),format(q.speed),mark(q.fall),mark(q.up),mark(q.stable)])),'',
  '## Moving pendulums','',
  'Each setting ran twice. Per-tick poses, velocity, contact data, reactions and hazard effects matched between repeats in this runtime. The first four trials vary bob mass. The final two trials change the approach speed and lateral offset.','',
  '| Bob (kg) | Speed (m/s) | Offset (m) | First tick | First reaction | Hits | Falls | Getups | Outcome |',
  '| ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- |',
  ...swings.map(q=>row([q.mass,format(q.speed),format(q.offset),mark(q.hits[0]?.tick),q.hits[0]?.impact?.reaction||'–',q.hits.length,q.falls,q.ups,q.reason])),'',
  'The first contact can graze an arm before the bob reaches the body. The table below selects the largest transferred velocity change in each run.','',
  '| Bob (kg) | Speed (m/s) | First contact | Peak tick | Peak contact | Impulse (N·s) | Velocity change (m/s) | Reaction |',
  '| ---: | ---: | --- | ---: | --- | ---: | ---: | --- |',
  ...swings.filter(q=>q.hits.length).map(q=>{
    const h=peak(q),a=h.impact
    return row([q.mass,format(q.speed),part(q.hits[0].impact.part),h.tick,part(a.part),format(a.impulse),format(a.dv),a.reaction])
  }),'',
  '## Checks','',
  ...(failures.length?failures.map(msg=>'- '+msg):['All checks passed across '+(sweep.length+controls.length-1+catches.length)+' stationary shoves and '+(swings.length*2)+' pendulum runs.']),
  '','The results describe this simulation and do not establish human balance limits.',''
]
if(process.argv.includes('--save'))fs.writeFileSync(path.join(__dirname,'../reports/balance.md'),report.join('\n'))
console.log(report.join('\n'))
if(failures.length)process.exitCode=1
