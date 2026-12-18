const {Trial,defaultConfig}=require('./env.cjs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
function test(station,route='Cross',speed=2.85){
 const cfg=defaultConfig(station)
 cfg.runner.route=route;cfg.runner.speed=speed;cfg.course=[]
 const t=new Trial(cfg),zones=new Set(),hash=crypto.createHash('sha256')
 let depth=0,prev=t.frame
 while(!t.done){
   const f=t.step()
   assert(Number.isFinite(f.root.y+f.root.z+f.speed+f.pose.hip.y+f.pose.L.ankle.y+f.pose.R.ankle.y))
   assert(Math.abs(f.root.x)<3&&f.root.y<18&&f.root.y>-1.1)
   if(f.zone==='gust'&&!f.grounded)assert(!f.feet.some(Boolean))
   zones.add(f.zone)
   hash.update(JSON.stringify([f,t.terrain.snapshot()]))
   prev=f
 }
 const s=t.stats
 console.log(station,route,speed,s.reason,t.tick,'ticks',s.shocks,'shocks',s.hits,'hits /',s.shots,'launches',s.peakHeight.toFixed(3),'m peak',s.airTicks,'ticks aloft',s.landings,'landings',s.peakDepth.toFixed(4),'m max overlap')
 if(speed===2.85){
   assert.equal(s.reason,'Finished')
   if(station==='gust')assert(s.peakHeight>2&&s.landings>0)
   if(station==='mud')assert(s.hits>0&&s.shots>=s.hits)
   if(route==='Gauntlet')assert.deepEqual([...zones],['rocks','chaos','gust','mud'])
 }
 return hash.digest('hex')
}
for(const name of ['chaos','gust','mud','rocks']){
 const route=name==='rocks'?'Gauntlet':'Cross'
 assert.equal(test(name,route),test(name,route))
 test(name,route,5.2)
}
