// Shared 120 Hz test harness. No renderer or browser clock is needed.
const HZ=120
function defaultConfig(station='rocks'){
  return {station,params:Object.fromEntries(STATIONS[station].controls.map(([key,,,,,val])=>[key,val])),
    seed:2048,knock:knockDefaults(),ragdoll:ragDefaults(),runner:{speed:2.85,offset:0,phase:.5,route:'Cross',brake:7,kick:0,angle:90,at:5,gapMs:275,second:180,cut:11,returnAt:5},mode:'auto',adapt:true}
}
class Trial{
  constructor(config,scene=null){
    this.config=JSON.parse(JSON.stringify(config))
    const {station,params,seed,runner,adapt}=this.config
    this.linked=!!config.course||sections.includes(station)||runner.route==='Gauntlet'
    this.terrain=this.linked?createGrounds(scene,config):createTerrain(scene,station,params,seed)
    this.startZ=10+originOf(station)
    this.finish=runner.route==='Gauntlet'?this.startZ+11+sections.length*30:21
    this.motor=new RunnerMotor(this.terrain)
    this.falls=new FallController(this.motor,config.knock,config.ragdoll)
    this.motor.adapt=adapt
    this.motor.startPhase=runner.phase
    this.motor.reset(runner.offset,this.startZ)
    this.frame=this.motor.step({x:0,z:0,speed:runner.speed},1/HZ)
    this.frame.tick=0;this.frame.time=0
    this.frame.zone=station;this.frame.effects={};this.tick=0;this.done=false
    this.stats={knockdowns:0,getups:0,downTicks:0,longestFallMs:0,eventCount:0,drops:0,losses:0,swings:0,recovered:0,interrupted:0,worstMs:0,events:[],cuts:0,airTicks:0,peakHeight:0,hits:0,shots:0,shocks:0,landings:0,maxLanding:0,travel:0,peak:0,brakeTick:null,stopDistance:null,plants:[0,0],slip:[0,0],peakSlip:[0,0],peakDepth:0,peakBalance:0,reason:''}
  }
  drive(){
    const c=this.config.runner,s=this.stats,d=this.startZ-this.motor.root.z
    if(!this.kicked&&c.kick&&d>=c.at){this.kicked=this.tick+1;this.impulse=true}
    const second=c.route==='Double push'&&this.kicked&&this.tick+1-this.kicked===Math.round(c.gapMs*HZ/1000)
    const fall=c.route==='Fall drill'&&d>=c.at&&!this.forced
    if(fall)this.forced=true
    const kick=fall?(c.kick||2.6):this.impulse||second?c.kick:0,a=(c.angle+(second?c.second:0))*Math.PI/180
    this.impulse=false
    if(c.route==='Cutback'){
      if(!s.cuts&&d>=c.cut)s.cuts=1
      else if(s.cuts===1&&d<=c.returnAt)s.cuts=2
      if(s.cuts===1)return {x:0,z:1,speed:c.speed,jump:false,ix:kick*Math.sin(a),iz:-kick*Math.cos(a)}
    }
    const weave=c.route==='Weave'?Math.sin(d*1.2)*.82:0
    if(d>=(c.route==='Brake'?c.brake:this.finish)&&!s.brakeTick){
      s.brakeTick=this.tick+1;this.stopZ=this.motor.root.z
    }
    return {x:s.brakeTick?0:Math.sin(weave),z:s.brakeTick?0:-Math.cos(weave),fall,
      speed:c.speed,jump:false,ix:kick*Math.sin(a),iz:-kick*Math.cos(a)}
  }
  step(input=null){
    const auto=!input,oldCuts=this.stats.cuts
    if(auto){input=this.drive();input.rise=!!this.requestRise;this.requestRise=false}
    this.input=input
    const r=this.motor.root,x=r.x,z=r.z
    if(input.ix||input.iz)this.motor.shove(input.ix||0,input.iz||0)
    const effects=this.terrain.forces?.(1/HZ,this.motor)||{}
    const previous=this.frame
    const f=this.frame=this.falls.step(input,effects,1/HZ,previous)
    f.zone=this.terrain.section?.(f.root.z)||this.config.station;f.effects=effects
    this.terrain.step(1/HZ)
    f.tick=++this.tick;f.time=this.tick/HZ
    const s=this.stats
    if(f.fallEvent==='Knockdown'){
      s.knockdowns++;this.fallenAt??=f.tick
    }
    if(f.fallEvent==='Get up'){
      s.getups++;s.longestFallMs=Math.max(s.longestFallMs,Math.round((f.tick-this.fallenAt)*1000/HZ))
      this.fallenAt=null
    }
    if(f.state==='Down')s.downTicks++
    f.fallCount=s.knockdowns;f.riseCount=s.getups
    if(effects.drops)s.drops+=effects.drops
    if(effects.lossL||effects.lossR)s.losses++
    if(effects.pendulum&&effects.hits)s.swings+=effects.hits
    const triggered=f.fallEvent==='Knockdown'?(f.fall.cause==='Manual'?'Fall':f.fall.cause+' fall'):effects.hits?(effects.pendulum?'Pendulum':'Projectile'):
      effects.lossL||effects.lossR?'Support lost':
      effects.plate&&(effects.ix||effects.iz||effects.iy)?'Shock':
      (input.ix||input.iz)?'Shove':oldCuts!==s.cuts?'Cutback':
      !previous.grounded&&f.grounded&&previous.velocity.y< -3?'Landing':''
    if(triggered){
      if(this.pending){
        this.pending.ms=Math.round((f.tick-this.pending.tick)*1000/HZ);this.pending.outcome='Interrupted';s.interrupted++
      }
      this.pending={tick:f.tick,kind:triggered,zone:f.zone,outcome:'Open',ms:0}
      if(s.events.length===300)s.events.shift()
      s.eventCount++;s.events.push(this.pending);this.good=0
      f.trigger=triggered
    }
    if(this.pending){
      const command=V(input.x||0,0,input.z||0).clampLength(0,1).multiplyScalar((input.speed??(input.sprint?5.2:input.walk?1.35:2.85))*(effects.speedScale??1))
      const error=Math.hypot(f.velocity.x-command.x,f.velocity.z-command.z)
      const steady=!f.fall&&f.grounded&&f.balance<.24&&error<.48
      this.good=steady?this.good+1:0
      const ms=Math.round(1000*(f.tick-this.pending.tick)/HZ)
      this.pending.ms=ms;f.recoveryMs=ms
      if(this.good>=18){
        f.recoveryEvent='Recovered';s.recovered++;s.worstMs=Math.max(ms,s.worstMs)
        this.pending.outcome=f.recoveryEvent;this.pending=null
      }
    }
    f.lossCount=s.losses;f.dropCount=s.drops;f.swingCount=s.swings
    if(!f.grounded)s.airTicks++
    if(!previous.grounded&&f.grounded){
      s.landings++;s.maxLanding=Math.max(s.maxLanding,-previous.velocity.y)
    }
    if(effects.hits){s.hits+=effects.hits;s.hitTick=f.tick}
    if(effects.shots)s.shots+=effects.shots
    if(effects.plate&&(effects.ix||effects.iz||effects.iy))s.shocks++
    if(f.root.y>s.peakHeight){s.peakHeight=f.root.y;s.peakTick=f.tick}
    s.travel+=Math.hypot(f.root.x-x,f.root.z-z)
    s.peak=Math.max(s.peak,f.speed);s.peakBalance=Math.max(s.peakBalance,f.balance)
    f.contacts.forEach((c,i)=>{
      if(f.feet[i]){
        s.plants[i]++;s.slip[i]+=c.slip/HZ;s.peakSlip[i]=Math.max(s.peakSlip[i],c.slip)
      }
      s.peakDepth=Math.max(s.peakDepth,c.penetration||0)
    })
    if(auto){
      if(s.brakeTick){
        s.stopDistance=this.stopZ-f.root.z
        if(!f.fall&&f.speed<.04&&f.grounded)this.still=(this.still||0)+1
        else this.still=0
        const c=this.config.runner
        const waiting=c.route==='Double push'&&this.kicked&&this.tick-this.kicked<Math.round(c.gapMs*HZ/1000)
        if(this.still>60&&!waiting)s.reason=this.config.runner.route==='Brake'?'Braked':'Finished'
        else if(this.tick-s.brakeTick>5*HZ)s.reason='Still moving'
      }
      if(!s.reason&&this.tick>=HZ*(this.config.runner.route==='Gauntlet'?Math.max(72,1.7*this.finish/input.speed+20):Math.max(sections.includes(this.config.station)?30:18,(this.config.runner.route==='Cutback'?65:35)/input.speed+5)))s.reason='Time limit'
      this.done=!!s.reason
    }
    return f
  }
}

