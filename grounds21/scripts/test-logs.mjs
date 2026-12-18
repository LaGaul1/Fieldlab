import fs from 'node:fs'
import vm from 'node:vm'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import api from '../worker/api.js'
const db=new DatabaseSync(':memory:')
db.exec(fs.readFileSync('drizzle/0001_playtests.sql','utf8'))
const DB={prepare:q=>({bind:(...args)=>()=>db.prepare(q).run(...args)}),batch:list=>list.map(f=>f())}
const loggerFile=['src/logger.js','../src/logger.js','worker/logger.js'].find(p=>fs.existsSync(p))
const code=fs.readFileSync(loggerFile,'utf8')+';flight'
let online=false, packets=[], requests=0, status={}, errors=[]
const storage={getItem(k){return this[k]},removeItem(k){delete this[k]},setItem(k,v){this[k]=v}}
const call=(body,headers={})=>api.fetch(new Request('https://test.local/api/playtest',{method:'POST',body,headers:{'content-type':'application/json',...headers}}),{DB})
const config={station:'rocks',params:{tilt:33},seed:53234,runner:{offset:0,route:'Cross'},mode:'auto',adapt:true}
const v={x:0,y:1,z:0},limb={hip:v,knee:v,ankle:v,toe:v,shoulder:v,elbow:v,wrist:v}
const contact={id:3,mu:.85,load:1,slip:.35,point:v,normal:v,target:v}
const s={device:'controller',fps:60,speed:2.85,state:'Run',feet:[true,false],root:v,contacts:[contact,contact],
  pose:{L:limb,R:limb,hip:v,chest:v,head:v,forward:v},grounded:true,adapt:true}
