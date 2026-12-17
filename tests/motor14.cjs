// Run "node tests/motor14.cjs" after the demo bake with CLIPS_PATH and THREE_PATH.
// This uses the real player motor, field elevation and authored clip samples.
// All positions are world metres. Every scripted frame spans one 120 Hz tick.
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path')
const file=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const THREE=require(path.resolve(process.env.THREE_PATH || 'three.min.js'))
const CLIPS=JSON.parse(fs.readFileSync(process.env.CLIPS_PATH || 'clips.json'))
const TABLE=JSON.parse(file('reference/response.json'))
const Runner=vm.runInNewContext(file('demo/motor.js')+'\nRunnerMotor',{THREE,CLIPS,TABLE})
const terrain=file('demo/arena.js').match(/function height\(x,z\) ?\{[\s\S]*?\n  \}/)
assert(terrain,'Could not find arena height function')
const height=vm.runInNewContext('const {abs,min,max}=Math;('+terrain[0]+')')
const HZ=120,dt=1/HZ
const idle={x:0,z:0},run={x:0,z:-1},sprint={...run,sprint:true},walk={...run,walk:true}
const round=x=>Math.round(x*10000)/10000
const planar=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
function simulate(x,sequence,adapt=true){
  const m=new Runner(height),list=[]
  m.reset(x,12);m.adapt=adapt
  for(const [n,input] of sequence){
    for(let i=0;i<n;i++)list.push(m.step(input,dt))
  }
  return list
}
function motion(list){
  const maxima={},ticks={}
  function record(key,value,t){
    assert(Number.isFinite(value),key+' became nonfinite')
    if(value>(maxima[key]??-Infinity)){maxima[key]=value;ticks[key]=t}
  }
  for(let i=1;i<list.length;i++){
    const a=list[i-1].pose,b=list[i].pose
    record('hip',a.hip.distanceTo(b.hip),i)
    for(const leg of ['L','R']){
      for(const name of ['ankle','knee','wrist'])record(name,a[leg][name].distanceTo(b[leg][name]),i)
      const {ankle,knee}=b[leg]
      record('shinLengthError',Math.abs(knee.distanceTo(ankle)-.44),i)
      record('anklePenetration',Math.max(0,height(ankle.x,ankle.z)+.095-ankle.y),i)
    }
  }
  return Object.fromEntries(Object.entries(maxima).map(([k,v])=>[k,[round(v),ticks[k]]]))
}
const paths={
  run:simulate(0,[[500,run]]),
  sprint:simulate(0,[[500,sprint]]),
  stairs:simulate(-6,[[1020,run]]),
  fastStairs:simulate(-6,[[560,sprint]]),
  leftJump:simulate(-6,[[390,run],[1,{x:1,z:0,jump:true,sprint:true}],[147,{x:1,z:0,sprint:true}]]),
  leftDrop:simulate(-6,[[390,run],[147,{x:1,z:0,sprint:true}]]),
  stairReversal:simulate(-6,[[251,run],[200,{x:0,z:1}],[120,idle]]),
  ramp:simulate(6,[[1020,run]]),
  turn:simulate(0,[[170,sprint],[170,{...sprint,z:1}],[80,idle]]),
  jump:simulate(0,[[170,sprint],[1,{...sprint,jump:true}],[160,sprint]]),
  stop:simulate(0,[[170,run],[90,idle]]),
  pivot:simulate(0,[[170,run],[170,{x:1,z:0}],[80,idle]])
}
const result={maximaMetresAndTick:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,motion(v)]))}
if(process.env.VERBOSE)for(const [k,v] of Object.entries(paths)){
  const t=result.maximaMetresAndTick[k].ankle[1]
  for(let j=t-1;j<=t;j++){
    const {pose,feet,speed,phase}=v[j]
    console.error(k,j,round(speed),round(phase),feet,pose.L.ankle.toArray().map(round),pose.R.ankle.toArray().map(round))
  }
}
// Guard against the original stale-anchor teleport, lost shin reach, and
// unbounded vertical snaps on stair transitions and jump interruptions.
for(const [name,m] of Object.entries(result.maximaMetresAndTick)){
  assert(m.ankle[0]<=.11,name+' ankle discontinuity')
  assert(m.hip[0]<=.10,name+' hip discontinuity')
  assert(m.shinLengthError[0]<.002,name+' shin stretch')
  assert(m.anklePenetration[0]<.001,name+' ankle below floor')
}
// In flat, steady gait, collect both ankle points when they are within
// 30 mm of their rest height on two consecutive ticks. This is independent
// of the controller's plant flag and does not require matching stance lengths.
function steady(input,adapt){
  const list=simulate(0,[[624,input]],adapt).slice(120)
  const speedSamples=[]
  let plantFrames=0,plantTravel=0
  for(let j=1;j<list.length;j++) {
    const a=list[j-1],b=list[j]
    for(const [index,side] of ['L','R'].entries()){
      const p=a.pose[side].ankle,q=b.pose[side].ankle
      if(Math.max(p.y,q.y)<=.125)speedSamples.push(planar(p,q)*HZ)
      if(a.feet[index]&&b.feet[index]){
        plantTravel+=planar(p,q);plantFrames++
      }
    }
  }
  const count=speedSamples.length
  assert(count>0)
  const mean=speedSamples.reduce((a,b)=>a+b,0)/count
  return {speed:round(list.at(-1).speed),ankleSamples:count,
    coverage:round(count/(list.length-1)/2),meanNearGroundSpeed:round(mean),
    plantFrames,plantTravelMetres:round(plantTravel)}
}
result.flat={}
for(const [name,input,target] of [['walk',walk,1.35],['run',run,2.85],['sprint',sprint,5.2]]){
  const adapted=steady(input,true),baseline=steady(input,false)
  result.flat[name]={adapted,baseline}
  assert.equal(adapted.speed,target)
  assert.equal(baseline.speed,target)
  assert(adapted.meanNearGroundSpeed<baseline.meanNearGroundSpeed)
  assert(adapted.meanNearGroundSpeed<.25)
  assert(adapted.plantFrames>25)
  assert(adapted.plantTravelMetres<.003)
}
result.traversals={}
for(const name of ['stairs','fastStairs','ramp']){
  const frames=paths[name]
  const maxY=Math.max(...frames.map(f=>f.root.y))
  const end=frames.at(-1).root
  result.traversals[name]={maxY,z:round(end.z)}
  assert.equal(maxY,1.2);assert(end.z< -10)
  assert.equal(end.y,0)
  assert(frames.every(f=>f.grounded))
}
// Quick input checks include diagonal magnitude limit, analog input,
// steering while airborne and acceleration in the new direction.
for(const [input,target] of [[{x:.5,z:0},1.425],[{x:1,z:1},2.85]]){
  const m=new Runner(height)
  const a=m.step(input)
  assert(a.root.x>0)
  for(let i=0;i<59;i++)m.step(input)
  assert.equal(round(m.speed),target)
}
const rev=paths.turn
assert(rev[170].speed<rev[169].speed)
assert(rev[211].root.z>rev[210].root.z)
assert(rev.at(-1).speed===0)
const air=paths.jump
assert(!air[170].grounded)
assert(air[170].root.y>0)
assert(air[300].grounded)
assert.equal(air[300].root.y,0)
assert(simulate(0,[[1,{...idle,jump:true}],[1,{x:1,z:0}]])[1].root.x>0)
for(const frames of [paths.leftJump,paths.leftDrop]){
  assert(frames.some(frame=>!frame.grounded))
  assert(frames.at(-1).grounded)
  assert.equal(frames.at(-1).root.y,0)
}
assert(paths.stairReversal.at(-1).root.z>8)
assert.equal(paths.stairReversal.at(-1).root.y,0)
const edge=new Runner(height)
edge.reset(-3.4,0)
for(let i=0;i<120;i++)edge.step({x:-1,z:0})
assert(edge.root.x>=-3.5)
assert.equal(edge.root.y,0)
const pushes=[]
let overrides=0
for(const grip of [.75,.25]){
  for(const kick of [.25,.65,.95,1.25]){
    const m=new Runner(height)
    m.kick=kick;m.grip=grip
    assert.equal(m.disturb(),'')
    const sequence=Array.from({length:200},()=>m.step(idle))
    const initial=sequence[0].push
    const cell=TABLE.rows[TABLE.grips.indexOf(grip)][TABLE.speeds.indexOf(kick)]
    assert.equal(initial.ok,cell.ok)
    assert.equal(initial.step,cell.step)
    assert(!sequence.at(-1).push)
    let sampleError=0
    for(let i=1;i<30&&i/20.0<cell.end;i++){
      const actual=12-sequence[6*i-1].root.z
      sampleError=Math.max(sampleError,Math.abs(actual-cell.curve[i][0]))
    }
    assert(sampleError<1e-5)
    pushes.push({grip,kick,ok:initial.ok,step:initial.step,
      maxAnkleTick:motion(sequence).ankle,maxHipTick:motion(sequence).hip})
    for(const input of [run,{x:0,z:1},{x:-1,z:0},{x:1,z:0},{...idle,jump:true}]) {
      for(const t of [15,43,120]){
        m.reset()
        assert.equal(m.disturb(),'')
        for(let i=0;i<t;i++)m.step(idle)
        const start=m.root.clone()
        const frame=m.step(input)
        assert.equal(frame.push,null)
        if(input.jump)assert(frame.root.y>start.y&&!frame.grounded)
        else assert((frame.root.x-start.x)*input.x+(frame.root.z-start.z)*input.z>0)
        overrides++
      }
    }
  }
}
result.pushes=pushes
result.firstTickOverrides=overrides
assert(pushes.find(x=>x.grip===.75&&x.kick===.95).ok)
assert(!pushes.find(x=>x.grip===.25&&x.kick===.95).ok)
// Probe the outsole over the full flight, including swing. This samples
// a horizontal centerline and does not validate every mesh vertex.
result.soleChecks={}
for(const [label,control,ticks] of [['walk',walk,2000],['run',run,1020],['sprint',sprint,560]]){
  let samples=0,below=0
  for(const {pose,root} of simulate(-6,[[ticks,control]])){
    if(Math.abs(root.z)>8.5)continue
    for(const leg of [pose.L,pose.R]){
      const a=leg.ankle
      for(const offset of [-.08,0,.21]){
        samples++
        if(a.y-.095 < height(a.x,a.z-offset)-.001)below++
      }
    }
  }
  assert.equal(below,0)
  result.soleChecks[label]={samples,below}
}
console.log(JSON.stringify(result,null,2))
