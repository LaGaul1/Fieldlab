'use strict'
// Geometric contact is independent of the one-shot pendulum event. These
// cases use synthetic motions only, with no recorded inputs or external data.
const assert=require('node:assert/strict')
const {Trial,defaultConfig}=require('./env.cjs')
const THREE=require('../v14/three.min.js')
const src=n=>require('node:fs').readFileSync(__dirname+'/../src/'+n+'.js','utf8')
const {createPendulum,RunnerMotor}=new Function('THREE','const STATIONS={};'+src('motor')+'\n'+src('pendulum')+';return {createPendulum,RunnerMotor}')(THREE)
const h=1/120
function press(hall,z,part='Spine',vz=-2){
  const q={part,x:0,y:1.02,z,r:.15,vx:0,vy:0,vz}
  return hall.step(h,{x:0,y:0,z,vx:0,vy:0,vz,air:false,swingBody:[q]})
}
// Approach along the axle. The bob cannot escape along this direction.
// An initial impact transfers momentum once. It allows a little compression.
const held=createPendulum(null,{arc:0})
const first=press(held,4.58)
assert.equal(first.hits,1)
assert(!first.pad.block)
assert(!press(held,4.56).pad.block)
for(let i=0;i<100;i++){
  const e=press(held,4.48)
  assert(e.pad.block&&e.pad.block.nz>.99)
  assert.equal(e.hits+Math.hypot(e.ix,e.iy,e.iz),0)
}
assert(!press(held,4.72).pad)
assert.equal(press(held,4.58).hits,1)
// Briefly separate after a blow, then re-enter during the debounce window.
// Clearance must stay active. Reaching the end of the timer is not a hit.
assert(!press(held,4.72).pad)
for(let i=0;i<75;i++){
  const e=press(held,4.49,'Head')
  assert(e.pad.block)
  assert.equal(e.hits,0)
}
assert(!press(held,4.72).pad)
assert.equal(press(held,4.58,'Head').hits,1)
const arm=createPendulum(null,{arc:0})
assert.equal(press(arm,4.5,'L Hand').hits,1)
assert(!press(arm,4.45,'L Wrist').pad.block)
assert.equal(press(arm,4.58,'Chest').hits,1)
assert(!press(createPendulum(null,{mass:0}),4.43).pad)
// Positional clearance cannot add speed or erase tangential velocity.
// A correction across a downward ledge is rejected, even under compression.
const m=new RunnerMotor({height:()=>0,sample:()=>({id:0,y:0,gx:0,gz:0,vx:0,vz:0,mu:1})})
const block={nx:1,nz:0,gap:.25,speed:2}
m.vel.set(-1.6,0,.79)
m.clearPad(block,h)
assert(m.root.x>0&&m.root.x<=4*h)
assert.equal(m.vel.x,0)
assert.equal(m.vel.z,.79)
const position=m.root.clone()
m.floor=x=>x>position.x?-.6:0
m.clearPad(block,h)
assert.deepEqual(m.root,position)
// Walk a complete course of stationary pads. Compare collider samples
// against the simultaneous bob positions, before advancing to the next tick.
function cross(mass,arc){
  const c=defaultConfig('pendulum')
  Object.assign(c.params,{mass,arc})
  const t=new Trial(c),{length,height}=c.params
  let maxDepth=0,corrections=0,first
  while(!t.done){
    const bobs=t.terrain.snapshot().at(-1),prev=t.frame
    const f=t.step(),e=f.effects
    if(e.hits)first??=f.tick
    if(e.pad?.block&&!f.fall){
      corrections++
      assert.equal(e.hits,0)
      assert(Math.abs(e.pad.z-prev.root.z)<1.5)
    }
    if(prev.fall)continue
    for(const q of t.motor.swingBody||[]){
      if(!/Head|Shoulder|Chest|Spine|Hip/.test(q.part))continue
      const gate=Math.max(0,Math.min(3,Math.round((-146-q.z)/4)))
      const a=bobs[gate*3],x=length*Math.sin(a),y=height+length*(1-Math.cos(a))
      const depth=.44+q.r-Math.hypot(q.x-x,q.y-y,q.z+146+4*gate)
      maxDepth=Math.max(maxDepth,depth)
    }
  }
  assert.equal(t.stats.reason,'Finished')
  t.terrain.dispose()
  return {maxDepth,corrections,first,falls:t.stats.knockdowns,ups:t.stats.getups}
}
const still=cross(24,0)
assert(still.corrections>0&&still.maxDepth<.08)
assert.equal(still.falls,0)
const swings=[4,24,90].map(mass=>cross(mass,49))
assert.deepEqual(swings.map(s=>s.first),[254,254,254])
assert.deepEqual(swings.map(s=>[s.falls,s.ups]),[[0,0],[1,1],[1,1]])
console.log('PASS · Sustained clearance, cooldown re-entry and matched 4/24/90 kg Cross. Stationary pad peak upright compression',Math.round(still.maxDepth*1000),'mm.')
