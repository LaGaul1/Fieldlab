'use strict'
// Independent seam starts, high steps and an unsupported shoe. Run with --save for the report.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {Trial,defaultConfig}=require('./env.cjs')
const hz=120
function deck(params,offset=0){
  const c=defaultConfig('drop')
  Object.assign(c.params,params)
  c.runner.offset=offset
  return new Trial(c)
}
function check(t,f){
  assert(Number.isFinite(f.root.y+f.speed+f.balance))
  for(const [i,c] of f.contacts.entries()){
    const foot=t.motor.feet[i]
    if(i?f.effects.lossR:f.effects.lossL)assert(!f.feet[i]&&!c.load)
    if(!c.load)continue
    assert(f.grounded&&f.feet[i])
    // The motor can only accept weight if the shoe reached the sampled surface.
    const gap=foot.pos.y-foot.patch.level
    assert(gap>=-.001&&gap<=.012,'load outside sole tolerance at tick '+f.tick)
  }
}
// An ankle centred above a slot can still have heel and toe support.
// Leave it there for a full panel release cycle before commanding a restart.
{
  const t=deck({weak:0})
  t.motor.reset(-1.25,-121)
  for(let j=0;j<240;j++){
    const f=t.step({})
    for(const [i,leg] of t.motor.feet.entries()){
      assert(t.terrain.height(leg.pos.x,leg.pos.z)<-.3)
      assert(leg.patch.level>.09&&f.contacts[i].load>0)
    }
  }
  for(let j=0;j<120;j++)check(t,t.step({z:-1,speed:2.85}))
  assert(t.frame.root.z< -123)
  t.terrain.dispose()
}
// A real opening spans the whole shoe and the nearby search range.
// Only the opposite foot can support the runner.
for(const side of [-1,1]){
  const c=defaultConfig('holes')
  Object.assign(c.params,{width:.8,length:1,depth:.85,offset:side*.4,stagger:0})
  const t=new Trial(c),empty=side<0?0:1
  t.motor.reset(-side*.02,5.22)
  for(let j=0;j<hz;j++){
    const f=t.step({})
    check(t,f)
    assert(t.motor.feet[empty].patch.level<-.7)
    assert(!f.feet[empty]&&f.contacts[empty].load===0)
    assert.equal(f.contacts[1-empty].load,1)
  }
  t.terrain.dispose()
}
const starts=[[-1.25,-121],[0,-121],[-.5,-121.02],[0,-121.5],[-1.5,-120.5]]
const directions=[[0,-1],[0,1],[1,0],[-Math.SQRT1_2,-Math.SQRT1_2]]
const rows=[]
for(const depth of [.21,.85])for(const gap of [.04,.38]){
  let first=0,last=0,peak=0,count=0
  for(const weak of [0,82])for(const [x,z] of starts)for(const [dx,dz] of directions){
    const t=deck({gap,weak,depth})
    t.motor.reset(x,z)
    for(let j=0;j<hz/2;j++)check(t,t.step({}))
    let launch,finish
    for(let tick=1;tick<=hz*4;tick++){
      const f=t.step({x:dx,z:dz,speed:2.85})
      check(t,f)
      const distance=(f.root.x-x)*dx+(f.root.z-z)*dz
      if(distance>=.01&&!launch)launch=tick
      if(distance>=.45){finish=tick;break}
    }
    assert(launch<=hz/4&&finish,'missed restart '+JSON.stringify({x,z,dx,dz,depth,gap,weak}))
    peak=Math.max(peak,t.stats.peakDepth)
    first=Math.max(first,launch)
    last=Math.max(last,finish)
    count++
    t.terrain.dispose()
  }
  assert(peak<.001)
  rows.push([depth,gap,count,Math.round(1000*first/hz),(last/hz).toFixed(2),(peak*1000).toFixed(1)])
}
const deep=[]
for(const offset of [-.5,.5]){
  const t=deck({depth:.85},offset)
  let lowest=0
  while(!t.done){
    const f=t.step()
    check(t,f)
    lowest=Math.min(lowest,f.root.y)
  }
  assert.equal(t.stats.reason,'Finished')
  assert(lowest<=-.84&&t.stats.losses>0&&t.stats.peakDepth<.001)
  deep.push([offset,(t.tick/hz).toFixed(2),t.stats.losses,lowest.toFixed(2),(t.stats.peakDepth*1000).toFixed(1)])
  t.terrain.dispose()
}
console.log('PASS · 160 seam and panel restarts, stationary seam support, two open holes and both deep offsets')
if(process.argv.includes('--save')){
  const table=data=>data.map(r=>'| '+r.join(' | ')+' |')
  const report=[
    '# Fieldlab 19 · Footing after a stop','',
    'The runner restarted without a jump in all 160 tests. Both full crossings at 0.85 m depth and half-metre offsets finished within 30 seconds. Those two runs reached the time limit in build 17.','',
    '## Restart from rest','',
    'The ankle centre can look straight through a seam while the heel and toe rest on a panel. The motor now checks all nine sole probes before rejecting a large downward step at rest. If the toes meet a high wall or the ground is out of reach, the foot searches up to 18 cm around its standing position. A diagonal approach to a wide channel checks the outer edge of the shoe for a second point of support.','',
    'Each row combines five starting points on seams, intersections and panel interiors, four directions (forward, back, right and diagonally left), and two weak panel settings (0% and 82%). The runner stood still for half a second, then received a 2.85 m/s command. Times are the slowest observed in each group. The longer delays include waiting for panels to rise.','',
    '| Depth (m) | Gap (m) | Restarts | First 1 cm (ms) | First 45 cm (s) | Peak overlap (mm) |',
    '| ---: | ---: | ---: | ---: | ---: | ---: |',
    ...table(rows),'',
    '## Deep crossings','',
    'Positive support losses and a low root height confirm that panels still released underfoot and the runner descended with them.','',
    '| Offset (m) | Finish (s) | Support losses | Lowest root (m) | Peak overlap (mm) |',
    '| ---: | ---: | ---: | ---: | ---: |',
    ...table(deep),'',
    '## Contact controls','',
    'Both shoes carried weight for two seconds over a 4 cm seam on locked panels. With an 80 cm wide, 85 cm deep opening under one shoe, that shoe carried zero load for a full second. The test repeated with the opening on the other side.','',
    'The simulation used adaptive feet, seed 2048 and 120 ticks per second. Overlap covers the sampled sole points only. Run `node tests/footing.cjs --save` to repeat these checks and refresh this report.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/footing.md'),report.join('\n'))
}
