// Fieldlab 20 · Pendulum Hall. Four freely swinging padded bobs. Angle sign
// follows the local sweep axis. The beam and cables are visual references.
STATIONS.pendulum={name:'Pendulums',controls:[
  ['height','Strike height',.48,1.95,.01,1.02,'m'],
  ['mass','Bob mass',0,110,1,24,'kg'],
  ['bounce','Restitution',0,.8,.01,.24,''],
  ['length','Arm length',2.4,3.25,.05,3.05,'m'],
  ['arc','Release angle',0,51,1,49,'°'],
  ['phase','Time offset',0,4,.01,.5,'s'],
  ['heading','Sweep angle',-24,24,1,0,'°'],
  ['grip','Floor grip',.05,1.6,.01,.95,'μ']
]}
function createPendulum(scene,params={},seed=2048){
  const {abs,max,min,sin,cos,PI,hypot}=Math,rad=PI/180
  const p={}
  for(const [key,,lo,hi,,initial] of STATIONS.pendulum.controls){
    const a=Number(params[key]??initial)
    p[key]=Number.isFinite(a)?clamp(a,lo,hi):initial
  }
  let rng=seed>>>0
  const rand=()=>((rng=Math.imul(1664525,rng)+1013904223>>>0)/4294967296)
  const radius=.44,bodyRadius=.20,L=p.length,g=9.81,H=L+p.height,angle=p.arc*rad
  const ux=cos(p.heading*rad),uz=sin(p.heading*rad)
  // Velocity Verlet on the nonlinear pendulum equation. Free motion keeps
  // its configured energy to within integration error, independent of mass.
  function integrate(b,h){
    b.w-=h*.5*g/L*sin(b.a)
    b.a+=h*b.w
    b.w-=h*.5*g/L*sin(b.a)
  }
  const count=4
  const bobs=Array.from({length:count},(_,i)=>{
    const sign=i===3?-1:1
    const b={z:4-i*4,a:sign*angle,w:0,clear:true,armHit:false,heldCore:false,age:10}
    const start=p.phase+i*.395+rand()*.19
    const ticks=Math.floor(start*120)
    for(let j=0;j<ticks;j++)integrate(b,1/120)
    integrate(b,start-ticks/120)
    return b
  })
  const sample=(x,z)=>({y:0,gx:0,gz:0,id:-1200,mu:p.grip,vx:0,vz:0})
  const visual=scene?makeHall():null
  // Effective masses approximate the compliance of the free limbs.
  // The translational response always uses the whole runner's 75 kg.
  const totalMass=75
  function contactMass(part=''){
    if(/wrist|hand|palm|fist/i.test(part))return 5
    if(/upper arm/i.test(part))return 15
    if(/elbow|arm/i.test(part))return 10
    if(/ankle|foot|toe/i.test(part))return 40
    return totalMass
  }
  function step(h=1/120,actor){
    const out={ix:0,iy:0,iz:0,hits:0,strikeHeight:0,side:0,pendulum:0,bobSpeed:0}
    const body=actor?.swingBody||actor?.body
    for(let i=0;i<count;i++){
      const b=bobs[i]
      integrate(b,h);b.age+=h
      if(!actor||!p.mass||(!body&&(abs(actor.z-b.z)>2||abs(actor.x)>3))){
        b.clear=true;b.heldCore=false;continue
      }
      const c=cos(b.a),s=sin(b.a),x=ux*L*s,y=H-L*c,z=b.z+uz*L*s
      const tx=ux*c,ty=s,tz=uz*c,speed=b.w*L
      // Preserve a capsule fallback for callers without a skeleton.
      const parts=body||[{x:actor.x,y:actor.y+clamp(y-actor.y,.20,1.56),z:actor.z,r:bodyRadius}]
      let best=null,clear=true,overlap=false,core=null
      for(const q of parts){
        const dx=q.x-x,dy=q.y-y,dz=q.z-z,d=hypot(dx,dy,dz)
        const depth=radius+q.r-d
        if(depth<-.055)continue
        clear=false
        if(depth<0||d<1e-7)continue
        overlap=true
        // Contact geometry persists independently of one-shot hit events.
        // Allow the pad to compress before constraining the upright torso.
        const trunk=actor.swingBody&&/Hip|Spine|Chest|Head|Shoulder/.test(q.part)
        if(trunk&&depth>.04&&(!core||depth>core.depth)){
          const span=hypot(dx,dz)
          if(span>.02){
            const nx=dx/span,nz=dz/span
            const target=Math.sqrt(max(0,(radius+q.r-.03)**2-dy*dy))
            core={nx,nz,depth,gap:target-span,speed:speed*(nx*tx+nz*tz)}
          }
        }
        const effectiveMass=actor.swingBody?contactMass(q.part):totalMass
        const arm=effectiveMass<=15
        // One episode can have an arm graze and then a distinct body
        // collision. Neither neighbouring arm samples nor a sustained
        // overlap can repeatedly transfer momentum.
        if(b.heldCore&&trunk)continue
        if((!b.clear||b.age<.28)&&!(b.armHit&&!arm))continue
        const nx=dx/d,ny=dy/d,nz=dz/d
        const projection=nx*tx+ny*ty+nz*tz
        const inward=-((q.vx??actor.vx??0)*nx+(q.vy??actor.vy??0)*ny+(q.vz??actor.vz??0)*nz)
        const closing=speed*projection+inward
        if(closing<.025)continue
        // Choose the deepest closing contact, preferring the load-bearing
        // body when it and a hand first touch on exactly the same tick.
        if(best&&(best.arm===arm?best.depth>=depth:!best.arm))continue
        best={q,nx,ny,nz,effectiveMass,projection,inward,closing,arm,depth}
      }
      // Re-entry during the refractory period is still contact. Waiting in
      // compression must not manufacture a second torso strike when the
      // timer expires. A separate limb can still reach the pad later.
      if(clear){b.clear=true;b.heldCore=false}
      else if(core&&b.clear&&!b.armHit&&b.age<.28)b.heldCore=true
      if(actor.swingBody&&!clear&&(best||!b.clear||overlap)){
        out.pad={x,y,z,r:radius}
        if(!best&&core)out.pad.block=core
      }
      if(!best||out.hits)continue
      const {q,nx,ny,nz,effectiveMass,projection,inward,closing,arm}=best
      const approach=max(0,speed*projection)
      // A hinged bob moves only along its unit tangent. Its inverse mass
      // along the contact normal is (normal · tangent)^2 / bob mass.
      const along=projection*projection
      // In posed mode, transverse compression of the pad dissipates energy
      // instead of letting the fixed axle act like an infinitely heavy wall.
      const pad=actor.swingBody?max(0,1-along)/(2*p.mass):0
      const inverse=1/effectiveMass+along/p.mass+pad
      let impulse=min(4.8*totalMass,(1+p.bounce)*closing/inverse)
      if(actor.swingBody&&inward>approach&&approach<1){
        // A runner driving into a nearly still pad can stop the striking
        // part. Only a moving bob can drive it back the other way.
        const rebound=clamp((approach-.35)/.65)*(1+p.bounce)*approach
        impulse=min(impulse,(inward+rebound)*effectiveMass)
      }
      const dv=impulse/totalMass
      out.ix=nx*dv;out.iz=nz*dv
      out.iy=arm?(actor.air?clamp(ny*dv,-.18,.18):0):clamp(ny*dv,actor.air?-1.2:0,1.4)
      out.hits=1;out.strikeHeight=q.y-actor.y;out.pendulum=i+1
      out.side=nx>0?-1:1;out.bobSpeed=abs(speed)
      out.impulse=impulse;out.closing=closing;out.approach=approach;out.effectiveMass=effectiveMass
      out.nx=nx;out.ny=ny;out.nz=nz
      // The normal points towards the runner. Use the near surface of
      // the body sphere even on a tick with some penetration.
      out.hitX=q.x-nx*q.r;out.hitY=q.y-ny*q.r;out.hitZ=q.z-nz*q.r
      if(typeof q.part==='string')out.hitPart=q.part
      const limit=min(2.55/L,1)
      const maxAngle=Math.asin(limit)
      // A runner can add energy on collision. An axle brake limits the
      // subsequent excursion to the lane; it does not power later swings.
      const cap=Math.sqrt(max(0,2*g/L*(c-cos(maxAngle))))
      b.w=clamp(b.w-impulse*projection/(L*p.mass),-cap,cap)
      b.age=0;b.clear=false;b.armHit=arm
    }
    return out
  }
  function snapshot(){return bobs.flatMap(b=>[b.a,b.w,b.age])}
  function show(state){visual?.show(state||snapshot())}
  function dispose(){visual?.dispose()}
  show()
  return {sample,step,snapshot,show,dispose}

  function makeHall(){
    const T=THREE,root=new T.Group(),blue=0x174478,ink=0x12273e,metal=0x71879b,
      yellow=0xffb828,white=0xf6efd7
    root.name='Pendulum hall';scene.add(root)
    // Bake the frame and the four repeating mechanisms. Keep the footprint
    // and its travel arrows independent of the height of the bob.
    function bake(draw){
      const positions=[],normals=[],colors=[]
      function add(g,col,x,y,z,rz=0,rx=0,ry=0){
        g.rotateZ(rz);g.rotateX(rx);g.rotateY(ry);g.translate(x,y,z)
        const a=g.index?g.toNonIndexed():g,c=new T.Color(col)
        positions.push(...a.attributes.position.array)
        normals.push(...a.attributes.normal.array)
        for(let i=0;i<a.attributes.position.count;i++)colors.push(c.r,c.g,c.b)
        if(a!==g)a.dispose()
        g.dispose()
      }
      const box=(col,w,h,d,...pose)=>add(new T.BoxGeometry(w,h,d),col,...pose)
      const drum=(col,r,h,...pose)=>add(new T.CylinderGeometry(r,r,h,20),col,...pose)
      draw({add,box,drum})
      const g=new T.BufferGeometry()
      for(const [k,a] of [['position',positions],['normal',normals],['color',colors]])
        g.setAttribute(k,new T.Float32BufferAttribute(a,3))
      return g
    }
    const coat=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.21})
    function mesh(parent,geometry,material){
      const m=new T.Mesh(geometry,material)
      parent.add(m);m.receiveShadow=true
      return m
    }
    mesh(root,bake(({box})=>{
      box(0x364d64,6,.16,16,0,-.08,-2)
      for(const s of [-1,1]){
        box(ink,.23,.01,16,s*2.86,.006,-2)
        box(yellow,.04,.01,16,s*2.72,.006,-2)
        for(let k=0;k<80;k++)box(yellow,.17,.007,.083,s*2.86,.014,5.9-k*.2,0,0,s*.46)
      }
      for(const b of bobs){
        for(const s of [-1,1]){
          const x=s*3.2
          box(ink,.43,.16,.68,x,.08,b.z)
          box(blue,.23,H,.26,x,H/2,b.z)
          box(ink,.29,.72,.31,x,.5,b.z)
          box(yellow,.30,.13,.32,x,.82,b.z)
          box(metal,.08,.93,.12,x-s*.36,H-.36,b.z,-s*PI/4)
          box(yellow,.04,.08,1.05,x-s*.11,1.23,b.z,0,PI/2)
        }
        box(blue,6.64,.16,.19,0,H,b.z)
        box(metal,6.69,.043,.23,0,H+.094,b.z)
        box(ink,5.36,.005,.34,0,.003,b.z,0,0,-p.heading*rad)
        for(let j=-10;j<=10;j++)
          box(j===0?yellow:metal,.025,.006,j%4===0?.3:.14,j*.25*ux,.009,b.z+j*.25*uz,0,0,-p.heading*rad)
      }
    }),coat()).castShadow=true
    const pivot=bake(({drum})=>{
      drum(ink,.213,.37,0,0,0,0,PI/2)
      for(const s of [-1,1]){
        drum(yellow,.165,.042,0,0,s*.185,0,PI/2)
        drum(metal,.064,.05,0,0,s*.198,0,PI/2)
      }
    })
    const sling=bake(({add,drum})=>{
      drum(metal,.023,L,0,-L/2,0)
      drum(ink,.052,.32,0,-L+.51,0)
      drum(yellow,.058,.065,0,-L+.63,0)
      add(new T.SphereGeometry(radius,28,20),yellow,0,-L,0)
      drum(ink,.443,.14,0,-L,0)
      for(const s of [-1,1]){
        drum(white,.436,.025,0,-L+s*.086,0)
        drum(blue,.192,.048,0,-L+s*.395,0)
      }
    })
    const mark=bake(({add,box})=>{
      add(new T.RingGeometry(.399,.442,40),white,0,0,0,0,-PI/2)
      for(const s of [-1,1])box(white,.16,.005,.052,.523,0,s*.048,0,0,s*.69)
    })
    const pos=new T.Vector3()
    const gates=bobs.map(b=>{
      const frame=new T.Group();root.add(frame)
      frame.rotation.y=-p.heading*rad;frame.position.set(0,H,b.z)
      mesh(frame,pivot,coat()).castShadow=true
      const arm=mesh(frame,sling,coat())
      arm.name='Padded bob';arm.castShadow=true
      // Fade only a foreground weight very close to the chase camera.
      arm.material.transparent=true
      arm.onBeforeRender=(renderer,scene,camera)=>{
        pos.set(0,-L,0).applyMatrix4(arm.matrixWorld)
        const opacity=.13+.87*clamp((camera.position.distanceTo(pos)-.75)/1.3)
        arm.material.opacity=opacity;arm.material.depthWrite=opacity>.99
      }
      const cue=mesh(frame,mark,new T.MeshBasicMaterial())
      cue.position.y=.019-H
      return {arm,cue}
    })
    function show(state){
      gates.forEach(({arm,cue},i)=>{
        const a=state[3*i],w=state[3*i+1],age=state[3*i+2]
        arm.rotation.z=a
        arm.material.emissive.setHex(0xff4e0b).multiplyScalar(clamp(1-age/.25))
        cue.position.x=L*sin(a)
        cue.rotation.y=w<0?PI:0
        const crossing=abs(cue.position.x)<.64||a*w<0&&abs(a)<.35*abs(w)
        cue.material.color.setHex(!p.mass?metal:age<.24?0xff6449:crossing?yellow:0x66cded)
      })
    }
    function dispose(){
      scene.remove(root)
      const resources=new Set()
      root.traverse(n=>{if(n.isMesh){resources.add(n.geometry);resources.add(n.material)}})
      for(const r of resources)r.dispose()
    }
    return {show,dispose}
  }
}
