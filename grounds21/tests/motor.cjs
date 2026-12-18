'use strict'
// Targeted regression cases for the Fieldlab 16 foot and traction solver.
// Run with node tests/motor.cjs. The broader sweep is tests/benchmark.cjs.
const assert=require('node:assert/strict')
const {Trial,defaultConfig,STATIONS}=require('./env.cjs')
const near=(x,y,eps=1e-7)=>assert(Math.abs(x-y)<=eps,x+' differs from '+y)
function at(key,params={},z=4.5){
  const c=defaultConfig(key)
  Object.assign(c.params,params)
  const t=new Trial(c)
  t.motor.reset(0,z)
  return t
}
// Center seam through the left sole. Six low-grip samples, three high.
{
  const {contacts:[left,right]}=at('split',{offset:-.14,left:.12,right:1.2}).step({})
  near(left.mu,(2*.12+1.2)/3)
  near(right.mu,1.2)
  near(left.load,.5);near(right.load,.5)
}
// Both feet initially loaded. Mirroring the coefficients reverses the
// first twist. The next phase can put all load on one side.
function impulse(left,right){
  const t=at('split',{left,right})
  // This test isolates the two-foot traction response to a 3 m/s kick.
  // tests/balance.cjs covers a loss of stance under the same disturbance.
  t.impact.cfg.enabled=false
  const f=t.step({iz:-3})
  for(let i=0;i<30;i++)t.step({})
  const drift=t.frame.contacts.map(c=>c.drift)
  assert(drift[left<right?0:1]>drift[left<right?1:0]+.001)
  return f.twist
}
const a=impulse(.12,1.2),b=impulse(1.2,.12)
assert(a*b<0);near(a,-b)
// Test surface-relative slip on a uniform translating support. Moving one
// millimetre with the belt counts as zero slip.
{
  const t=at('flat'), sample=t.terrain.sample
  t.terrain.sample=(x,z)=>({...sample(x,z),vx:.12})
  t.motor.reset()
  const f=t.step({})
  near(f.pose.L.ankle.x,-.141)
  near(f.contacts[0].slip,0)
}
// A high-grip slope can hold a stationary avatar. An icy one cannot.
for(const grip of [.01,1.5]){
  const t=at('flat',{grade:15,grip})
  for(let i=0;i<90;i++)t.step({})
  if(grip<.1)assert(t.frame.root.z>5)
  else near(t.frame.root.z,4.5)
}
// Earlier builds could snap a knee through the hip or snap an ankle
// onto a tall lip. Inspect all limbs at the previously failing boundaries.
let peakAngle=0,peakAnkle=0,peakKnee=0,peakOverlap=0
for(const [key,edge] of [['flat','min'],['holes','max'],['mixed','max'],['rollers','radius']]){
  const c=defaultConfig(key)
  c.runner.speed=8
  for(const [id,,lo,hi] of STATIONS[key].controls){
    if(edge==='min')c.params[id]=lo
    if(edge==='max'||edge===id)c.params[id]=hi
  }
  const t=new Trial(c)
  while(!t.done){
    const prev=t.frame, next=t.step()
    for(const side of ['L','R']){
      const p=prev.pose[side],n=next.pose[side]
      near(n.normal.length(),1)
      near(n.ankle.distanceTo(n.knee),.44,.001)
      peakAngle=Math.max(peakAngle,p.normal.angleTo(n.normal))
      peakAnkle=Math.max(peakAnkle,p.ankle.distanceTo(n.ankle))
      peakKnee=Math.max(peakKnee,p.knee.distanceTo(n.knee))
    }
    peakOverlap=Math.max(peakOverlap,...next.contacts.map(c=>c.penetration))
  }
}
assert(peakAngle<.067);assert(peakAnkle<.16);assert(peakKnee<.22)
console.log('Passed grip, twist, slip, slope and joint continuity tests.')
console.log({peakAngleRadPerTick:peakAngle,peakAnkleMPerTick:peakAnkle,peakKneeMPerTick:peakKnee,peakOverlapM:peakOverlap})

// At a seam intersection the five cross-shaped probes can all be inside
// the channel. Edges must still carry the body when the shoe tracks span it.
{
  for(const gap of [.04,.38]){
    const cfg=defaultConfig('drop')
    Object.assign(cfg.params,{depth:.85,gap,weak:0})
    const t=new Trial(cfg)
    assert.equal(t.terrain.height(0,-117),-1)
    assert.equal(t.motor.floor(0,-117),0)
    while(!t.done)t.step()
    assert.equal(t.stats.reason,'Finished')
    assert(t.stats.peakDepth<.001)
  }
  const cfg=defaultConfig('drop')
  cfg.params.depth=.85
  const t=new Trial(cfg)
  while(!t.done)t.step()
  assert(t.stats.losses>0&&t.stats.peakDepth<.001)
  assert.equal(t.stats.reason,'Finished')
  console.log('Passed intersecting seams on fixed panels and loaded releases at maximum depth.')
}
