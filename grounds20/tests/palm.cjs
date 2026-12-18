// A stationary runner reaches for a stationary pad. The hand alone starts
// the swing. Measure the entire outward stroke and the return at 120 Hz.
const assert=require('node:assert/strict')
const {Trial,defaultConfig}=require('./env.cjs')
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} versus ${b}`)
const offset=.25,z=-150+5
function palm(hands){
  const cfg=defaultConfig('pendulum')
  Object.assign(cfg.params,{arc:0,phase:0,height:1.30,mass:6,heading:24,length:3.05,bounce:.24})
  Object.assign(cfg.impact,{enabled:true,hands})
  cfg.runner.offset=offset
  const t=new Trial(cfg),m=t.motor
  // Start from the same unguarded neutral frame as the Palm test route.
  // The first movement command arrives at tick 1 without a warm-up.
  m.reset(offset,z)
  t.frame=m.step({x:0,z:0,speed:cfg.runner.speed},1/120)
  Object.assign(t.frame,{tick:0,time:0,zone:'pendulum',effects:{}})
  assert.equal(m.guardWeight,0)
  const {length:L,height,mass,heading}=cfg.params
  const theta=heading*Math.PI/180,tx=Math.cos(theta),tz=Math.sin(theta)
  const bob=()=>t.terrain.snapshot().at(-1)
  const events=[]
  let travel=0,overlap=0,after=0,drift=0,padTicks=0,weight=0
  for(let i=1;i<=480;i++){
    // prepare() samples the incoming pose. Compare it with the matching
    // bob at the start of this tick, before integrating the next state.
    const [angle,rate]=bob(),along=L*Math.sin(angle)
    const x=tx*along,y=height+L*(1-Math.cos(angle)),bz=-146+tz*along
    const f=t.step({x:0,z:0,speed:0}),e=f.effects
    for(const p of m.swingBody){
      const d=Math.hypot(p.x-x,p.y-y,p.z-bz),depth=.44+p.r-d
      overlap=Math.max(overlap,depth)
      if(events.length)after=Math.max(after,depth)
    }
    const [a,w]=bob()
    travel=Math.max(travel,Math.abs(x))
    drift=Math.max(drift,Math.hypot(f.root.x-offset,f.root.z-z))
    assert(!f.fall&&f.grounded)
    assert(m.guardWeight>=weight&&m.guardWeight-weight<.10)
    weight=m.guardWeight
    if(e.pad){
      padTicks++
      near(e.pad.z,-146+tz*L*Math.sin(a))
      for(const q of [f.pose.L,f.pose.R]){
        near(q.shoulder.distanceTo(q.elbow),.295)
        near(q.elbow.distanceTo(q.wrist),.265)
        const hand=q.wrist.clone().add(q.wrist.clone().sub(q.elbow).setLength(.070))
        const d=Math.hypot(hand.x-e.pad.x,hand.y-e.pad.y,hand.z-e.pad.z)
        assert(d>=e.pad.r+.065-1e-8,'palm crossed pad after correction')
      }
    }
    if(e.hits){
      assert.equal(e.hitPart,'L Hand')
      assert.equal(f.impact.reaction,'Touch')
      assert(e.pad&&e.impulse>0&&e.impulse<6)
      assert.equal(e.iy,0)
      if(!events.length){
        assert(weight>.55&&weight<.98)
        near(rate,0);near(e.approach,0)
        assert(w<0)
        near(mass*L*w,-e.impulse*(e.nx*tx+e.nz*tz))
      }
      events.push([i,e.impulse,e.closing,w])
    }
  }
  assert.equal(t.stats.knockdowns,0)
  t.terrain.dispose()
  return {events,travel,overlap,after,drift,padTicks}
}
const quiet=palm(false)
assert.deepEqual(quiet.events,[])
assert.equal(quiet.travel+quiet.drift+quiet.padTicks,0)
const test=palm(true)
assert.deepEqual(test,palm(true))
assert.equal(test.events.length,2)
const [push,release]=test.events
assert(push[0]>=15&&push[0]<=25&&push[2]>.5&&push[2]<1.5)
assert(release[0]-push[0]>120&&release[1]<push[1]&&release[3]>0)
assert(test.travel>.15&&test.travel<.23)
assert(test.padTicks>120&&test.drift<.002)
assert(test.overlap<.0005&&test.after<1e-8)
console.log('PASS · Palm touch at ticks',push[0],release[0],'/ first impulse',push[1].toFixed(3),'N s / lateral travel',(100*test.travel).toFixed(2),'cm / peak overlap',(1000*test.overlap).toFixed(3),'mm')
