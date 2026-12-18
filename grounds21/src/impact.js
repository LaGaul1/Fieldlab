// Momentum and support at the 120 Hz locomotion boundary. SI units, Y up.
function impactDefaults(){return {enabled:true,reach:.42,delay:.18,brace:55,hands:false,steps:3,cadence:.24,settle:.40}}
const RUNNER_KG=75
function balanceCenter(pose){
  const pts=bodyPoints(pose),center=V()
  let mass=0
  for(let i=0;i<pts.length;++i){
    const w=bodyJoints[i][1]
    center.addScaledVector(pts[i],w);mass+=w
  }
  return center.multiplyScalar(1/mass)
}
// The last two solved poses give contact velocity, including the swinging arm.
// Spheres span the visible segments. The palm reaches 13.5 cm past the wrist.
function swingProxies(frame,previous,h){
  const list=[]
  function sphere(part,p,r,old){
    const v=old?p.clone().sub(old).multiplyScalar(1/h):frame.velocity.clone()
    // Bound animation discontinuities relative to the moving runner.
    v.sub(frame.velocity).clampLength(0,6.5).add(frame.velocity)
    list.push({part,x:p.x,y:p.y,z:p.z,r,vx:v.x,vy:v.y,vz:v.z})
  }
  function line(a,b,key,start,end,r,n){
    for(let i=1;i<=n;i++){
      const t=i/(n+1)
      sphere(key,a[start].clone().lerp(a[end],t),r,b&&b[start].clone().lerp(b[end],t))
    }
  }
  const p=frame.pose,o=previous?.pose
  sphere('Head',p.head,.133,o?.head);sphere('Chest',p.chest,.164,o?.chest)
  sphere('Hip',p.hip,.148,o?.hip);line(p,o,'Spine','hip','chest',.148,4)
  for(const side of ['L','R']){
    const a=p[side],b=o?.[side],name=side+' '
    for(const [label,key,r] of [['Shoulder','shoulder',.093],['Elbow','elbow',.065],['Wrist','wrist',.041],['Hip','hip',.096],['Knee','knee',.083],['Ankle','ankle',.084],['Toe','toe',.059]]){
      sphere(name+label,a[key],r,b?.[key])
    }
    const palm=q=>q.wrist.clone().add(q.wrist.clone().sub(q.elbow).setLength(.070))
    sphere(name+'Hand',palm(a),.065,b&&palm(b))
    line(a,b,name+'Upper arm','shoulder','elbow',.071,3)
    line(a,b,name+'Forearm','elbow','wrist',.054,4)
    line(a,b,name+'Thigh','hip','knee',.087,4)
    line(a,b,name+'Shin','knee','ankle',.069,5)
    line(a,b,name+'Foot','ankle','toe',.067,2)
  }
  return list
}
// Remove interpenetration after an arm contact. Rotate a segment only
// enough to move a sampled point to the padded sphere's tangent. Keeping
// length fixed avoids stretching the arm when the motor keeps walking.
function clearSwingArm(q,bob,side,right){
  const center=V(bob.x,bob.y,bob.z)
  const upper=q.elbow.clone().sub(q.shoulder).normalize()
  const lower=q.wrist.clone().sub(q.elbow).normalize()
  const constrain=(pivot,axis,reach,pad)=>{
    const away=pivot.clone().sub(center),d=away.length()
    if(d<1e-6||d>reach+bob.r+pad)return
    away.multiplyScalar(1/d)
    const least=clamp(((bob.r+pad)**2-d*d-reach*reach)/(2*d*reach),-1,1)
    const dot=axis.dot(away)
    if(dot>=least)return
    axis.addScaledVector(away,-dot)
    if(axis.lengthSq()<.00001){
      axis.copy(right).multiplyScalar(side)
      axis.addScaledVector(away,-axis.dot(away))
      if(axis.lengthSq()<.00001)axis.copy(up).addScaledVector(away,-away.y)
    }
    axis.setLength(Math.sqrt(1-least*least)).addScaledVector(away,least)
  }
  for(const d of [.075,.15,.225,.295])constrain(q.shoulder,upper,d,.071)
  q.elbow.copy(q.shoulder).addScaledVector(upper,.295)
  for(const d of [.055,.11,.165,.22,.265,.335])constrain(q.elbow,lower,d,d===.335?.065:.054)
  q.wrist.copy(q.elbow).addScaledVector(lower,.265)
}
class ImpactSystem{
  constructor(m,config){
    this.m=m;this.cfg={...impactDefaults(),...config.impact}
    this.knock={...knockDefaults(),...config.knock}
    this.height=config.ragdoll?.height??1.25
    this.current=null;this.plan=null;this.follow=null
    this.residual=V()
  }
  prepare(frame,h){
    const m=this.m
    const atHall=frame.zone==='pendulum'
    m.swingBody=this.cfg.enabled&&atHall?swingProxies(frame,this.previous,h):null
    this.previous=frame
    m.guard=this.cfg.enabled&&this.cfg.hands&&atHall
  }
  // Project the supporting shoe edges in the direction of the disturbance.
  // During running flight use the next planned landing at reduced authority.
  support(frame,center,dir){
    const m=this.m,weights=m.loads()
    let edge=-Infinity,mu=0,coverage=0
    for(let i=0;i<2;i++){
      const leg=m.feet[i],w=weights[i]
      if(!w)continue
      const p=leg.patch,axes=p.axes,forward=-dir.dot(axes.back)
      const span=.056*Math.abs(dir.dot(axes.across))+Math.max(.211*forward,-.073*forward)
      const quality=Math.sqrt(clamp(p.quality))
      mu+=w*p.mu*quality*p.normal.y**2
      coverage+=w*quality
      edge=Math.max(edge,leg.pos.clone().sub(center).dot(dir)+span*quality)
    }
    if(!Number.isFinite(edge)){
      const floor=m.terrain.sample(frame.root.x,frame.root.z)
      mu=m.air?0:floor.mu*.7
      coverage=m.air?0:.5;edge=.025
    }
    return {edge:clamp(edge,.015,.28),mu,coverage}
  }
  chooseFoot(dir,frame,need,hold,next=-1){
    const m=this.m,c=this.cfg,p=frame.pose,sideDot=dir.dot(p.right)
    // Prefer an outside step for a lateral shove. For a straight shove
    // the unloaded foot can move first.
    const preferred=Math.abs(sideDot)>.24?+(sideDot>0):m.feet[0].planted?1:0
    let best
    for(const i of next<0?[preferred,1-preferred]:[next]){
      const leg=m.feet[i],side=leg.side
      const ahead=V(frame.velocity.x,0,frame.velocity.z).multiplyScalar(hold)
      // Limit forward projection on a sliding follow-up. The root will
      // keep braking while this foot is in the air.
      if(next>=0)ahead.addScaledVector(dir,-Math.min(Math.max(0,ahead.dot(dir))*.5,.5*hold*hold*9.81*leg.patch.mu))
      const neutral=frame.root.clone().add(ahead).addScaledVector(p.right,side*.145)
      const maxStep=Math.min(c.reach,.52+Math.min(.28,need*.42))*(sideDot*side<-.24?.42:1)
      for(const f of [1,.78,.56]){
        const stretch=Math.min(maxStep*f,Math.max(.10,need))
        const target=neutral.clone().addScaledVector(dir,stretch)
        if(Math.abs(target.x)>2.77||target.z>13.58||target.z<(m.terrain.minZ??-15.68))continue
        const patch=solePatch(m.terrain,target,soleFrame(p.forward,up.clone()))
        target.y=patch.level
        if(next>=0){
          const anchor=m.feet[1-i].pos
          // Keep the trailing foot on its side and within a reachable stride.
          if(target.clone().sub(anchor).dot(p.right)*side<.06||target.distanceTo(leg.pos)>Math.min(.97,hold*4.5))continue
        }
        const change=target.y-frame.root.y-.095
        if(change<-.275||change>.33||patch.normal.y<.69)continue
        const capacity=maxStep*f*Math.sqrt(patch.coverage)*clamp(.35+patch.mu,.38,1)
        const score=capacity-(i===preferred?0:.055)-Math.abs(change)*.27
        if(!best||score>best.score)best={score,capacity,target,i,from:leg.pos.clone()}
      }
    }
    return best
  }
  // A step borrows time for the loaded foot to brake. It never injects
  // a compensating impulse. Check velocity and support again at every plant.
  remaining(plan,frame,input){
    const speed=input.speed??(input.sprint?5.2:input.walk?1.35:2.85)
    const command=V(input.x||0,0,input.z||0).clampLength(0,1).multiplyScalar(speed)
    const base=plan.initial
    // Do not charge intentional acceleration in the direction of the push
    // to the disturbance. Decelerating after a blow still counts as braking.
    const voluntary=Math.max(base,Math.min(command.dot(plan.dir),base+plan.elapsed*7.9))
    return Math.max(0,frame.velocity.dot(plan.dir)-voluntary)
  }
  finishStep(plan,frame,input,e){
    const a=this.current,m=this.m,c=this.cfg,q=m.feet[plan.i]
    const error=Math.hypot(q.pos.x-plan.target.x,q.pos.z-plan.target.z)
    const supported=q.planted&&error<.135&&q.patch.quality>.10&&!m.air
    const speed=this.remaining(plan,frame,input)
    a.residual=speed;a.step=supported?'Planted':'Missed'
    this.plan=null
    const unsteady=plan.margin<0||!supported
    const unsafe=plan.allowed&&unsteady&&speed>.52
    if(supported&&plan.index<c.steps&&speed>c.settle){
      const center=balanceCenter(frame.pose),dir=plan.dir
      const support=this.support(frame,center,dir),time=c.cadence
      const omega=Math.sqrt(9.81/clamp(center.y-frame.root.y,.58,1.25))
      const slip=Math.max(0,speed-time*support.mu*9.81*(.25+.5*c.brace/100))
      const demand=.5*(speed+slip)*time+slip/omega
      const edge=support.edge*(.66+.34*support.coverage)+.052*c.brace/100
      const foot=this.chooseFoot(dir,frame,Math.max(.10,demand-edge+.105),time,1-plan.i)
      if(foot){
        const extension=foot.capacity*(.70+.43*c.brace/100),margin=edge+extension-demand
        if(!plan.allowed||margin>=-.085){
          this.follow={...plan,...foot,duration:time,age:0,index:plan.index+1,
            margin,demand,edge,extension,grip:support.mu}
          return
        }
      }
    }
    if(unsafe){
      a.reaction='Fall';a.step='Failed'
      e.failedCatch=plan.cause;e.balanceFall=true;e.balancePower=plan.power
      e.catchX=plan.dir.x;e.catchZ=plan.dir.z
      this.residual.set(0,0,0)
    }
  }
  decide(input,e,frame,h,falling){
    const m=this.m,c=this.cfg
    m.catchStep=null;m.commandKick=null;m.guardStress=0
    if(!c.enabled||input.fall){
      this.follow=this.plan=this.current=null;this.residual.set(0,0,0);return
    }
    if(falling)this.plan=this.follow=null
    if(this.follow){
      this.plan=this.follow;this.follow=null
      const p=this.plan
      p.from=m.feet[p.i].pos.clone()
      Object.assign(this.current,{reaction:p.margin<.072?'Stumble':'Step',foot:p.i?'R':'L',index:p.index,
        step:'Reaching',target:p.target.clone(),edge:p.edge,demand:p.demand,extension:p.extension,margin:p.margin,grip:p.grip})
    }
    const underway=this.plan
    if(this.current){
      this.current.age+=h
      this.residual.multiplyScalar(Math.exp(-h*5))
      if(this.current.age>Math.max(.92,(this.current.lastPlant||0)+.35)&&!underway){this.current=null;this.residual.set(0,0,0)}
    }
    const kick=V((e.ix||0)+(input.ix||0),e.iy||0,(e.iz||0)+(input.iz||0))
    const transferred=kick.length()
    if(transferred>.00001){
      if(!falling&&(input.ix||input.iz))m.commandKick=V(input.ix||0,0,input.iz||0)
      const center=balanceCenter(frame.pose)
      const point=Number.isFinite(e.hitX+e.hitY+e.hitZ)?V(e.hitX,e.hitY,e.hitZ):frame.root.clone().addScaledVector(up,e.plate?.09:this.height)
      const part=e.hitPart||(e.plate?'Plate':point.y-frame.root.y<.78?'Legs':point.y-frame.root.y>1.27?'Chest':'Hip')
      const arm=/Hand|Forearm|Elbow|Wrist|Upper arm/.test(part)
      const impulse=e.impulse??transferred*RUNNER_KG
      const J=e.impulse!=null?V(e.nx,e.ny,e.nz).multiplyScalar(impulse):kick.clone().multiplyScalar(RUNNER_KG)
      const moment=point.clone().sub(center).cross(J)
      const planar=V(kick.x,0,kick.z),axis=planar.clone().normalize()
      // A stop caused by running into a resting pad is largely a braking
      // action. The motor still takes the full linear change. Only the
      // destabilizing component is discounted for the balance estimate.
      const incident=e.pendulum?clamp((e.approach||0)/Math.max(e.closing||0,.02)):1
      const braking=e.pendulum?Math.min(planar.length(),Math.max(0,-frame.velocity.dot(axis)))*(1-incident)*(1-smooth((e.approach||0)/1.6)):0
      const spin=moment.clone().cross(up).multiplyScalar(.092/18).clampLength(0,1.3)
      const disturb=planar.clone().addScaledVector(axis,-.85*braking)
      disturb.addScaledVector(spin,(.35+.65*incident)*(arm?.38:1))
      // Compliant mud projectiles and a moving support shift more of
      // the body together. Retain the calibrated v19 coupling only in
      // balance prediction. The motor still receives the full transfer.
      if(e.plate)disturb.multiplyScalar(.44)
      else if(e.hits&&!e.pendulum)disturb.multiplyScalar(.46)
      if(!falling)disturb.add(this.residual)
      const magnitude=disturb.length(),dir=magnitude>.001?disturb.clone().normalize():axis
      const support=this.support(frame,center,dir)
      const omega=Math.sqrt(9.81/clamp(center.y-frame.root.y,.58,1.25))
      const brake=Math.min(9.2,support.mu*9.81)*(.25+.5*c.brace/100)
      // The ground can only transmit a braking impulse through a loaded
      // shoe. A rising strike briefly removes that support. Estimate a
      // flight interval using the same vertical acceleration as the motor.
      const airborne=clamp(2*Math.max(0,(e.iy||0)+frame.velocity.y)/12.6,0,.45)
      const unloaded=smooth(airborne/c.delay)
      const brakeTime=Math.min(Math.max(0,.15-airborne),magnitude/Math.max(.001,brake))
      const remaining=Math.max(0,magnitude-brakeTime*brake)
      // Extrapolate the COM relative to the intended stride. The faster
      // velocity component cannot be arrested before the reaction delay.
      const demand=Math.max(.66*magnitude,remaining)/omega+
        magnitude*(.57*c.delay+.5*airborne)
      const base=(support.edge*(.66+.34*support.coverage)+.052*c.brace/100)*(1-.75*unloaded)
      const duration=clamp(.135+.64*c.delay,.18,.42)
      const candidate=!falling&&!m.air?this.chooseFoot(dir,frame,Math.max(.13,demand-base+.115),duration):null
      const extension=(candidate?.capacity||0)*(.70+.43*c.brace/100)
      const margin=base+extension-demand
      const tiny=impulse<6||transferred<.075||arm&&magnitude<.12
      const allowed=this.knock.enabled&&!tiny&&magnitude>=this.knock.threshold
      const immediate=allowed&&(falling||margin<-.085||(!candidate&&margin<0))
      let reaction=tiny?'Touch':immediate?'Fall':falling?'Brace':
        demand<=base||magnitude<.34?'Brace':margin<.072?'Stumble':'Step'
      const attempt=!falling&&candidate&&(reaction==='Step'||reaction==='Stumble')
      // A brush must not cancel a loaded recovery or restart its timer.
      // Keep a committed foot moving on later hits. A large, distinct
      // reversal can redirect the next landing, without minting new steps.
      const keep=underway&&!immediate&&!falling
      this.plan=keep?underway:attempt?{...candidate,duration,allowed,dir,margin,age:0,elapsed:0,edge:base,demand,extension,grip:support.mu,
        initial:frame.velocity.dot(dir),index:1,power:magnitude,cause:e.pendulum?'Pendulum':e.hits?'Projectile':e.plate?'Shock':'Shove'}:null
      this.current={reaction,part,impulse,closing:e.closing??0,dv:transferred,torque:moment.length(),margin,
        grip:support.mu,foot:attempt?(candidate.i?'R':'L'):'',age:0,target:attempt?candidate.target.clone():null,
        point,com:center,angular:moment,edge:base,demand,extension,approach:e.approach??0,step:'',power:magnitude,index:0,budget:c.steps,residual:0}
      if(keep){
        const p=underway
        if(!tiny&&magnitude>.34){
          if(dir.dot(p.dir)<.5){
            p.dir=dir;p.initial=frame.velocity.dot(dir);p.elapsed=0
          }
          p.allowed||=allowed;p.power=Math.max(p.power,magnitude)
          if(margin<p.margin)Object.assign(p,{margin,edge:base,demand,extension,grip:support.mu})
        }
        Object.assign(this.current,{target:p.target.clone(),foot:p.i?'R':'L',margin:p.margin,index:p.index,edge:p.edge,demand:p.demand,extension:p.extension,grip:p.grip})
      }
      e.balanceFall=immediate;e.balancePower=magnitude
      if(e.pendulum)e.angularImpulse=moment
      if(!falling&&!immediate){
        this.residual.copy(disturb).clampLength(0,2.8)
        // Arm compliance is local. A wrist hit can move the hand
        // substantially without giving the whole body that same velocity.
        if(arm){
          const idx=part[0]==='L'?0:1
          m.armSpring[idx].v.addScaledVector(J,1/Math.max(4,e.effectiveMass||9)).clampLength(0,6)
        }
        m.rock.v.addScaledVector(moment,1/18).clampLength(0,5)
      }else this.residual.set(0,0,0)
    }
    if(this.plan){
      const p=this.plan
      if(underway){p.age+=h;p.elapsed+=h}
      const a=this.current
      a.step='Reaching';a.index=p.index
      a.residual=transferred>.00001?Math.max(0,frame.velocity.dot(p.dir)-p.initial+kick.dot(p.dir)):this.remaining(p,frame,input)
      // Check on a clean tick, after any simultaneous new impulse has
      // actually reached the motor. Keep the loaded foot until the check.
      if(p.age>=p.duration+.042&&transferred<=.00001){
        this.finishStep(p,frame,input,e)
        a.lastPlant=a.age
      }
      if(this.plan||this.follow)m.catchStep=p
    }
    if(this.current&&!falling&&!e.balanceFall){
      const response=this.current
      m.guardStress=this.plan||this.follow?(response.margin<.072?.60:.36):(response.reaction==='Stumble'?.69:response.reaction==='Step'?.4:response.reaction==='Brace'?.19:0)*Math.exp(-Math.max(0,response.age-.19)*8)
    }else m.guardStress=0
  }
  read(){
    if(!this.current)return
    return {...this.current,continuing:!!this.follow}
  }
}