function game(protocol='https:'){
  const hooks={}
  const ctx={location:{protocol},crypto,localStorage:storage,addEventListener:(k,f)=>hooks[k]=f,
    document:{addEventListener(){},getElementById(){return status}},setInterval(){},
    fetch:async (url,opts)=>{
      requests++
      if(!online)throw Error()
      packets.push(opts.body)
      const result=await call(opts.body).catch(e=>{errors.push(e);throw e})
      if(!result.ok)errors.push(result.status)
      return result
    }}
  const logger=vm.runInNewContext(code,ctx)
  logger.reset(config)
  const drive=(lo,hi)=>{for(let tick=lo;tick<=hi;tick++)logger.record({...s,tick},{x:Math.sin(tick),z:Math.cos(tick),jump:false,speed:5.6,ix:0,iz:0})}
  return {hooks,logger,drive}
}
const delay=()=>new Promise(r=>setTimeout(r,50))
const local=game('file:')
local.drive(1,130);local.logger.end()
assert.equal(requests,0);assert.equal(local.logger.enabled,false)
const a=game()
a.drive(1,277)
a.hooks.pagehide()
await delay()
assert.equal(Object.keys(storage).filter(k=>k.startsWith('fieldlab21.packet.')).length,3)
online=true
const b=game()
await delay()
assert.deepEqual(errors,[])
assert.equal(packets.length,3)
const one=sql=>db.prepare(sql).get()
assert.equal(one('select max(tick) n from poses').n,277)
assert.equal(one('select count(*) n from poses').n,35)
assert.equal((await call(packets[0])).status,200)
assert.equal(one('select received from playtests').received,3)
assert.equal(one('select latest from playtests').latest,3)
assert.equal(one('select peak_slip_mps n from playtests').n,.35)
b.drive(1,15)
assert.equal(b.logger.flag(8),true)
assert.equal(b.logger.flag(10),true)
assert.equal(b.logger.toggle(),false)
b.drive(16,20);b.logger.end()
await delay()
assert.equal(packets.length,5)
assert.equal(one('select max(flags) n from playtests').n,2)
assert.equal(one('select count(*) n from intervals where ticks=0 and flag_tick=10').n,1)
assert.equal(b.logger.toggle(),true)
b.drive(21,23)
b.logger.reset({...config,station:'rollers'})
b.drive(1,360)
b.logger.end()
await delay()
assert.deepEqual(errors,[])
assert.equal(one('select count(*) n from playtests').n,3)
assert.equal(one("select seconds from playtests where station='rollers'").seconds,3)
assert.equal(one('select count(*) n from intervals where ticks=3 and last_tick=23').n,1)
assert.equal(status.textContent,'Saved')
assert.equal((await call(packets[0],{'sec-fetch-site':'cross-site'})).status,403)
assert.equal((await call('x'.repeat(52001))).status,413)
assert.equal((await call('{}')).status,400)
assert.equal((await call(packets[0].replace('"rocks"','"bogus"'))).status,400)
console.log('PASS file mode, offline retry, duplicate resend, short packets, flags, opt-out, reset, validation and SQL')
const all=(sql,...args)=>db.prepare(sql).all(...args)
function recover(run,seq,field){
  const row=db.prepare('select * from intervals where run=? and seq=?').get(run,seq)
  const tail=all('select * from packet_parts where run=? and seq=? and field=? order by part',run,seq,field)
  assert.equal(row[field==='events'?'event_parts':'control_parts'],tail.length+1)
  return [row[field],...tail.map(e=>e.data)].flatMap(t=>{assert.ok(t.length<=1750);return JSON.parse(t)})
}
const first=JSON.parse(packets[0])
assert.ok(JSON.stringify(first.controls).length>2044)
assert.deepEqual(recover(first.run,first.seq,'controls'),first.controls)
assert.equal(one("select count(*) as n from playtests where build='21'").n,3)
const course=['rocks','chaos','gust','mud','drop','pendulum'].map(station=>({station,params:{},seed:482}))
const c=game(),prior=packets.length
c.logger.reset({...config,course,station:'drop',runner:{...config.runner,route:'Double push',gapMs:220,second:120}})
for(let tick=1;tick<=390;tick++){
  const frame={...s,tick,zone:'drop',root:{x:0,y:0,z:-110-tick/100}}
  if(tick===160){frame.effects={drops:2,lossL:1,lossR:0,dropId:-1120};frame.trigger='Support lost'}
  if(tick===168)frame.effects={lossR:1,dropId:-1121,drops:1}
  if(tick===175)frame.effects={restores:2}
  if(tick===180){frame.zone='pendulum';frame.effects={pendulum:3,hits:1,side:-1,bobSpeed:5.308,strikeHeight:1.75};frame.trigger='Pendulum'}
  if(tick===207){frame.recoveryEvent='Recovered';frame.recoveryMs=225}
  c.logger.record(frame,{x:Math.sin(tick),z:Math.cos(tick),speed:4.2})
  if(tick===164)assert.ok(c.logger.flag())
}
c.logger.end()
assert.ok(c.logger.flag(190))
await delay()
assert.deepEqual(errors,[])
const run=JSON.parse(packets[prior]).run
assert.equal(db.prepare('select distance_m from playtests where run=?').get(run).distance_m,3.9)
const rows=all('select * from flag_traces where run=? order by seq,part',run)
for(const tick of [164,190]){
  const trace=rows.filter(r=>r.flag_tick===tick)
  assert.ok(trace.length>0)
  const path=trace.flatMap(q=>JSON.parse(q.path))
  const supports=trace.flatMap(q=>JSON.parse(q.feet))
  const events=trace.flatMap(q=>JSON.parse(q.events))
  const offsets=all('select tick from poses where run=? and tick between ? and ? order by tick',run,tick-120,tick+120).map(r=>r.tick-tick)
  assert.deepEqual(path.map(p=>p[0]),offsets)
  assert.deepEqual(supports.map(p=>p[0]),offsets)
  assert.deepEqual(supports[0][2],[3,850,1000,350,0])
  assert.ok(offsets[0]<=-113&&offsets.at(-1)>=113)
  assert.deepEqual(events.find(e=>e[1]==='pendulum'),[180,'pendulum',3,1,1750,-1,5308])
  assert.deepEqual(events.find(e=>e[1]==='Recovered'),[207,'Recovered',225])
  for(const kind of ['lossL','lossR','drops','restores','hit','trigger'])assert.ok(events.some(e=>e[1]===kind))
}
assert.ok(rows.every(r=>[r.path,r.feet,r.events].every(v=>v.length<1750)))
assert.equal((await call(packets[prior+1])).status,200)
assert.deepEqual(all('select * from flag_traces where run=? order by seq,part',run),rows)
const large={...config,course,station:'pendulum',runner:{offset:0,route:'Cutback'}}
for(const section of course)section.params=Object.fromEntries(Array.from({length:30},(_,j)=>['setting'+j,Math.sin(j)]))
c.logger.reset(large)
c.logger.record({...s,tick:1,root:{x:0,y:0,z:-140}}, {x:0,z:0,speed:1})
c.logger.end()
await delay()
const pending=JSON.parse(packets.at(-1))
assert.equal(pending.totals.distance,0)
const rawConfig=all("select data from packet_parts where run=? and field='config' order by part",pending.run).map(q=>q.data)
assert.ok(rawConfig.length>=2&&rawConfig.every(t=>t.length<=1750))
assert.deepEqual(JSON.parse(rawConfig.join('')),large)
const invalid={...pending,config:{...large,course:[...course,course[0]]}}
assert.equal((await call(JSON.stringify(invalid))).status,400)
assert.deepEqual(errors,[])
console.log('PASS 21 exact analog inputs, six stations, deck loss, pendulum, recovery, live + replay windows and viewer-sized fields')
// Controller drift can repeatedly cross .05 while stationary. Deliberate
// braking should still fire once, and every analog sample must survive.
const k=game(),begin=packets.length
const knock={enabled:true,threshold:1.15,hold:.85,auto:true}
k.logger.reset({...config,knock,runner:{...config.runner,speed:2.5,fallAt:3}})
const expected=[]
for(let tick=1;tick<=255;tick++){
  const frame={...s,tick,root:{x:0,y:0,z:8},state:'Idle',speed:0}
  const cmd={x:0,z:tick%2?.051:.049,speed:2.5,fall:tick===119,rise:tick===181}
  if(tick>=70&&tick<119){
    frame.state='Walk';frame.speed=1
    if(tick<85)cmd.z=-1
    else if(tick===85)cmd.z=-.13
    else if(tick===86)cmd.z=-.06
    else if(tick===87)cmd.z=0
  }
  if(tick>=119&&tick<210){
    frame.state=tick<135?'Falling':tick<181?'Down':'Rising'
    frame.fall={phase:frame.state,cause:'Manual',power:1.25,time:(tick-119)/120,support:'Right hip'}
    frame.speed=.35
    cmd.z=tick%2?1:0
  }
  frame.fallEvent=({119:'Knockdown',135:'Down',155:'Hit again',181:'Rising',210:'Get up'})[tick]
  k.logger.record(frame,cmd)
  expected.push([tick,cmd.z,+cmd.fall,+cmd.rise])
}
k.logger.end()
assert.ok(k.logger.flag(160))
await delay()
assert.deepEqual(errors,[])
const knockPackets=packets.slice(begin).map(t=>JSON.parse(t))
const knockRun=knockPackets[0].run
assert.deepEqual(JSON.parse(db.prepare('select config from playtests where run=?').get(knockRun).config).knock,knock)
const records=knockPackets.flatMap(p=>recover(knockRun,p.seq,'controls'))
let inputIndex=0
for(const [tick,z,fall,rise] of expected){
  while(records[inputIndex+1]?.[0]<=tick)inputIndex++
  const cmd=records[inputIndex]
  assert.deepEqual([cmd[2],cmd[7],cmd[8]],[z,fall,rise])
}
const notes=knockPackets.flatMap(p=>recover(knockRun,p.seq,'events'))
assert.deepEqual(notes.filter(e=>e[1]==='brake').map(e=>e[0]),[87])
const labels=['Knockdown','Down','Hit again','Rising','Get up']
const knocks=notes.filter(e=>labels.includes(e[1]))
assert.deepEqual(knocks.map(e=>e[1]),labels)
assert.deepEqual(knocks[0],[119,'Knockdown','Falling','Manual',1.25,0,'Right hip'])
assert.deepEqual(knocks.at(-1),[210,'Get up','Idle','Manual',1.25,750,'Right hip'])
const review=all('select events from flag_traces where run=? order by part',knockRun).flatMap(r=>JSON.parse(r.events))
assert.deepEqual(review.filter(e=>labels.includes(e[1])),knocks)
const invalidKnock={...knockPackets[0],config:{...config,knock:{...knock,threshold:-1}}}
assert.equal((await call(JSON.stringify(invalidKnock))).status,400)
const malformed=structuredClone(knockPackets[0])
malformed.controls[0][7]=2
assert.equal((await call(JSON.stringify(malformed))).status,400)
const legacy={...first,controls:first.controls.map(q=>q.slice(0,7))}
assert.equal((await call(JSON.stringify(legacy))).status,200)
console.log('PASS knockdown phases, repeated hit, manual commands, drift rejection, retained analog values, old control shape')
// The episode spans multiple packets. Peak ticks need not be pose ticks.
for(const [mode,pace,grip,drive,substeps,height] of [
  ['Active','Game',1,55,2,1.25],['Passive','Capture',0,0,1,.4],['Classic','Game',2,100,4,1.8]
]){
  const solver=game().logger,start=packets.length
  const ragdoll={mode,drive,grip,substeps,pace,height}
  if(mode==='Active')Object.assign(ragdoll,{soft:70,tension:35,spin:45})
  if(mode==='Passive')Object.assign(ragdoll,{soft:0,tension:0,spin:0})
  solver.reset({...config,knock,ragdoll})
  for(let tick=1;tick<=265;tick++){
    const frame={...s,tick}
    if(tick>=10&&tick<205){
      frame.state=tick<42?'Falling':tick<141?'Down':'Rising'
      frame.fall={phase:frame.state,cause:'Pendulum',power:1.65,time:(tick-10)/120,support:'Hip'}
      if(mode!=='Classic')frame.rag={
        mode,orientation:tick<35?'Side':'Back',strike:tick<70?'Chest':'Hip',
        first:tick>=25?'Wrist':'',firstAt:tick>=25?.121:undefined,contacts:tick>=25?['Wrist','Hip']:[],
        stretch:tick===19?.0123456:.0004,depth:tick===136?.0000321:0,speed:tick===149?3.87:1.26
      }
    }
    frame.fallEvent=({10:'Knockdown',42:'Down',70:'Hit again',141:'Rising',205:'Get up'})[tick]
    solver.record(frame,{x:0,z:0,speed:2.5})
    if(tick===116)assert.equal(solver.flag(),true)
  }
  solver.end()
  await delay()
  assert.deepEqual(errors,[])
  const allPackets=packets.slice(start).map(t=>JSON.parse(t))
  const id=allPackets[0].run
  assert.deepEqual(JSON.parse(db.prepare('select config from playtests where run=?').get(id).config).ragdoll,ragdoll)
  const diagnostics=allPackets.flatMap(p=>recover(id,p.seq,'events'))
  const entries=label=>diagnostics.filter(e=>e[1]===label)
  assert.deepEqual(entries('Fall model'),[[10,'Fall model',mode]])
  if(mode==='Classic'){
    assert.equal(entries('Rag peaks').length,0)
    assert.equal(entries('First contact').length,0)
    continue
  }
  assert.deepEqual(entries('Rag strike'),[[10,'Rag strike','Chest','Side'],[70,'Rag strike','Hip','Back']])
  assert.deepEqual(entries('First contact'),[[25,'First contact','Wrist',121,'Side',2,'Wrist','Hip']])
  assert.deepEqual(entries('Rise orientation'),[[141,'Rise orientation','Back']])
  assert.equal(entries('Rag peaks')[0][3],'Open')
  const summary=entries('Rag peaks').at(-1)
  assert.deepEqual(summary,[205,'Rag peaks',10,'End',.0123456,19,.0000321,136,3.87,149])
  const trace=all('select events from flag_traces where run=? order by part',id).flatMap(q=>JSON.parse(q.events))
  assert.deepEqual(trace.find(e=>e[1]==='Rag peaks'&&e[3]==='End'),summary)
  for(const patch of [{mode:'Other'},{pace:'Other'},{drive:-.1},{drive:101},{grip:-1},{grip:2.1},
    {soft:-1},{soft:101},{tension:-1},{tension:101},{spin:-1},{spin:101},
    {substeps:0},{substeps:2.5},{substeps:5},{height:.3999},{height:1.8001},{unknown:1}]){
    const malformed=structuredClone(allPackets[0])
    Object.assign(malformed.config.ragdoll,patch)
    assert.equal((await call(JSON.stringify(malformed))).status,400)
  }
}
console.log('PASS 21 ragdoll configuration bounds, impacts, contact, rise, per-tick peaks and flagged trace')
// Keep a single diagnostic object alive across ticks. One hit can trigger
// several responses. A second hit may repeat the previous response.
const impact={enabled:true,reach:.42,delay:.18,brace:55,hands:false}
const impactStart=packets.length,rec=game().logger
rec.reset({...config,impact})
const aHit={reaction:'Touch',part:'L Hip',impulse:42.6,closing:3.82,dv:.568,torque:11.432,
  margin:-.07123,grip:.45,foot:'',age:0}
