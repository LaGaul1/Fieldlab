/* Fieldlab 14. Metres, +Y up. Input and gameplay move first. All pose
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
function response(cell,t){
  const f=clamp(t*20,0,30), j=Math.min(29,Math.floor(f)), a=cell.curve[j], b=cell.curve[j+1], s=f-j
  return mix(a[0],b[0],smooth(s))+.05*s*(1-s)*((1-s)*a[1]-s*b[1])
}
// Support a 30 cm shoe. Small continuous changes use the ramp normal.
// Large discontinuities use a flat sole and the higher tread.
function shoeHeight(y,x,z,f){
  const g=y(x,z),a=y(x+.215*f.x,z+.215*f.z),b=y(x-.081*f.x,z-.081*f.z)
  return Math.max(g,a-g>.06&&a-g<.32?a:g,b-g>.06&&b-g<.32?b:g)
}
function centerTread(y,at,f){
  const g=y(at.x,at.z)
  if(shoeHeight(y,at.x,at.z,f)<=g+.06)return
  for(let j=1;j<=9;j++){
    for(const s of [1,-1]){
      const d=j*s*.019,x=at.x+d*f.x,z=at.z+d*f.z
      if(shoeHeight(y,x,z,f)-y(x,z)<.06){at.x=x;at.z=z;return}
    }
  }
}
class RunnerMotor{
  constructor(height){
    this.height=height; this.grip=.75;this.kick=.95;this.adapt=true
    this.reset()
  }
  reset(x=0,z=12){
    const y=this.height(x,z)
    this.root=V(x,y,z);this.vel=V();this.t=0;this.phase=.5;this.yaw=0
    this.forward=V(0,0,-1);this.right=V(1,0,0)
    this.feet=[-1,1].map(side=>({side,pos:V(x+side*.145,y+.095,z),planted:true,from:null,yaw:0}))
    this.lean=V();this.bodyY=y+.93;this.air=false;this.airBlend=0;this.impact=0
    this.run=0;this.move=0;this.push=null;this.speed=0;this.still=1;this.turn=0
    this.armMemory=[];this.stepCount=0
  }
  disturb(){
    if(this.air||this.push||this.still<.22)return 'Stand still to test a shove'
    const f=this.forward,r=this.root
    for(let d=0;d<=1;d+=.1){
      let x=r.x+f.x*d,z=r.z+f.z*d
      if(Math.abs(x)>13.9||Math.abs(z)>19.9||Math.abs(this.height(x,z)-r.y)>.015)
        return 'Move to a flat section first'
    }
    const cell=TABLE.rows[TABLE.grips.indexOf(this.grip)][TABLE.speeds.indexOf(this.kick)]
    this.push={t:0,cell,base:r.clone(),starts:this.feet.map(a=>a.pos.clone()),grip:this.grip,kick:this.kick}
    return ''
  }
  step(input,h=1/120){
    const r=this.root, v=this.vel, speed=input.sprint?5.2:input.walk?1.35:2.85
    const terrain=this.height.lab?zone(r.x,r.z):null
    const material=terrain?.[0],grip=terrain?.[7]??1
    const drift=this.height.lab&&!this.air?flow(r.x,r.z,this.t):V()
    const wish=V(input.x,0,input.z).clampLength(0,1).multiplyScalar(speed*(material==="Mud"?.46:1)).add(drift)
    const damp=k=>1-Math.exp(-k*h)
    this.t+=h;this.contact=0
    if(this.push&&(input.jump||wish.lengthSq()>.00001)){this.push=null;this.phase=.5;this.still=0}
    const prev=r.clone(), lastV=V(v.x,0,v.z)
    let brace=0,drop=0,travel=0
    if(this.push){
      const a=this.push,c=a.cell,t=a.t+=h
      const fall=!c.ok
      drop=fall?smooth((t-.10)/.35)*(1-smooth((t-.78)/.66)):0
      brace=smooth(t/.16)*(1-smooth((t-.36)/.75))*(c.step||fall?1:.45)
      travel=response(c,Math.min(t,c.end))
      r.copy(a.base).addScaledVector(this.forward,travel)
      v.set(0,0,0)
      if(t>=1.5){this.push=null;this.still=0}
    }else{
      const dx=wish.x-v.x,dz=wish.z-v.z
      const amount=Math.min(1,(this.air?12:grip*(wish.lengthSq()?32:36))*h/(Math.hypot(dx,dz)||1))
      v.x+=dx*amount;v.z+=dz*amount
      if(input.jump&&!this.air){this.air=true;v.y=material==="Spring"?7.1:4.65;this.contact=-1}
      if(this.air)v.y-=12.6*h
      const nx=clamp(r.x+v.x*h,-13.9,13.9),nz=clamp(r.z+v.z*h,-19.9,19.9)
      const clearance=this.air?.045:.165
      if(this.height(nx,r.z)<=r.y+clearance)r.x=nx
      if(this.height(r.x,nz)<=r.y+clearance)r.z=nz
      const floor=this.height(r.x,r.z)
      if(r.y-floor>.17)this.air=true
      if(this.air){
        r.y+=v.y*h
        if(r.y<=floor&&v.y<=0){
          this.impact=clamp(-v.y/5.7);this.contact=2;this.air=false;v.y=0
        }
      }
      if(!this.air)r.y=floor
      v.x=(r.x-prev.x)/h;v.z=(r.z-prev.z)/h
    }
    const planar=V(v.x,0,v.z), speedNow=this.speed=planar.length()
    const moving=speedNow>.08
    if(moving&&this.still>.2)this.phase=.5
    this.still=moving?0:this.still+h
    const angle=moving?wrap(Math.atan2(planar.x,-planar.z)-this.yaw):0
    const delta=clamp(angle*damp(19),-14*h,14*h)
    this.turn=mix(this.turn,delta/h,damp(10))
    this.yaw=wrap(this.yaw+delta)
    const f=this.forward.set(Math.sin(this.yaw),0,-Math.cos(this.yaw))
    const right=this.right.set(-f.z,0,f.x)
    this.lean.lerp(planar.clone().sub(lastV).multiplyScalar(.005/h).clampLength(0,.125),damp(13))
    this.move=mix(this.move,smooth(speedNow/.9),damp(16))
    this.run=mix(this.run,smooth((speedNow-1.4)/1.35),damp(14))
    this.airBlend=mix(this.airBlend,+this.air,damp(this.air?14:20))
    this.impact*=Math.exp(-h*7)
    const cycle=clamp(1.23-.19*speedNow+.0105*speedNow**2,.59,1.23)
    const fast=smooth((speedNow-3)/2.2)
    const duty=mix(.51,.30-.054*fast,this.run)
    if(moving)this.phase=(this.phase+h/cycle)%1
    const y=this.height, idle=this.t/2.5
    const bodyPhase=this.phase
    const hipSway=mix(sampleClip('idle',idle,0).x,Math.sin(bodyPhase*2*Math.PI)*.034,this.move)
    const hip=r.clone().addScaledVector(right,hipSway).addScaledVector(f,-.018-.095*drop)
    let cap=Infinity
    const positions=[]
    for(let i=0;i<2;i++){
      const leg=this.feet[i],side=leg.side, p=(this.phase+i*.5)%1
      const neutral=r.clone().addScaledVector(right,side*.142)
      let aim=neutral.clone(),wantPlant=false,lift=0, pitch=0
      const last=leg.planted
      if(last&&this.height.lab&&!this.air&&material!=="Crosswind")leg.pos.addScaledVector(flow(leg.pos.x,leg.pos.z,this.t),h)
      if(this.push){
        const {cell:c,t,base,starts}=this.push
        const onset=i?.075:.73, end=i?c.time:1.03
        const u=c.ok&&c.step?smooth((t-onset)/(end-onset)):0
        aim.copy(starts[i])
        if(c.ok&&c.step){
          const goal=base.clone().addScaledVector(f,i?c.step:c.step*.62).addScaledVector(right,side*.14)
          aim.lerp(goal,u)
          lift=.105*Math.sin(Math.PI*u)
        }else if(!c.ok){
          const u=smooth((t-(i?.11:.77))/.27)
          aim.addScaledVector(f,travel*u)
          lift=.085*Math.sin(Math.PI*u)
        }
        wantPlant=lift<.0001
      }else if(this.air){
        const a=sampleClip('air',clamp(.3-v.y*.06,0,.92),i?15:11)
        const kneeUp=smooth((v.y+4)/6)
        aim.addScaledVector(f,(i?-.33:.29)*(.55+.45*kneeUp))
        lift=clamp(a.y-.09,.06,.30)*.63+.085*kneeUp
        pitch=i?-.6:-.12
      }else if(moving&&this.adapt){
        const reach=Math.min(.42,speedNow*cycle*duty*.50)
        const lastGoal=neutral.clone().addScaledVector(right,-side*.035).addScaledVector(f,reach)
        if(p<duty){
          centerTread(y,lastGoal,f)
          aim.copy(last?leg.pos:lastGoal);wantPlant=true
          if(!last&&!leg.from)aim.copy(leg.pos)
        }else{
          if(!leg.from||last)leg.from=leg.pos.clone()
          const u=(p-duty)/(1-duty)
          const landing=lastGoal.addScaledVector(planar,(1-p)*cycle)
          centerTread(y,landing,f)
          const q=smooth((u-.78)/.22)*fast
          aim.copy(leg.from).lerp(landing,mix(smooth(u),1,q))
          // At a sprint the unbounded swing exceeds reach. Bring it under the
          // pelvis through mid-flight without changing either endpoint.
          const along=aim.clone().sub(r).dot(f)
          const bounded=mix(-reach,reach,smooth(u))
          aim.addScaledVector(f,(bounded-along)*this.run*Math.sin(Math.PI*u)**2*(1-q))
          // Accelerate under the body then arrive with zero world velocity.
          const height0=leg.from.y-.095, height1=y(landing.x,landing.z)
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
      }else{
        const u=smooth((this.still-.055*i)/.215)
        if(!leg.rest)leg.rest=leg.pos.clone()
        aim.copy(leg.rest).lerp(neutral,u)
        lift=Math.sin(u*Math.PI)*Math.min(.092,leg.rest.distanceTo(neutral)*.21)
        wantPlant=u>=1||leg.rest.distanceTo(neutral)<.01
      }
      if(this.air||moving||this.push)leg.rest=null
      if(wantPlant||this.air||!moving)leg.from=null
      // Release a stale support immediately when reversing or leaving a ledge.
      const joint=hip.clone().addScaledVector(right,side*.10).addScaledVector(f,-side*.036*this.move*Math.cos(this.phase*2*Math.PI))
      const span=V(aim.x-joint.x,0,aim.z-joint.z), len=span.length()
      if(len>.535){
        span.setLength(.535);aim.x=joint.x+span.x;aim.z=joint.z+span.z;wantPlant=false
        if(!this.air)lift=Math.max(lift,.045)
      }
      const ground=y(aim.x,aim.z)
      if(ground-r.y>.32||r.y-ground>.44&&!this.air){
        aim.x=r.x;aim.z=r.z;wantPlant=false
      }
      aim.y=(this.air?Math.max(r.y,y(aim.x,aim.z)):y(aim.x,aim.z))+.095+lift
      if(this.air)aim.lerp(leg.pos,1-damp(22))
      if(this.adapt&&!this.push){
        // Interruptions keep velocity bounded while retaining immediate root control.
        const dist=aim.distanceTo(leg.pos)
        const limit=12*h
        if(dist>limit){aim.lerp(leg.pos,1-limit/dist);wantPlant=false}
        const surface=shoeHeight(y,aim.x,aim.z,f)+.095
        aim.y=Math.max(aim.y,surface)
        if(aim.y>leg.pos.y+h*4.8 && surface>leg.pos.y+h*4.8){
          aim.x=leg.pos.x;aim.z=leg.pos.z;wantPlant=false
        }
        const minY=shoeHeight(y,aim.x,aim.z,f)+.095
        aim.y=Math.max(minY,clamp(aim.y,leg.pos.y-h*5,leg.pos.y+h*5))
        if(aim.y>minY+.001)wantPlant=false
      }
      if(!last&&wantPlant&&moving&&this.contact===0){this.contact=1;this.stepCount++}
      leg.planted=wantPlant
      leg.pos.copy(aim)
      if(!wantPlant||!last||Math.abs(wrap(this.yaw-leg.yaw))>.75)leg.yaw=wrap(leg.yaw+wrap(this.yaw-leg.yaw)*damp(25))
      const toeDir=V(Math.sin(leg.yaw),0,-Math.cos(leg.yaw))
      const toe=aim.clone().addScaledVector(toeDir,.18)
      const toeY=y(toe.x,toe.z)
      // Read the FINAL support under the ankle. A neighbouring ledge
      // must never be used as a joint target for the lower shoe.
      const soleY=y(aim.x,aim.z), rise=toeY-soleY
      const slope=Math.abs(rise)<.06?Math.atan2(rise,.18):0
      let target=Math.atan(pitch-.059/.18)+.317
      if(wantPlant)target=slope
      if(this.adapt&&moving&&!this.air&&!this.push){
        const roll=smooth((p-duty+.105)/.105)*(1-smooth((p-duty)/.12))
        const heel=smooth((p-.85)/.15)
        const load=1-smooth(p/.08)
        target+=this.move*(.19*(heel+load)-.38*roll)
        if(p>=duty)target-=.10*(1-this.run)*Math.sin(Math.PI*(p-duty)/(1-duty))
      }
      target=clamp(target,-.89,.42)
      const prevPitch=leg.pitch??0
      leg.pitch=prevPitch+clamp(target-prevPitch,-h*8,h*8)
      const angle=leg.pitch
      // Pivot about the toe on push-off or heel on landing.
      const pivot=angle<0?.21:-.08
      const clearance=-pivot*Math.sin(angle)+.095*(Math.cos(angle)-1)
      if(!this.air&&this.adapt&&Math.abs(rise)<.06){
        const need=soleY+.095+clearance+pivot*rise/.18
        aim.y=Math.max(aim.y,Math.min(need,aim.y+.085))
      }
      toe.copy(aim).addScaledVector(toeDir,.19*Math.cos(angle-.317))
      toe.y=aim.y+.19*Math.sin(angle-.317)
      const spanSq=(joint.x-aim.x)**2+(joint.z-aim.z)**2
      cap=Math.min(cap,aim.y+Math.sqrt(Math.max(.01,.855**2-spanSq)))
      positions.push({hip:joint,ankle:aim,toe})
    }
    const bob=.006*Math.sin(2*Math.PI*idle)+this.move*(.033+.024*this.run)*Math.cos(4*Math.PI*(bodyPhase+.08))
    const restY=r.y+.922+bob-.012*this.run-.17*this.impact-.30*drop-.057*brace
    this.bodyY=mix(this.bodyY,Math.min(cap,restY),damp(this.air?40:24))
    hip.y=Math.min(this.bodyY,cap+.010)
    let lean=this.lean.clone().addScaledVector(f,.03+.11*this.run*this.move+.24*drop+.12*brace)
    lean.addScaledVector(right,clamp(this.turn*.01,-.105,.105)*this.move)
    const chest=hip.clone().add(lean).addScaledVector(up,Math.sqrt(.55**2-Math.min(.18,lean.lengthSq())))
    const head=chest.clone().addScaledVector(up,.211).addScaledVector(f,.034+.079*drop).addScaledVector(right,.006*this.turn)
    const pose={hip,chest,head,forward:f.clone(),right:right.clone(),L:positions[0],R:positions[1]}
    for(let i=0;i<2;i++){
      const leg=positions[i],side=2*i-1
      leg.hip.y=hip.y
      leg.knee=twoLink(leg.hip,leg.ankle,f.clone().addScaledVector(right,side*.10),.425,.44)
      const shoulder=i?6:3, swing=Math.cos(bodyPhase*2*Math.PI)*side
      leg.shoulder=chest.clone().addScaledVector(right,.205*side).addScaledVector(f,swing*.065*this.move)
      const sample=(clip,p,j)=>sampleClip(clip,p,shoulder+j).sub(sampleClip(clip,p,shoulder))
      const vectors=[]
      for(let j=1;j<=2;j++){
        let a=sample('idle',idle,j)
        const b=sample('walk',bodyPhase,j).lerp(sample('jog',bodyPhase-.005,j),this.run)
        a.lerp(b,this.move).lerp(sample('air',.17,j),this.airBlend)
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
    }
    const state=this.push?(!this.push.cell.ok?'Low catch':this.push.cell.step?'Recovery step':'Counterlean'):
      this.air?(v.y>0?'Takeoff':'Descent'):this.impact>.21?'Landing':!moving?(this.still<.25?'Settle':'Idle'):
      Math.abs(this.turn)>4?'Pivot':speedNow>3.6?'Sprint':speedNow>1.7?'Run':'Walk'
    return {pose,state,root:r.clone(),grounded:!this.air,speed:speedNow,time:this.t,
      feet:this.feet.map(l=>l.planted),phase:this.phase,turn:this.turn,adapt:this.adapt,
      push:this.push?{t:this.push.t,ok:this.push.cell.ok,step:this.push.cell.step,travel,kick:this.push.kick,grip:this.push.grip}:null}
  }
}

// Same solids for the renderer, live runner, and autonomous rollouts.
const course=[
 ['Ice',0,4.5,4.9,6,0,0x3eadd4,.065],
 ['Rubber',0,-.2,4.9,3.4,0,0x176158,1.2],
 ['Hurdle',0,-4,4.4,.36,.42,0xff6726],
 ['Hurdle',0,-8.2,4.4,.42,.61,0xff6726],
 ['Mud',-6,-14,5.5,7,0,0xb77843,.42],
 ['Wet',6,-14,5.5,7,0,0x4768af,.22],
 ['Belt',-11,-10,4.2,7,0,0x274954,1],
 ['Beam',-11,-2.6,1,6,.43,0x177b80],
 ['Spring',-11,10.4,3.7,2.5,.1,0xb551bc],
 ['Landing',-11,15,4.1,4,1.05,0x394b69],
 ['Crosswind',11,9.6,4.5,5,0,0x865bb4,.55],
 ['Bank',11,3.2,4.4,6,.38,0x28868b],
 ['Turntable',11,-5,4.6,4.6,0,0x253857,1],
 ['Split ice',-1.25,-15,2.5,7,0,0x3eadd4,.065],
 ['Split grip',1.25,-15,2.5,7,0,0x176158,1.2],
 ...[.13,.27,.42,.56,.41,.29,.14].map((h,i)=>['Broken steps',-11+(i%2?.4:-.4),1+i*1.04,2.24,1.04,h,0xed8041]),
 ...[0,1,2,3].map(i=>['Baffle',11+(i%2?1:-1),-9-i*2.6,2.6,.5,1.45,0xff8033]),
 ...[0,1,2,3,4].map(i=>['Stones',-6+i*3,16+(i%2?1:-1),1.75,1.85,[.24,.47,.68,.47,.24][i],0x335672])
]
function zone(x,z){
  for(const a of course)if(Math.abs(x-a[1])<=a[3]/2&&Math.abs(z-a[2])<=a[4]/2)return a
  return null
}
function field(base){
  function height(x,z){
    const a=zone(x,z)
    return !a?base(x,z):a[0]==='Bank'?a[5]+.15*(x-11):a[5]
  }
  height.lab=true
  return height
}
function surface(x,z){
  return zone(x,z)?.[0]||(Math.abs(z)<=8&&Math.abs(x+6)<=2.5?'Stairs':Math.abs(z)<=8&&Math.abs(x-6)<=2.5?'Grade':'Deck')
}
function flow(x,z,t){
  const name=surface(x,z)
  if(name==='Belt')return V(0,0,-2)
  if(name==='Turntable')return V(-(z+5)*1.2,0,(x-11)*1.2)
  if(name==='Crosswind')return V(1.65*Math.sin(2.1*t),0,0)
  return V()
}
