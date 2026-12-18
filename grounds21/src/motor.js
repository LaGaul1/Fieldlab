/* Fieldlab 20. Metres, +Y up. Input and gameplay move first. All pose
   sampling uses fixed ticks so a recorded pose can be inspected offline. */
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), up=V(0,1,0)
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t
function smooth(t){t=clamp(t);return t*t*(3-2*t)}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
function twoLink(root,end,pole,u,l){
  const axis=end.clone().sub(root), d=clamp(axis.length(),Math.abs(u-l)+.001,u+l-.0001)
  axis.normalize()
  const a=(u*u-l*l+d*d)/(2*d)
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  return root.clone().addScaledVector(axis,a).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-a*a)))
}
function sampleClip(name,t,j){
  const clip=CLIPS[name], f=(t%1+1)%1*clip.length, a=clip[Math.floor(f)],b=clip[(Math.floor(f)+1)%clip.length]
  const k=3*j, at=i=>mix(a[k+i],b[k+i],f%1)*.001
  return V(-at(0),at(1),at(2))
}
// The moving root is a traction-limited point mass with a support envelope,
// not a full constrained ragdoll. Contacts and poses advance on the same tick.
// A 3 by 3 sole pattern spans the 14 by 30 cm shoe, from heel to toe.
const SOLE_Z=[-.073,.055,.211], SOLE_X=[-.056,0,.056]
function soleFrame(forward,normal){
  const back=forward.clone().negate()
  back.y=-back.dot(normal)/normal.y
  back.normalize()
  const across=normal.clone().cross(back)
  return {back,across,normal}
}
function pivotOffset({back,across,normal},w,d){
  return normal.clone().multiplyScalar(-.095).addScaledVector(across,w).addScaledVector(back,-d)
}
function solePatch(terrain,at,axes){
  const {back,across,normal}=axes
  const samples=[]
  let top=-Infinity, peak
  for(const d of SOLE_Z)for(const w of SOLE_X){
    const x=at.x+across.x*w-back.x*d-normal.x*.095
    const z=at.z+across.z*w-back.z*d-normal.z*.095
    const dy=across.y*w-back.y*d-normal.y*.095
    const s=terrain.sample(x,z)
    const p={s,level:s.y-dy,x,z,w,d}
    if(p.level>top){peak=p;top=p.level}
    samples.push(p)
  }
  let count=0,mu=0,vx=0,vz=0,gx=0,gz=0,x=0,y=0,z=0,w=0,d=0
  const ids=new Map()
  for(const p of samples){
    if(p.level<top-.015)continue
    const s=p.s
    mu+=s.mu; vx+=s.vx;vz+=s.vz
    gx+=s.gx;gz+=s.gz
    x+=p.x;y+=s.y;z+=p.z;w+=p.w;d+=p.d
    ids.set(s.id,(ids.get(s.id)||0)+1)
    count++
  }
  let id=peak.s.id
  for(const [k,n] of ids)if(n>ids.get(id))id=k
  const scale=1/count
  return {level:top,id,mu:mu*scale,coverage:count/9,quality:count/9,axes,w:w*scale,d:d*scale,vx:vx*scale,vz:vz*scale,
    normal:V(-gx*scale,1,-gz*scale).normalize(),point:V(x*scale,y*scale,z*scale),ids,count}
}
function gaitTiming(speed,run,stress){
  const fast=smooth((speed-3)/2.2)
  const cycle=clamp(1.23-.19*speed+.0105*speed**2,.46,1.23)*(1-.17*stress)
  const duty=mix(.53,.325-.069*fast,run)+stress*.045
  return {fast,cycle,duty}
}
class RunnerMotor{
  constructor(terrain){
    this.terrain=terrain
    this.height=(x,z)=>terrain.height(x,z)
    this.adapt=true
    this.startPhase=.5
    this.reset()
  }
  reset(x=0,z=10){
    const y=this.floor(x,z)
    this.root=V(x,y,z);this.vel=V();this.t=0;this.phase=this.startPhase%1;this.yaw=0
    this.forward=V(0,0,-1);this.right=V(1,0,0)
    this.feet=[-1,1].map(side=>{
      const pos=V(x+side*.142,y+.095,z), normal=up.clone()
      const patch=solePatch(this.terrain,pos,soleFrame(this.forward,normal))
      pos.y=Math.max(patch.level,pos.y-.27)
      return {side,pos,normal,patch,planted:Math.abs(pos.y-patch.level)<.015,
        from:null,yaw:0,drift:0,sliding:V(),carry:V(),target:pos.clone()}
    })
    this.lean=V();this.bodyY=y+.93;this.air=false;this.airBlend=0;this.impact=0
    this.run=0;this.move=0;this.speed=0;this.still=1;this.turn=0
    this.recoil=null;this.hipShock=0;this.balance=0;this.twist=0;this.stagger=0;this.flare=0
    this.armMemory=[];this.stepCount=0
    this.recenter=0;this.catchStep=null;this.commandKick=null;this.guardStress=0;this.guardWeight=0
    const spring=()=>({offset:V(),v:V()})
    this.armSpring=[spring(),spring()];this.rock=spring()
  }
  // Underbody probes bridge a narrow cut. A single high outlier (e.g. one
  // pebble) need not move the whole body. Individual boots always test it.
  floor(x,z){
    const y=this.height
    const a=[y(x,z),y(x-.137,z),y(x+.137,z),y(x,z-.155),y(x,z+.155)]
    // A cross can sit entirely inside two intersecting panel seams.
    // Sample the outer forefoot and heel tracks as well. The body can
    // bridge on two edges, while each shoe still probes the real gap.
    if(this.terrain.section?.(z)==='drop'){
      for(const dx of [-.205,.205])for(const dz of [-.205,.205])a.push(y(x+dx,z+dz))
      a.sort((p,q)=>q-p)
      // Diagonal entry into a wide seam can leave just one corner on
      // a panel. Check the other edge of that boot before dropping
      // into the service bed. Require a second real surface sample.
      if(a[0]-a[1]>.385&&this.terrain.sample(x,z).id===0){
        for(const dx of [-.205,.205])for(const dz of [-.205,.205]){
          if(y(x+dx,z+dz)===a[0])a.push(y(x+dx+Math.sign(dx)*.056,z+dz))
        }
        a.sort((p,q)=>q-p)
      }
      return a[1]
    }
    a.sort((p,q)=>q-p)
    return a[1]*.65+a[2]*.35
  }
  shove(vx,vz){
    this.vel.x+=vx;this.vel.z+=vz
    this.balance=Math.max(this.balance,clamp(Math.hypot(vx,vz)/3))
  }
  // Estimated normal-load shares. Stance receives a larger impulse at
  // running duty factors. No ground impulse during an unsupported swing.
  loads(){
    const raw=this.feet.map((leg,i)=>{
      if(this.air||!leg.planted)return 0
      const p=(this.phase+i*.5)%1
      return Math.sqrt(leg.patch.quality)*(1+this.move*.56*Math.sin(2*Math.PI*p))
    })
    const sum=raw[0]+raw[1]
    return sum?raw.map(v=>v/sum):raw
  }
  // A neutral stance can put the toes through a high wall or both
  // soles over a channel. Try short steps on the same side of the
  // body. Share the ankle limits with the final contact check.
  nearbyStance(neutral,side,axes,low,high){
    for(const d of [.045,.09,.135,.18]){
      for(const [back,out] of [[1,0],[0,1],[-1,0],[.7,.7],[-.7,.7]]){
        const pos=neutral.clone().addScaledVector(this.forward,-back*d).addScaledVector(this.right,side*out*d)
        const patch=solePatch(this.terrain,pos,axes)
        if(patch.level<low||patch.level>high)continue
        pos.y=patch.level
        return {pos,patch}
      }
    }
  }
  advance(input,wish,h){
    const r=this.root,v=this.vel,prev=r.clone(), planar=V(v.x,0,v.z)
    const env=input.effects||{}
    wish.multiplyScalar(env.speedScale??1)
    const err=wish.clone().sub(planar)
    this.hipShock*=Math.exp(-6*h)
    if(env.lossL||env.lossR){
      // Interrupt the stale stance before it can provide another push.
      const side=env.lossL&&!env.lossR?-1:env.lossR&&!env.lossL?1:0
      this.stagger=side*.78;this.balance=Math.max(this.balance,.82)
      this.hipShock=.085
      for(const [j,leg] of this.feet.entries())if(j?env.lossR:env.lossL){
        leg.planted=false;leg.rest=null;leg.from=null
      }
    }
    const damp=k=>1-Math.exp(-k*h)
    let hazard=0,twist=0,listing=0,slip=0
    if(input.jump&&!this.air){this.air=true;v.y=4.65;this.contact=-1}
    if(!this.air&&((env.ay||0)>12.6||env.iy>0)){this.air=true;this.contact=-1}
    if(this.air){
      v.add(err.clampLength(0,(env.airControl??4.2)*h));v.y+=((env.ay||0)-12.6)*h
      if(env.ay)v.y=Math.min(v.y,12)
    
    }else{
      const weights=this.loads(), {duty}=gaitTiming(this.speed,this.run,this.balance)
      const pulse=clamp(1/(2*duty),1,2)
      const desired=err.multiplyScalar(1/(pulse*h)).clampLength(0,wish.lengthSq()?7.9:9.2)
      const acceleration=V()
      for(let i=0;i<2;i++){
        const leg=this.feet[i],load=weights[i],p=leg.patch
        leg.carry.set(0,0,0)
        if(!load){leg.sliding.set(0,0,0);continue}
        const n=p.normal,g=9.81, quality=Math.sqrt(p.quality)
        const downhill=V(n.x,0,n.z).multiplyScalar(g*n.y)
        const force=desired.clone().sub(downhill)
        // A small velocity bias transmits a moving tread to the body.
        const surface=V(p.vx,0,p.vz).clampLength(0,5)
        force.addScaledVector(surface,2.3)
        const limit=p.mu*g*n.y*n.y*(.45+.55*quality)
        const demand=force.length()
        const shear=force.clone().clampLength(0,limit)
        acceleration.addScaledVector(shear,load).addScaledVector(downhill,load)
        // Only load-bearing probes can transfer momentum to loose objects.
        for(const [id,count] of p.ids)if(id>0){
          const impulse=-75*h*load*pulse*count/p.count
          this.terrain.strike(id,shear.x*impulse,shear.z*impulse)
        }
        const deficit=force.sub(shear)
        leg.sliding.multiplyScalar(Math.exp(-h*(demand>limit?3:16)))
        leg.sliding.addScaledVector(deficit,-h*pulse*1.6).clampLength(0,3.25)
        leg.carry.copy(surface).add(leg.sliding).multiplyScalar(h)
        const loss=clamp(deficit.length()/8)
        const risk=clamp(loss+.72*(1-quality)+surface.length()*.19)
        hazard+=load*risk
        listing+=load*risk*leg.side
        twist+=load*leg.side*deficit.dot(this.forward)*.055
        slip=Math.max(slip,leg.sliding.length())
      }
      v.addScaledVector(acceleration,pulse*h)
    }
    if(env.drag&&!this.air){
      const decay=Math.exp(-env.drag*h)
      v.x*=decay;v.z*=decay
    }
    // Commanded shoves enter after this tick's ground reaction, at the
    // same boundary as a real strike, so braking cannot pre-cancel them.
    if(this.commandKick)this.shove(this.commandKick.x,this.commandKick.z)
    const kick=Math.hypot(env.ix||0,env.iy||0,env.iz||0)
    if(kick){
      this.shove(env.ix||0,env.iz||0)
      v.y+=env.iy||0
      this.recoil=V(env.ix||0,0,env.iz||0).multiplyScalar(.065).clampLength(0,.21)
      this.stagger=clamp((env.ix||0)/3,-1,1)
      if(env.pendulum){
        // A high strike rocks the shoulders. A low one takes the legs
        // out sideways while upper body inertia carries the chest.
        const arm=clamp((env.strikeHeight-.89)*1.9,-1,1)
        this.recoil.multiplyScalar(arm)
        this.hipShock=clamp(kick/3)*(.08-.055*arm)
        this.twist+=clamp((env.ix||0)*arm*.1,-.28,.28)
      }
    }
    v.x+=(env.ax||0)*h;v.z+=(env.az||0)*h
    const nx=clamp(r.x+v.x*h,-2.68,2.68),nz=clamp(r.z+v.z*h,this.terrain.minZ??-15.68,13.68)
    const clearance=this.air?.065:.385
    if(this.floor(nx,r.z)<=r.y+clearance)r.x=nx
    if(this.floor(r.x,nz)<=r.y+clearance)r.z=nz
    const floor=this.floor(r.x,r.z)
    const hit=Math.hypot(v.x-(r.x-prev.x)/h,v.z-(r.z-prev.z)/h)
    if(hit>1.5)hazard=Math.max(hazard,clamp(hit*.2))
    if(r.y-floor>.27)this.air=true
    if(this.air){
      r.y+=v.y*h
      if(r.y<=floor&&v.y<=0){
        this.impact=clamp(-v.y/5.7);this.contact=2;this.air=false;v.y=0
      }
    }
    if(!this.air)r.y=floor
    v.x=(r.x-prev.x)/h;v.z=(r.z-prev.z)/h
    this.balance=mix(this.balance,hazard,damp(hazard>this.balance?15:4))
    this.twist=mix(this.twist,clamp(twist,-.5,.5),damp(10))
    this.stagger=mix(this.stagger,listing,damp(9))
    this.flare=mix(this.flare,slip,damp(14))
  }
  // The initial collision already transferred its impulse. On later ticks,
  // limit motion into the pad and slide tangentially. Keep positional error
  // correction separate from velocity so it cannot launch the runner.
  clearPad(block,h){
    const {nx,nz,gap,speed}=block,r=this.root,v=this.vel
    const inward=v.x*nx+v.z*nz
    const correction=clamp(gap-inward*h,0,4*h)
    if(!correction)return
    const x=clamp(r.x+nx*correction,-2.68,2.68)
    const z=clamp(r.z+nz*correction,this.terrain.minZ??-15.68,13.68)
    if(Math.abs(this.floor(x,z)-this.floor(r.x,r.z))>.05)return
    r.x=x;r.z=z
    const remove=Math.max(0,Math.min(0,speed)-inward)
    v.x+=nx*remove;v.z+=nz*remove
  }
  step(input={},h=1/120){
    const r=this.root, v=this.vel, speed=input.speed??(input.sprint?5.2:input.walk?1.35:2.85)
    const wish=V(input.x||0,0,input.z||0).clampLength(0,1).multiplyScalar(speed)
    const damp=k=>1-Math.exp(-k*h)
    this.t+=h;this.contact=0
    const lastV=V(v.x,0,v.z)
    const prevY=r.y,wasAir=this.air
    this.advance(input,wish,h)
    if(input.effects?.pad?.block&&!this.body)this.clearPad(input.effects.pad.block,h)
    this.balance=Math.max(this.balance,this.guardStress)
    this.guardWeight=mix(this.guardWeight,+!!this.guard,damp(12))
    // Bounded damped shoulder / torso response. Offsets live in world
    // space so a change in movement heading cannot turn a blow around.
    for(const q of [this.rock,...this.armSpring]){
      const stiffness=q===this.rock?126:198
      q.v.addScaledVector(q.offset,-stiffness*h).multiplyScalar(Math.exp(-h*15))
      q.offset.addScaledVector(q.v,h).clampLength(0,q===this.rock?.42:.26)
    }
    // Carry the whole airborne frame. Pose limits constrain motion relative to
    // the pelvis even when the jet is faster than the foot swing.
    if((this.air||wasAir)&&r.z< -16){
      this.bodyY+=r.y-prevY
      for(const leg of this.feet)leg.pos.y+=r.y-prevY
    }
    const planar=V(v.x,0,v.z), speedNow=this.speed=planar.length()
    const moving=speedNow>.06
    if(moving&&this.still>.2)this.phase=this.startPhase%1
    if(!moving&&this.still===0){
      this.restSide=this.feet[0].planted?0:this.feet[1].planted?1:
        this.feet[0].pos.y<this.feet[1].pos.y?0:1
    }
    this.still=moving?0:this.still+h
    const angle=moving?wrap(Math.atan2(planar.x,-planar.z)-this.yaw):0
    const delta=clamp(angle*damp(19),-14*h,14*h)
    this.turn=mix(this.turn,delta/h,damp(10))
    this.yaw=wrap(this.yaw+delta)
    const f=this.forward.set(Math.sin(this.yaw),0,-Math.cos(this.yaw))
    const right=this.right.set(-f.z,0,f.x)
    this.lean.lerp(planar.clone().sub(lastV).multiplyScalar(.009/h).clampLength(0,.145),damp(13))
    this.move=mix(this.move,smooth(speedNow/.9),damp(16))
    this.run=mix(this.run,smooth((speedNow-1.4)/1.35),damp(14))
    this.airBlend=mix(this.airBlend,+this.air,damp(this.air?14:20))
    this.impact*=Math.exp(-h*7)
    const brace=this.balance,drop=smooth((brace-.45)/.55)*.38
    const {cycle,fast,duty}=gaitTiming(speedNow,this.run,brace)
    if(moving)this.phase=(this.phase+h/cycle)%1
    const y=this.height, idle=this.t/2.5
    const bodyPhase=this.phase
    const hipSway=mix(sampleClip('idle',idle,0).x,Math.sin(bodyPhase*2*Math.PI)*.034,this.move)
    const hip=r.clone().addScaledVector(right,hipSway-this.stagger*.037).addScaledVector(f,-.018-.095*drop)
    let cap=Infinity
    // While recovering from a shove at rest, blend back into stance.
    // The walking clip may be halfway into a stride when control returns.
    const slowCatch=this.catchStep&&wish.lengthSq()<.01&&speedNow<1.6
    this.recenter=slowCatch?.20:Math.max(0,this.recenter-h)
    const positions=[],contacts=[]
    for(let i=0;i<2;i++){
      const leg=this.feet[i],side=leg.side, p=(this.phase+i*.5)%1
      const neutral=r.clone().addScaledVector(right,side*(.142+brace*.058))
      let aim=neutral.clone(),wantPlant=false,lift=0,pitch=0
      const last=leg.planted
      let goal=neutral.clone()
      if(this.air){
        const a=sampleClip('air',clamp(.3-v.y*.06,0,.92),i?15:11)
        const kneeUp=smooth((v.y+4)/6)
        aim.addScaledVector(f,(i?-.33:.29)*(.55+.45*kneeUp))
        lift=clamp(a.y-.09,.06,.30)*.63+.085*kneeUp
        pitch=i?-.6:-.12
      }else if(moving&&this.adapt){
        const reach=Math.min(.425,speedNow*cycle*duty*.5)
        goal.addScaledVector(right,-side*.035).addScaledVector(f,reach)
        if(p<duty){
          if(last){
            aim.copy(leg.pos).add(leg.carry)
            goal.copy(leg.target)
          }else aim.copy(goal)
          wantPlant=true
        }else{
          if(!leg.from||last)leg.from=leg.pos.clone()
          const u=(p-duty)/(1-duty)
          const landing=goal.addScaledVector(planar,(1-p)*cycle)
          aim.copy(leg.from).lerp(landing,smooth(u))
          const along=aim.clone().sub(r).dot(f)
          const bounded=mix(-reach,reach,smooth(u))
          aim.addScaledVector(f,(bounded-along)*this.run*Math.sin(Math.PI*u)**2)
          const height0=leg.from.y-.095, height1=clamp(y(landing.x,landing.z),r.y-.28,r.y+.4)
          let ridge=Math.max(height0,height1)
          for(let j=1;j<5;j++)ridge=Math.max(ridge,y(mix(leg.from.x,landing.x,j/5),mix(leg.from.z,landing.z,j/5)))
          const arc=Math.sin(Math.PI*u)
          const targetY=mix(height0,height1,smooth(u))+arc*(.094+this.run*(.13+.11*(1-u)+.08*fast*(1-u))+.065*Math.abs(height1-height0))
          lift=Math.max(0,targetY-y(aim.x,aim.z), (ridge-y(aim.x,aim.z))*smooth(u*5)*smooth((1-u)*5))
          pitch=-1.17*this.run*arc*(1-u)+.21*arc*u
        }
      }else if(moving){
        const j=i?15:11
        const a=sampleClip('walk',p-i*.5,j).lerp(sampleClip('jog',p-i*.5,j),this.run)
        aim.copy(r).addScaledVector(right,a.x).addScaledVector(f,a.z)
        lift=Math.max(0,a.y-.095);wantPlant=lift<.03
        goal.copy(aim)
      }else{
        // Settle one foot at a time, retaining a braking anchor so an
        // immediate restart can apply drive force without waiting on a pose.
        const u=smooth((this.still-(this.restSide===i?.175:0))/.16)
        if(!leg.rest)leg.rest=leg.pos.clone()
        aim.copy(leg.rest).lerp(neutral,u)
        const shift=Math.hypot(leg.rest.x-neutral.x,leg.rest.z-neutral.z)
        lift=Math.sin(u*Math.PI)*Math.min(.092,shift*.21)
        wantPlant=u===0||u>=1||shift<.014
        if(last&&wantPlant&&(u===0||leg.pos.distanceTo(neutral)<.23))aim.copy(leg.pos).add(leg.carry)
      }
      const plan=this.catchStep
      if(plan&&!this.air){
        if(i===plan.i){
          const t=clamp((plan.age/plan.duration-.12)/.88)
          const arc=Math.sin(Math.PI*t)
          aim.copy(plan.from).lerp(plan.target,smooth(t))
          // A swing already in progress must not dip to the ground when
          // the other foot finishes its catch and hands off support.
          const carryLift=plan.index>1?clamp(plan.from.y-y(plan.from.x,plan.from.z)-.095,0,.22):0
          lift=arc*(.078+Math.min(.07,Math.abs(plan.target.y-plan.from.y)))+carryLift*(1-smooth(t))
          pitch=0;goal.copy(plan.target)
          wantPlant=t===1||(t===0&&last)
          leg.rest=null
        }else if(last&&leg.pos.distanceTo(r)<.52&&(plan.age<plan.duration||slowCatch)){
          aim.copy(leg.pos).add(leg.carry)
          lift=pitch=0;wantPlant=true
        }
      }
      if(this.air||moving)leg.rest=null
      if(wantPlant||this.air||!moving)leg.from=null
      if(!(last&&wantPlant)){
        leg.target.copy(goal)
        leg.target.y=y(goal.x,goal.z)+.095
      }
      const joint=hip.clone().addScaledVector(right,side*.10).addScaledVector(f,-side*(.036*this.move*Math.cos(this.phase*2*Math.PI)+this.twist*.12))
      const span=V(aim.x-joint.x,0,aim.z-joint.z), len=span.length()
      if(len>.535){
        span.setLength(.535);aim.x=joint.x+span.x;aim.z=joint.z+span.z;wantPlant=false
        if(!this.air)lift=Math.max(lift,.045)
      }
      const ground=y(aim.x,aim.z)
      aim.y=(this.air?Math.max(r.y,ground):ground)+.095+lift
      // A ledge above knee height is a barrier. Do not swing a foot up
      // through the pelvis, even when a high-speed swing sees a tall ridge.
      const ceiling=clamp(this.bodyY-.245,r.y+.30,r.y+.54)
      if(this.adapt)aim.y=Math.min(aim.y,ceiling)
      if(this.air)aim.lerp(leg.pos,1-damp(22))
      const oldYaw=leg.yaw
      if(!wantPlant||!last||Math.abs(wrap(this.yaw-leg.yaw))>.75)leg.yaw=wrap(leg.yaw+wrap(this.yaw-leg.yaw)*damp(25))
      const toeDir=V(Math.sin(leg.yaw),0,-Math.cos(leg.yaw))
      const surface=this.terrain.sample(aim.x,aim.z)
      const across=V(-toeDir.z,0,toeDir.x)
      const incline=V(surface.gx,0,surface.gz).clampLength(0,.68)
        .multiplyScalar(this.adapt&&!this.air?clamp(1-lift*5):0)
      // R15 heel strike and toe-off plus cross-slope roll. Roll around
      // a loaded probe so the entire shoe does not skate during a pivot.
      let heelToe=0
      if(this.adapt&&moving&&!this.air&&!slowCatch){
        const roll=smooth((p-duty+.105)/.105)*(1-smooth((p-duty)/.12))
        const heel=smooth((p-.85)/.15)
        const load=1-smooth(p/.08)
        heelToe=this.move*(.19*(heel+load)-.38*roll)
        if(p>=duty)heelToe-=.10*(1-this.run)*Math.sin(Math.PI*(p-duty)/(1-duty))
      }
      const slope=Math.atan(incline.dot(toeDir))
      const angle=clamp(slope+Math.atan(pitch-.059/.18)+.317+heelToe,-.89,.42)
      const desiredNormal=up.clone().addScaledVector(toeDir,-Math.tan(angle))
        .addScaledVector(across,-clamp(incline.dot(across),-.57,.57)).normalize()
      const gap=leg.normal.angleTo(desiredNormal)
      leg.normal=leg.normal.clone().lerp(desiredNormal,Math.min(1,8*h/Math.max(.00001,gap))).normalize()
      let axes=soleFrame(toeDir,leg.normal)
      const pivot=pivotOffset(leg.patch.axes,leg.patch.w,leg.patch.d)
        .sub(pivotOffset(axes,leg.patch.w,leg.patch.d))
      if(last&&wantPlant&&this.adapt){
        aim.x+=pivot.x
        aim.z+=pivot.z
      }
      const lowest=r.y-.285
      let patch
      // A centre ray can hit the bed through a slot while the heel or
      // toe rests on its rim. Check the actual sole before rejecting a
      // stance target as an impossibly long step down.
      if(this.adapt&&wantPlant&&(!moving||ground<lowest)){
        patch=solePatch(this.terrain,aim,axes)
        if(!moving&&(patch.level>ceiling||patch.level<lowest)){
          const next=this.nearbyStance(neutral,side,axes,lowest,ceiling)
          if(next){
            aim.copy(next.pos)
            leg.target.copy(next.pos)
            patch=next.patch
          }
        }
        aim.y=Math.max(aim.y,Math.min(patch.level,ceiling))
      }
      const dist=aim.distanceTo(leg.pos)
      const settling=this.recenter>0&&speedNow<1.6&&wish.lengthSq()<.01&&!this.air
      const limit=settling?(plan?.i===i?Math.max(4.5,1.9*plan.from.distanceTo(plan.target)/plan.duration):3.6)*h:
        clamp(12+(speedNow-5)*2,12,20)*h
      if(dist>limit){aim.lerp(leg.pos,1-limit/dist);wantPlant=false;patch=null}
      patch??=solePatch(this.terrain,aim,axes)
      if(this.adapt){
        const upper=Math.min(leg.pos.y+h*5.5,ceiling)
        if(patch.level>upper){
          // Keep a trapped foot on the near side of the rim and lift
          // before advancing. Even rotating a boot in place can hit a wall.
          aim.x=leg.pos.x;aim.z=leg.pos.z;wantPlant=false
          aim.y=upper
          patch=solePatch(this.terrain,aim,axes)
          if(patch.level>upper){
            const held=solePatch(this.terrain,aim,leg.patch.axes)
            if(held.level<patch.level){
              patch=held;axes=leg.patch.axes;leg.normal=axes.normal
              leg.yaw=oldYaw
            }
          }
        }
        if(patch.level>upper+.001){
          // A descending body beside a rim may make even the previous
          // orientation invalid. Withdraw toward nearby clear space.
          let safe=null
          for(const d of [.08,.16,.24,.32]){
            for(let j=0;j<8;j++){
              const probe=aim.clone()
              probe.x+=d*Math.sin(j*Math.PI/4)
              probe.z+=d*Math.cos(j*Math.PI/4)
              if(Math.hypot(probe.x-joint.x,probe.z-joint.z)>.55)continue
              if(solePatch(this.terrain,probe,axes).level<=upper+.001){
                safe=probe;break
              }
            }
            if(safe)break
          }
          if(safe){
            aim.lerp(safe,Math.min(1,limit/aim.distanceTo(safe)))
            patch=solePatch(this.terrain,aim,axes)
          }
        }
        // Release a stale anchor even when the obstacle above will not
        // clear. Body reach wins and the overlap is recorded for inspection.
        const lag=V(aim.x-joint.x,0,aim.z-joint.z)
        if(lag.length()>.60){
          lag.setLength(.60);aim.x=joint.x+lag.x;aim.z=joint.z+lag.z
          patch=solePatch(this.terrain,aim,axes);wantPlant=false
        }
        if(patch.level<r.y-.32&&!this.air){
          wantPlant=false
          this.balance=Math.max(this.balance,.64)
        }
        // A moving object can enter the last valid pose. In that case
        // retain bounded travel and report penetration as a failed contact.
        aim.y=clamp(Math.min(Math.max(lowest,patch.level,aim.y),ceiling),
          leg.pos.y-h*5.5,leg.pos.y+h*5.5)
        if(aim.y<patch.level-.001)wantPlant=false
        if(aim.y>patch.level+.012)wantPlant=false
      }
      // The previous support just unlatched. Even a stationary foot must
      // spend this tick unloaded before it can find the moving surface again.
      if(i?input.effects?.lossR:input.effects?.lossL)wantPlant=false
      // Reduced area caused solely by intended heel/toe roll is not a lost support.
      patch.quality=clamp(patch.coverage*(1+2*smooth(Math.abs(heelToe)/.12)))
      if(!last&&wantPlant&&(moving||this.catchStep?.i===i)){
        if(this.contact===0)this.contact=1
        this.stepCount++
        for(const [id,count] of patch.ids)if(id>0){
          const impulse=1.8*count/patch.count
          this.terrain.strike(id,planar.x*impulse,planar.z*impulse)
        }
      }
      const slip=last&&wantPlant?Math.hypot((aim.x-leg.pos.x-pivot.x)/h-patch.vx,(aim.z-leg.pos.z-pivot.z)/h-patch.vz):0
      leg.drift+=slip*h
      contacts.push({id:patch.id,mu:patch.mu,coverage:patch.coverage,slip,drift:leg.drift,
        normal:patch.normal,point:patch.point,target:leg.target.clone(),vx:patch.vx,vz:patch.vz,
        penetration:Math.max(0,patch.level-aim.y)})
      leg.patch=patch
      leg.planted=wantPlant
      leg.pos.copy(aim)
      const toe=aim.clone().addScaledVector(axes.back,-.18).addScaledVector(leg.normal,-.059)
      const spanSq=(joint.x-aim.x)**2+(joint.z-aim.z)**2
      cap=Math.min(cap,aim.y+Math.sqrt(Math.max(.01,.855**2-spanSq)))
      positions.push({hip:joint,ankle:aim,toe,normal:leg.normal.clone()})
    }
    const shares=this.loads()
    contacts.forEach((contact,i)=>contact.load=shares[i])
    const bob=.006*Math.sin(2*Math.PI*idle)+this.move*(.033+.024*this.run)*Math.cos(4*Math.PI*(bodyPhase+.08))
    const restY=r.y+.922+bob-.012*this.run-.17*this.impact-.30*drop-.057*brace-this.hipShock
    this.bodyY=mix(this.bodyY,Math.min(cap,restY),damp(this.air?40:24))
    hip.y=Math.min(this.bodyY,cap+.010)
    let lean=this.lean.clone().addScaledVector(f,.03+.11*this.run*this.move+.24*drop+.12*brace)
    lean.addScaledVector(right,clamp(this.turn*.01,-.105,.105)*this.move-this.stagger*.11)
    if(this.recoil){lean.add(this.recoil);this.recoil.multiplyScalar(Math.exp(-8*h))}
    lean.addScaledVector(this.rock.offset.clone().cross(up),.55).clampLength(0,.423)
    const chest=hip.clone().add(lean).addScaledVector(up,Math.sqrt(.55**2-Math.min(.18,lean.lengthSq())))
    const head=chest.clone().addScaledVector(up,.211).addScaledVector(f,.034+.079*drop).addScaledVector(right,.006*this.turn)
    const pose={hip,chest,head,forward:f.clone(),right:right.clone(),L:positions[0],R:positions[1]}
    for(let i=0;i<2;i++){
      const leg=positions[i],side=2*i-1
      leg.hip.y=hip.y
      leg.knee=twoLink(leg.hip,leg.ankle,f.clone().addScaledVector(right,side*.10),.425,.44)
      const shoulder=i?6:3, swing=Math.cos(bodyPhase*2*Math.PI)*side
      leg.shoulder=chest.clone().addScaledVector(right,.205*side).addScaledVector(f,swing*.065*this.move+this.twist*side*.24)
      leg.shoulder.addScaledVector(f,this.rock.offset.y*.205*side)
      const sample=(clip,p,j)=>sampleClip(clip,p,shoulder+j).sub(sampleClip(clip,p,shoulder))
      const vectors=[]
      for(let j=1;j<=2;j++){
        let a=sample('idle',idle,j)
        const b=sample('walk',bodyPhase,j).lerp(sample('jog',bodyPhase-.005,j),this.run)
        a.lerp(b,this.move).lerp(sample('air',.17,j),this.airBlend)
        if(r.z< -45&&this.airBlend>.01){
          const reach=smooth((4-v.y)/10)
          a.lerp(V(side*(j===1?.265:.485),.08+.13*(1-reach)*j-.13*reach*j,.14*j),this.airBlend*.91)
        }
        const weight=smooth(brace)
        a.lerp(V(side*(j===1?.25:.42),j===1?-.13:-.20,(i?-.16:.23)*j),weight)
        a.lerp(V(side*.085,-.25*j,.21*j),drop)
        const idx=i*2+j
        const mem=this.armMemory[idx]??a.clone()
        this.armMemory[idx]=mem.lerp(a,damp(34))
        vectors.push(right.clone().multiplyScalar(mem.x).addScaledVector(up,mem.y).addScaledVector(f,mem.z))
      }
      leg.elbow=leg.shoulder.clone().add(vectors[0].clone().setLength(.295))
      leg.wrist=leg.elbow.clone().add(vectors[1].clone().sub(vectors[0]).setLength(.265))
      const arm=this.armSpring[i]
      if(arm.offset.lengthSq()>1e-9||this.guardWeight>.0001){
        const target=leg.shoulder.clone().addScaledVector(f,.50).addScaledVector(right,-side*.034).addScaledVector(up,-.17)
        const hand=leg.wrist.clone().lerp(target,this.guardWeight).add(arm.offset)
        const axis=hand.sub(leg.shoulder).clampLength(.08,.556)
        const pole=leg.elbow.clone().sub(leg.shoulder).lerp(V(0,-.24,0).addScaledVector(right,side*.12),this.guardWeight)
        leg.wrist.copy(leg.shoulder).add(axis)
        leg.elbow=twoLink(leg.shoulder,leg.wrist,pole,.295,.265)
      }
      if(input.effects?.pad)clearSwingArm(leg,input.effects.pad,side,right)
    }
    const state=this.air?'Airborne':this.impact>.35?'Landing':
      brace>.55?'Stumble':this.flare>.17?'Slip':brace>.28?'Brace':
      !moving?(this.still<.335?'Settle':'Idle'):Math.abs(this.turn)>4?'Pivot':
      speedNow>3.6?'Sprint':speedNow>1.7?'Run':'Walk'
    return {pose,state,root:r.clone(),grounded:!this.air,speed:speedNow,time:this.t,
      feet:this.feet.map(l=>l.planted),phase:this.phase,turn:this.turn,adapt:this.adapt,
      contacts,balance:this.balance,twist:this.twist,velocity:v.clone(),stepCount:this.stepCount}
  }
}