for(let tick=1;tick<=170;tick++){
  const frame={...s,tick}
  if(tick>=11&&tick<144){
    aHit.age=(tick-(tick>=112?112:11))/120
    if(tick===40)aHit.reaction='Brace'
    if(tick===88)Object.assign(aHit,{reaction:'Step',foot:'L',step:'Reaching',target:{x:-.3,y:.095,z:2},edge:.2,demand:.35,extension:.18})
    if(tick===109)aHit.step='Planted'
    if(tick===112)aHit.step=''
    if(tick===112||tick===11)frame.effects={hits:1,impulse:42.6,closing:3.82,effectiveMass:15.125,
      approach:3.21,hitX:1.1,hitY:.705,hitZ:-80.45,hitPart:'L Hip',nx:1,ny:0,nz:0}
    if(tick===121){aHit.reaction='Stumble';aHit.foot='R'}
    if(tick===130)aHit.reaction='Fall'
    frame.impact=aHit
  }
  rec.record(frame,{speed:0})
  if(tick===101)assert.equal(rec.flag(),true)
}
rec.end()
await delay()
assert.deepEqual(errors,[])
const impactPackets=packets.slice(impactStart).map(t=>JSON.parse(t)),impactId=impactPackets[0].run
assert.deepEqual(JSON.parse(db.prepare('select config from playtests where run=?').get(impactId).config).impact,impact)
const impactNotes=impactPackets.flatMap(p=>recover(impactId,p.seq,'events'))
const got=label=>impactNotes.filter(e=>e[1]===label)
assert.deepEqual(got('Strike')[0],[11,'Strike','L Hip',42.6,3.82,15.125,1,0,0,1.1,.705,-80.45,3.21])
assert.deepEqual(got('Impact')[0],[11,'Impact','Touch','L Hip',42.6,3.82,.568,11.432,-.07123,.45,'-',0])
assert.deepEqual(got('Impact').map(q=>q[0]),[11,112])
assert.deepEqual(got('Reaction').map(q=>[q[0],q[2],q[10]]),[[40,'Brace','-'],[88,'Step','L'],[121,'Stumble','R'],[130,'Fall','R']])
assert.deepEqual(got('Catch').map(q=>[q[0],q[2]]),[[88,'Reaching'],[109,'Planted']])
assert.deepEqual(got('Catch')[0].slice(5),[-.3,.095,2,.2,.35,.18])
assert.deepEqual(got('Reaction end'),[[144,'Reaction end','Fall']])
assert.deepEqual(all('select events from flag_traces where run=? order by part',impactId).flatMap(r=>JSON.parse(r.events)),impactNotes.filter(e=>e[1]!=='flag'))
const badSettings=[{reach:.0999},{reach:.8001},{delay:.0799},{delay:.4501},{enabled:1},{hands:'true'},{brace:-1},{brace:101},{bad:2},
  {steps:0},{steps:7},{steps:2.5},{cadence:.139},{cadence:.451},{settle:.149},{settle:1.201}]
