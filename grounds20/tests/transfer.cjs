// Fieldlab 20. Pendulum impact regressions independent of pose timing.
// Run with Node. Distances are in metres, contact velocities in m/s.
const assert=require('node:assert/strict')
const THREE=require('../v14/three.min.js')
const read=f=>require('node:fs').readFileSync(__dirname+'/../src/'+f+'.js','utf8')
const {createPendulum}=new Function('THREE','const STATIONS={};'+read('motor')+'\n'+read('pendulum')+';return {createPendulum}')(THREE)
const h=1/120,L=3.05
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
const actor={x:0,y:0,z:4,vx:0,vy:0,vz:0,air:false}
const tick=(hall,swingBody,extras={})=>hall.step(h,{...actor,...extras,swingBody})
const part=(name,params)=>({part:name,x:.49,y:1.02,z:4,r:.08,vx:0,vy:0,vz:0,...params})
const idle=params=>createPendulum(null,{arc:0,...params})
const fresh=(q,p)=>tick(idle(p),[q])
const noHit=e=>{
  assert.equal(e.hits,0)
  assert.equal(Math.hypot(e.ix,e.iy,e.iz),0)
  for(const k of ['impulse','closing','approach','effectiveMass','nx','ny','nz','hitX','hitY','hitZ','hitPart'])
    assert(!Object.hasOwn(e,k))
}
// Relative motion belongs to the current limb, even if root motion differs.
// The padding ignores rest, separating contacts, and numerical chatter.
const still=idle()
for(const vx of [0,2,-.01]){
  noHit(tick(still,[part('L Hand',{vx})],{vx:-4}))
}
noHit(tick(still,[part('R Hand',{vz:-6})]))
const tap=tick(still,[part('L Hand',{vx:-.12})],{vx:3})
assert.equal(tap.hitPart,'L Hand')
near(tap.closing,.12)
near(tap.approach,0)
assert(tap.ix>0&&tap.ix<.01)
near(still.snapshot()[1]*L*24,-tap.impulse)
noHit(tick(still,[part('L Wrist',{vx:-4})]))
const direct=fresh(part('Chest',{vx:-2}))
const grazing=fresh(part('Chest',{vx:-.08,vz:2}))
assert(grazing.impulse<direct.impulse*.05)
for(const [name,mass] of [['R Hand',5],['L Wrist',5],['R Elbow',10],['L Forearm',10],['R Upper arm',15],['L Toe',40],['L Ankle',40],['Chest',75]]){
  const e=fresh(part(name,{vx:-2}))
  near(e.effectiveMass,mass)
  near(e.ix*75,e.impulse)
  if(mass<75)assert(e.impulse<direct.impulse)
}
const lift=part('L Wrist',{x:.24,y:1.42,vy:-8})
assert.equal(fresh(lift).iy,0)
assert(tick(idle(),[lift],{air:true}).iy<=.18)
// A near-axial encounter with a nearly stationary bob used to reflect the
// runner as though the hinge were a rigid wall. The posed pad yields.
const axial=part('Chest',{x:0,z:4.5,vz:-2.85})
const stopped=fresh(axial,{mass:110,bounce:.8})
near(stopped.approach,0)
near(stopped.closing,2.85)
assert(stopped.iz>0&&stopped.iz<=2.85+1e-9)
const soft=fresh(axial,{mass:24,bounce:.24})
assert(soft.iz<2.85)
const creeping=createPendulum(null,{arc:3,phase:.8,mass:110,bounce:.8})
const nearAxle=tick(creeping,[axial])
assert(nearAxle.bobSpeed>.25&&nearAxle.bobSpeed<.35)
assert(nearAxle.approach<=nearAxle.bobSpeed)
assert(nearAxle.iz>0&&nearAxle.iz<=2.85)
const legacy=idle().step(h,{...actor,z:4.5,vz:-2.85})
near(legacy.iz,2.85*1.24)
// A moving bob loses exactly the projected impulse. Centering the test on
// the tangent isolates restitution from transverse compression and braking.
function directSwing(mass,bounce){
  const hall=createPendulum(null,{mass,bounce}),free=createPendulum(null,{mass,bounce})
  for(let i=0;i<20;i++){free.step(h);hall.step(h)}
  free.step(h)
  const [a,w]=free.snapshot(),speed=w*L,c=Math.cos(a),s=Math.sin(a)
  const q=part('Chest',{x:L*s-.51*c,y:L+1.02-L*c-.51*s})
  const e=tick(hall,[q])
  assert.equal(e.hits,1)
  near(e.approach,-speed);near(e.closing,e.approach)
  near(Math.hypot(e.nx,e.ny,e.nz),1)
  near(Math.hypot(e.hitX-q.x,e.hitY-q.y,e.hitZ-q.z),q.r)
  near(e.impulse,(1+bounce)*e.closing/(1/75+1/mass))
  near(75*e.ix,e.nx*e.impulse);near(75*e.iz,e.nz*e.impulse)
  const projection=e.nx*c+e.ny*s
  near(mass*(hall.snapshot()[1]-w)*L,-e.impulse*projection)
  near(e.impulse/75-hall.snapshot()[1]*L*projection,bounce*e.closing)
  return e.impulse
}
assert(directSwing(24,.24)>directSwing(8,.24))
assert(directSwing(24,.8)>directSwing(24,0))
// One arm strike, then a new torso contact on the same swing. No strike
// duplicates from overlapping hand samples or sustained contact.
const hall=createPendulum(null),free=createPendulum(null)
const hand=part('L Hand',{x:.34,z:4.40}),chest=part('Chest',{x:0,r:.155})
const events=[]
for(let i=0;i<115;i++){
  free.step(h)
  const e=tick(hall,[hand,hand,chest])
  if(!e.hits){noHit(e);continue}
  if(!events.length)assert(Math.abs(hall.snapshot()[1])<Math.abs(free.snapshot()[1]))
  events.push({tick:i,...e})
}
assert.deepEqual(events.map(e=>e.hitPart),['L Hand','Chest'])
assert(events[1].tick>events[0].tick&&events[1].tick-events[0].tick<.28/h)
assert(events[1].impulse>events[0].impulse)
assert(Math.hypot(events[1].ix,events[1].iz)>1.15)
// A separating deep contact cannot hide a closing contact at a second point.
const closing=part('L Forearm',{vx:-1})
const departing=part('R Shoulder',{x:.42,vx:2})
assert.equal(tick(idle(),[departing,closing]).hitPart,'L Forearm')
assert.equal(tick(idle(),[closing,axial]).hitPart,'Chest')
// Full clearance followed by re-entry permits a new strike from the bob.
const latch=idle()
assert.equal(tick(latch,[axial]).hits,1)
for(let i=0;i<55;i++)noHit(tick(latch,[axial]))
noHit(tick(latch,[]))
assert.equal(tick(latch,[axial]).hits,1)
// The linked course gives the posed proxy priority over legacy collision
// samples. Velocities remain world aligned, only Z positions are shifted.
const {Trial,defaultConfig}=require('./env.cjs')
const config=defaultConfig('pendulum')
config.params.arc=0
const trial=new Trial(config),m=trial.motor,z=trial.startZ-10
m.reset(0,z+4)
m.body=[part('Hip',{z:z+4,vx:-2})]
m.swingBody=[part('R Hand',{z:z+4,vx:-1})]
const linked=trial.terrain.forces(h,m)
assert.equal(linked.hitPart,'R Hand')
near(linked.hitZ,z+4)
near(linked.closing,1)
noHit(trial.terrain.forces(h,m))
trial.terrain.dispose()
// A real Cross supplies moving pose samples. A heavy bob reaches a
// load-bearing part after the hand graze and can defeat balance recovery.
const heavy=defaultConfig('pendulum')
Object.assign(heavy.params,{mass:90,arc:49,phase:.5,bounce:.24})
heavy.impact.enabled=true
const run=new Trial(heavy),strikes=[]
while(run.tick<360&&!run.stats.knockdowns){
  const frame=run.step()
  if(frame.effects.hits)strikes.push(frame.effects)
}
assert.match(strikes[0].hitPart,/Hand|Wrist|Forearm/)
assert.equal(strikes[0].pendulum,strikes[1].pendulum)
assert(strikes[1].effectiveMass>strikes[0].effectiveMass)
assert(strikes[1].impulse>strikes[0].impulse)
assert(run.stats.knockdowns>0)
run.terrain.dispose()
console.log('PASS · Transfer, low-speed contacts, moving hands, glances, hinge response, momentum and follow-on body strike.')
