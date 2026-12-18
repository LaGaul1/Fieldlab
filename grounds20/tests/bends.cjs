'use strict'
// Run node tests/bends.cjs [--save] from the kit. Only the Passive response varies.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {Trial,defaultConfig}=require('./env.cjs')
const HZ=120,ms=ticks=>Math.round(1000*ticks/HZ)
const settings={soft:70,tension:35,spin:45}
const bend=(a,b,c)=>b.clone().sub(a).angleTo(c.clone().sub(b))*180/Math.PI
const separation=p=>p.L.wrist.clone().add(p.R.wrist).sub(p.L.ankle).sub(p.R.ankle).multiplyScalar(.5)
const torso=p=>({'Hip':p.hip,'L Hip':p.L.hip,'R Hip':p.R.hip,
  'Chest':p.chest,'L Shoulder':p.L.shoulder,'R Shoulder':p.R.shoulder})

function run(change){
  const cfg=defaultConfig('pendulum')
  Object.assign(cfg.ragdoll,{mode:'Passive'},change)
  const t=new Trial(cfg),hash=createHash('sha256')
  const q={...cfg.ragdoll,elbow:0,error:0}
  let prior=t.frame,older,along,start
  while(!t.done){
    const f=t.step(),r=f.rag,e=f.effects,p=f.pose
    assert(t.tick<=32*HZ&&Number.isFinite(f.root.x+f.root.y+f.root.z+f.speed))
    hash.update(JSON.stringify([f.tick,f.state,f.pose,f.root,f.velocity,e,r,f.impact,f.fallEvent]))
    if(r){
      const d=t.falls.dyn
      assert.equal(r.mode,'Passive')
      // Residual after redistributing the hit, before gravity, projection or ground drag.
      assert(d&&Number.isFinite(d.impulseError)&&d.impulseError>=0&&d.impulseError<1e-12,
        'centre-of-mass velocity residual at tick '+t.tick)
      q.error=Math.max(q.error,d.impulseError)
    }
    if(!q.hit&&e.pendulum&&e.hits){
      const contact={tick:f.tick,bob:e.pendulum,part:e.hitPart,point:[e.hitX,e.hitY,e.hitZ],
        dv:[e.ix,e.iy,e.iz],speed:e.bobSpeed,impulse:e.impulse,angular:e.angularImpulse.toArray()}
      assert([...contact.point,...contact.dv,...contact.angular,contact.speed,contact.impulse].every(Number.isFinite))
      assert.equal(f.impact?.impulse,e.impulse)
      if(!q.graze){
        assert.equal(contact.part,'L Hand')
        assert(!f.fall&&f.impact.reaction==='Step','expected an upright step response to the graze')
        q.graze=contact
      }else{
        assert.equal(f.fallEvent,'Knockdown')
        assert.equal(contact.part,'L Shoulder')
        assert.equal(contact.bob,q.graze.bob)
        assert(contact.impulse>q.graze.impulse&&contact.tick>q.graze.tick)
        assert.equal(r.strike,contact.part)
        q.hit=f.tick
        q.strike=r.strike
        q.impact=contact
        q.incoming=JSON.stringify([prior.pose,prior.velocity])
        // Check the spin correction on the knockdown tick, before a later
        // hit can overwrite the angular-momentum residual on the solver.
        q.angularError=t.falls.dyn.angularError
        assert(e.angularImpulse.length()>0&&Number.isFinite(q.angularError)&&q.angularError>=0&&q.angularError<1e-10,
          'angular momentum residual at tick '+t.tick)
        along=f.root.clone().set(e.ix,0,e.iz).normalize()
        start=separation(prior.pose)
      }
    }
    if(q.hit&&!q.rise&&f.fallEvent==='Rising')q.rise=f.tick
    if(q.hit&&!q.up&&f.fallEvent==='Get up')q.up=f.tick
    if(q.hit&&!q.rise){
      const age=f.tick-q.hit
      q.first||=r.first
      if(age===12)q.travel=separation(p).sub(start).dot(along)
      for(const a of [p.L,p.R]){
        q.elbow=Math.max(q.elbow,bend(a.shoulder,a.elbow,a.wrist))
        if(age===24)q.knee=Math.max(q.knee||0,bend(a.hip,a.knee,a.ankle))
      }
      // Use two samples strictly before the first contact tick so floor
      // projection on that tick cannot reduce the measured approach speed.
      for(const name of r.contacts){
        const group=/Hip$/.test(name)?'pelvis':/Shoulder$|^Chest$/.test(name)?'upper':null
        if(!group||q[group])continue
        const down=HZ*(torso(older.pose)[name].y-torso(prior.pose)[name].y)
        q[group]={name,age,down}
      }
    }
    older=prior;prior=f
  }
  assert.equal(t.stats.reason,'Finished')
  assert(q.first&&q.strike&&q.pelvis,'missing pelvis contact '+JSON.stringify(change))
  assert(q.rise>q.hit&&q.up>q.rise&&t.stats.getups>0,'missing getup')
  assert([q.travel,q.knee,q.elbow,q.pelvis.down].every(Number.isFinite))
  if(q.upper)assert(Number.isFinite(q.upper.down))
  q.trace=hash.digest('hex')
  t.terrain.dispose()
  return q
}

