// Run offline with Node. Exercise free motion, impact response, dodging,
// recorded display frames and the same 120 Hz motor used by a Cross.
const assert=require('node:assert/strict')
const THREE=require('../v14/three.min.js')
const read=f=>require('node:fs').readFileSync(__dirname+'/../src/'+f+'.js','utf8')
const {createPendulum,RunnerMotor}=new Function('THREE','CLIPS','const STATIONS={};'+read('motor')+'\n'+read('pendulum')+';return {createPendulum,RunnerMotor}')(THREE,require('../v14/clips.json'))
const dt=1/120
const scene=new THREE.Scene(),rendered=createPendulum(scene,{mass:79}),sim=createPendulum(null,{mass:79})
const stand={x:0,y:0,z:4,vx:0,vy:0,vz:0,air:false}
assert.equal(createPendulum(null,{grip:.13}).sample(0,0).mu,.13)
assert.notDeepEqual(sim.snapshot(),createPendulum(null,{},999).snapshot())
// Energy and reversal checks distinguish free swings from sinusoidal
// animation, including at extreme lengths and release angles.
for(const length of [2.4,3.25]){
  const free=createPendulum(null,{length,arc:51,phase:0})
  const e0=9.81*length*(1-Math.cos(51*Math.PI/180))
  let reversals=0,prev=0
  for(let i=0;i<2400;i++){
    assert.equal(free.step(dt).hits,0)
    const [a,w]=free.snapshot()
    const energy=.5*(w*length)**2+9.81*length*(1-Math.cos(a))
    assert(Math.abs(energy-e0)/e0<.0001)
    if(w*prev<0)reversals++
    prev=w
  }
  assert(reversals>=10&&reversals<=13)
}
const silent=createPendulum(null,{mass:0}),airborne=createPendulum(null),frames=[],strikes=[]
for(let tick=0;tick<1440;tick++){
  const fx=sim.step(dt,stand)
  assert.deepEqual(fx,rendered.step(dt,stand))
  assert.equal(silent.step(dt,stand).hits,0)
  assert.equal(airborne.step(dt,{...stand,y:4,air:true}).hits,0)
  const state=sim.snapshot()
  assert.deepEqual(state,rendered.snapshot())
  assert(state.every(Number.isFinite))
  if(tick%13===0)frames.push(state)
  if(fx.hits){
    assert.equal(fx.pendulum,1)
    assert(fx.ix*fx.side<0&&fx.bobSpeed>0)
    assert(fx.strikeHeight>=1.02&&fx.strikeHeight<1.11)
    assert(Math.hypot(fx.ix,fx.iy,fx.iz)<=4.8+1e-8)
    assert(!strikes.length||tick-strikes.at(-1)>.28/dt)
    strikes.push(tick)
  }else assert.equal(Math.abs(fx.ix)+Math.abs(fx.iy)+Math.abs(fx.iz)+fx.pendulum+Math.abs(fx.side)+fx.bobSpeed+fx.strikeHeight,0)
}
assert(strikes.length>=2)
const bob=scene.getObjectByName('Padded bob')
for(const state of frames.reverse()){
  rendered.show(state)
  const p=bob.localToWorld(new THREE.Vector3(0,-3.05,0))
  assert(Math.abs(p.x-3.05*Math.sin(state[0]))<1e-6)
  assert(Math.abs(p.y-4.07+3.05*Math.cos(state[0]))<1e-6)
  assert.equal(p.z,4)
}
assert.deepEqual(rendered.snapshot(),sim.snapshot())
rendered.dispose()
assert.equal(scene.children.length,0)
// Use an initially stationary bob to check single-hit hysteresis. A runner
// pushing along the axle cannot strike again until the bodies separate.
const still=createPendulum(null,{arc:0})
const push={...stand,z:4.6,vz:-2}
assert.equal(still.step(dt,push).hits,1)
for(let i=0;i<100;i++)assert.equal(still.step(dt,push).hits,0)
still.step(dt,{...push,z:4.8})
assert.equal(still.step(dt,push).hits,1)
function cross(params){
  const hall=createPendulum(null,params)
  const motor=new RunnerMotor({sample:hall.sample,height:()=>0,minZ:-250})
  motor.reset(0,-140)
  motor.step({x:0,z:0,speed:2.85},dt)
  const events=[]
  for(let i=0;i<2000&&motor.root.z> -161;i++){
    const {x,y,z}=motor.root,v=motor.vel
    const effects=hall.step(dt,{x,y,z:z+150,vx:v.x,vy:v.y,vz:v.z,air:motor.air})
    motor.step({x:0,z:-1,speed:2.85,effects},dt)
    if(effects.hits)events.push(effects)
  }
  assert(motor.root.z<=-161)
  return events
}
const baseline=cross({})
assert.deepEqual(baseline.map(e=>e.side),[-1,1])
assert.equal(cross({phase:1}).length,0)
assert.equal(cross({mass:0}).length,0)
for(const heading of [-24,24]){
  const a=createPendulum(null,{height:.48,heading,mass:110,arc:51,length:3.25})
  for(let i=0;i<1200;i++){
    const e=a.step(dt,{...stand,x:1.1,z:4+Math.sign(heading)*.48,vz:-7})
    assert(Object.values(e).every(Number.isFinite))
    assert(Math.abs(Math.sin(a.snapshot()[0]))*3.25<2.551)
  }
}
console.log('Pendulums OK. Default Cross hit gates',baseline.map(e=>e.pendulum),'and phase 1 s cleared all four.')
