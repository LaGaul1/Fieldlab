'use strict'
// Physical handoff, manual requests, falling during flight, re-hits and the
// tucked-elbow regression. Seed 2048, default integrator, no rendering.
const {Trial,defaultConfig}=require('./env.cjs'),assert=require('node:assert/strict')
function simulate(mode,station='flat'){
  const c=defaultConfig(station)
  c.ragdoll.mode=mode;c.ragdoll.pace='Capture'
  return new Trial(c)
}
function until(t,event,n=600){
  for(let i=0;i<n;i++){
    const f=t.step({})
    if(f.fallEvent===event)return f
  }
  assert.fail('Did not reach '+event+' by tick '+t.tick)
}
for(const mode of ['Active','Passive']){
  const t=simulate(mode)
  t.config.knock.auto=t.falls.cfg.auto=false
  t.step({fall:true})
  until(t,'Down')
  for(let i=0;i<300;++i)assert.equal(t.step({}).state,'Down')
  const q=t.frame.pose,axis=q.chest.clone().sub(q.hip).normalize()
  for(const side of ['L','R']){
    const rel=q[side].elbow.clone().sub(q.hip)
    const gap=rel.addScaledVector(axis,-rel.dot(axis)).length()
    assert(gap>.17,mode+' arm inside torso')
  }
  assert.equal(t.step({ix:3.5}).fallEvent,'Hit again')
  assert.equal(t.step({rise:true}).state,'Down')
  until(t,'Rising')
  for(let i=0;i<65;i++)assert.equal(t.step({}).state,'Rising')
  const newFall=t.step({iz:-3.5})
  assert.equal(newFall.fallEvent,'Knockdown')
  assert(newFall.rag&&newFall.rag.firstAt===undefined)
  t.step({rise:true})
  until(t,'Get up',850)
  assert.equal(t.stats.knockdowns,2);assert.equal(t.stats.getups,1)
  assert(!t.motor.body&&!t.falls.dyn)
  console.log(mode,'interrupted, re-entered, stood at tick',t.tick)
  const j=simulate(mode)
  j.step({jump:true})
  for(let i=0;i<30;i++)j.step({})
  assert(j.motor.air)
  j.step({fall:true})
  j.step({rise:true})
  let air=0
  while(j.frame.fall&&j.tick<800){
    const f=j.step({})
    if(!f.grounded){air++;assert(!f.feet.some(Boolean));assert.notEqual(f.state,'Rising')}
  }
  assert(air>10&&j.stats.getups===1&&j.frame.grounded)
  console.log(mode,'mid-jump fall followed by queued get-up at tick',j.tick)
}
for(const [station,speed,dir,orientation,duration] of [['flat',0,{iz:-3.2},'Front',272],['flat',0,{iz:3.2},'Back',340],['rocks',5.2,{ix:3.2},'Side',356]]){
  const t=simulate('Passive',station)
  if(speed)t.falls.ragCfg.height=t.config.ragdoll.height=.55
  for(let i=0;i<(speed?225:120);++i)t.step({z:-1,speed})
  t.step({fall:true,...dir})
  const rising=until(t,'Rising'),up=until(t,'Get up')
  console.log(station,rising.rag.first,rising.rag.orientation,up.tick-rising.tick,'ticks')
  assert.equal(rising.rag.orientation,orientation)
  assert.equal(up.tick-rising.tick,duration)
  assert(up.grounded)
}
