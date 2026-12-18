// Impact response for the existing runner. The world root integrates impulse,
// gravity, floor velocity and sliding drag. The articulated pose has fixed link
// lengths, a bracing phase and separate prone and supine get-up trajectories.
function knockDefaults(){return {enabled:true,threshold:1.15,hold:.85,auto:true}}
function fallImpact(input,e,frame){
  const impulse=V(e.ix||0,0,e.iz||0)
  let cause='Pendulum',power=impulse.length()
  if(e.pendulum)power*=clamp(.29+.57*e.bobSpeed,.29,1)*clamp(.95+.24*(e.strikeHeight-1),.82,1.18)
  else if(e.hits){cause='Projectile';power*=.46}
  else if(e.plate&&power){cause='Shock';power*=.44}
  else {
    cause='Shove';impulse.set(input.ix||0,0,input.iz||0)
    power=impulse.length()*.36
  }
  if(input.fall){
    cause='Manual'
    if(impulse.lengthSq()<1e-6){
      impulse.copy(frame.velocity);impulse.y=0
      if(impulse.length()<.35)impulse.copy(frame.pose.forward).negate()
    }
    power=Math.max(1.35,power)
  }
  return {power,cause,dir:impulse.normalize()}
}
// Piecewise smooth trajectories in the moving sagittal plane. All distances
// are metres. Columns after the time are pelvis height, torso tilt, ankle
// reach, toe pitch, wrist reach, wrist height and wrist spread.
const fallMotions={
  front:[
    [0,.921,.05,0,0,.04,.90,.29],
    [.32,.735,.54,-.27,-.45,.65,.99,.42],
    [.65,.378,1.22,-.62,-1.08,.86,.18,.41],
    [.82,.193,1.51,-.76,-1.22,.81,.085,.38],
    [1,.152,1.565,-.817,-1.24,.78,.078,.37]],
  back:[
    [0,.921,.05,0,0,.04,.9,.29],
    [.32,.715,-.30,.35,.38,-.21,.83,.54],
    [.66,.264,-.91,.66,1.14,-.57,.084,.52],
    [.83,.149,-1.32,.79,1.32,-.41,.10,.63],
    [1,.146,-1.54,.836,1.39,-.28,.082,.60]],
  prone:[
    [0,.152,1.565,-.817,-1.24,.78,.078,.37],
    [.15,.204,1.13,-.74,-1.28,.64,.08,.33],
    [.32,.415,1.23,-.49,-1.13,.64,.08,.33],
    [.50,.496,1.09,-.32,-1.1,.58,.126,.32],
    [.70,.613,.67,-.21,-.56,.55,.63,.29],
    [.86,.736,.48,-.14,-.18,.46,.88,.27],
    [1,.926,.055,0,0,.04,.91,.28]],
  supine:[
    [0,.146,-1.54,.836,1.39,-.28,.082,.60],
    [.16,.146,-1.17,.67,.52,-.38,.08,.38],
    [.34,.16,-.61,.45,.04,-.27,.08,.27],
    [.52,.185,.12,.295,0,-.21,.19,.27],
    [.69,.405,.79,.165,0,.66,.64,.32],
    [.84,.68,.57,.065,0,.62,.95,.30],
    [1,.926,.055,0,0,.04,.91,.28]]
}
function motionAt(keys,t){
  const i=Math.max(1,keys.findIndex(row=>row[0]>=Math.min(t,1)))
  const a=keys[i-1],b=keys[i],span=b[0]-a[0],u=clamp((t-a[0])/span),v=1-u
  const slope=(j,k)=>{
    if(j<=0||j>=keys.length-1)return 0
    const prev=keys[j-1],here=keys[j],next=keys[j+1]
    const l=(here[k]-prev[k])/(here[0]-prev[0]),r=(next[k]-here[k])/(next[0]-here[0])
    return l*r>0?2*l*r/(l+r):0
  }
  return a.map((x,k)=>mix(x,b[k],smooth(u))+span*u*v*(v*slope(i-1,k)-u*slope(i,k)))
}
function contactSpheres(p){
  const out=[]
  const add=(v,r,part)=>out.push({x:v.x,y:v.y,z:v.z,r,part})
  add(p.hip,.155,'Hip');add(p.hip.clone().lerp(p.chest,.52),.15,'Spine')
  add(p.chest,.165,'Chest');add(p.head,.134,'Head')
  for(const side of ['L','R']){
    const q=p[side],name=side+' '
    add(q.shoulder,.092,name+'Shoulder');add(q.elbow,.076,name+'Elbow');add(q.wrist,.067,name+'Wrist')
    add(q.knee,.09,name+'Knee');add(q.ankle,.083,name+'Ankle');add(q.hip.clone().lerp(q.knee,.5),.084,name+'Thigh')
    add(q.knee.clone().lerp(q.ankle,.5),.065,name+'Shin')
  }
  return out
}
class FallController{
  constructor(motor,params,rag){
    this.ragCfg={...ragDefaults(),...rag};this.dyn=null
    this.m=motor;this.cfg={...knockDefaults(),...params}
    this.active=false
  }
  begin(frame,hit){
    const m=this.m
    this.active=true;this.phase='Falling';this.start=frame.pose;this.elapsed=this.time=0
    this.front=hit.dir.dot(frame.pose.forward)>.08
    const toward=hit.dir.clone().multiplyScalar(this.front?1:-1)
    this.heading=Math.atan2(frame.pose.forward.x,-frame.pose.forward.z)
    this.turn=wrap(Math.atan2(toward.x,-toward.z)-this.heading)
    this.power=hit.power;this.cause=hit.cause
    this.lead=hit.dir.dot(frame.pose.right)>0?-1:1
    this.duration=clamp(.72-.055*this.power,.48,.68)
    this.queued=false;this.request=0;this.lock=0
    for(const foot of m.feet){foot.planted=false;foot.carry.set(0,0,0)}
  }
  step(input,e,h,prev){
    const m=this.m,r=m.root,v=m.vel,c=this.cfg
    const older=this.history;this.history=prev
    const hit=fallImpact(input,e,prev)
    if(e.failedCatch){
      hit.cause=e.failedCatch
      hit.dir.set(e.catchX,0,e.catchZ)
    }
    if(e.balancePower!=null)hit.power=e.balancePower
    const strong=c.enabled&&(e.balanceFall??(hit.power>=c.threshold&&hit.power>.001))
    let event=''
    if(!this.active){
      const f=m.step({...input,effects:e},h)
      if(!input.fall&&!strong)return f
      this.begin(prev,hit);event='Knockdown'
    }else{
      m.t+=h
      if(input.jump||input.rise||input.fall)this.queued=true
      if(strong){
        if(this.phase==='Rising'){
          this.begin(prev,hit)
          event='Knockdown'
        }else{
          this.lock=.48;event='Hit again'
          if(this.phase==='Down')this.time=0
        }
      }
      const floor=m.terrain.sample(r.x,r.z),p=this.phase
      v.x+=(e.ix||0)+(e.ax||0)*h;v.z+=(e.iz||0)+(e.az||0)*h
      v.y+=e.iy||0
      if(!m.air){
        const drag=(.9+8.7*floor.mu)*(p==='Falling'?.10+.9*smooth(this.time/this.duration):1)
        const vel=V(v.x-(floor.vx||0),0,v.z-(floor.vz||0))
        vel.setLength(Math.max(0,vel.length()-drag*h))
        v.x=vel.x+(floor.vx||0);v.z=vel.z+(floor.vz||0)
      }
      const slow=Math.exp(-(e.drag||0)*h)
      v.x*=slow;v.z*=slow
      const x=clamp(r.x+v.x*h,-2.61,2.61),z=clamp(r.z+v.z*h,m.terrain.minZ??-15.68,13.68)
      if(m.floor(x,r.z)<r.y+.32)r.x=x;else v.x=0
      if(m.floor(r.x,z)<r.y+.32)r.z=z;else v.z=0
      if(Math.abs(r.x)>=2.61)v.x=0
      const floorY=m.floor(r.x,r.z)
      if(m.air||v.y>0||e.ay>12.6||r.y-floorY>.065){
        v.y=Math.min(12,v.y+((e.ay||0)-12.6)*h)
        r.y+=v.y*h;m.air=r.y>floorY||v.y>0
      }
      if(!m.air){r.y=floorY;v.y=0}
      this.time+=h;this.elapsed+=h;this.lock=Math.max(0,this.lock-h)
      if(this.phase==='Falling'&&(this.dyn?this.time>=.2&&(this.dyn.landed||this.time>=1.6):this.time>=this.duration)&&!m.air){
        this.time=0;this.phase=event='Down'
      }else if(this.phase==='Down'&&!m.air&&this.lock<=0&&this.time>=.16&&
        (!this.dyn||this.dyn.settled>=.075||this.time>=1.6)&&
        (this.queued||(c.auto&&this.time+1e-9>=c.hold))){
        this.time=0;this.phase=event='Rising'
        this.dyn?.align(this)
        this.rise=riseTiming(this.dyn?.restOrientation,this.front,this.ragCfg.pace)
      }
    }
    if(event==='Knockdown'&&this.ragCfg.mode!=='Classic'){
      this.dyn=new ArticulatedFall(m,this.ragCfg,prev,older,h,hit,input,e)
    }else this.dyn?.applyImpact(e,input,prev,hit,false)
    const rising=this.phase==='Rising'
    const u=rising?clamp(this.time/this.rise.duration):this.phase==='Down'?1:clamp(this.time/this.duration)
    if(rising&&u===1&&!m.air)return this.stand(input,h)
    const t=rising?this.rise.progress(u):u
    const target=this.pose(t,rising)
    let pose=target
    if(this.dyn){
      this.dyn.integrate(target,this.phase,u,h,e)
      pose=this.dyn.readPose(target,rising?smooth((u-.78)/.22):0)
      if(!rising){
        const com=this.dyn.mean(q=>q.v)
        r.x=clamp(pose.hip.x,-2.61,2.61)
        r.z=clamp(pose.hip.z,m.terrain.minZ??-15.68,13.68)
        v.x=com.x;v.z=com.z
        if(!m.air)r.y=m.floor(r.x,r.z)
      }
    }
    m.body=contactSpheres(pose)
    const support=m.air?'Air':this.phase==='Down'?(this.dyn?.orientation||(this.front?'Prone':'On back')):
      !rising?(this.dyn?.first||(t<.62?'Falling':this.front?'Hands':'Hips')):
      (t<.32?this.front?'Hands':'Elbows':t<.62?this.front?'Knee':'Seated':t<.84?'Crouch':'Feet')
    m.speed=Math.hypot(v.x,v.z);m.balance=rising?1-smooth(t):1
    const contacts=[pose.L,pose.R].map((q,i)=>{
      const leg=m.feet[i],axes=this.dyn?physicalAxes(q):{normal:q.normal,back:q.ankle.clone().sub(q.toe).addScaledVector(q.normal,-.059).normalize(),across:pose.right}
      const patch=solePatch(m.terrain,q.ankle,axes)
      leg.pos.copy(q.ankle);leg.patch=patch;leg.planted=false
      const planted=!m.air&&rising&&t>(i===(this.lead>0?1:0)?.67:.88)&&Math.abs(q.ankle.y-patch.level)<.03
      return {id:patch.id,mu:patch.mu,coverage:patch.coverage,load:planted?.5*smooth((t-.67)/.27):0,slip:0,drift:0,
        normal:patch.normal,point:patch.point,target:q.ankle.clone(),vx:patch.vx,vz:patch.vz,penetration:Math.max(0,patch.level-q.ankle.y)}
    })
    return {pose,state:this.phase,root:r.clone(),velocity:v.clone(),speed:m.speed,time:m.t,grounded:!m.air,
      feet:contacts.map(q=>q.load>0),phase:m.phase,turn:0,adapt:m.adapt,contacts,balance:m.balance,twist:0,stepCount:m.stepCount,
      rag:this.dyn?.data(),fall:{phase:this.phase,cause:this.cause,power:this.power,time:this.elapsed,support},fallEvent:event||undefined}
  }
  stand(input,h){
    this.active=false;this.dyn=null;this.m.body=null
    const frame=this.neutral(this.m,h)
    frame.fallEvent='Get up'
    return frame
  }
  neutral(m,h){
    const count=m.stepCount,time=m.t,v=m.vel.clone(),r=m.root.clone()
    m.reset(r.x,r.z);m.stepCount=count;m.t=time-h;m.yaw=wrap(this.heading+this.turn)
    m.vel.copy(v);m.vel.y=0
    const f=V(Math.sin(m.yaw),0,-Math.cos(m.yaw)),right=V(-f.z,0,f.x)
    for(const leg of m.feet){
      leg.yaw=m.yaw;leg.pos.copy(m.root).addScaledVector(right,.142*leg.side)
      leg.patch=solePatch(m.terrain,leg.pos,soleFrame(f,up.clone()))
      leg.pos.y=Math.max(leg.patch.level,m.root.y-.27);leg.planted=leg.patch.level>=m.root.y-.27
    }
    return m.step({x:0,z:0,speed:0},h)
  }
  pose(t,rising){
    const m=this.m,r=m.root,front=this.front
    const keys=fallMotions[rising?(front?'prone':'supine'):(front?'front':'back')]
    const [,height,tilt,reach,pitch,hand,handY,spread]=motionAt(keys,t)
    const w=rising?1:smooth(t/.46),yaw=this.heading+this.turn*(rising?1:smooth(t/.67))
    const f=V(Math.sin(yaw),0,-Math.cos(yaw)),right=V(-f.z,0,f.x)
    const along=a=>up.clone().multiplyScalar(Math.cos(a)).addScaledVector(f,Math.sin(a))
    const pos=(z,y,x)=>r.clone().addScaledVector(right,x).addScaledVector(f,z).addScaledVector(up,y)
    const surface=v=>m.air?r.y:clamp(m.height(v.x,v.z),r.y-.24,r.y+.36)
    const old=this.start
    const hip=pos(0,height,0),chest=hip.clone().addScaledVector(along(tilt),.55)
    const adjust=Math.max(0,surface(chest)+.149-chest.y,surface(hip)+.132-hip.y)
    hip.y+=adjust;chest.y+=adjust
    const head=chest.clone().addScaledVector(along(tilt+(front?-.14:.14)*smooth(Math.abs(tilt))),.213)
    // The first frames inherit the incoming stride and the last ones meet
    // the exact time-varying standing pose of the normal foot solver.
    const finish=rising?smooth((t-.81)/.19):0
    let target=null
    if(finish){
      const proxy=new RunnerMotor(m.terrain)
      proxy.adapt=m.adapt;proxy.startPhase=m.startPhase;proxy.t=m.t
      proxy.root.copy(r)
      target=this.neutral(proxy,1/120).pose
    }
    const blend=(v,a,b)=>{
      if(w<1)v.lerp(a,1-w)
      if(finish)v.lerp(b,finish)
      return v
    }
    blend(hip,old.hip,target?.hip)
    blend(chest,old.chest,target?.chest).sub(hip).setLength(.55).add(hip)
    blend(head,old.head,target?.head).sub(chest).setLength(.213).add(chest)
    const pose={hip,chest,head,forward:f,right,headUp:head.clone().sub(chest).normalize()}
    for(const key of ['L','R']){
      const side=key==='L'?-1:1,lead=side===this.lead,o=old[key],dest=target?.[key]
      const hipJoint=hip.clone().addScaledVector(right,side*.10)
      const shoulder=chest.clone().addScaledVector(right,side*.205)
      blend(shoulder,o.shoulder,dest?.shoulder)
      blend(hipJoint,o.hip,dest?.hip)
      let dz=reach,angle=pitch
      if(rising&&front&&lead){
        const step=smooth((t-.28)/.26)
        dz=mix(dz,.254*(1-smooth((t-.59)/.41)),step)
        angle*=1-step
      }
      if(rising&&!front)dz+=(lead?.07:-.065)*Math.sin(t*Math.PI)
      const tuck=(rising?1-smooth(t/.65):smooth(t/.6))
      if(!lead)dz*=1-.055*tuck
      const ankle=pos(dz,0,side*(.142+.064*tuck))
      const footNormal=along(-angle)
      blend(footNormal,o.normal,dest?.normal).normalize()
      const toeDir=f.clone().addScaledVector(footNormal,-f.dot(footNormal)).normalize()
      const axes={normal:footNormal,back:toeDir.clone().negate(),across:right}
      const patch=solePatch(m.terrain,ankle,axes)
      ankle.y=clamp(patch.level,r.y+.085,r.y+.45)
      if(!rising&&!front)ankle.y+=Math.sin(Math.PI*t)*.085
      if(rising&&front&&lead)ankle.y+=.09*Math.sin(Math.PI*clamp((t-.28)/.26))
      blend(ankle,o.ankle,dest?.ankle)
      const legAxis=ankle.clone().sub(hipJoint)
      if(legAxis.length()>.8648)ankle.copy(hipJoint).add(legAxis.setLength(.8648))
      // A knee hinges relative to the hip-to-ankle axis, independently
      // of torso pitch during a sit-up.
      const kp=f.clone().multiplyScalar(-legAxis.y).addScaledVector(up,legAxis.dot(f))
        .addScaledVector(right,side*(.08+.38*tuck)).normalize()
      const oldPole=(base,mid,end)=>{
        const axis=end.clone().sub(base).normalize(),d=mid.clone().sub(base)
        return d.addScaledVector(axis,-d.dot(axis)).normalize()
      }
      if(w<1)kp.lerp(oldPole(o.hip,o.knee,o.ankle),1-w)
      if(finish)kp.lerp(oldPole(dest.hip,dest.knee,dest.ankle),finish)
      const wrist=pos(hand,handY,side*spread)
      wrist.y=Math.max(wrist.y,surface(wrist)+.079)
      blend(wrist,o.wrist,dest?.wrist)
      const armAxis=wrist.clone().sub(shoulder)
      wrist.copy(shoulder).add(armAxis.setLength(clamp(armAxis.length(),.055,.5598)))
      const ep=right.clone().multiplyScalar(side*(.32+.72*tuck)).addScaledVector(f,-.58).addScaledVector(up,-.22+.44*tuck)
      if(w<1)ep.lerp(oldPole(o.shoulder,o.elbow,o.wrist),1-w)
      if(finish)ep.lerp(oldPole(dest.shoulder,dest.elbow,dest.wrist),finish)
      // Choose the point on the two-link solution circle nearest the
      // preferred bend direction that clears the ground.
      const solve=(a,b,pole,l1,l2,pad)=>{
        const q=twoLink(a,b,pole,l1,l2),minY=surface(q)+pad
        if(q.y>=minY)return q
        const axis=b.clone().sub(a).normalize()
        const center=a.clone().addScaledVector(axis,q.clone().sub(a).dot(axis))
        const radius=q.distanceTo(center)
        const vertical=up.clone().addScaledVector(axis,-axis.y).normalize()
        if(vertical.y<.001)return q
        const across=vertical.clone().cross(axis).normalize()
        if(across.dot(right)*side<0)across.negate()
        const y=clamp((minY-center.y)/vertical.y,-radius,radius)
        return center.addScaledVector(vertical,y).addScaledVector(across,Math.sqrt(Math.max(0,radius*radius-y*y)))
      }
      const knee=solve(hipJoint,ankle,kp,.425,.44,.084)
      const elbow=solve(shoulder,wrist,ep,.295,.265,.077)
      const toe=ankle.clone().addScaledVector(toeDir,.18).addScaledVector(footNormal,-.059)
      pose[key]={hip:hipJoint,knee,ankle,toe,normal:footNormal,shoulder,elbow,wrist}
    }
    return pose
  }
}
