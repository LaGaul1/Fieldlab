'use strict'
const {Trial,experiments,experimentConfig,createEnv}=require('./env.cjs'),assert=require('node:assert/strict')
const runs=experiments.map(([name],i)=>{
 const cfg=experimentConfig(i);cfg.course=[];const t=new Trial(cfg)
 let landing='',riseTick=0,getupTick=0
 while(!t.done){
   const f=t.step()
   if(f.fallEvent==='Rising'){landing=f.rag?.orientation;riseTick=f.tick}
   if(f.fallEvent==='Get up')getupTick=f.tick
 }
 if(name.startsWith('Rise · ')){
   assert.equal(landing.toLowerCase(),name.slice(7),name+' landing')
   assert.equal(getupTick-riseTick,{Front:272,Back:340,Side:356}[landing],name+' timing')
 }
 const s=t.stats
 assert.equal(s.reason,'Finished',name)
 assert.equal(s.eventCount,s.recovered+s.interrupted+s.events.filter(e=>e.outcome==='Open').length)
 console.log(name,t.tick,s.reason,s.drops,'drops',s.losses,'losses',s.swings,'hits',s.recovered,'recovered',s.interrupted,'interrupted',s.events.at(-1)?.ms)
 t.terrain.dispose()
 return s
})
assert.equal(runs[0].drops,0)
assert(runs[1].losses>runs[2].losses)
assert.equal(runs[3].swings,2)
assert.equal(runs[4].swings,0)
assert(runs[6].worstMs>runs[5].worstMs)
assert(runs[8].worstMs>runs[7].worstMs)
assert.equal(runs[9].cuts,2)
const req=createEnv()
req({op:'reset',station:'pendulum',knock:{enabled:false}})
req({op:'step',ticks:240,action:{z:-1}})
const {changes}=req({op:'step',ticks:100,action:{z:-1}})
assert(changes.some(e=>e.trigger==='Pendulum'&&e.effects.pendulum===1))
assert(changes.some(e=>e.recoveredMs>0))
// The same adapter with knockdowns enabled should report a single folded
// event at contact, then a genuine recovery only once standing.
req({op:'reset',station:'pendulum'})
const samples=Array.from({length:4},()=>req({op:'step',ticks:240,action:{z:-1}})).flatMap(s=>s.changes)
const fall=samples.find(e=>e.fallEvent==='Knockdown')
const rise=samples.find(e=>e.fallEvent==='Get up')
assert(fall.trigger==='Pendulum fall'&&fall.effects.pendulum===1)
assert(samples.some(e=>e.tick>=rise.tick&&e.recoveredMs>0))
for(const s of runs.slice(10))assert(s.knockdowns>=1&&s.getups>=1)
