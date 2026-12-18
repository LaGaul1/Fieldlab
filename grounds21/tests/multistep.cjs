'use strict'
// Run node tests/multistep.cjs [--save]. All motion comes from the shared Trial loop.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {Trial,defaultConfig}=require('./env.cjs')
const hz=120,start=hz+1,ms=t=>Math.round(t*1000/hz),mm=x=>Math.round(x*1000)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const checks=[],trials=[]
function expect(ok,msg){if(!ok)checks.push(msg)}
function run({grip=.12,kick=1.1,steps=3,cadence=.24,settle=.4,angle=90,
              pulses=1,gapMs=275,second=0,knock=true,threshold=1.15,tap=0}={},repeat=false){
  const c=defaultConfig('flat')
  c.params.grip=grip
  Object.assign(c.runner,{route:pulses===1?'Stand test':'Pulse test',kick,angle,pulses,gapMs,second})
  Object.assign(c.impact,{steps,cadence,settle})
  Object.assign(c.knock,{enabled:knock,threshold})
  const tag=[grip,kick,steps,cadence,settle,angle,pulses,gapMs,second,knock,threshold].join('/')
  const t=new Trial(c),trace=repeat?createHash('sha256'):null
  const q={grip,kick,steps,cadence,settle,angle,pulses,gapMs,second,attempts:[],pushes:[],slip:0,
    maxExtra:0,peak:0,ankle:0,stand:0,checks:0}
  const interval=Math.round(gapMs*hz/1000),last=tap||start+(pulses-1)*interval
  let active,steady=0
  while(!t.done){
    const brush=t.tick+1===tap
    const prev=t.frame,f=brush?t.step({x:0,z:0,speed:0,ix:.055,iz:0}):t.step(),a=f.impact,k=f.tick
    assert(k<20*hz&&Number.isFinite(f.speed+f.root.x+f.root.y+f.root.z+f.balance),tag+' invalid state or timeout')
    assert(Math.abs(f.root.x)<3&&f.grounded,tag+' unexpected boundary or lift')
    for(const key of ['L','R']){
      const limb=f.pose[key],from=prev.pose[key].ankle
      assert(Number.isFinite(limb.ankle.distanceTo(limb.knee)+limb.wrist.distanceTo(limb.elbow)))
      q.ankle=Math.max(q.ankle,limb.ankle.distanceTo(from))
    }
    trace?.update(JSON.stringify([k,t.input,f.root,f.velocity,f.pose,f.impact,f.contacts,f.feet,f.fallEvent]))
    if(k===hz)assert(f.contacts.every(v=>v.load>0&&Math.abs(v.mu-grip)<1e-8),tag+' wrong starting grip')
    // Check each commanded velocity change independently of response duration.
    const due=k>=start&&k<=start+(pulses-1)*interval&&(k-start)%interval===0
    const amount=brush ? .055 : due ? kick : 0,push=amount>0
    const theta=brush?Math.PI/2:(angle+(k-start)/interval*second)*Math.PI/180
    const ix=amount*Math.sin(theta),iz=-amount*Math.cos(theta)
    assert(Math.hypot(t.input.ix-ix,t.input.iz-iz)<1e-8,tag+' shove timing or direction at '+k)
    assert.equal(a?.age===0,push,tag+' unmatched impact at '+k)
    if(push){
      q.pushes.push(k)
      assert(Math.abs(a.dv-amount)<1e-8&&Math.abs(a.impulse-75*amount)<1e-7,tag+' duplicate or missing impulse')
      if(!active||active.outcome||!a.index)active=null
      if(brush){
        assert.equal(a.reaction,'Touch')
        assert(active&&active.index===a.index&&active.foot===a.foot&&dist(active.target,a.target)<1e-8,
          tag+' brush cancelled or retargeted the step')
      }
    }
    // A flat stationary floor brakes the root before applying the kick.
    // Remove the command. The remaining horizontal speed cannot exceed the
    // previous speed, even when a fresh corrective foot starts swinging.
    if(!f.fall&&!prev.fall){
      const vx=f.velocity.x-ix,vz=f.velocity.z-iz
      const after=Math.hypot(vx,vz)
      const ratio=prev.speed>1e-9?Math.min(1,after/prev.speed):0
      const residual=Math.hypot(vx-prev.velocity.x*ratio,vz-prev.velocity.z*ratio)
      q.maxExtra=Math.max(q.maxExtra,residual)
      q.checks++
      if(push&&k===start)assert(after<1e-7,tag+' incorrect first shove')
    }
    if(k>=start&&!q.fall&&!f.fall){
      q.peak=Math.max(q.peak,dist(f.root,{x:0,z:t.startZ}))
      for(const [j,v] of f.contacts.entries())if(f.feet[j])q.slip+=v.slip/hz
    }
    if(f.fallEvent==='Knockdown')q.fall??=k
    if(f.fallEvent==='Get up')q.up??=k
    if(a){
      assert(Number.isInteger(a.index)&&a.index>=0&&a.index<=steps,tag+' step index')
      assert(Number.isFinite(a.residual)&&a.residual>=0,tag+' invalid residual speed')
      assert.equal(a.budget,steps,tag+' incorrect budget')
    }
    if(a?.step==='Reaching'&&(!active||a.index!==active.index)){
      const index=active?active.index+1:1
      assert.equal(a.index,index,tag+' step sequence at '+k)
      assert(a.target&&['L','R'].includes(a.foot),tag+' missing target')
      active={index,foot:a.foot,from:prev.pose[a.foot].ankle.clone(),target:structuredClone(a.target),
        begin:k,lift:0}
      q.attempts.push(active)
    }
    // Mark touchdown from the ankle trajectory and the measured load,
    // independently of the controller's later judgment of the step.
    if(active&&a&&active.index===a.index){
      const leg=active.foot==='L'?0:1,v=f.pose[active.foot].ankle
      if(!active.land&&!f.fall){
        if(!f.feet[leg]&&!f.contacts[leg].load){
          active.free??=k
          active.lift=Math.max(active.lift,v.y-.095)
        }
        if(active.free&&f.feet[leg]&&f.contacts[leg].load>0){
          active.land=k;active.pos=v.clone();active.travel=dist(v,active.from)
          active.error=dist(v,active.target);active.speed=f.speed
        }
      }
      if(a.step!=='Reaching'&&!active.outcome){
        active.outcome=a.step;active.judged=k;active.residual=a.residual
        if(pulses===1&&!tap)assert(Math.abs(a.residual-prev.speed)<1e-6,'reported residual disagrees with body speed')
      }
    }
    if(k>=last){
      const held=!f.fall&&f.speed<.04&&f.balance<.24&&!a?.continuing&&a?.step!=='Reaching'&&f.contacts.some(v=>v.load>0)
      steady=held?steady+1:0
      if(steady>=30)q.stand||=k
    }
  }
  q.stats=t.stats;q.digest=trace?.digest('hex')
  t.terrain.dispose()
  assert.equal(t.stats.responses,kick?pulses+Number(!!tap):0,tag+' impact count')
  assert.equal(q.pushes.length,t.stats.responses,tag+' pulse count')
  assert.equal(q.attempts.length,t.stats.steps,tag+' step count')
  assert.equal(Math.max(0,...q.attempts.map(a=>a.index)),t.stats.longestChain,tag+' sequence length')
  if(!q.fall)assert(Math.abs(q.slip-t.stats.slip[0]-t.stats.slip[1])<1e-7,tag+' slip tally')
  expect(q.maxExtra<1e-7,tag+' unexplained velocity change '+q.maxExtra)
  expect(q.attempts.length<=steps*q.pushes.length,tag+' exceeded step budget')
  expect(q.attempts.filter(a=>a.outcome==='Planted').length===t.stats.catches,tag+' duplicate or missing step count')
  expect(q.attempts.filter(a=>['Missed','Failed'].includes(a.outcome)).length===t.stats.missed,tag+' missed step count')
  expect(t.stats.reason==='Finished'&&q.stand&&steady>=30,tag+' did not stabilise')
  expect(!q.fall||q.up>q.fall,tag+' missing getup')
  expect(!q.fall||knock,tag+' knockdown despite disabled response')
  if(kick)expect(t.stats.recovered>0&&!t.pending,tag+' unsettled recovery timer')
  trials.push(q)
  return q
}