for(const patch of badSettings){
  const packet=structuredClone(impactPackets[0])
  Object.assign(packet.config.impact,patch)
  assert.equal((await call(JSON.stringify(packet))).status,400)
}
console.log('PASS 21 strike, impact, signed margin, repeating hit, reaction changes, expiry and flag traces')
// Exercise the actual 120 Hz solver, the browser packet encoder and the
// database-backed Worker in a single run. This uses generated inputs only.
const {Trial,defaultConfig,createEnv}= (await import('../tests/env.cjs')).default
const agent=createEnv()
for(const opts of [impact,{reach:.1,delay:.08,enabled:false,hands:false,brace:0,steps:1,cadence:.14,settle:.15},
    {reach:.8,delay:.45,enabled:true,hands:true,brace:100,steps:6,cadence:.45,settle:1.2}]){
  const obs=agent({op:'reset',impact:opts})
  assert.deepEqual(obs.config.impact,{...defaultConfig('flat').impact,...opts})
  assert.equal(obs.impact,null)
}
for(const opts of badSettings)assert.throws(()=>agent({op:'reset',impact:opts}),/invalid impact|unknown field/)
console.log('PASS 21 headless impact limits and legacy selector')
const defaults=agent({op:'reset'}).config
assert.equal(defaults.runner.pulses,3)
assert.deepEqual({...defaults.impact},{...impact,steps:3,cadence:.24,settle:.4})
for(const runner of [{route:'Double push',gapMs:50},{route:'Double push',gapMs:1500},
    {route:'Pulse test',pulses:1,gapMs:100},{route:'Pulse test',pulses:8,gapMs:1500}]){
  const resolved=agent({op:'reset',runner}).config.runner
  for(const [key,value] of Object.entries(runner))assert.equal(resolved[key],value)
  assert.equal((await call(JSON.stringify({...first,config:{...config,runner}}))).status,200)
}
for(const wrong of [{pulses:0},{pulses:9},{pulses:1.5},{gapMs:99},{gapMs:1501},{kick:5},{second:181},{angle:-181},
    {route:'Double push',gapMs:49}]){
  const runner={route:'Pulse test',...wrong}
  assert.throws(()=>agent({op:'reset',runner}),/invalid runner/)
  assert.equal((await call(JSON.stringify({...first,config:{...config,runner}}))).status,400)
}
for(const alter of [c=>{c[0][4]=2},c=>{c[1][0]=c[0][0]},c=>{c[0][5]='1'},c=>{c.length=0}]){
  const packet=structuredClone(first)
  alter(packet.controls)
  assert.equal((await call(JSON.stringify(packet))).status,400)
}
assert.throws(()=>agent({op:'step',auto:true,action:{}}),/choose automatic/)
console.log('PASS pulse limits, double push compatibility and command order validation')
for(const mode of ['Active','Passive']){
  for(const v of [0,100]){
    const opts={mode,soft:v,tension:v,spin:v}
    const resolved=agent({op:'reset',ragdoll:opts}).config.ragdoll
    for(const [key,value] of Object.entries(opts))assert.equal(resolved[key],value)
  }
  for(const key of ['soft','tension','spin'])for(const val of [-1,101,'50']){
    assert.throws(()=>agent({op:'reset',ragdoll:{mode,[key]:val}}),new RegExp('invalid ragdoll '+key))
  }
}
console.log('PASS headless soft limits, rest tension and limb impact controls')
const cfg=defaultConfig('pendulum')
cfg.impact={...impact,enabled:false}
cfg.course=['rocks','chaos','gust','mud','drop','pendulum'].map(station=>{
 const {seed,params}=defaultConfig(station);return {station,seed,params}
})
const sim=new Trial(cfg),actual=game().logger,mark=packets.length
actual.reset(cfg)
while(!sim.done){
 const f=sim.step()
 actual.record({...f,device:'auto',fps:60},sim.input)
 if(f.fallEvent==='Down')actual.flag(f.tick)
}
actual.end()
await delay()
assert.deepEqual(errors,[])
const runId=JSON.parse(packets[mark]).run
const log=all('select * from playtests where run=?',runId)[0]
assert.equal(log.received,log.latest)
assert.equal(log.flags,1)
const realEvents=all('select seq from intervals where run=? order by seq',runId).flatMap(q=>recover(runId,q.seq,'events'))
for(const k of ['Knockdown','Down','Rising','Get up'])assert(realEvents.some(e=>e[1]===k),k)
assert.equal(realEvents.filter(e=>e[1]==='pendulum').length,sim.stats.swings)
assert(all('select * from flag_traces where run=?',runId).length>1)
console.log('PASS legacy pendulum crossing, fall, flagged down pose, rise, movement and every packet delivered')

