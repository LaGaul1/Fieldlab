// Fieldlab 16 · Impact basin. All positions are local to the section.
// A penetrable waterline sits over a smooth, load-bearing bed. Motion uses
// immersion-dependent drag, reduced drive and the player's existing grip model.
STATIONS.mud={name:'Mud pit',controls:[
  ['depth','Mud depth',0,.38,.01,.16,'m'],
  ['grip','Bed grip',.05,1.8,.01,.72,'μ'],
  ['drag','Mud drag',0,5,.05,1.05,'/s'],
  ['count','Throwers',0,6,1,3,''],
  ['interval','Respawn time',.65,6,.05,2,'s'],
  ['scale','Object size',.4,2,.05,1,'×'],
  ['accel','Acceleration',4,55,1,22,'m/s²']
]}
function createPit(scene,params={},seed=1){
  const p={},T=THREE,{max,min,abs,cos,sin,hypot,sqrt}=Math
  for(const [id,,lo,hi,,initial] of STATIONS.mud.controls){
    const v=Number(params[id]??initial)
    p[id]=Number.isFinite(v)?clamp(v,lo,hi):initial
  }
  let rng=seed>>>0
  const rand=()=>((rng=Math.imul(1664525,rng)+1013904223>>>0)/4294967296)
  const inside=(x,z)=>z<=6&&z>=-10&&abs(x)<=3
  function bed(x,z){
    const t=clamp(min(6-z,z+10)/1.36)
    return -p.depth*t*t*(3-2*t)*(.94+.043*sin(2.3*x+z)*cos(1.78*z-x)+.017*sin(4*x-z))
  }
  function sample(x,z){
    if(!inside(x,z))return {y:0,gx:0,gz:0,mu:.95,id:0,vx:0,vz:0}
    const e=.001
    return {y:bed(x,z),gx:(bed(x+e,z)-bed(x-e,z))/(2*e),gz:(bed(x,z+e)-bed(x,z-e))/(2*e),
            mu:p.grip,id:-801,vx:0,vz:0}
  }
  // Collision dimensions at scale 1. Box uses a local OBB, ball a sphere,
  // baton a capsule and dumbbell a composite shaft with weighted end caps.
  const ports=[4.4,1.2,-2,-5.2,-8.4], count=Math.round(p.count)
  const shapeOffset=Math.floor(rand()*4), side0=rand()<.5?1:-1
  const slots=Array.from({length:count},(_,i)=>({delay:.06+i*p.interval/count,body:null}))
  const visual=scene?makePitGraphics(scene,bed,p,ports,count):null
  let time=0,number=0,bursts=[],stride=0,wasAir=false
  function spawn(a){
    const side=(number%2===0?1:-1)*side0,kind=(number+shapeOffset)%4
    const pos=V(3.16*side,1.15,ports.reduce((u,v)=>abs(v-a.z)<abs(u-a.z)?v:u))
    const scale=p.scale*(.74+.47*rand())
    const mass=[9,13,7,11][kind]*scale**2
    const fuzz=(rand()-.5)*.25
    let t=.4,dx,dz
    // One prediction at launch. A change of course can evade the throw.
    for(let k=0;k<6;k++){
      dx=clamp(a.x+a.vx*t*.78,-2.7,2.7)-pos.x
      dz=clamp(a.z+a.vz*t*.9+fuzz,-9.7,5.7)-pos.z
      t=(sqrt(4+2*p.accel*hypot(dx,dz))-2)/p.accel
    }
    const target=.55+.89*rand()+bed(pos.x+dx,pos.z+dz)
    const dir=V(dx,0,dz).normalize()
    const vel=dir.clone().multiplyScalar(2)
    vel.y=(target-pos.y)/t+.5*9.81*t
    const accel=dir.multiplyScalar(p.accel)
    accel.y=-9.81
    const axis=V(rand()-.5,rand()-.5,rand()-.5).normalize()
    number++
    return {kind,pos,scale,vel,accel,age:0,mass,axis,spin:(4+rand()*7)/scale,rot:new T.Quaternion(),
      targetX:pos.x+dx,targetZ:pos.z+dz,arrival:t,hit:false}
  }
  const chain=[[.17,.19],[.41,.19],[.65,.18],[.89,.21],[1.15,.21],[1.38,.235],[1.6,.145]]
  function collide(b,a,fx,strongest){
    if(!a.body&&(abs(b.pos.x-a.x)>1.55||abs(b.pos.z-a.z)>1.55))return strongest
    const q=b.rot.clone().invert(),scale=b.scale
    let best=-Infinity,normal,contact
    // Use the current pose during a fall. All body samples and all parts of
    // the projectile compete for one contact, even on overlapping joints.
    for(const part of a.body||chain){
      const x=a.body?part.x:a.x,y=a.body?part.y:a.y+part[0],z=a.body?part.z:a.z
      const radius=a.body?part.r:part[1]
      const local=V(x-b.pos.x,y-b.pos.y,z-b.pos.z).applyQuaternion(q).divideScalar(scale)
      const test=(x,y,z,r)=>{
        const delta=V(local.x-x,local.y-y,local.z-z),d=delta.length()
        const overlap=(r-d)*scale+radius
        if(overlap>best){best=overlap;normal=delta;contact=part}
      }
      if(b.kind===0)test(0,0,0,.234)
      if(b.kind===1)test(clamp(local.x,-.20,.20),clamp(local.y,-.20,.20),clamp(local.z,-.20,.20),0)
      if(b.kind===2)test(0,clamp(local.y,-.37,.37),0,.107)
      if(b.kind===3){
        test(0,clamp(local.y,-.31,.31),0,.059)
        for(const s of [-1,1])test(0,s*.31,0,.164)
      }
    }
    if(best<=0)return strongest
    if(normal.lengthSq()<1e-8)normal=b.vel.clone().normalize()
    else normal.normalize().applyQuaternion(b.rot)
    const nx=normal.x,ny=normal.y,nz=normal.z
    const relative=b.vel.clone().sub(V(a.vx,a.vy,a.vz))
    // Blend the impact normal with the incoming direction to approximate
    // tangential transfer from the soft bumper, then resolve one collision.
    const dir=normal.lerp(relative.clone().normalize(),.4).normalize()
    const closing=max(.15,relative.dot(dir))
    const delta=min(4,1.36*closing*b.mass/(75+b.mass))
    fx.ix+=dir.x*delta;fx.iz+=dir.z*delta
    fx.iy+=clamp(dir.y*delta,a.air?-.8:0,.8)
    fx.hits++;b.hit=true
    // Keep the original summed velocity change. If two throws connect in
    // one tick, use the larger impact's surface point for the handoff.
    if(delta>strongest){
      const radius=a.body?contact.r:contact[1]
      fx.hitX=(a.body?contact.x:a.x)-nx*radius
      fx.hitY=(a.body?contact.y:a.y+contact[0])-ny*radius
      fx.hitZ=(a.body?contact.z:a.z)-nz*radius
      if(typeof contact.part==='string')fx.hitPart=contact.part
      else delete fx.hitPart
    }
    b.vel.addScaledVector(dir,-delta*75/b.mass)
    b.accel.set(0,-9.81,0)
    b.pos.addScaledVector(normal,-best)
    b.spin*=-1.25
    burst(b.pos.x,b.pos.y,b.pos.z,2)
    return max(strongest,delta)
  }
  function burst(x,y,z,kind){
    if(bursts.length>=12)bursts.shift()
    bursts.push([time,x,y,z,kind])
  }
  function step(h=1/120,a){
    time+=h
    const fx={drag:0,speedScale:1,ix:0,iy:0,iz:0,hits:0,shots:0,depth:0,active:0}
    const here=a&&inside(a.x,a.z)
    bursts=bursts.filter(([stamp])=>time-stamp<.65)
    if(here){
      const depth=fx.depth=clamp(-max(a.y,bed(a.x,a.z)),0,p.depth)
      if(!a.air){
        const w=depth/.16
        fx.drag=p.drag*w
        fx.speedScale=1/(1+.29*w)
        stride+=hypot(a.vx,a.vz)*h
        if(depth>.01&&(wasAir||stride>.42)){
          burst(a.x,0,a.z,wasAir?1:0);stride=0
        }
      }
      wasAir=a.air
    }else{stride=0;wasAir=false}
    let strongest=0
    for(const s of slots){
      if(here)s.delay-=h
      // The minimum cadence cannot recycle a slow object before it
      // reaches its planned intercept. A hit releases that slot early.
      if(s.delay<=1e-8&&here&&(!s.body||s.body.hit||s.body.age>=s.body.arrival)){
        s.delay=max(-h,s.delay)
        s.body=spawn(a);fx.shots++;s.delay+=p.interval
      }
      const b=s.body
      if(!b)continue
      b.age+=h
      b.pos.addScaledVector(b.vel,h).addScaledVector(b.accel,.5*h*h)
      b.vel.addScaledVector(b.accel,h)
      b.rot.multiply(new T.Quaternion().setFromAxisAngle(b.axis,b.spin*h))
      if((here||a?.body)&&!b.hit)strongest=collide(b,a,fx,strongest)
      if(b.pos.y<=.08*b.scale||b.pos.z>6||b.pos.z< -10||abs(b.pos.x)>3.55||b.age>2.3){
        if(b.pos.y<=.08*b.scale&&inside(b.pos.x,b.pos.z))burst(b.pos.x,0,b.pos.z,1)
        s.body=null
      }else fx.active++
    }
    const mag=hypot(fx.ix,fx.iz)
    if(mag>5){fx.ix*=5/mag;fx.iz*=5/mag}
    fx.iy=clamp(fx.iy,-.8,.8)
    return fx
  }
  // Each slot stores 13 numbers plus a trailing list of five-number bursts.
  function snapshot(){
    const out=[time]
    for(const {body:b} of slots){
      if(b)out.push(b.kind,b.scale,...b.pos.toArray(),...b.rot.toArray(),b.targetX,b.targetZ,b.hit?-1:b.arrival-b.age,b.age)
      else out.push(-1,0,0,0,0,0,0,0,0,0,0,0,0)
    }
    for(const event of bursts)out.push(...event)
    return out
  }
  return {sample,step,snapshot,show(state){visual?.show(state||snapshot())},dispose(){visual?.dispose()}}
}

