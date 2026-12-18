// Chaos deck. Sample and render the same analytical motion, including on seeks.
// Each lift head carries a reversible belt. Shear transforms keep every top
// corner within its own vertical shaft irrespective of tilt and stroke.
STATIONS.chaos={name:'Chaos deck',controls:[
  ['heave','Piston stroke',0,.95,.01,.27,'m'],
  ['rate','Cycle rate',0,2.5,.05,.65,'Hz'],
  ['tilt','Max tilt',0,32,1,7,'°'],
  ['belt','Belt speed',0,8,.1,1.7,'m/s'],
  ['grip','Grip variation',0,100,1,90,'%'],
  ['gap','Shaft gap',0,.55,.01,.04,'m'],
  ['shock','Shock impulse',0,5,.1,1.2,'m/s']
]}

function createChaos(scene,params={},seed=1){
  const {abs,cos,sin,min,max,tan,floor,PI}=Math,turn=2*PI,p={}
  for(const [key,,lo,hi,,value] of STATIONS.chaos.controls){
    const v=Number(params[key]??value)
    p[key]=Number.isFinite(v)?min(hi,max(lo,v)):value
  }
  const dx=1.2,dz=1,halfX=(dx-p.gap)*.5,halfZ=(dz-p.gap)*.5
  // Keep the tray under the lowest possible plate corner. Opening the
  // shafts exposes a deeper pit, while small gaps cannot swallow the root.
  const angle=tan(p.tilt*PI/180)
  const under=-max(.18+p.gap*.70,.225*p.heave+angle*Math.hypot(halfX,halfZ)+.01)
  let rng=seed>>>0,time=0
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)
  const shockPhase=.17+rand()*.75
  const pads=Array.from({length:80},(_,i)=>{
    const row=floor(i/5),col=i%5
    const axis=rand()<.56,sign=rand()<.5?-1:1,dir=turn*rand()
    return {id:-801-i,x:(col-2)*dx,z:5.5-row,
      ux:axis?sign:0,uz:axis?0:sign,
      a:axis?halfX:halfZ,b:axis?halfZ:halfX,
      freq:p.rate*(.67+rand()*.33)*turn,
      phase:turn*rand(),twist:turn*rand(),lean:turn*rand(),
      pushX:cos(dir),pushZ:sin(dir)}
  })
  // Belt translation is the exact integral of its changing signed velocity.
  function motion(d,t){
    const a=d.freq*t+d.phase,phase=a*.74+d.twist,spin=a*.49+d.lean
    const amp=p.heave*.5,theta=a*.41+d.lean
    const slope=angle*sin(phase),sc=cos(spin),ss=sin(spin)
    const belt=p.belt*cos(theta)
    const offset=d.freq?p.belt*(sin(theta)-sin(d.phase*.41+d.lean))/(d.freq*.41):belt*t
    const tiltRate=angle*.74*d.freq*cos(phase),swing=.49*d.freq*slope
    return {
      y:amp*(.55+.84*sin(a)+.16*sin(2*a+d.twist)),
      lift:amp*d.freq*(.84*cos(a)+.32*cos(2*a+d.twist)),
      gx:slope*sc,gz:slope*ss,rx:tiltRate*sc-swing*ss,rz:tiltRate*ss+swing*sc,
      mu:.95+.0092*p.grip*sin(a*.68+d.lean),belt,offset
    }
  }
  // Resolve each panel only on its first query in a tick. Idle sections
  // can advance their clocks without evaluating any of the 80 motors.
  const live=[],times=[]
  function current(i){
    if(times[i]!==time){live[i]=motion(pads[i],time);times[i]=time}
    return live[i]
  }
  function locate(x,z){
    if(x< -3||x>3||z< -10||z>6)return -2
    const i=min(4,floor((x+3)/dx))+5*min(15,floor(6-z)),d=pads[i]
    return abs(x-d.x)>halfX+1e-10||abs(z-d.z)>halfZ+1e-10?-1:i
  }
  function sample(x,z){
    const i=locate(x,z)
    if(i<0)return {y:i===-1?under:0,gx:0,gz:0,mu:.95,id:0,vx:0,vz:0}
    const d=pads[i],m=current(i)
    return {y:m.y+m.gx*(x-d.x)+m.gz*(z-d.z),gx:m.gx,gz:m.gz,mu:m.mu,id:d.id,
            vx:d.ux*m.belt,vz:d.uz*m.belt}
  }
  // A shared, visible surge occurs once every 1.45 base cycles. The plate under
  // the root determines the lateral impulse direction. It cannot strike in air.
  const clock=t=>t*p.rate/1.45+shockPhase
  function step(h=1/120,actor){
    const last=floor(clock(time))
    time+=h
    const out={ax:0,az:0,ix:0,iy:0,iz:0,plate:0,lift:0,belt:0}
    if(!actor)return out
    const i=locate(actor.x,actor.z)
    if(i<0)return out
    const d=pads[i],m=current(i),x=actor.x-d.x,z=actor.z-d.z
    out.plate=d.id;out.belt=m.belt;out.lift=m.lift+m.rx*x+m.rz*z
    if(!actor.air&&p.shock&&floor(clock(time))!==last&&abs(actor.y-(m.y+m.gx*x+m.gz*z))<.29){
      out.ix=d.pushX*p.shock;out.iz=d.pushZ*p.shock
    }
    return out
  }
  const graphics=scene?makeGraphics():null
  function show(state){graphics?.update(state?.[0]??time)}
  function dispose(){graphics?.dispose()}
  show()
  return {sample,step,snapshot:()=>[time],show,dispose}

  function makeGraphics(){
    const T=THREE,group=new T.Group(),matrix=new T.Matrix4()
    group.name='Chaos lifts';scene.add(group)
    const steel=0x3d495b,black=0x172232,edge=0x8091a7,brass=0xffba25
    const bed=new T.Mesh(new T.BoxGeometry(6,.06,16),new T.MeshStandardMaterial({color:0x171226}))
    bed.position.set(0,under-.03,-2);bed.receiveShadow=true;group.add(bed)
    // A unit piston points in local +X. Instance matrices remap the axis,
    // width and length to the seeded belt direction and panel gradients.
    function instances(name,count,lit,draw){
      const xyz=[],rgb=[]
      function quad(a,b,c,d,color){
        const ink=new T.Color(color)
        for(const q of [a,b,c,c,d,a]){xyz.push(...q);rgb.push(ink.r,ink.g,ink.b)}
      }
      function rect(x0,x1,z0,z1,h,col){
        quad([x0,h,z1],[x1,h,z1],[x1,h,z0],[x0,h,z0],col)
      }
      draw(quad,rect)
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      g.computeVertexNormals()
      const mat=lit?new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.12}):
        new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
      const mesh=new T.InstancedMesh(g,mat,count)
      mesh.name=name;mesh.castShadow=mesh.receiveShadow=lit;mesh.frustumCulled=false
      group.add(mesh)
      return mesh
    }
    const body=instances('Hydraulic plates',pads.length,true,(q,r)=>{
      r(-1,1,-1,1,0,steel)
      r(-.955,.955,-.935,.935,.001,black)
      r(-.90,.90,-.66,.66,.002,0x465164)
      for(let i=0;i<10;i++){
        const x=-.9+.18*i
        r(x,x+.012,-.66,.66,.003,0x293142)
      }
      for(const s of [-1,1]){
        r(-.89,.89,s*.855-.028,s*.855+.028,.002,edge)
        for(const x of [-.82,.82])r(x-.07,x+.07,s*.765-.05,s*.765+.05,.003,brass)
        for(let i=0;i<4;i++){
          const z=-.76+.39*i
          r(.95*s-.018,.95*s+.018,z,z+.31,.003,edge)
        }
      }
      const corners=[[-1,1],[1,1],[1,-1],[-1,-1]]
      for(let i=0;i<4;i++){
        const [x,z]=corners[i],[a,b]=corners[(i+1)%4]
        function side(h0,h1,c){q([x,h0,z],[a,h0,b],[a,h1,b],[x,h1,z],c)}
        side(-2.1,-.19,black);side(-.19,-.103,steel)
        side(-.103,-.039,0xb43af4);side(-.039,0,edge)
      }
    })
    // Rim lamps track friction. Belt chevrons travel with the material.
    const rim=instances('Grip strips',pads.length,false,(_,r)=>{
      for(const s of [-1,1])r(-.67,.67,s*.761-.048,s*.761+.048,.004,0xffffff)
    })
    const arrow=instances('Belt chevrons',pads.length*3,false,(q)=>{
      for(const s of [-1,1]){
        const vertices=[[-.17,0,s*.46],[-.017,0,s*.46],[.18,0,0],[.022,0,0]]
        q(...(s===1?vertices:vertices.reverse()),0xffffff)
      }
    })
    const violet=new T.Color(0xa958ff),magenta=new T.Color(0xff549e),gold=new T.Color(0xffdf61)
    const off=new T.Color(0x283144),white=new T.Color(0xfff5ec),tone=new T.Color()
    function update(t){
      const pulse=clock(t)%1,flash=p.shock&&p.rate?max(0,1-abs(pulse-Math.round(pulse))*19):0
      pads.forEach((d,i)=>{
        const m=motion(d,t),{ux,uz,a,b}=d
        const dy=m.gx*ux+m.gz*uz,cross=m.gz*ux-m.gx*uz
        function place(scale,offset,h){
          matrix.set(ux*a*scale,0,-uz*b,d.x+offset*ux,
            dy*a*scale,1,cross*b,m.y+dy*offset+h,
            uz*a*scale,0,ux*b,d.z+offset*uz,0,0,0,1)
        }
        place(1,0,0)
        body.setMatrixAt(i,matrix);rim.setMatrixAt(i,matrix)
        // Instanced shear leaves flat-shading normals unchanged. Emulate
        // the change in light from the top gradient on each moving piston.
        const light=1+.50*m.gx-.32*m.gz
        body.setColorAt(i,tone.setRGB(light,light,light))
        tone.copy(violet).lerp(magenta,min(1,m.mu/1.87)).lerp(gold,flash)
        rim.setColorAt(i,tone)
        const sign=m.belt<0?-1:1,phase=m.offset/(a*.6)
        for(let j=0;j<3;j++){
          const u=((phase-floor(phase))+j-1.5)*.6
          const fade=min(1,max(0,(.9-abs(u))*5))
          const power=min(1,abs(m.belt)*1.2)
          const w=sign*fade
          place(1,a*u,.004)
          matrix.scale(temp.set(w,1,w))
          arrow.setMatrixAt(3*i+j,matrix)
          tone.copy(off).lerp(m.mu<.9?violet:magenta,power).lerp(white,flash)
          arrow.setColorAt(3*i+j,tone)
        }
      })
      for(const o of [body,rim,arrow]){
        o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true
      }
    }
    const temp=new T.Vector3()
    function dispose(){
      for(const child of group.children){
        if(child.isInstancedMesh)child.dispose()
        child.geometry.dispose();child.material.dispose()
      }
      scene.remove(group)
    }
    return {update,dispose}
  }
}
