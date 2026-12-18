'use strict'
// Fieldlab 19 · Classic. Run from the extracted kit with node tests/fall.cjs [--save].
// Use the public Trial.step path for every tick, including forced manual falls.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {Trial,defaultConfig}=require('./env.cjs')
const HZ=120, seconds=n=>(n/HZ).toFixed(3), mm=n=>(1000*n).toFixed(1)
const phaseNames=['Falling','Down','Rising']
const names=['hip','chest','head','L hip','L knee','L ankle','L toe','L shoulder','L elbow','L wrist',
  'R hip','R knee','R ankle','R toe','R shoulder','R elbow','R wrist']
function points(pose){
  return names.map(name=>{
    const [part,joint]=name.split(' ')
    const v=joint?pose[part][joint]:pose[part]
    return [v.x,v.y,v.z]
  })
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const metrics=()=>({step:0,when:0,where:'',ankle:0,hip:0,head:0,bone:0,lowest:Infinity})
function begin(label,cfg,hash=false){
  cfg.ragdoll.mode="Classic";cfg.impact.enabled=false
  const t=new Trial(cfg)
  const events=[],hits=[],m=metrics(),trace=hash?createHash('sha256'):null
  let prev=points(t.frame.pose),lastPhase=false
  const labelAt=()=>label+' at tick '+t.tick
  function step(cmd){
    const f=t.step(cmd),at=labelAt(),p=points(f.pose)
    const active=phaseNames.includes(f.state)
    assert.equal(!!f.fall,active,at+' fall metadata')
    assert(Number.isFinite(f.root.x+f.root.y+f.root.z+f.speed+f.velocity.y),at+' root')
    assert(p.every(q=>q.every(Number.isFinite)),at+' non-finite joint')
    if(f.effects.pendulum&&f.effects.hits)hits.push(f.tick)
    if(f.fallEvent)events.push({tick:f.tick,name:f.fallEvent,state:f.state})
    if(active){
      assert.equal(f.fall.phase,f.state,at+' phase')
      assert(Number.isFinite(f.fall.time)&&f.fall.time>=0,at+' phase clock')
      assert(Number.isFinite(f.fall.power)&&f.fall.power>=0,at+' power')
      assert(f.fall.cause,at+' missing trigger')
      assert.notEqual(f.recoveryEvent,'Recovered',at+' recovery credited before standing')
      if(f.state==='Down'){
        assert(f.contacts.every(c=>c.load===0)&&!f.feet.some(Boolean),at+' boot load while down')
        assert(p[0][1]-f.root.y<.5&&p[2][1]-f.root.y<.65,at+' head or pelvis still upright')
      }
    }
    // Check both transition boundaries. A fallback that jumps straight from
    // an upright pose to the ground would otherwise escape a within-phase test.
    if(active||lastPhase){
      for(let i=0;i<p.length;i++){
        const d=length(p[i],prev[i])
        if(d>m.step)Object.assign(m,{step:d,when:f.tick,where:names[i]})
        if(i===0)m.hip=Math.max(m.hip,d)
        if(i===2)m.head=Math.max(m.head,d)
        if(i===5||i===12)m.ankle=Math.max(m.ankle,d)
        m.lowest=Math.min(m.lowest,p[i][1]-f.root.y)
      }
      for(const s of [3,10])for(const [a,b,len] of [[0,1,.425],[1,2,.44],[4,5,.295],[5,6,.265]]){
        const err=Math.abs(length(p[s+a],p[s+b])-len)
        m.bone=Math.max(m.bone,err)
      }
      assert(length(p[3],p[10])>.10&&length(p[7],p[14])>.20,at+' joint pairs collapsed')
      assert(length(p[0],p[1])>.31&&length(p[0],p[1])<.72,at+' trunk collapsed or stretched')
    }
    trace?.update(JSON.stringify([f.tick,f.state,f.fallEvent,f.fall,f.pose,f.root,f.velocity,f.contacts,f.effects]))
    prev=p;lastPhase=active
    return f
  }
  function end(){
    const count=name=>events.filter(e=>e.name===name).length
    const s=t.stats
    assert.equal(s.knockdowns,count('Knockdown'),label+' knockdown counter')
    assert.equal(s.getups,count('Get up'),label+' getup counter')
    assert(s.getups<=s.knockdowns,label+' invalid getup count')
    t.terrain.dispose()
    return {label,events,hits,m,s,ticks:t.tick,digest:trace?.digest('hex')}
  }
  return {t,step,end,events,hits}
}

function swing(label,params={},knock={},hash=false){
  const cfg=defaultConfig('pendulum')
  Object.assign(cfg.params,params)
  Object.assign(cfg.knock,knock)
  const run=begin(label,cfg,hash)
  while(!run.t.done){
    run.step()
    assert(run.t.tick<45*HZ,label+' unbounded automatic trial')
  }
  return run.end()
}
function flat(label,{method='rise',moving=false,hold=.85}={}){
  const cfg=defaultConfig('flat')
  cfg.mode='manual'
  Object.assign(cfg.knock,{enabled:true,auto:method==='auto',hold})
  const {t,step,end,events}=begin(label,cfg)
  const go={z:-1,speed:2.85}
  for(let i=0;i<110;i++)step(moving?go:{})
  const requested=t.tick+1
  const f=step({fall:true})
  assert.equal(f.fallEvent,'Knockdown',label+' ignored manual fall')
  assert.equal(f.state,'Falling')
  while(t.frame.state==='Falling'&&t.tick-requested<2*HZ)step({})
  assert.equal(t.frame.state,'Down',label+' never settled')
  const down=t.tick
  assert.equal(t.frame.fall.support,moving?'Prone':'On back',label+' wrong rest orientation')
  if(method!=='auto'){
    // Outwait automatic recovery. Movement alone should not press Get up.
    for(let i=0;i<2*HZ;i++){
      const f=step(i>HZ?go:{})
      assert.equal(f.state,'Down',label+' stood before request at '+f.tick)
    }
    step({[method]:true})
  }
  while(!events.some(e=>e.name==='Get up')&&t.tick-down<6*HZ)step({})
  assert.deepEqual(events.map(e=>e.name),['Knockdown','Down','Rising','Get up'],label+' phase sequence')
  const holdTicks=events[2].tick-down
  if(method==='auto')assert(Math.abs(holdTicks-hold*HZ)<=2,label+' hold time off by '+(holdTicks-hold*HZ)+' ticks')
  else assert.equal(holdTicks,2*HZ+1,label+' did not start rising on command')
  const z=t.frame.root.z
  for(let i=0;i<HZ;i++)step(go)
  const advance=z-t.frame.root.z
  assert(advance>1&&t.frame.speed>2&&t.frame.grounded,label+' movement did not resume')
  const row=end()
  return {...row,advance,holdTicks}
}
function interrupt(){
  const cfg=defaultConfig('flat')
  cfg.mode='manual'
  Object.assign(cfg.knock,{enabled:true,auto:true,hold:.4})
  const {t,step,end}=begin('Second shove',cfg)
  step({fall:true})
  const waitFor=phase=>{
    const start=t.tick
    while(t.frame.state!==phase&&t.tick-start<3*HZ)step({})
    assert.equal(t.frame.state,phase)
  }
  waitFor('Down')
  for(let i=0;i<20;i++)step({})
  const hit=step({ix:3.5})
  assert.equal(hit.fallEvent,'Hit again')
  assert.equal(hit.state,'Down')
  waitFor('Rising')
  assert(t.tick-hit.tick>=.4*HZ,'Rest clock ignored second shove')
  for(let i=0;i<65;i++)step({})
  const interrupted=step({iz:-3.5})
  assert.equal(interrupted.fallEvent,'Knockdown')
  assert.equal(interrupted.state,'Falling')
  for(let i=0;i<4*HZ&&t.frame.fall;i++)step({})
  const row=end()
  assert.equal(row.s.getups,1)
  assert.equal(row.s.knockdowns,2)
  return row
}
const normal=swing('Default',{}, {},true),repeat=swing('Default replay',{}, {},true)
assert.equal(repeat.digest,normal.digest,'Replay diverged')
assert(normal.s.knockdowns>0&&normal.s.getups>0,'Default impact did not exercise knockdown and recovery')
assert(normal.hits.includes(normal.events[0].tick),'Default fall did not start on an impact')
const off=swing('Disabled',{}, {enabled:false}),zero=swing('Zero mass',{mass:0})
assert(off.hits.length>0&&off.s.knockdowns===0,'Disabled knockdowns did not retain contacts')
assert.equal(zero.hits.length,0)
assert.equal(zero.s.knockdowns,0)
assert.equal(normal.hits[0],off.hits[0],'Mismatch before first contact')
const delayed=swing('Threshold 3.2',{}, {threshold:3.2}),resistant=swing('Threshold 4.0',{}, {threshold:4})
assert(delayed.hits.length>=2&&delayed.events[0]?.tick===delayed.hits[1],'Higher threshold should resist the first hit')
assert(resistant.hits.length>=2&&!resistant.events.length,'Threshold 4 did not resist both contacts')
const swings=[normal,off,zero,delayed,resistant,swing('Light bob',{mass:4}),swing('Heavy bob',{mass:110}),swing('Slick floor',{grip:.05})]
const flatRows=[flat('Get up'),flat('Jump command',{method:'jump',moving:true}),
  flat('Automatic',{method:'auto'}),flat('Long hold',{method:'auto',hold:1.5,moving:true})]
const interrupted=interrupt()
for(const r of [...flatRows,interrupted,...swings.filter(row=>row.s.knockdowns)]){
  const m=r.m,tag=r.label+' tick '+m.when+' '+m.where
  assert(m.ankle<=.115&&m.head<=.115&&m.hip<=.115&&m.step<=.17,tag+' sudden movement '+mm(m.step)+' mm')
  assert(m.bone<=.06,tag+' excessive limb length error '+mm(m.bone)+' mm')
  assert(m.lowest>=-.03,tag+' joint below floor '+mm(m.lowest)+' mm')
}
console.log('PASS · '+(swings.length+1)+' pendulum runs, '+flatRows.length+' commanded falls, interrupted getup, matched per-tick replay and manual movement resumption')
if(process.argv.includes('--save')){
  const rows=[
    '# Fieldlab 19 · Classic · Knockdown checks','',
    'These trials use the same 120 Hz motor as the game. Run `node tests/fall.cjs --save` to repeat them. All start at phase 0.50 on the centre line with seed 2048 and adaptive feet. The command speed is 2.85 m/s.','',
    '## Pendulum contacts','',
    'The first default impact arrived on tick '+normal.hits[0]+'. The paired run with knockdowns disabled matched that first contact. Zero bob mass removed all strikes. The second default run reproduced the same sequence of poses, motion, fall states, events, contacts and hazard effects in this runtime.','',
    '| Condition | Result | Time (s) | Impacts | Knockdowns | Hit again | Getups |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...swings.map(r=>'| '+[r.label,r.s.reason,seconds(r.ticks),r.hits.length,r.s.knockdowns,r.events.filter(e=>e.name==='Hit again').length,r.s.getups].join(' | ')+' |'),'',
    'Raising the threshold from 1.15 to 3.2 delayed the fall from the first strike on tick '+normal.hits[0]+' until the second strike on tick '+delayed.events[0].tick+'. At 4.0 the runner resisted both strikes.','',
    'The light and heavy bobs weigh 4 kg and 110 kg. The slick condition uses grip 0.05. The default uses a 24 kg bob and grip 0.95. A repeated hit can interrupt recovery. Finishing the route alone does not establish pose quality.','',
    '## Commanded falls on level ground','',
    'The first and third runs start from rest. The other two start in motion. In both manual runs the body stayed down for two seconds, including one second of forward input. The rise request and jump command each started the recovery on the command tick. Boot loads stayed zero while down.','',
    '| Recovery | Fall (s) | Hold (s) | Rise (s) | Travel in next second (m) | Largest joint step (mm) | Peak limb error (mm) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...flatRows.map(r=>{
      const e=r.events
      return '| '+[r.label,seconds(e[1].tick-e[0].tick),seconds(r.holdTicks),seconds(e[3].tick-e[2].tick),r.advance.toFixed(2),mm(r.m.step)+' ('+r.m.where+')',mm(r.m.bone)].join(' | ')+' |'
    }),'',
    'A separate interrupted trial applied a 3.5 m/s lateral shove while down, then a forward shove of the same size 65 ticks into the rise. The first shove restarted the rest timer. The second started a new fall. The runner completed one getup after two knockdowns.','',
    'The joint step is the largest world-space displacement in one simulation tick between fall initiation and completion of the rise, including both transitions. Limb error is the largest change from the reference length of a thigh, shin, upper arm or forearm. These checks cover joint centres. Mesh contact and human biomechanics require separate validation.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/knockdown.md'),rows.join('\n'))
}