function makePitGraphics(scene,bed,p,ports,count){
  const T=THREE,{cos,sin,min,max,PI}=Math,root=new T.Group()
  scene.add(root);root.name='Impact basin'
  function mesh(g,mat,parent=root){
    const node=new T.Mesh(g,mat)
    node.receiveShadow=true;parent.add(node);return node
  }
  // Analytic bed with a wet reflective layer. Each is a continuous height
  // field, so shallow and deep presets share the same flush transition.
  for(const top of [false,true]){
    if(top&&!p.depth)continue
    const g=new T.PlaneGeometry(6,16,44,116)
    g.rotateX(-PI/2);g.translate(0,0,-2)
    const a=g.attributes.position,colors=[]
    for(let j=0;j<a.count;j++){
      const x=a.getX(j),z=a.getZ(j),y=bed(x,z)
      const k=sin(3.5*x+2.5*z+sin(4*z+x))+cos(7*x-2*z)+.5*sin(20*x+10*z)
      a.setY(j,top?.003+min(-y*.24,.018)*(.37*k-.5):y)
      const tint=new T.Color(top?0x845037:0x513022)
      tint.multiplyScalar(.94+.073*k+.11*sin(17*x+8.5*z)*sin(25*z))
      if(top&&k>2.15)tint.lerp(new T.Color(0xe5b875),.42)
      colors.push(tint.r,tint.g,tint.b)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
    const water=mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:top?.21:.93,
      metalness:top?.13:0,transparent:top,opacity:top?.82:1,depthWrite:!top,side:T.DoubleSide}))
    water.name=top?'Silt':'Submerged bed'
  }
  const ink=0x192735,rim=0x5b7283,red=0xf24323,amber=0xffb433,ivory=0xf5efe1
  // Bake static launcher housings and each throwable into colored meshes.
  function solid(draw,parent=root){
    const verts=[],colors=[],normals=[]
    function add(geo,color,x=0,y=0,z=0,rz=0,rx=0){
      geo.rotateZ(rz);geo.rotateX(rx);geo.translate(x,y,z)
      const g=geo.index?geo.toNonIndexed():geo
      verts.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array)
      const c=new T.Color(color)
      for(let k=0;k<g.attributes.position.count;k++)colors.push(c.r,c.g,c.b)
      if(g!==geo)g.dispose()
      geo.dispose()
    }
    const box=(c,w,h,d,x,y,z)=>add(new T.BoxGeometry(w,h,d),c,x,y,z)
    const ball=(c,r,y=0)=>add(new T.SphereGeometry(r,16,10),c,0,y,0)
    const tube=(c,r,h,y)=>add(new T.CylinderGeometry(r,r,h,16),c,0,y,0)
    draw({add,box,ball,tube})
    const g=new T.BufferGeometry()
    for(const [a,b] of [['position',verts],['normal',normals],['color',colors]])g.setAttribute(a,new T.Float32BufferAttribute(b,3))
    const m=mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.14}),parent)
    m.castShadow=true;return m
  }
  solid(({add,box})=>{
    for(const s of [-1,1]){
      box(ink,.044,.42,16,s*3,-.16,-2)
      box(amber,.045,.052,16,s*3,.066,-2)
      if(!count)continue
      for(const z of ports){
        const x=3.53*s
        box(ink,.69,.12,.84,x,.06,z)
        box(rim,.45,.86,.58,x,.52,z)
        box(ink,.53,.36,.64,x,.57,z)
        box(red,.54,.078,.65,x,.52,z)
        box(red,.66,.76,.74,x,1.15,z)
        for(const [dx,r,h,c] of [[.13,.345,.65,ink],[.33,.35,.12,amber],[.405,.29,.095,rim],[.46,.245,.055,ink],[.482,.155,.03,red]]){
          add(new T.CylinderGeometry(r,r,h,12),c,x-s*dx,1.15,z,PI/2)
        }
        box(ink,.39,.064,.32,x,1.558,z)
        box(amber,.29,.055,.19,x,1.604,z)
      }
    }
  })
  function build(kind){
    return solid(({ball,tube,box,add})=>{
      if(kind===0){
        ball(0xff4625,.234)
        tube(ink,.237,.065,0)
        tube(ivory,.233,.018,.051)
        tube(ivory,.233,.018,-.051)
        for(const s of [-1,1])tube(ink,.097,.02,s*.218)
      }else if(kind===1){
        box(0xffb627,.39,.39,.39,0,0,0)
        for(const d of [-.127,.127]){
          box(ink,.403,.405,.048,0,0,d)
          box(ink,.048,.402,.406,d,0,0)
        }
        for(const v of [-1,1]){
          box(ivory,.107,.109,.014,0,0,.196*v)
          box(ivory,.014,.109,.107,.196*v,0,0)
        }
      }else if(kind===2){
        tube(0x08b9e3,.107,.74,0)
        for(const s of [-1,1]){
          ball(ink,.107,s*.37);tube(ink,.11,.11,.32*s)
          tube(ivory,.11,.044,s*.218)
        }
      }else{
        tube(rim,.059,.62,0);tube(ink,.063,.17,0)
        for(const s of [-1,1]){
          ball(0xd6375f,.164,s*.31);tube(ink,.17,.069,s*.31)
          tube(ivory,.161,.024,s*.365)
        }
      }
    })
  }
  const models=[0,1,2,3].map(build)
  for(const m of models)root.remove(m)
  const slots=Array.from({length:count},()=>{
    const parts=models.map(m=>{const clone=m.clone();clone.visible=false;root.add(clone);return clone})
    const target=mesh(new T.RingGeometry(.84,1,24),new T.MeshBasicMaterial({
      color:0xffcd69,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false}))
    target.rotation.x=-PI/2;target.visible=false;target.renderOrder=2
    return {target,parts}
  })
  const drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.26}),168)
  drops.frustumCulled=false;drops.count=0;root.add(drops)
  const ripples=new T.InstancedMesh(new T.RingGeometry(.94,1,30),new T.MeshBasicMaterial({
    color:0xd9a16a,side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.46}),12)
  ripples.frustumCulled=false;ripples.renderOrder=1;ripples.count=0;root.add(ripples)
  const dummy=new T.Object3D()
  function show(state){
    let k=1
    for(const {target,parts} of slots){
      const kind=state[k],size=state[k+1]
      parts.forEach((part,j)=>part.visible=j===kind)
      target.visible=false
      if(kind>=0){
        const model=parts[kind]
        model.position.fromArray(state,k+2)
        model.quaternion.fromArray(state,k+5)
        model.scale.setScalar(size)
        const eta=state[k+11]
        if(eta>0){
          target.visible=true;target.position.set(state[k+9],.022,state[k+10])
          target.scale.setScalar(.23+.3*eta)
          target.material.color.setHex(eta<.25?0xff5634:0xffcf4c)
        }
      }
      k+=13
    }
    let n=0,r=0
    while(k<state.length){
      const age=state[0]-state[k],x=state[k+1],y=state[k+2],z=state[k+3],type=state[k+4]
      k+=5
      if(type!==2){
        dummy.position.set(x,.021,z);dummy.rotation.set(-PI/2,0,0)
        dummy.scale.setScalar(.07+age*(type?1.35:.75));dummy.updateMatrix()
        ripples.setMatrixAt(r++,dummy.matrix)
      }
      for(let j=0;j<(type?14:6);j++){
        const angle=j*2.4+x*3+z
        const dist=(.52+.47*cos(j*3.38))*(age+.06)*(type?1.48:.95)
        const h=y+age*((type?2.2:1.24)+.68*cos(3.9*j))-4.905*age*age
        if(h<.01)continue
        const s=(type===2?.028:.022)*(1.1+.5*sin(j))*(1-age/.65)
        dummy.position.set(x+cos(angle)*dist,h,z+sin(angle)*dist)
        dummy.scale.set(s,s*1.58,s);dummy.rotation.set(angle,0,3*age)
        dummy.updateMatrix();drops.setMatrixAt(n,dummy.matrix)
        drops.setColorAt(n,new T.Color(type===2?(j%2?amber:ivory):j%2?0xa46331:0x66371e));n++
      }
    }
    drops.count=n;drops.instanceMatrix.needsUpdate=true
    if(drops.instanceColor)drops.instanceColor.needsUpdate=true
    ripples.count=r;ripples.instanceMatrix.needsUpdate=true
  }
  function dispose(){
    const all=new Set()
    for(const o of models){all.add(o.geometry);all.add(o.material)}
    root.traverse(o=>{
      if(o.isMesh){all.add(o.geometry);all.add(o.material)}
      if(o.isInstancedMesh)all.add(o)
    })
    for(const o of all)o.dispose()
    scene.remove(root)
  }
  return {show,dispose}
}
