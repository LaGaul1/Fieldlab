'use strict'
// Thin JSON-lines adapter. The browser game and here share one motor and terrain.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const assert=require('node:assert/strict')
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8')
const THREE=require(path.resolve(process.env.THREE_PATH||'three.min.js'))
const CLIPS=JSON.parse(fs.readFileSync(process.env.CLIPS_PATH||'clips.json'))
const TABLE=JSON.parse(read('../reference/response.json'))
const Runner=vm.runInNewContext(read('motor.js')+'\nRunnerMotor',{THREE,CLIPS,TABLE})
const terrain=read('arena.js').match(/function height\(x,z\) ?\{[\s\S]*?\n  \}/)
assert(terrain,'Cannot find the field height function')
const originalHeight=vm.runInNewContext('const {abs,min,max}=Math;('+terrain[0]+')')
const height=vm.runInNewContext(read("motor.js")+"\nfield",{THREE,CLIPS,TABLE})(originalHeight)
const startX={stairs:-6,flat:0,ramp:6}
const hz=120
const round=x=>Math.round(x*1e6)/1e6
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const limits=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
const object=q=>q&&typeof q==='object'&&!Array.isArray(q)
const poseJSON=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,v.isVector3?v.toArray().map(round):poseJSON(v)]))
function keys(q,allowed){
  check(object(q),'expected object')
  for(const k of Object.keys(q))check(allowed.includes(k),'unknown field '+k)
}
function createEnv(){
  let m,frame,tick,lane,goal,firstArrival,peak
  function distance(){return Math.hypot(m.root.x-goal.x,m.root.z-goal.z)}
  function observe(action=null,progress=0,events=[]){
    const {x,z}=m.root
    const probes=[]
    for(const dz of [-.45,0,.45])for(const dx of [-.45,0,.45]){
      const u=x+dx,v=z+dz
      probes.push(Math.abs(u)>13.9||Math.abs(v)>19.9?null:round(height(u,v)))
    }
    return {tick,lane,action,events,root:m.root.toArray().map(round),velocity:m.vel.toArray().map(round),
      floor:round(height(x,z)),probes,state:frame.state,grounded:frame.grounded,planted:frame.feet,
      phase:round(frame.phase),pose:poseJSON(frame.pose),push:frame.push,grip:m.grip,kick:m.kick,
      goal,distance:round(distance()),progress:round(progress),peakFloor:round(peak),
      reached:firstArrival!==null,firstArrival}
  }
  function reset(q){
    keys(q,['op','lane','kick','grip','adapt'])
    const {lane:name='flat',kick=.95,grip=.75,adapt=true}=q
    check(typeof name==='string'&&Object.hasOwn(startX,name),'lane must be stairs, flat or ramp')
    check(TABLE.speeds.includes(kick)&&TABLE.grips.includes(grip),'choose kick and grip from response.json')
    check(typeof adapt==='boolean','adapt must be boolean')
    lane=name;goal={x:startX[lane],z:-12,radius:.45}
    m=new Runner(height);m.reset(goal.x,12);m.kick=kick;m.grip=grip;m.adapt=adapt
    frame=m.step({x:0,z:0},1/hz)
    peak=0;tick=0;firstArrival=null
    return observe()
  }
  reset({op:'reset'})
  return function request(q){
    check(object(q),'expected object')
    if(q.op==='reset')return reset(q)
    if(q.op==='observe'){keys(q,['op']);return observe()}
    check(q.op==='step','expected reset, observe or step')
    keys(q,['op','ticks','action'])
    const {ticks=1,action={}}=q
    keys(action,['x','z','jump','sprint','walk','shove'])
    const {x=0,z=0,jump=false,sprint=false,walk=false,shove=false}=action
    check(Number.isInteger(ticks)&&limits(ticks,1,240),'ticks must be an integer from 1 to 240')
    check(limits(x,-1,1)&&limits(z,-1,1),'axes must be in [-1,1]')
    check([jump,sprint,walk,shove].every(a=>typeof a==='boolean'),'buttons must be boolean')
    check(!(sprint&&walk),'choose either sprint or walk')
    check(!shove||(!jump&&!x&&!z),'shove requires idle action')
    const events=[],before=distance()
    if(shove){
      const reason=m.disturb()
      events.push({tick:tick+1,type:reason?'rejected':'shove',reason})
    }
    for(let i=0;i<ticks;i++){
      const wasPushed=!!m.push
      frame=m.step({x,z,sprint,walk,jump:jump&&i===0},1/hz);tick++
      if(wasPushed&&!m.push)events.push({tick,type:(jump||x||z)?'interrupted':'finished'})
      if(m.contact)events.push({tick,type:m.contact===-1?'jump':m.contact===2?'land':'plant'})
      peak=Math.max(peak,height(m.root.x,m.root.z))
      if(firstArrival===null&&frame.grounded&&distance()<=goal.radius){
        firstArrival=tick;events.push({tick,type:'goal'})
      }
    }
    return observe({x,z,sprint,walk,jump,shove,ticks},before-distance(),events)
  }
}
module.exports={createEnv}
function checkRoutes(){
  const summaries=[]
  for(const lane of Object.keys(startX)){
    const env=createEnv(),other=createEnv()
    const reset={op:'reset',lane}
    const a=env(reset);assert.deepEqual(a,other(reset))
    let final=a
    for(let i=0;i<130&&!final.reached;i++){
      const z=final.root[2],jump=lane==='flat'&&final.grounded&&((z< -2.35&&z> -4)||(z< -6.65&&z> -8.2))
      const step={op:'step',ticks:10,action:{z:-1,jump,sprint:lane==='flat'}}
      final=env(step);assert.deepEqual(final,other(step))
    }
    assert(final.reached&&final.peakFloor===(lane==='flat'?.61:1.2))
    assert.equal(final.floor,0)
    summaries.push({lane,tick:final.firstArrival,peakFloor:final.peakFloor,z:final.root[2]})
  }
  const env=createEnv()
  const observation={op:'observe'}
  for(const grip of [.25,.75]){
    env({op:'reset',grip})
    const response=env({op:'step',action:{shove:true},ticks:25})
    assert.equal(response.push.ok,grip===.75)
    const interrupted=env({op:'step',action:{jump:true}})
    assert(!interrupted.grounded&&!interrupted.push)
    const prev=env(observation)
    assert.throws(()=>env({op:'step',ticks:0}))
    assert.deepEqual(env(observation),prev)
  }
  console.log(JSON.stringify(summaries))
}
if(require.main===module){
  if(process.argv[2]==='--check')checkRoutes()
  else{
    const env=createEnv()
    require('node:readline').createInterface({input:process.stdin,terminal:false}).on('line',line=>{
      try{console.log(JSON.stringify(env(JSON.parse(line))))}
      catch(e){console.log(JSON.stringify({error:e.message}))}
    })
  }
}