const defaults=defaultConfig('pendulum').ragdoll
for(const [k,n] of Object.entries(settings))assert.equal(defaults[k],n,k+' default changed')
const baseline=run({}),trials=[baseline]
assert.equal(baseline.trace,run({}).trace,'default impact replay')
for(const k of Object.keys(settings)){
  const pair=[]
  for(const n of [0,100]){
    const change={[k]:n},q=run(change)
    assert.equal(q.incoming,baseline.incoming,k+' incoming body state')
    assert.deepEqual(q.graze,baseline.graze,k+' initial hand contact')
    assert.deepEqual(q.impact,baseline.impact,k+' incoming pendulum')
    assert.equal(q.strike,baseline.strike)
    assert.equal(q.trace,run(change).trace,k+'='+n+' replay changed')
    pair.push(q);trials.push(q)
  }
  assert(new Set([baseline,...pair].map(q=>q.trace)).size===3,k+' did not change the trajectory')
  const [a,b]=pair
  assert(Math.abs(a.travel-b.travel)>.0001||Math.abs(a.elbow-b.elbow)>.01||
    Math.abs(a.knee-b.knee)>.01,k+' had no measurable effect on arm or leg motion')
}
const residual=Math.max(...trials.map(q=>q.error)).toExponential(2)
const angular=Math.max(...trials.map(q=>q.angularError)).toExponential(2)
console.log('PASS · seven Passive settings with matched hand and shoulder hits, replays and completed getups. Peak residuals '+residual+' m/s and '+angular+' kg·m²/s.')
if(process.argv.includes('--save')){
  const part=name=>name.replace(/^L /,'Left ').replace(/^R /,'Right ')
  const row=values=>'| '+values.join(' | ')+' |'
  const setting=q=>[q.soft,q.tension,q.spin].join(' / ')
  const {graze,impact}=baseline
  const [zero,max]=trials.slice(-2),mm=x=>Math.round(1000*x)
  const text=[
    '# Fieldlab 20 · Passive joint response','',
    'Under the same pendulum strike, raising limb recoil from 0% to 100% changed wrist travel relative to the ankles from '+mm(zero.travel)+' to '+mm(max.travel)+' mm in the first 100 ms. The runner stood back up and finished the course at all seven settings.','',
    '## Matched pendulum contacts','',
    'Bob '+graze.bob+' grazed the left hand and triggered a recovery step. It struck the left shoulder '+ms(impact.tick-graze.tick)+' ms later, knocking the runner down. All times below start at the shoulder strike. Both contacts matched across settings, including point and impulse. The pose and velocity immediately before the shoulder hit also matched.','',
    '| Tick | Part | Contact height (m) | Bob speed (m/s) | Impulse (N·s) | Applied Δv (m/s) |',
    '| ---: | --- | ---: | ---: | ---: | ---: |',
    ...[graze,impact].map(h=>row([h.tick,part(h.part),h.point[1].toFixed(3),Math.abs(h.speed).toFixed(3),h.impulse.toFixed(2),Math.hypot(...h.dv).toFixed(3)])),'',
    'The simulation used the default pendulum course, seed 2048, a 2.85 m/s approach, Passive mode, two substeps and 120 ticks per second. Settings are percentages in the order Soft limits, Resting tension and Limb recoil. The first row uses the defaults. Each pair below it changes one control and holds the other two at their defaults.','',
    '## Arm and leg motion','',
    '| Limits / tension / recoil | Relative travel (mm) | Knee bend at 200 ms (°) | Peak elbow bend (°) | First contact | Time to stand (s) |',
    '| --- | ---: | ---: | ---: | --- | ---: |',
    ...trials.map(q=>row([setting(q),mm(q.travel),q.knee.toFixed(1),q.elbow.toFixed(1),part(q.first),((q.up-q.hit)/HZ).toFixed(3)])),'',
    'Travel projects the change in mean wrist position relative to mean ankle position onto the horizontal strike direction, from the last pre-impact frame to 100 ms after the hit. A straight joint has zero bend. The knee column shows the greater bend on either side at 200 ms. Elbow bend is the maximum on either side before rising. First contact excludes ankles and toes. Time to stand starts at impact and ends when standing resumes.','',
    '## Torso contact with the floor','',
    '| Limits / tension / recoil | Pelvis (ms) | Pelvis speed (m/s) | Upper torso | Upper torso (ms) | Upper speed (m/s) |',
    '| --- | ---: | ---: | --- | ---: | ---: |',
    ...trials.map(q=>row([setting(q),ms(q.pelvis.age),q.pelvis.down.toFixed(2),q.upper?part(q.upper.name):'No contact',q.upper?ms(q.upper.age):'–',q.upper?.down.toFixed(2)??'–'])),'',
    'Each time marks the first floor contact between the strike and the start of the rise for one group of joint spheres. The pelvis includes the central and side hip spheres. The upper torso includes the chest and both shoulders. Downward speed uses the change in height between the last two ticks before contact. It cannot establish impact force or injury risk.','',
    '## Repeatability and impulse check','',
    'Each trial ran twice. Hashes of the sampled motion, contacts, solver readings and fall events matched within this Node runtime. The largest difference between intended and actual centre-of-mass velocity after impulse redistribution was '+residual+' m/s, below the 10⁻¹² m/s tolerance.','',
    'For the shoulder strike, the target angular momentum equals the pre-impact angular momentum plus the cross product of the lever arm from the centre of mass and the impulse. After spin correction the largest residual was '+angular+' kg·m²/s, below the 10⁻¹⁰ kg·m²/s tolerance. Both checks precede gravity, joint constraints and floor friction.','',
    'These tests compare simulation responses. They do not validate human movement against video or motion capture. Run `node tests/bends.cjs --save` to repeat them and refresh this report.',''
  ]
  fs.writeFileSync(path.join(__dirname,'../reports/bends.md'),text.join('\n'))
}
