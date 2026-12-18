'use strict'
// Run with Node. Add --save to refresh reports/recovery.md.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {Trial,defaultConfig}=require('./env.cjs')
const HZ=120,ms=ticks=>Math.round(ticks*1000/HZ)
const surfaces=[
  ['Baseline','flat',{grip:.95}],
  ['Split','split',{left:.12,right:1.2}],
  ['Slick','flat',{grip:.30}]
]
function run([surface,station,params],options={}){
  const cfg=defaultConfig(station),push=options.gapMs!=null
  cfg.impact.enabled=false
  Object.assign(cfg.params,params)
  const r=Object.assign(cfg.runner,{route:push?'Double push':'Cutback',kick:push?1.8:0,angle:90,at:5},options)
  const t=new Trial(cfg),events=[]
  const label=surface+' '+r.route+' '+JSON.stringify(options)
  const gap=Math.round(r.gapMs*HZ/1000)
  let peak=0,leftmost=0,pending,steady=0
  while(!t.done){
    const d=t.startZ-t.frame.root.z,tick=t.tick+1
    // Predict triggers from the previous position and elapsed ticks, independently of Trial.drive.
    const trigger=push
      ? (!events.length?d>=r.at:tick===events[0].tick+gap)
      : (!events.length?d>=r.cut:events.length===1&&d<=r.returnAt)
    const f=t.step()
    assert(tick<40*HZ&&Number.isFinite(f.root.x+f.root.z+f.speed+f.balance),label)
    assert.equal(f.trigger,trigger?(push?'Shove':'Cutback'):undefined,label)
    const kick=trigger&&push?r.kick*(events.length&&r.second===180?-1:1):0
    assert(Math.abs(t.input.ix-kick)<1e-8&&Math.abs(t.input.iz)<1e-8,label)
    if(trigger){
      if(pending)Object.assign(pending,{outcome:'Interrupted',ms:ms(tick-pending.tick)})
      pending={tick,overshoot:0}
      events.push(pending)
      steady=0
    }
    const dir=!push&&events.length===1?1:-1
    if(d<t.finish&&!t.stats.brakeTick)assert.equal(t.input.z,dir,label)
    if(!push&&events.length){
      const mark=events.length===1?r.cut:r.returnAt,e=events.at(-1)
      e.overshoot=Math.max(e.overshoot,(t.startZ-f.root.z-mark)*dir)
    }
    peak=Math.max(peak,Math.abs(f.root.x))
    leftmost=Math.min(leftmost,f.root.x)
    // Check the first eligible recovery tick from the recorded body state.
    if(pending){
      const error=Math.hypot(f.velocity.x,f.velocity.z-dir*r.speed)
      steady=f.grounded&&f.balance<.24&&error<.48?steady+1:0
      assert.equal(f.recoveryMs,ms(tick-pending.tick),label)
    }
    if(pending&&steady===18){
      assert.equal(f.recoveryEvent,'Recovered',label)
      Object.assign(pending,{outcome:'Recovered',ms:f.recoveryMs})
      pending=null
    }else assert.equal(f.recoveryEvent,undefined,label)
  }
  const s=t.stats
  t.terrain.dispose()
  assert.equal(s.reason,'Finished',label)
  assert.equal(s.cuts,push?0:2,label)
  assert.equal(events.length,2,label)
  assert.equal(s.events.length,2,label)
  assert.equal(events[1].outcome,'Recovered',label)
  const recovered=events.filter(e=>e.outcome==='Recovered')
  assert.equal(s.recovered,recovered.length,label)
  assert.equal(s.interrupted,2-recovered.length,label)
  assert.equal(s.worstMs,Math.max(...recovered.map(e=>e.ms)),label)
  for(const [i,e] of events.entries()){
    const actual=s.events[i]
    assert.equal(actual.kind,push?'Shove':'Cutback',label)
    for(const k of ['tick','outcome','ms'])assert.equal(actual[k],e[k],label+' '+k)
  }
  return {surface,events,peak,leftmost}
}
const cuts=surfaces.map(s=>run(s)),pairs=[]
for(const surface of surfaces)for(const gapMs of [100,275,650]){
  const [same,opposite]=[0,180].map(second=>run(surface,{gapMs,second}))
  assert.deepEqual(same.events[0],opposite.events[0])
  assert.equal(same.events[1].tick,opposite.events[1].tick)
  pairs.push({same,opposite,gapMs})
}
const custom=run(surfaces[0],{cut:9,returnAt:6})
assert(custom.events[0].tick<cuts[0].events[0].tick)
const rounded=run(surfaces[0],{gapMs:220,second:180})
assert.equal(rounded.events[1].tick-rounded.events[0].tick,26)
assert.equal(pairs[0].same.events[0].outcome,'Interrupted')
assert.equal(pairs[2].same.events[0].outcome,'Recovered')
assert(pairs[0].same.peak>pairs[0].opposite.peak)
assert(cuts[2].events[0].overshoot>cuts[0].events[0].overshoot)
const {same,opposite}=pairs.find(p=>p.gapMs===650&&p.same.surface==='Split')
const baseline=pairs.find(p=>p.gapMs===650&&p.same.surface==='Baseline')
assert(opposite.leftmost<0&&same.leftmost>=0)
console.log('PASS · 23 recovery trials, both turn markers, push direction and timing, interruption and 18-tick stability checks')

