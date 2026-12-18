'use strict'
const {Trial,experiments,experimentConfig,createEnv}=require('./env.cjs'),assert=require('node:assert/strict')
const runs=experiments.map(([name],i)=>{
 const cfg=experimentConfig(i);cfg.course=[];const t=new Trial(cfg)
 const impulses=[]
 let landing='',riseTick=0,getupTick=0
 while(!t.done){
   const f=t.step()
   if(f.impact?.age===0)impulses.push(f.tick)
   if(f.fallEvent==='Rising'){landing=f.rag?.orientation;riseTick=f.tick}
   if(f.fallEvent==='Get up')getupTick=f.tick
 }
 if(name.startsWith('Rise · ')){
   assert.equal(landing.toLowerCase(),name.slice(7),name+' landing')
   assert.equal(getupTick-riseTick,{Front:272,Back:340,Side:356}[landing],name+' timing')
 }
 const s=t.stats
 if(name.startsWith('Limit · ')){
   const count=cfg.impact.steps
   assert.equal(s.longestChain,count,name)
   assert.equal(s.knockdowns,count===1?1:0,name)
   assert.equal(s.getups,s.knockdowns,name)
   assert.deepEqual(impulses,[121],name)
   if(count===1)assert.equal(s.events[1].impulse,undefined,'a delayed loss of balance is not another blow')
   else assert.equal(s.catches,count,name)
 }
 if(name.startsWith('Pulse · ')){
   const r=cfg.runner
   assert.deepEqual(impulses,Array.from({length:r.pulses},(_,j)=>121+j*Math.round(r.gapMs*.12)),name)
   if(name==='Pulse · repeat')assert.equal(s.knockdowns,1,name)
   if(name==='Pulse · reverse')assert.equal(s.knockdowns,0,name)
 }
 if(name==='Catch · 2 steps')assert.equal(s.longestChain,2)

 if(['Palm · touch','Brush · hand','Light · 4 kg','Step · right','Step · left','Grip · 0.22'].includes(name))assert.equal(s.knockdowns,0,name)
 if(['Full · 24 kg','Heavy · 90 kg','Grip · 0.20'].includes(name)){
   assert.equal(s.knockdowns,1,name)
   assert.equal(s.getups,1,name)
 }
 if(name==='Palm · touch'){
   assert.equal(s.swings,2)
   assert(s.events.every(e=>e.part==='L Hand'&&e.reaction==='Touch'))
 }
 if(name==='Grip · 0.20')assert.equal(s.events[1].tick-s.events[0].tick,36)
 assert.equal(s.reason,'Finished',name)
 assert.equal(s.eventCount,s.recovered+s.interrupted+s.events.filter(e=>e.outcome==='Open').length)
 console.log(name,t.tick,s.reason,s.drops,'drops',s.losses,'losses',s.swings,'hits',s.recovered,'recovered',s.interrupted,'interrupted',s.events.at(-1)?.ms)
 t.terrain.dispose()
 return s
})
assert.equal(runs[0].drops,0)
assert(runs[1].losses>runs[2].losses)
assert(runs[3].swings>=2&&runs[3].knockdowns&&runs[3].getups)
assert.equal(runs[4].swings,0)
assert(runs[6].worstMs>runs[5].worstMs)
assert(runs[8].worstMs>runs[7].worstMs)
assert.equal(runs[9].cuts,2)
const req=createEnv()
req({op:'reset',station:'pendulum',knock:{enabled:false}})
req({op:'step',ticks:240,action:{z:-1}})
const changes=Array.from({length:4},()=>req({op:"step",ticks:240,action:{z:-1}})).flatMap(r=>r.changes)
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
for(const s of runs.slice(10,25))assert(s.knockdowns>=1&&s.getups>=1)

const byName=name=>runs[experiments.findIndex(e=>e[0]===name)]
for(const name of ['Palm · touch','Brush · hand','Light · 4 kg','Still weight']){
 const s=byName(name)
 assert(s.swings>0&&!s.knockdowns,name)
}
assert(byName('Grip · 0.22').catches===1&&!byName('Grip · 0.22').knockdowns)
assert(byName('Grip · 0.20').missed===1&&byName('Grip · 0.20').getups===1)
assert(byName('Heavy · 90 kg').getups&&byName('Legacy · 19').getups)