// Match hits across the manual Trial driver, batched headless requests and
// private recorder. Test contact geometry before measuring later recovery.
let startingHit
for(const options of [impact,{...impact,reach:.1},{...impact,hands:true}]){
  const reset=agent({op:'reset',station:'pendulum',impact:options})
  const forward={x:0,z:-1,speed:2.85,jump:false,fall:false,rise:false,ix:0,iz:0}
  const changes=[240,80].flatMap(ticks=>agent({op:'step',action:forward,ticks}).changes)
  const batchHits=changes.filter(q=>q.effects?.hits)
  assert.ok(batchHits.length)
  const first=batchHits[0],geometry=[first.tick,first.effects.hitPart,first.effects.impulse,first.effects.closing]
  if(!startingHit)startingHit=geometry
  if(!options.hands)assert.deepEqual(geometry,startingHit)
  const run=new Trial(reset.config), recorder=game().logger,offset=packets.length
  recorder.reset(reset.config)
  const contacts=[]
  for(let tick=1;tick<=320;tick++){
    const frame=run.step({...forward})
    if(frame.effects.hits)contacts.push([tick,frame.effects.hitPart,frame.effects.impulse,frame.effects.closing])
    recorder.record({...frame,device:'keyboard',fps:60},run.input)
    if(tick===first.tick)assert.equal(recorder.flag(),true)
  }
  recorder.end()
  run.terrain.dispose()
  await delay()
  assert.deepEqual(errors,[])
  assert.deepEqual(contacts,batchHits.map(q=>[q.tick,q.effects.hitPart,q.effects.impulse,q.effects.closing]))
  const transmissions=packets.slice(offset).map(t=>JSON.parse(t))
  const events=transmissions.flatMap(p=>recover(p.run,p.seq,'events'))
  const shots=events.filter(e=>e[1]==='Strike')
  assert.deepEqual(shots.map(e=>e[0]),contacts.map(q=>q[0]))
  assert.equal(shots[0][2],first.effects.hitPart)
  assert.equal(shots[0][12],+first.effects.approach.toFixed(6))
  const decisions=events.filter(e=>e[1]==='Impact')
  assert.ok(decisions.length)
  assert.deepEqual(decisions.map(e=>[e[0],e[2],e[3]]),changes.filter(q=>q.impact?.age===0).map(q=>[q.tick,q.impact.reaction,q.impact.part]))
  const flagged=all('select events from flag_traces where run=? order by part',transmissions[0].run).flatMap(q=>JSON.parse(q.events))
  assert.deepEqual(flagged.find(e=>e[1]==='Impact'),decisions[0])
  assert.deepEqual(flagged.find(e=>e[1]==='Strike'),shots[0])
}
console.log('PASS matched first strike, headless and recorded impacts, alternate reach, hands and real flag windows')