// Matrix: pair every grip with exactly the same shove and starting pose.
const pairs=[.08,.10,.12,.16,.20,.22,.35,.95].map(grip=>
  [run({grip,steps:1}),run({grip,steps:3})])
const visible=a=>a.land&&a.free<a.land&&a.lift>.01&&a.travel>.01&&a.error<.135
function recovered(q){
  return !q.fall&&q.stand&&q.attempts.length>=2&&q.attempts.every((a,i)=>{
    const prior=q.attempts[i-1]
    return visible(a)&&(!prior||a.foot!==prior.foot&&a.free>prior.land&&dist(a.pos,prior.pos)>.03)
  })
}
// Choose a demonstrated save, preferring the longest sequence, then less slip.
const saves=pairs.filter(([single,multi])=>single.fall&&single.attempts.some(visible)&&recovered(multi))
saves.sort((a,b)=>b[1].attempts.length-a[1].attempts.length||a[1].slip-b[1].slip)
assert(saves.length,'No matched one-step fall and visible multi-step recovery')
const [single,multi]=saves[0],grip=multi.grip
const mirror=run({grip,angle:-90})
const brush=run({grip,tap:155}),coincident=run({grip,tap:157})
assert.deepEqual(brush.pushes,[121,155])
assert.equal(brush.attempts[0].land,multi.attempts[0].land)
assert.equal(brush.attempts[0].judged,multi.attempts[0].judged)
assert.equal(brush.attempts[0].outcome,'Planted')
assert(Math.abs(brush.attempts[0].residual-multi.attempts[0].residual-.055)<1e-6)
assert.equal(coincident.attempts[0].land,multi.attempts[0].land)
assert.equal(coincident.attempts[0].judged,158)
assert.equal(coincident.attempts[0].outcome,'Planted')
expect(recovered(brush)&&recovered(coincident),'An incidental tap prevented recovery')
expect(recovered(mirror)&&mirror.attempts[0].foot!==multi.attempts[0].foot,'Mirror did not switch feet and recover')
expect(multi.slip>pairs.at(-1)[1].slip,'Selected low grip did not produce extra planted slip')
const six=run({grip:.08,kick:1.05,steps:6,settle:.15,cadence:.14})
expect(six.attempts.length===6&&recovered(six),'Expected six alternating landings on the low-grip run')
const controls=[single,run({grip,steps:2}),multi,...[4,5,6].map(steps=>run({grip,steps})),
  ...[.14,.45].map(cadence=>run({grip,cadence})),...[.15,1.2].map(settle=>run({grip,settle}))]
