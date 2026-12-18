// Contact checks for posed bodies in station-local metres. Run with Node.
const assert=require('node:assert/strict')
const THREE=require('../v14/three.min.js')
const read=f=>require('node:fs').readFileSync(__dirname+'/../src/'+f+'.js','utf8')
const {createPendulum,createPit}=new Function('THREE','const STATIONS={};'+read('motor')+'\n'+read('pendulum')+'\n'+read('pit')+';return {createPendulum,createPit}')(THREE)
const dt=1/120
const actor={x:0,y:0,z:4,vx:0,vy:0,vz:0,air:false}
function onSurface(e,sphere){
  const distance=Math.hypot(e.hitX-sphere.x,e.hitY-sphere.y,e.hitZ-sphere.z)
  assert(Math.abs(distance-sphere.r)<1e-9)
  assert.equal(e.hitPart,sphere.part)
}
function noContact(e){
  for(const k of ['hitX','hitY','hitZ','hitPart'])assert(!Object.hasOwn(e,k))
}
const prone=z=>[
  {part:'Head',x:0,y:.16,z:z-.75,r:.15}, {part:'Chest',x:0,y:.21,z:z-.43,r:.21},
  {part:'Hip',x:0,y:.17,z,r:.18}, {part:'L Knee',x:0,y:.11,z:z+.45,r:.11}, {part:'L Ankle',x:0,y:.10,z:z+.78,r:.10}
]
// The 1.02 m default setting clears a prone torso at the bottom of the
// swing. Moving the same bob down to 0.48 m reaches the hip.
function swings(height,body){
  const hall=createPendulum(null,{height})
  const events=[]
  for(let i=0;i<960;i++){
    const e=hall.step(dt,{...actor,body})
    if(e.hits)events.push(e)
    else noContact(e)
  }
  return events
}
assert(swings(1.02).length>0)
assert.equal(swings(1.02,prone(4)).length,0)
const hip=swings(.48,prone(4))
assert(hip.length>0)
assert.equal(hip[0].strikeHeight,.17)
onSurface(hip[0],prone(4)[2])
assert(hip[0].hitY>hip[0].strikeHeight)
assert.deepEqual(swings(.48,[...prone(4),...prone(4)]),hip)
// Reach beyond the old root-based culling range. Handing the contact to
// an adjacent part does not re-arm the bob until the entire pose clears.
const hall=createPendulum(null,{height:.90,arc:0})
const head={part:'Head',x:0,y:.83,z:4.53,r:.15},shoulder={part:'R Shoulder',x:0,y:.79,z:4.48,r:.21}
const approach=body=>hall.step(dt,{...actor,z:6.03,vz:-2,body})
assert.equal(approach(undefined).hits,0)
const first=approach([head,shoulder,head])
assert.equal(first.hits,1)
assert.equal(first.strikeHeight,shoulder.y)
onSurface(first,shoulder)
assert(first.hitZ<shoulder.z)
for(let i=0;i<80;i++)assert.equal(approach([head]).hits,0)
assert.equal(approach(prone(6)).hits,0)
onSurface(approach([head]),head)
// A single throw at a fixed target. A low body lets it pass overhead, but
// a raised head intercepts it early and a trailing foot catches it later.
function throwOnce(body,seed=1){
  const pit=createPit(null,{count:1,interval:6,depth:0,scale:.6},seed)
  const hits=[]
  for(let i=0;i<200;i++){
    const e=pit.step(dt,{...actor,z:0,body})
    if(e.hits)hits.push({tick:i,...e})
    else noContact(e)
  }
  return hits
}
const upright=throwOnce()
assert.equal(upright.length,1)
assert.equal(throwOnce(prone(0)).length,0)
const raised={part:'Head',x:1.57,y:1.04,z:.66,r:.15},foot={part:'R Ankle',x:-1,y:.16,z:-.31,r:.12}
const early=throwOnce([raised]),late=throwOnce([...prone(0),foot])
assert.equal(early.length,1)
assert.equal(late.length,1)
onSurface(early[0],raised)
onSurface(late[0],foot)
assert(early[0].hitX>raised.x)
assert(early[0].tick<upright[0].tick&&late[0].tick>upright[0].tick)
assert.deepEqual(throwOnce([raised,raised,...prone(0)]),early)
// Exercise sphere, box, baton and dumbbell. Passing the upright samples
// explicitly must reproduce the original impulses, even with duplicates.
const chain=[[.17,.19],[.41,.19],[.65,.18],[.89,.21],[1.15,.21],[1.38,.235],[1.6,.145]].map(([y,r])=>({x:0,y,z:0,r}))
for(const seed of [1,150,777,1450]){
  const normal=throwOnce(undefined,seed)
  assert.equal(normal.length,1)
  assert.equal(normal[0].hits,1)
  assert.deepEqual(throwOnce([...chain,...chain],seed),normal)
  assert(chain.some(q=>Math.abs(Math.hypot(normal[0].hitX,normal[0].hitY-q.y,normal[0].hitZ)-q.r)<1e-9))
}
// Compare linked world-space and local contacts including a submerged
// runner. The pit root height is negative. Never subtract it a second time.
const {Trial,defaultConfig}=require('./env.cjs')
for(const station of ['pendulum','mud'])for(const posed of [false,true]){
  const config=defaultConfig(station),isMud=station==='mud'
  config.seed=1
  if(isMud)Object.assign(config.params,{depth:.35,count:1,interval:6,scale:.6})
  const trial=new Trial(config),m=trial.motor
  const origin=trial.startZ-10,localZ=isMud?0:4
  const local=(isMud?createPit:createPendulum)(null,config.params,config.seed)
  m.reset(0,origin+localZ)
  const y=m.root.y
  if(isMud)assert(y<-.3)
  const sphere={x:0,y:y+(isMud?.65:1.03),z:localZ,r:.18,part:'Chest'}
  if(posed)m.body=[{...sphere,z:sphere.z+origin}]
  let hits=0
  for(let i=0;i<120;i++){
    const a=local.step(dt,{...actor,z:localZ,y,body:posed?[sphere]:undefined})
    const e=trial.terrain.forces(dt,m)
    assert.equal(e.hits,a.hits)
    if(!e.hits){noContact(e);continue}
    hits+=e.hits
    assert.equal(e.hitPart,posed?'Chest':'')
    assert.equal(e.hitX,a.hitX)
    assert.equal(e.hitY,a.hitY)
    assert.equal(e.hitZ,a.hitZ+origin)
    for(const key of ['ix','iy','iz'])assert.equal(e[key],a[key])
    if(posed)onSurface(e,m.body[0])
    else if(isMud)assert(chain.some(q=>Math.abs(Math.hypot(e.hitX,e.hitY-y-q.y,e.hitZ-origin)-q.r)<1e-9))
    else assert(Math.abs(Math.hypot(e.hitX,e.hitY-y-e.strikeHeight,e.hitZ-m.root.z)-.2)<1e-9)
  }
  assert.equal(hits,1)
  trial.terrain.dispose()
}
console.log('Low contacts OK. High sweeps and throws cleared the prone body. Lower and offset contacts hit once.')