// A fresh contact can arrive during a reach without changing foot or target.
// Reuse the same object and a continuous input across multiple packet closes.
{
  const recorder=game().logger,start=packets.length
  const cfg={...config,impact:{...impact,steps:6,cadence:.14,settle:.15}}
  recorder.reset(cfg)
  const plan={...aHit,reaction:'Touch',foot:'R',age:0,budget:6,step:'Reaching',
    target:{x:.482193,y:.083,z:2.374918},edge:.123456,demand:.382649,extension:.253512}
  for(let tick=1;tick<=60;tick++){
    plan.index=Math.ceil(tick/10)
    plan.residual=(61-tick)/100
    plan.step=tick%10?'Reaching':'Planted'
    recorder.record({...s,tick,impact:plan},{ix:.04,speed:0})
    if(tick===23)assert.ok(recorder.flag())
  }
  recorder.end()
  await delay()
  assert.deepEqual(errors,[])
  const sent=packets.slice(start).map(t=>JSON.parse(t)),id=sent[0].run
  assert.equal(sent.reduce((n,p)=>n+p.ticks,0),60)
  assert.ok(sent.every(p=>p.controls.length===1&&p.controls[0][0]===p.lastTick-p.ticks+1&&p.poses.at(-1)[0]===p.lastTick))
  const events=sent.flatMap(p=>recover(id,p.seq,'events'))
  const catches=events.filter(e=>e[1]==='Catch')
  assert.equal(catches.length,12)
  assert.equal(events.filter(e=>e[1]==='Impact').length,60)
  assert.equal(events.filter(e=>e[1]==='Catch held').length,48)
  for(const [n,e] of catches.entries()){
    const tick=10*Math.floor(n/2)+(n%2?10:1)
    assert.equal(e[0],tick)
    assert.deepEqual(e.slice(11),[Math.ceil(tick/10),6,(61-tick)/100])
  }
  const trace=all('select events from flag_traces where run=? order by part',id).flatMap(q=>JSON.parse(q.events))
  assert.deepEqual(trace,events.filter(e=>e[1]!=='flag'))
  for(const [i,v] of [[11,7],[11,1.5],[12,0],[12,7],[13,-1],[13,'slow']]){
    const bad=structuredClone(sent[0])
    bad.events.find(e=>e[1]==='Catch')[i]=v
    assert.equal((await call(JSON.stringify(bad))).status,400)
  }
}
console.log('PASS six plans, fresh touches during a reach, exact repeated input, trace chronology and bounds')