// Paired conditions share the same seed and zeroed input history in both runtimes.
const experiments=[
  ['Panels · fixed','drop',{weak:0}],
  ['Panels · 60 ms','drop',{}],
  ['Panels · 400 ms','drop',{delay:400}],
  ['Swing · contact','pendulum',{}],
  ['Swing · dodge','pendulum',{phase:1}],
  ['Split · repeat','split',{},{route:'Double push',kick:1.8,gapMs:650,second:0}],
  ['Split · reverse','split',{},{route:'Double push',kick:1.8,gapMs:650,second:180}],
  ['Turn · baseline','flat',{},{route:'Cutback'}],
  ['Turn · slick','flat',{grip:.30},{route:'Cutback'}],
  ['Turn · rocks','rocks',{},{route:'Cutback'}],
  ['Heavy swing','pendulum',{mass:90}],
  ['Fall forward','flat',{},{route:'Fall drill',angle:0,kick:2.6}],
  ['Fall backward','flat',{},{route:'Fall drill',angle:180,kick:2.6}],
  ['Ice slide','flat',{grip:.08},{route:'Fall drill',angle:90,kick:3.2}],
  ['Swing · braced','pendulum',{},{},{drive:100}],
  ['Swing · passive','pendulum',{},{},{mode:'Passive'}],
  ['Swing · classic','pendulum',{},{},{mode:'Classic'}],
  ['Joints · hard','pendulum',{},{},{mode:'Passive',soft:0,tension:0,spin:0}],
  ['Joints · soft','pendulum',{},{},{mode:'Passive',spin:0}],
  ['Joints · recoil','pendulum',{},{},{mode:'Passive',spin:85}],
  ['Push · low','flat',{},{route:'Fall drill',angle:90,kick:3.2},{height:.55}],
  ['Push · high','flat',{},{route:'Fall drill',angle:90,kick:3.2},{height:1.55}],
  ['Rise · front','flat',{},{route:'Fall drill',angle:0,kick:2.6},{pace:'Capture'}],
  ['Rise · back','flat',{},{route:'Fall drill',angle:180,kick:2.6},{pace:'Capture'}],
  ['Rise · side','rocks',{},{route:'Fall drill',speed:5.2,angle:90,kick:3.2},{mode:'Passive',height:1.55,pace:'Capture'}]
]
function experimentConfig(i){
  const [,station,terrain,commands,body]=experiments[i],cfg=defaultConfig(station)
  Object.assign(cfg.params,terrain)
  Object.assign(cfg.runner,commands)
  Object.assign(cfg.ragdoll,body)
  return cfg
}
