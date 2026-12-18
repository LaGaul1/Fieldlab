'use strict'
// Fieldlab 21. Run with Node >=20. No dependencies to install.
// Use "node tests/env.cjs" to submit a JSON object on each input line.
const vm=require('node:vm'), path=require('node:path'), fs=require('node:fs')
const source=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8')
const ctx=vm.createContext({console, structuredClone, performance, CLIPS:JSON.parse(source('v14/clips.json'))})
for(const f of ['v14/three.min.js','src/terrain.js','src/motor.js','src/rise-reference.js','src/ragdoll.js','src/impact.js','src/fall.js','src/chaos.js','src/gust.js','src/pit.js','src/breakaway.js','src/pendulum.js','src/grounds.js','src/trial.js']){
  vm.runInContext(source(f),ctx,{filename:f})
}
const {STATIONS,Trial,defaultConfig,experiments,experimentConfig}=vm.runInContext('({STATIONS,Trial,defaultConfig,experiments,experimentConfig})',ctx)
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const range=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
function valid(o,keys){
  check(o && typeof o==='object' && !Array.isArray(o),'expected object')
  for(const name of Object.keys(o))check(keys.includes(name),'unknown field '+name)
}
function createEnv(){
  let run,frame,firstObserved=false
  function reset(q){
    valid(q,['op','station','params','seed','adapt','phase','offset','knock','ragdoll','impact','runner'])
    const {station='flat',params={},adapt=true,phase=.5,offset=0}=q
    check(typeof station==='string'&&Object.hasOwn(STATIONS,station),'use a station from op=list')
    const spec=STATIONS[station]
    valid(params,spec.controls.map(c=>c[0]))
    for(const [key,,min,max,step] of spec.controls)if(Object.hasOwn(params,key)){
      const t=(params[key]-min)/step
      check(range(params[key],min,max)&&Math.abs(t-Math.round(t))<1e-6,'outside range or invalid step for '+key)
    }
    const cfg=defaultConfig(station)
    if(q.knock){
      valid(q.knock,Object.keys(cfg.knock))
      Object.assign(cfg.knock,q.knock)
      const {enabled,threshold,hold,auto}=cfg.knock
      check(typeof enabled==='boolean'&&typeof auto==='boolean'&&range(threshold,.3,6)&&range(hold,.2,6),'invalid knock settings')
    }
    if(q.ragdoll!==undefined){
      const percent=v=>range(v,0,100)
      const settings={
        mode:v=>['Active','Passive','Classic'].includes(v),
        drive:percent,soft:percent,tension:percent,spin:percent,
        grip:v=>range(v,0,2),substeps:v=>[1,2,4].includes(v),
        pace:v=>['Game','Capture'].includes(v),height:v=>range(v,.4,1.8)
      }
      valid(q.ragdoll,Object.keys(settings))
      for(const [key,value] of Object.entries(q.ragdoll))
        check(settings[key](value),'invalid ragdoll '+key)
      cfg.ragdoll={...cfg.ragdoll,...q.ragdoll}
    }
    if(q.impact!==undefined){
      const settings={
        enabled:v=>typeof v==='boolean',hands:v=>typeof v==='boolean',reach:v=>range(v,.1,.8),
        delay:v=>range(v,.08,.45),brace:v=>range(v,0,100),
        steps:v=>Number.isInteger(v)&&range(v,1,6),cadence:v=>range(v,.14,.45),settle:v=>range(v,.15,1.2)
      }
      valid(q.impact,Object.keys(settings))
      for(const [key,value] of Object.entries(q.impact))
        check(settings[key](value),'invalid impact '+key)
      cfg.impact={...cfg.impact,...q.impact}
    }
    if(q.runner!==undefined){
      const settings={
        route:v=>['Cross','Weave','Brake','Gauntlet','Cutback','Double push','Fall drill','Stand test','Palm test','Pulse test'].includes(v),
        speed:v=>range(v,.6,8),brake:v=>range(v,4,19),cut:v=>range(v,9,15),returnAt:v=>range(v,4,8),
        kick:v=>range(v,0,4),at:v=>range(v,0,19),angle:v=>range(v,-180,180),
        second:v=>range(v,-180,180),gapMs:v=>range(v,q.runner.route==='Pulse test'?100:50,1500),
        pulses:v=>Number.isInteger(v)&&range(v,1,8)
      }
      valid(q.runner,Object.keys(settings))
      for(const [key,value] of Object.entries(q.runner))
        check(settings[key](value),'invalid runner '+key)
      Object.assign(cfg.runner,q.runner)
    }
    const seed=q.seed??cfg.seed
    check(Number.isSafeInteger(seed)&&range(seed,0,2147483647),'invalid seed')
    check(typeof adapt==='boolean'&&range(phase,0,1)&&range(offset,-2.5,2.5),'invalid adapt, phase or offset')
    Object.assign(cfg.params,params)
    Object.assign(cfg,{seed,adapt,mode:'manual',course:[]})
    Object.assign(cfg.runner,{phase,offset})
    run?.terrain.dispose()
    run=new Trial(cfg)
    frame=run.frame;firstObserved=false
    return {...observe(),config:cfg}
  }
  function observe(){
    const m=run.motor, t=run.terrain
    const probes=[]
    for(const dz of [-.45,0,.45])for(const dx of [-.22,0,.22]){
      const x=m.root.x+dx,z=m.root.z+dz,s=t.sample(x,z)
      probes.push({x,z,y:s.y,mu:s.mu,id:s.id,vx:s.vx,vz:s.vz})
    }
    const {state,pose,feet,contacts,balance,grounded,speed,phase,root,stepCount,twist}=frame
    return structuredClone({tick:run.tick,zone:frame.zone,effects:frame.effects,state,root,velocity:m.vel,grounded,speed,phase,balance,feet,contacts,pose,probes,fall:frame.fall,fallEvent:frame.fallEvent,rag:frame.rag??null,impact:frame.impact??null,stepCount,twist,stats:run.stats})
  }
  reset({op:'reset'})
  return function request(q){
    if(q?.op==='list')return structuredClone(STATIONS)
    if(q?.op==='reset')return reset(q)
    if(q?.op==='observe')return observe()
    check(q?.op==='step','expected list, reset, step or observe')
    valid(q,['op','action','ticks','auto'])
    const {ticks=1,action={},auto=false}=q
    check(typeof auto==='boolean'&&!(auto&&q.action!==undefined),'choose automatic route or manual action')
    check(Number.isInteger(ticks)&&range(ticks,1,240),'ticks must be 1 to 240')
    valid(action,['x','z','speed','ix','iz','jump','fall','rise'])
    const {x=0,z=0,speed=2.85,jump=false,fall=false,rise=false,ix=0,iz=0}=action
    check(range(x,-1,1)&&range(z,-1,1)&&range(speed,0,8),'invalid x, z or speed')
    check(typeof fall==='boolean'&&typeof rise==='boolean'&&typeof jump==='boolean'&&range(ix,-5,5)&&range(iz,-5,5),'invalid jump or impulse')
    const changes=[]
    for(let i=0;i<ticks&&!(auto&&run.done);i++){
      const priorReaction=frame.impact?.reaction,priorStep=frame.impact?.step
      const priorIndex=frame.impact?.index,priorFoot=frame.impact?.foot
      const next=run.step(auto?null:{x,z,speed,fall:!i&&fall,rise:!i&&rise,jump:!i&&jump,ix:!i?ix:0,iz:!i?iz:0})
      // The solver may continue reporting the first part for the whole
      // episode. Emit that tick once, even across separate step requests.
      if(!next.fall||next.fallEvent==='Knockdown')firstObserved=false
      const first=next.fall&&!firstObserved&&next.rag?.first
      const strike=next.effects?.hits||next.effects?.impulse>0
      const reaction=next.impact?.age===0||next.impact?.reaction!==priorReaction||next.impact?.step!==priorStep||
        next.impact?.index!==priorIndex||next.impact?.foot!==priorFoot
      const shove=run.input.ix||run.input.iz
      if(shove||strike||reaction||first||next.fallEvent||next.trigger||next.recoveryEvent||next.state!==frame.state||next.feet.some((v,j)=>v!==frame.feet[j])){
        const change={tick:run.tick,state:next.state,feet:[...next.feet]}
        if(first){
          firstObserved=true
          change.firstContact=first
          change.firstContactMs=Math.round((next.rag.firstAt??next.fall.time)*1000)
          change.contacts=[...(next.rag.contacts||[])]
        }
        if(next.fallEvent)change.fallEvent=next.fallEvent
        if(next.trigger)change.trigger=next.trigger
        if(shove)change.shove={ix:run.input.ix||0,iz:run.input.iz||0}
        if(strike||next.trigger)change.effects=structuredClone(next.effects)
        if(strike||reaction)change.impact=structuredClone(next.impact??null)
        if(next.recoveryEvent)change.recoveredMs=next.recoveryMs
        changes.push(change)
      }
      frame=next
    }
    return {...observe(),changes,...(auto?{done:run.done}:{})}
  }
}
module.exports={Trial,defaultConfig,STATIONS,experiments,experimentConfig,createEnv}
if(require.main===module){
  const env=createEnv()
  require('node:readline').createInterface({input:process.stdin,terminal:false}).on('line',line=>{
    try{console.log(JSON.stringify(env(JSON.parse(line))))}
    catch(e){console.log(JSON.stringify({error:e.message}))}
  })
}
