// Shared 120 Hz test harness. No renderer or browser clock is needed.
const HZ=120
function defaultConfig(station='rocks'){
  return {station,params:Object.fromEntries(STATIONS[station].controls.map(([key,,,,,val])=>[key,val])),
    seed:2048,runner:{speed:2.85,offset:0,phase:.5,route:'Cross',brake:7,kick:0,angle:90,at:5},mode:'auto',adapt:true}
}
class Trial{
  constructor(config,scene=null){
    this.config=JSON.parse(JSON.stringify(config))
    const {station,params,seed,runner,adapt}=this.config
    this.linked=!!config.course||sections.includes(station)||runner.route==='Gauntlet'
    this.terrain=this.linked?createGrounds(scene,config):createTerrain(scene,station,params,seed)
    this.startZ=10+originOf(station)
    this.finish=runner.route==='Gauntlet'?this.startZ+101:21
    this.motor=new RunnerMotor(this.terrain)
    this.motor.adapt=adapt
    this.motor.startPhase=runner.phase
    this.motor.reset(runner.offset,this.startZ)
    this.frame=this.motor.step({x:0,z:0,speed:runner.speed},1/HZ)
    this.frame.tick=0;this.frame.time=0
    this.frame.zone=station;this.frame.effects={};this.tick=0;this.done=false
    this.stats={airTicks:0,peakHeight:0,hits:0,shots:0,shocks:0,landings:0,maxLanding:0,travel:0,peak:0,brakeTick:null,stopDistance:null,plants:[0,0],slip:[0,0],peakSlip:[0,0],peakDepth:0,peakBalance:0,reason:''}
  }
  drive(){
    const c=this.config.runner,s=this.stats,d=this.startZ-this.motor.root.z
    if(!this.kicked&&c.kick&&d>=c.at){this.kicked=true;this.impulse=true}
    const kick=this.impulse?c.kick:0,a=c.angle*Math.PI/180
    this.impulse=false
    const weave=c.route==='Weave'?Math.sin(d*1.2)*.82:0
    if(d>=(c.route==='Brake'?c.brake:this.finish)&&!s.brakeTick){
      s.brakeTick=this.tick+1;this.stopZ=this.motor.root.z
    }
    return {x:s.brakeTick?0:Math.sin(weave),z:s.brakeTick?0:-Math.cos(weave),
      speed:c.speed,jump:false,ix:kick*Math.sin(a),iz:-kick*Math.cos(a)}
  }
  step(input=null){
    const auto=!input
    if(auto)input=this.drive()
    this.input=input
    const r=this.motor.root,x=r.x,z=r.z
    if(input.ix||input.iz)this.motor.shove(input.ix||0,input.iz||0)
    const effects=this.terrain.forces?.(1/HZ,this.motor)||{}
    const previous=this.frame
    const f=this.frame=this.motor.step({...input,effects},1/HZ)
    f.zone=this.terrain.section?.(f.root.z)||this.config.station;f.effects=effects
    this.terrain.step(1/HZ)
    f.tick=++this.tick;f.time=this.tick/HZ
    const s=this.stats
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
        if(f.speed<.04&&f.grounded)this.still=(this.still||0)+1
        else this.still=0
        if(this.still>60)s.reason=this.config.runner.route==='Brake'?'Braked':'Finished'
        else if(this.tick-s.brakeTick>5*HZ)s.reason='Still moving'
      }
      if(!s.reason&&this.tick>=HZ*(this.config.runner.route==='Gauntlet'?Math.max(72,1.7*this.finish/input.speed+20):Math.min(65,Math.max(sections.includes(this.config.station)?28:16,35/input.speed+5))))s.reason='Time limit'
      this.done=!!s.reason
    }
    return f
  }
}