// Drive the actual drill, comparing batched observations with individual
// ticks and a replay reconstructed entirely from the stored command pages.
for(const [pulses,kick,gapMs,second] of [[1,1.1,275,0],[3,.9,275,180],[8,1.1,100,90]]){
  const runner={route:'Pulse test',pulses,kick,gapMs,angle:90,second}
  const request={op:'reset',station:'flat',params:{grip:.12},runner}
  const cfg=agent(request).config
  const trial=new Trial(cfg),recorder=game().logger,start=packets.length
  const batch=[],shoves=[],poses=[]
  let result
  do{
    result=agent({op:'step',auto:true,ticks:120})
    batch.push(...result.changes)
  }while(!result.done&&result.tick<3000)
  assert.ok(result.done)
  assert.equal(agent({op:'step',auto:true,ticks:10}).tick,result.tick)
  recorder.reset(cfg)
  while(!trial.done){
    const f=trial.step(),i=trial.input
    if(i.ix||i.iz)shoves.push([f.tick,i.ix||0,i.iz||0])
    poses.push([f.root.x,f.root.y,f.root.z])
    recorder.record({...f,device:'auto',fps:60},i)
    if(f.tick===157)assert.ok(recorder.flag())
  }
  recorder.end()
  await delay()
  assert.deepEqual(errors,[])
  assert.equal(trial.tick,result.tick)
  assert.equal(shoves.length,pulses)
  assert.deepEqual(shoves,batch.filter(q=>q.shove).map(q=>[q.tick,q.shove.ix,q.shove.iz]))
  shoves.forEach(([tick,x,z],j)=>{
    assert.equal(tick,121+j*Math.round(gapMs*120/1000))
    const a=(runner.angle+j*second)*Math.PI/180
    assert.ok(Math.abs(x-kick*Math.sin(a))<1e-12&&Math.abs(z+kick*Math.cos(a))<1e-12)
  })
  const sent=packets.slice(start).map(t=>JSON.parse(t)),id=sent[0].run
  const saved=all('select * from playtests where run=?',id)[0]
  assert.equal(saved.received,sent.length)
  assert.equal(saved.shoves,pulses)
  assert.equal(saved.distance_m,Math.round(trial.stats.travel*1000)/1000)
  const replay=new Trial(JSON.parse(saved.config))
  const events=sent.flatMap(p=>recover(id,p.seq,'events'))
  const steps=events.filter(e=>e[1]==='Catch')
  assert.equal(steps.filter(e=>e[2]==='Reaching').length,trial.stats.steps)
  assert.equal(steps.filter(e=>e[2]==='Planted').length,trial.stats.catches)
  if(pulses===1)assert.deepEqual(steps.filter(e=>e[2]==='Planted').map(e=>e[11]),[1,2,3])
  if(pulses===3)assert.ok(events.some(e=>e[1]==='Catch held'))
  assert.deepEqual(events.filter(e=>e[1]==='Impact').map(e=>e[0]),shoves.map(q=>q[0]))
  for(const e of events.filter(e=>e[1]==='Catch'||e[1]==='Catch held')){
    const a=batch.find(q=>q.tick===e[0]).impact
    assert.deepEqual([e[2],e[3],...e.slice(11)],[a.step,a.foot,a.index,a.budget,+a.residual.toFixed(6)])
  }
  for(const p of sent){
    assert.equal(p.lastTick-p.ticks,replay.tick)
    const records=recover(id,p.seq,'controls')
    let idx=0
    for(let tick=replay.tick+1;tick<=p.lastTick;tick++){
      if(records[idx+1]?.[0]===tick)idx++
      const [,x,z,speed,jump,ix,iz,fall,rise]=records[idx]
      const f=replay.step({x,z,speed,jump:!!jump,ix,iz,fall:!!fall,rise:!!rise})
      assert.deepEqual([f.root.x,f.root.y,f.root.z],poses[tick-1])
    }
    if(p.ticks)assert.equal(p.poses.at(-1)[0],p.lastTick)
  }
  assert.equal(replay.tick,trial.tick)
  replay.terrain.dispose()
  trial.terrain.dispose()
}
console.log('PASS actual 1, 3 and 8 pulse runs, rotating shoves, headless catches, held plans and exact position replay')