expect(controls[6].attempts[1]?.land<controls[7].attempts[1]?.land,'Cadence did not change the second landing')
expect(controls[8].attempts.length>controls[9].attempts.length,'Settling speed did not affect follow-up steps')
const safety=[
  ['Still',run({kick:0})],['Touch',run({kick:.02,threshold:.3})],
  ['Falling disabled',run({grip,steps:1,knock:false})],['Threshold 6',run({grip,steps:1,threshold:6})],
  ['Strong shove',run({grip:.95,kick:4})]
]
for(const [name,q] of safety.slice(0,4))expect(!q.fall,name+' unexpected knockdown')
for(const [name,q] of safety.slice(0,2))expect(!q.attempts.length,name+' unexpected recovery step')
expect(safety.at(-1)[1].fall===start,'Large shove did not cause immediate fall')
const pulse=[
  {grip:.95,kick:.85,pulses:3,gapMs:200},
  {grip:.95,kick:.85,pulses:3,gapMs:200,second:180},
  {grip:.35,kick:.85,pulses:4,gapMs:600,second:90},
  {grip:.95,kick:.02,pulses:8,gapMs:1500,second:180}
].map(opts=>{
  const a=run(opts,true),b=run(opts,true)
  assert.equal(a.digest,b.digest,'Pulse replay changed '+JSON.stringify(opts))
  return a
})
const peak=Math.max(...trials.map(q=>q.maxExtra)),tested=trials.reduce((n,q)=>n+q.checks,0)
const fmt=x=>Number.isFinite(x)?x.toFixed(2):'–'
const stop=q=>q.stand?ms(q.stand-q.pushes.at(-1)):'–'
const feet=q=>q.attempts.filter(a=>a.land).map(a=>a.foot).join(' → ')||'–'
const result=q=>q.fall?(q.up?'Fall, got up':'Fall'):q.stand?'Stayed up':'Unsettled'
const row=cells=>'| '+cells.join(' | ')+' |'
const summary=trials.length+' trials, '+saves.length+' paired saves, '+tested+' upright ticks, peak unexplained velocity '+peak.toExponential(2)+' m/s'
if(process.argv.includes('--save')){
  const report=[
    '# Fieldlab 21 · Recovery steps','',
    'At grip '+fmt(grip)+', a 1.10 m/s sideways shove led to a fall with one recovery step available. With up to three steps the runner stayed upright. Reversing the shove switched the first recovery foot.','',
    '## Matched grip sweep','',
    'Each run starts at rest on level ground, with seed 2048, phase 0.50 and adaptive feet. The shove occurs on tick 121 at 1.25 m height. Only the step budget changes within each pair. A dash in a landing sequence means that no loaded recovery landing was measured.','',
    '| Grip | One step | Landings | Up to three steps | Landings | Slip (mm) | Stable stop (ms) |',
    '| ---: | --- | --- | --- | --- | ---: | ---: |',
    ...pairs.map(([a,b])=>row([fmt(a.grip),result(a),feet(a),result(b),feet(b),mm(b.slip),stop(b)])),'',
    'Slip and stop refer to the three-step run. Slip sums both planted sole pivots relative to the surface from the shove until the first fall or the end of the run. A stable stop requires 30 consecutive grounded ticks below 0.04 m/s with balance below 0.24, a loaded foot and no ongoing step or fall. Stop time begins with the last shove.','',
    '## Foot motion at grip '+fmt(grip),'',
    'Across the eight paired settings, the extra steps prevented '+saves.length+' falls. The example below selects the longest measured recovery sequence and breaks ties by lower slip. Each landing requires an unloaded interval followed by positive contact load. Both recovery runs also check alternating feet, more than 10 mm lift and travel, and landing positions at least 30 mm apart.','',
    'In the rightward three-step trial the runner moved up to '+mm(multi.peak)+' mm from the start. The combined slip of the two planted soles reached '+mm(multi.slip)+' mm. The largest ankle displacement in one tick was '+mm(multi.ankle)+' mm.','',
    '| Direction and budget | Step | Foot | Lift (mm) | Travel (mm) | Loaded tick | Target error (mm) | Check tick | Speed at check (m/s) |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...[single,multi,mirror].flatMap(q=>q.attempts.map(a=>row([(q.angle<0?'Left':'Right')+' · '+q.steps,a.index,a.foot,mm(a.lift),a.land?mm(a.travel):'–',a.land||'–',a.land?mm(a.error):'–',a.judged||'–',fmt(a.residual)]))),'',
    'Lift is the highest unloaded ankle position above its 95 mm standing height. Travel measures horizontal ankle displacement from the tick before that step to its first loaded contact. Target error is the distance to the proposed landing point in the horizontal plane. At the later check tick, the controller assesses the speed still present along the shove direction. The test compares this with the preceding frame’s root speed.','',
    '## Step settings','',
    'Each trial repeats the selected rightward shove. The budget is a maximum. Cadence and settling speed are configured values.','',
    '| Budget | Cadence (s) | Settle (m/s) | Landings | Outcome | Stable stop (ms) |',
    '| ---: | ---: | ---: | --- | --- | ---: |',
    ...controls.map(q=>row([q.steps,fmt(q.cadence),fmt(q.settle),feet(q),result(q),stop(q)])),'',
    'A separate six-step trial used grip 0.08, a 1.05 m/s shove, 0.14 s cadence and 0.15 m/s settling speed. The loaded sequence was '+feet(six)+' on ticks '+six.attempts.map(a=>a.land).join(', ')+'. The total planted slip was '+mm(six.slip)+' mm.','',
    '## Repeated pushes','',
    'An extra 0.055 m/s tap on tick 155 preserved the original target and first landing. The tick 157 speed check increased by exactly 0.055 m/s within numerical tolerance. A tap on tick 157 itself delayed the check to tick 158 without restarting the step.','',
    'The first push points along positive X. Each subsequent direction adds the listed angle to the preceding one. Each sequence produced identical poses, contacts, responses, velocities and fall events on repeat in this Node runtime.','',
    '| Grip | Push (m/s) | Count | Gap (ms) | Turn (°) | Hit ticks | Falls | Stop after last hit (ms) |',
    '| ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |',
    ...pulse.map(q=>row([fmt(q.grip),fmt(q.kick),q.pulses,q.gapMs,q.second,q.pushes.join(', '),q.stats.knockdowns,stop(q)])),'',
    '## Control runs','',
    '| Condition | Grip | Shove (m/s) | Step budget | Landings | Outcome |',
    '| --- | ---: | ---: | ---: | --- | --- |',
    ...safety.map(([name,q])=>row([name,fmt(q.grip),fmt(q.kick),q.steps,feet(q),result(q)])),'',
    '## Velocity check','',
    'On a stationary flat floor with no drive command, braking can reduce speed along the previous velocity. The test subtracts each scheduled shove from the measured horizontal velocity, then checks the remainder against that braking constraint. Across '+tested+' upright ticks the largest discrepancy was '+peak.toExponential(2)+' m/s. This check excludes falls and the return to standing.','',
    ...(checks.length?checks.map(s=>'- '+s):['All checks passed across '+trials.length+' runs.']),
    '','These are simulated contacts and ankle trajectories. Run `node tests/multistep.cjs --save` to regenerate this report.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/multistep.md'),report.join('\n'))
}
console.log((checks.length?'FAIL':'PASS')+' · '+summary)
if(checks.length){console.error(checks.join('\n'));process.exitCode=1}