if(process.argv.includes('--save')){
  const report=[
    '# Fieldlab 19 comparison · Legacy double pushes','',
    'On split grip with 650 ms between pushes, a second push to the right took '+same.events[1].ms+' ms to recover from. Reversing it took '+opposite.events[1].ms+' ms. The opposing push sent the runner across the seam onto lower grip. On baseline grip the recovery times were '+baseline.same.events[1].ms+' ms for a right push and '+baseline.opposite.events[1].ms+' ms for a left push.','',
    'All 23 runs finished. The simulation used 120 Hz, seed 2048, adaptive feet, phase 0.50, a centred start and a commanded speed of 2.85 m/s. Baseline grip was 0.95. Split grip was 0.12 on the left and 1.20 on the right. Slick used the baseline station with grip set to 0.30.','',
    '## Cutback','',
    'The runner reversed at 11 m and turned forward again at 5 m. Overshoot measures the greatest distance past each marker before turning back. The two entries in each column follow the order of the turns.','',
    '| Surface | Turn ticks | Overshoot (m) | Recovery (ms) |',
    '| --- | ---: | ---: | ---: |',
    ...cuts.map(({surface,events:e})=>'| '+[surface,e.map(v=>v.tick).join(' / '),e.map(v=>v.overshoot.toFixed(2)).join(' / '),e.map(v=>v.ms).join(' / ')].join(' | ')+' |'),'',
    '## Double push','',
    'The first push added 1.8 m/s to the right at 5 m. The second added the same speed to the right (0° relative) or left (180°). Each pair shares its first event. Peak offset is the largest absolute distance from the centre line over the whole run.','',
    '| Surface | Gap (ms) | Push ticks | First recovery | Second recovery (ms), right / left | Peak offset (m), right / left |',
    '| --- | ---: | ---: | --- | ---: | ---: |',
    ...pairs.map(({same:a,opposite:b,gapMs})=>{
      const [first,last]=a.events
      return '| '+[a.surface,gapMs,first.tick+' / '+last.tick,first.outcome==='Interrupted'?'Interrupted':first.ms+' ms',last.ms+' / '+b.events[1].ms,a.peak.toFixed(2)+' / '+b.peak.toFixed(2)].join(' | ')+' |'
    }),'',
    '## Reading the timer','',
    'Recovery requires 18 consecutive grounded ticks with balance below 0.24 and horizontal velocity error below 0.48 m/s. The timer includes that stability check. It can finish while the runner is still off centre. A new push before recovery interrupts the previous timer.','',
    'Two extra baseline runs checked custom turn marks at 9 m and 6 m and a 220 ms push gap rounded to 26 ticks (216.7 ms). Run `node tests/recovery.cjs --save` to repeat the trials and refresh this report.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/recovery.md'),report.join('\n'))
}
