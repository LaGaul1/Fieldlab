// R19 physical fall solver. Position-based joint particles, metres, +Y up.
// Constraints are hard distances and unilateral limits. Unlike a rigid-link
// model, spin about a single link is inferred from its neighbours.
function ragDefaults(){return {mode:'Active',drive:55,soft:70,tension:35,spin:45,grip:1,substeps:2,pace:'Game',height:1.25}}
const bodyJoints=[
  ['Hip',12,.14,'hip'],['Chest',16,.155,'chest'],['Head',5,.132,'head'],
  ...['L','R'].flatMap(side=>[
    ['Hip',3,.096,'hip'],['Shoulder',2.5,.092,'shoulder'],['Elbow',2,.068,'elbow'],
    ['Wrist',1.1,.067,'wrist'],['Knee',6,.086,'knee'],['Ankle',3,.095,'ankle'],['Toe',1,.045,'toe']
  ].map(([label,m,r,k])=>[side+' '+label,m,r,side,k]))
]
// Account for the 59 mm toe drop before sampling the shoe footprint.
function physicalAxes(q){
  const d=q.ankle.clone().sub(q.toe).normalize()
  const normal=q.normal.clone().addScaledVector(d,-q.normal.dot(d))
  if(normal.lengthSq()<1e-6){
    normal.set(0,Math.abs(d.y)<.9?1:0,Math.abs(d.y)<.9?0:1)
    normal.addScaledVector(d,-normal.dot(d))
  }
  normal.setLength(.18).addScaledVector(d,.059).normalize()
  const across=normal.clone().cross(d).normalize()
  return {back:across.clone().cross(normal).normalize(),across,normal}
}
const bodyPoints=p=>bodyJoints.map(([,,,a,b])=>b?p[a][b]:p[a])
function riseTiming(orientation,front,pace){
  const name=orientation==='Side'?'side':front?'front':'back'
  const captured=pace==='Capture'
  const duration=captured?RISE_SECONDS[name]:(front?1.52:1.43)
  const samples=captured?RISE_REFERENCE[name]:null
  const motion=front?fallMotions.prone:fallMotions.supine
  // Capture curves describe pelvis elevation, not animation time. Invert
  // the authored height track with a small progress term for flat sections.
  const progress=t=>{
    if(!captured||t<=0||t>=1)return t
    const k=t*(samples.length-1),i=Math.floor(k),height=mix(samples[i],samples[i+1],k-i)
    const low=motion[0][1],range=motion.at(-1)[1]-low
    let a=0,b=1
    for(let n=0;n<13;n++){
      const q=(a+b)*.5,y=(motionAt(motion,q)[1]-low)/range
      if(.78*y+.22*q<.78*height+.22*t)a=q;else b=q
    }
    return (a+b)*.5
  }
  return {duration,progress,name}
}
class ArticulatedFall{
  constructor(m,cfg,frame,previous,h,hit,input,e){
    this.m=m;this.cfg=cfg;this.time=0;this.links=[];this.limits=[]
    this.first='';this.timeByPart={};this.contacts=[];this.speed=0;this.settled=0
    this.startHeading=frame.pose.forward.clone()
    this.restOrientation=null;this.lastStrike='';this.hitCount=0
    const pts=bodyPoints(frame.pose),old=previous?bodyPoints(previous.pose):pts
    this.points=pts.map((pos,i)=>{
      const [name,mass,radius]=bodyJoints[i]
      const vel=pos.clone().sub(old[i]).multiplyScalar(1/h).clampLength(0,7)
      return {name,mass,w:1/mass,radius,p:pos.clone(),v:vel,from:pos.clone(),prior:pos.clone(),acc:V()}
    })
    this.mass=this.points.reduce((s,q)=>s+q.mass,0)
    const correction=m.vel.clone().sub(this.mean(q=>q.v))
    for(const q of this.points)q.v.add(correction)
    const link=(a,b,len)=>this.links.push([this.points[a],this.points[b],len])
    const limit=(a,b,min,max)=>this.limits.push([this.points[a],this.points[b],min,max])
    // Closed torso, shoulder and pelvis triangles. Distances measured
    // from the existing skeleton. Limb lengths match the standing solver.
    link(0,1,.55);link(1,2,.213);link(3,10,.20);link(4,11,.41)
    limit(0,2,.708,.763)
    for(const s of [3,10]){
      link(0,s,.10);link(1,s+1,.205)
      link(1,s,Math.hypot(.55,.1));link(0,s+1,Math.hypot(.55,.205))
      link(s,s+1,Math.hypot(.55,.105));link(s,s===3?11:4,Math.hypot(.55,.305))
      limit(2,s+1,.245,.335)
      link(s+1,s+2,.295);link(s+2,s+3,.265)
      link(s,s+4,.425);link(s+4,s+5,.44);link(s+5,s+6,Math.hypot(.18,.059))
      limit(s+1,s+3,.128,.56);limit(s,s+5,.19,.865)
      limit(s+4,s+6,.38,.61);limit(1,s+4,.44,.996)
      limit(0,s+2,.252,.94);limit(2,s+3,.193,.94)
    }
    limit(5,12,.142,Infinity);limit(6,13,.123,Infinity)
    limit(7,14,.168,.92);limit(8,15,.163,1.43)
    // Non-neighbouring distal joints versus torso and opposite limbs.
    for(const i of [5,6,7,8,9,12,13,14,15,16]){
      for(const j of [0,1,2])limit(i,j,this.points[i].radius+this.points[j].radius-.012,Infinity)
    }
    this.applyImpact(e,input,frame,hit,true)
  }
  mean(get){
    const out=V()
    for(const p of this.points)out.addScaledVector(get(p),p.mass/this.mass)
    return out
  }
  applyImpact(e,input,frame,hit,initial){
    const dv=V((e.ix||0)+(input.ix||0),e.iy||0,(e.iz||0)+(input.iz||0))
    if(!initial&&dv.lengthSq()<1e-8)return
    const at=Number.isFinite(e.hitX+e.hitY+e.hitZ)?V(e.hitX,e.hitY,e.hitZ):
      frame.root.clone().addScaledVector(up,Number.isFinite(e.strikeHeight)&&e.strikeHeight>0?e.strikeHeight:this.cfg.height)
    // For a commanded drop from rest add an internal tipping velocity
    // without introducing horizontal centre-of-mass momentum.
    const kick=e.failedCatch?V():dv.lengthSq()>.0001?dv.clone():hit.dir.clone().multiplyScalar(1.32)
    kick.clampLength(0,5)
    let sum=0,best=0
    const weight=this.points.map(q=>{
      const value=Math.exp(-Math.min(34,q.p.distanceToSquared(at)/.136))
      sum+=q.mass*value;return value
    })
    weight.forEach((a,i)=>{if(a>weight[best])best=i})
    this.lastStrike=e.hitPart||this.points[best].name;this.hitCount++
    this.contactPoint=at.clone()
    const before=this.mean(q=>q.v)
    const preSpin=e.angularImpulse?this.angularMomentum():null
    for(const [i,q] of this.points.entries()){
      if(!initial)q.v.add(dv)
      // A single deposited impulse. The incoming motor already contains
      // the translational change on entry, so the added field sums to zero.
      const local=.58*(weight[i]*this.mass/sum-1)
      q.v.addScaledVector(kick,clamp(local,-.58,2.5))
    }
    // Modulate the distal response to a torso blow. A planted foot
    // trails the torso. An airborne leg can follow the hit more freely.
    // Apply only the component perpendicular to the long axis of the limb.
    if(this.cfg.spin&&dv.lengthSq()>1e-6){
      const high=clamp((at.y-frame.root.y-.52)/.7)
      const swing=(base,mid,tip,amount)=>{
        const [a,b,c]=[base,mid,tip].map(i=>this.points[i])
        const axis=c.p.clone().sub(a.p).normalize()
        const tangent=kick.clone().addScaledVector(axis,-kick.dot(axis))
        const gain=amount*this.cfg.spin*.01
        b.v.addScaledVector(tangent,.48*gain);c.v.addScaledVector(tangent,gain)
      }
      for(const s of [3,10]){
        const foot=this.points[s+5]
        const support=clamp((.27+this.m.height(foot.p.x,foot.p.z)-foot.p.y)/.16)
        swing(s+1,s+2,s+3,high*.85-.15)
        swing(s,s+4,s+5,(1-high)*.44-high*(.12+.58*support))
      }
    }
    if(!initial)before.add(dv)
    const error=before.clone().sub(this.mean(q=>q.v))
    for(const q of this.points)q.v.add(error)
    if(preSpin){
      // The weighted local response sets limb motion. Correct its rigid
      // component so the net angular impulse is r × J about the COM.
      const missing=preSpin.add(e.angularImpulse).clone().sub(this.angularMomentum())
      const omega=missing.applyMatrix3(this.inertia().invert())
      const center=this.mean(q=>q.p)
      for(const q of this.points)q.v.add(omega.clone().cross(q.p.clone().sub(center)))
      this.angularError=preSpin.distanceTo(this.angularMomentum())
    }
    this.impulseError=before.distanceTo(this.mean(q=>q.v))
    this.settled=0
  }
  // Angular gradient for a three-particle bend. A positive rate opens
  // the joint. Equal and opposite internal impulses preserve momentum.
  resist(i,j,k,lo,hi,rest,band,dt){
    const a=this.points[i],b=this.points[j],c=this.points[k]
    const x=a.p.clone().sub(b.p),y=c.p.clone().sub(b.p)
    const lx=x.length(),ly=y.length()
    if(Math.min(lx,ly)<1e-5)return
    x.multiplyScalar(1/lx);y.multiplyScalar(1/ly)
    const cos=clamp(x.dot(y),-1,1),sin=Math.sqrt(Math.max(0,1-cos*cos))
    if(sin<.001)return
    const angle=Math.acos(cos)
    const left=x.clone().multiplyScalar(cos).sub(y).multiplyScalar(1/(lx*sin))
    const right=y.clone().multiplyScalar(cos).sub(x).multiplyScalar(1/(ly*sin))
    const mid=left.clone().add(right).negate()
    const rate=a.v.dot(left)+b.v.dot(mid)+c.v.dot(right)
    const inv=left.lengthSq()*a.w+mid.lengthSq()*b.w+right.lengthSq()*c.w
    const tension=this.cfg.tension*.01,soft=this.cfg.soft*.01
    const nearMin=smooth((lo+band-angle)/band),nearMax=smooth((angle-hi+band)/band)
    const ease=rate<0?nearMin:nearMax
    // Damping resists only motion into a stop, so a limb can leave it.
    const spring=tension*(13*(rest-angle)-4*rate)
    const limit=soft*(65*band*(nearMin-nearMax)-17*ease*rate)
    const force=clamp((spring+limit)*dt,-2,2)/inv
    a.v.addScaledVector(left,force*a.w)
    b.v.addScaledVector(mid,force*b.w)
    c.v.addScaledVector(right,force*c.w)
  }
  passiveBends(dt){
    if(!(this.cfg.soft||this.cfg.tension))return
    for(const s of [3,10]){
      this.resist(s+1,s+2,s+3,.46,3.14,2.39,.4,dt) // elbow
      this.resist(s,s+4,s+5,.45,3.14,2.74,.36,dt) // knee
      this.resist(1,s,s+4,.94,3.14,2.81,.34,dt)   // hip
      this.resist(1,s+1,s+2,.65,3.14,1.84,.38,dt)// shoulder
      this.resist(s+4,s+5,s+6,1.04,2.61,1.93,.25,dt)
    }
    this.resist(0,1,2,2.27,3.14,2.98,.21,dt)
  }
  angularMomentum(){
    const center=this.mean(q=>q.p)
    return this.mean(q=>q.p.clone().sub(center).cross(q.v)).multiplyScalar(RUNNER_KG)
  }
  inertia(){
    const center=this.mean(q=>q.p)
    let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0
    for(const q of this.points){
      const {x,y,z}=q.p.clone().sub(center),m=q.mass*RUNNER_KG/this.mass
      xx+=m*(y*y+z*z);yy+=m*(x*x+z*z);zz+=m*(x*x+y*y)
      xy-=m*x*y;xz-=m*x*z;yz-=m*y*z
    }
    return new THREE.Matrix3().set(xx,xy,xz,xy,yy,yz,xz,yz,zz)
  }
  project(a,b,low,high=low){
    const x=b.p.x-a.p.x,y=b.p.y-a.p.y,z=b.p.z-a.p.z,d2=x*x+y*y+z*z
    if(d2<1e-14||d2>=low*low&&d2<=high*high)return
    const d=Math.sqrt(d2),k=(1-(d<low?low:high)/d)/(a.w+b.w)
    a.p.x+=x*k*a.w;a.p.y+=y*k*a.w;a.p.z+=z*k*a.w
    b.p.x-=x*k*b.w;b.p.y-=y*k*b.w;b.p.z-=z*k*b.w
  }
  ground(q,dt,stick){
    const {p,from,radius}=q,s=this.m.terrain.sample(p.x,p.z)
    const depth=s.y+radius-p.y
    if(depth<-.001)return
    const n=V(-s.gx||0,1,-s.gz||0).normalize()
    // Bounded depenetration prevents violent ejection from vertical ledges.
    const correction=clamp(depth*n.y,0,4.5*dt)
    p.addScaledVector(n,correction)
    if(stick){
      const rel=V(p.x-from.x-(s.vx||0)*dt,p.y-from.y,p.z-from.z-(s.vz||0)*dt)
      rel.addScaledVector(n,-rel.dot(n))
      const bound=Math.max(.00001,correction+Math.max(0,-q.v.dot(n))*dt+12.6*dt*dt)
      p.addScaledVector(rel,-Math.min(1,this.cfg.grip*s.mu*bound/Math.max(.000001,rel.length())))
      q.touch=true;q.normal=n
    }
  }
  // Point-to-segment projection against the trunk. At u=.5 the
  // forearm contact shares the correction between elbow and wrist.
  separateArm(elbow,wrist,u){
    const hip=this.points[0],chest=this.points[1]
    const a=hip.p,b=chest.p,c=elbow.p,d=wrist.p
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
    const cx=c.x+u*(d.x-c.x)-a.x,cy=c.y+u*(d.y-c.y)-a.y,cz=c.z+u*(d.z-c.z)-a.z
    const t=clamp((x*cx+y*cy+z*cz)/Math.max(.0001,x*x+y*y+z*z))
    const dx=cx-t*x,dy=cy-t*y,dz=cz-t*z,r=.184+.023*t
    const distance2=dx*dx+dy*dy+dz*dz
    if(distance2>=r*r||distance2<1e-12)return
    const inv=elbow.w*(1-u)**2+wrist.w*u*u+hip.w*(1-t)**2+chest.w*t*t
    const k=(r/Math.sqrt(distance2)-1)/inv
    const move=(q,w)=>{q.p.x+=dx*k*w*q.w;q.p.y+=dy*k*w*q.w;q.p.z+=dz*k*w*q.w}
    move(elbow,1-u);move(wrist,u);move(hip,t-1);move(chest,-t)
  }
  shoe(s,dt,stick){
    const knee=this.points[s+4].p,a=this.points[s+5],b=this.points[s+6]
    const ankle=a.p,toe=b.p
    if(Math.min(ankle.y,toe.y)>this.m.height(ankle.x,ankle.z)+.47)return
    const axes=physicalAxes({ankle,toe,normal:knee.clone().sub(ankle)})
    const {across,back,normal}=axes
    let depth=-Infinity,along=0
    for(const w of SOLE_X)for(const d of SOLE_Z){
      const x=ankle.x+across.x*w-back.x*d-normal.x*.095
      const z=ankle.z+across.z*w-back.z*d-normal.z*.095
      const gap=this.m.height(x,z)-ankle.y-across.y*w+back.y*d+normal.y*.095
      if(gap>depth){depth=gap;along=d}
    }
    if(depth<=0)return
    // Distribute a sole correction about the heel and toe. The shin
    // sets the shoe roll, so no free rotation is assumed about that axis.
    const t=clamp(along/.18),k=Math.min(depth,3*dt)/((1-t)**2*a.w+t*t*b.w)
    a.p.y+=k*(1-t)*a.w;b.p.y+=k*t*b.w
    if(stick){
      const foot=t<.5?a:b
      if(foot.touch)return
      const p=foot.p,from=foot.from,floor=this.m.terrain.sample(p.x,p.z)
      const x=p.x-from.x-(floor.vx||0)*dt,z=p.z-from.z-(floor.vz||0)*dt
      const f=Math.min(1,this.cfg.grip*floor.mu*(Math.min(depth,3*dt)+12.6*dt*dt)/Math.max(.000001,Math.hypot(x,z)))
      p.x-=f*x;p.z-=f*z
      foot.normal=V(0,1,0);foot.touch=true
    }
  }
  integrate(target,phase,u,h,e){
    const m=this.m,cfg=this.cfg,rising=phase==='Rising',n=cfg.substeps,dt=h/n
    const targetPoints=bodyPoints(target),active=cfg.mode==='Active'?cfg.drive/100:0
    const strength=rising?1:active*(phase==='Falling'?1:.16)
    const goalCenter=this.mean((q)=>targetPoints[this.points.indexOf(q)])
    const acceleration=V(e.ax||0,(e.ay||0)-12.6,e.az||0)
    this.time+=h
    for(let k=0;k<n;k++){
      if(!rising)this.passiveBends(dt)
      const center=this.mean(q=>q.p),meanV=this.mean(q=>q.v)
      for(const [i,q] of this.points.entries()){
        q.from.copy(q.p);q.touch=false
        q.acc.copy(acceleration)
        if(strength>0){
          const goal=targetPoints[i],diff=goal.clone().sub(q.p)
          const dv=goal.clone().sub(q.prior).multiplyScalar(1/h).clampLength(0,5)
          if(rising){
            const gain=140+1280*smooth(u/.44)
            dv.sub(q.v)
            q.acc.add(diff.multiplyScalar(gain).addScaledVector(dv,1.78*Math.sqrt(gain)).clampLength(0,65+40*u))
            q.acc.y+=12.6
          }else{
            diff.sub(goalCenter).add(center)
            dv.sub(q.v).add(meanV)
            const pull=diff.multiplyScalar(225).addScaledVector(dv,15).clampLength(0,60)
            q.acc.addScaledVector(pull,strength)
          }
        }
      }
      // Pose assistance in free fall has zero net thrust.
      const bias=!rising&&strength>0?this.mean(q=>q.acc).sub(acceleration):V()
      for(const q of this.points){
        q.v.addScaledVector(q.acc.sub(bias),dt)
        q.v.multiplyScalar(Math.exp(-(.32+(e.drag||0))*dt)).clampLength(0,15)
        q.p.addScaledVector(q.v,dt)
        this.ground(q,dt,true)
      }
      this.shoe(3,dt,true);this.shoe(10,dt,true)
      for(let iter=0;iter<6;iter++){
        for(const edge of this.limits)this.project(...edge)
        for(const s of [5,12]){
          const elbow=this.points[s],wrist=this.points[s+1]
          this.separateArm(elbow,wrist,0)
          this.separateArm(elbow,wrist,.5)
          this.separateArm(elbow,wrist,1)
        }
        for(const edge of this.links)this.project(...edge)
        for(const q of this.points){
          q.p.x=clamp(q.p.x,-2.95,2.95)
          q.p.z=clamp(q.p.z,m.terrain.minZ??-15.68,13.68)
          this.ground(q,dt,false)
        }
        if(iter%2){this.shoe(3,dt,false);this.shoe(10,dt,false)}
      }
      for(const q of this.points){
        q.v.copy(q.p).sub(q.from).multiplyScalar(1/dt)
        if(q.touch){
          const vn=q.v.dot(q.normal)
          if(vn<0)q.v.addScaledVector(q.normal,-vn)
        }
        q.v.clampLength(0,15)
      }
    }
    for(const [i,q] of this.points.entries())q.prior.copy(targetPoints[i])
    this.measure()
    this.settled=this.speed<.7&&this.contacts.length?this.settled+h:0
  }
  measure(){
    this.depth=0;this.stretch=0;this.contacts=[];this.speed=0
    for(const [a,b,d] of this.links)this.stretch=Math.max(this.stretch,Math.abs(a.p.distanceTo(b.p)-d))
    for(const q of this.points){
      const depth=this.m.height(q.p.x,q.p.z)+q.radius-q.p.y
      this.depth=Math.max(this.depth,depth)
      this.speed+=q.v.lengthSq()*q.mass/this.mass
      if(depth<-.004)continue
      this.contacts.push(q.name)
      if(this.timeByPart[q.name]===undefined)this.timeByPart[q.name]=this.time
      if(!this.first&&!/Ankle|Toe/.test(q.name))this.first=q.name
    }
    this.speed=Math.sqrt(this.speed)
    const [hip,chest]=this.points
    const right=this.points[11].p.clone().sub(this.points[4].p).normalize()
    const trunk=chest.p.clone().sub(hip.p).normalize()
    const facing=trunk.clone().cross(right).normalize()
    this.orientation=Math.abs(facing.y)<.48?'Side':facing.y>0?'Back':'Front'
    this.faceY=facing.y;this.trunk=trunk
    this.landed=this.contacts.some(p=>/Hip|Shoulder|Chest|Head/.test(p))
  }
  data(){
    return {mode:this.cfg.mode,orientation:this.restOrientation||this.orientation,speed:this.speed,stretch:this.stretch,
      depth:this.depth,contacts:this.contacts.slice(),first:this.first,strike:this.lastStrike,point:this.contactPoint.clone(),
      faceY:this.faceY,settled:this.settled,firstAt:this.timeByPart[this.first],substeps:this.cfg.substeps}
  }
  align(controller){
    this.restOrientation=this.orientation
    const front=controller.front=this.faceY<0
    const heading=this.trunk.clone().multiplyScalar(front?1:-1);heading.y=0
    if(heading.length()>.15)controller.heading=Math.atan2(heading.x,-heading.z)
    controller.turn=0
  }
  readPose(target,finish){
    const points=bodyPoints(target),q=this.points.map((v,i)=>v.p.clone().lerp(points[i],finish))
    const [hip,chest,head]=q
    const right=q[11].clone().sub(q[4]).normalize()
    const forward=chest.clone().sub(hip).cross(right).normalize()
    const headUp=head.clone().sub(chest).normalize()
    const pose={hip,chest,head,right,forward,headUp}
    for(const [side,i] of [['L',3],['R',10]]){
      const [anchor,shoulder,elbow,wrist,knee,ankle,toe]=q.slice(i,i+7)
      const shoe=toe.clone().sub(ankle).normalize()
      const normal=ankle.clone().sub(knee).negate().normalize()
      normal.addScaledVector(shoe,-normal.dot(shoe))
      if(normal.lengthSq()<.001)normal.copy(target[side].normal)
      normal.normalize().lerp(target[side].normal,finish).normalize()
      pose[side]={hip:anchor,shoulder,elbow,wrist,knee,ankle,toe,normal}
    }
    return pose
  }
}
