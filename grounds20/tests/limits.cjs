'use strict'
// One variable per test, then the low and high corners of the control space.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {Trial,STATIONS,defaultConfig}=require('./env.cjs')
const lines=['# Fieldlab 20 · Hazard limits','',
'Each row starts at 2.85 m/s on the centre line unless marked with adaptive feet and seed 2048. The clock, terrain and runner reset between trials. Losses count release ticks under load. Hits count pendulum contacts. Peak clip is the largest sampled sole penetration. A timeout means the automatic runner did not cross within 30 seconds.','']
for(const station of ['drop','pendulum']){
  const spec=STATIONS[station],cases=[['Default',{}]]
  for(const [key,label,lo,hi,,,unit] of spec.controls)for(const value of [lo,hi])cases.push([label+' '+value+' '+unit,{[key]:value}])
  for(const j of [2,3])cases.push([j===2?'All minimum':'All maximum',Object.fromEntries(spec.controls.map(c=>[c[0],c[j]]))])
  if(station==='drop')for(const offset of [-.5,.5,1.25])cases.push(['Depth 0.85 m at offset '+offset+' m',{depth:.85},offset])
  let finished=0
  lines.push('## '+spec.name,'','| Settings | Result | Time (s) | Drops | Losses | Hits | Interrupted | Peak clip (mm) |','| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |')
  for(const [label,p,offset=0] of cases){
    const cfg=defaultConfig(station);Object.assign(cfg.params,p);cfg.runner.offset=offset
    const t=new Trial(cfg)
    while(!t.done){
      const f=t.step()
      assert(Number.isFinite(f.root.y+f.pose.hip.y+f.pose.L.knee.x+f.pose.R.ankle.z+f.speed+f.balance+f.twist))
      assert(Math.abs(f.root.x)<3&&f.root.y>=-1.2)
      for(const [j,key] of ['lossL','lossR'].entries())if(f.effects[key])assert(!f.feet[j]&&f.contacts[j].load===0)
    }
    const s=t.stats
    if(s.reason==='Finished')finished++
    assert(s.eventCount===s.recovered+s.interrupted+Number(!!t.pending))
    if(p.mass===0)assert.equal(s.swings,0)
    if(p.weak===0)assert.equal(s.drops,0)
    lines.push('| '+[label,s.reason,(t.tick/120).toFixed(2),s.drops,s.losses,s.swings,s.interrupted,(s.peakDepth*1000).toFixed(1)].join(' | ')+' |')
    t.terrain.dispose()
  }
  lines.push('',finished+' of '+cases.length+' runs finished.','')
}
lines.push('Use `node tests/limits.cjs --save` to regenerate this table. A runner can finish with visible overlap. The pendulum frames and cables have no collision.','')
if(process.argv.includes('--save'))fs.writeFileSync(path.join(__dirname,'../reports/limits.md'),lines.join('\n'))
console.log(lines.filter(l=>l.includes('runs finished')||l.includes('Time limit')).join('\n'))
