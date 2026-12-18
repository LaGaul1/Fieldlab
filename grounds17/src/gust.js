// Fieldlab 16 · Updraft. The clock is the only moving state. Rates are SI.
STATIONS.gust={name:'Updraft',controls:[
  ['lift','Peak lift',0,80,1,43,'m/s²'],
  ['interval','Pulse interval',.6,5,.05,2.15,'s'],
  ['duty','Pulse duration',15,100,1,62,'%'],
  ['height','Jet reach',1,8,.1,4.5,'m'],
  ['cross','Crosswind',-10,10,.5,0,'m/s²'],
  ['jitter','Turbulence',0,12,.5,2,'m/s²'],
  ['control','Air control',0,12,.1,4.2,'m/s²']
]}
function createGust(scene,params={},seed=2048){
  const {sin,cos,abs,max,min,floor,PI}=Math
  const p={}
  for(const [key,,lo,hi,,initial] of STATIONS.gust.controls){
    const v=Number(params[key]??initial)
    p[key]=Number.isFinite(v)?clamp(v,lo,hi):initial
  }
  let clock=0,s=seed>>>0
  const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
  const centers=[4.2,-2,-8.2]
  const phases=centers.map(()=>rand()*2*PI)
  const duty=p.duty/100, rate=1/p.interval
  // Envelope has short smooth attack/release and a steady core. Adjacent
  // banks pulse a third of a period apart so the approach cadence matters.
  function pulse(i,t){
    if(duty>=1)return 1
    const n=t*rate+i/3+.10
    const u=(n-floor(n))/duty
    return smooth(u*6)*smooth((1-u)*6)
  }
  function bankAt(z){
    for(let i=0;i<3;i++)if(abs(z-centers[i])<1.61)return i+1
    return 0
  }
  function sample(x,z){
    const id=abs(x)<=3?bankAt(z):0
    return {y:0,gx:0,gz:0,mu:.95,id:id?-800-id:0,vx:0,vz:0}
  }
  // A wind field rather than a launch impulse. The outer lip rolls off
  // smoothly and lift fades with height and upward speed. Each fan bank
  // shares one plenum, including at the seam between the two grates.
  function step(h,actor){
    clock+=h
    const empty={ax:0,ay:0,az:0,bank:0,pulse:0}
    if(!actor||abs(actor.x)>3||actor.z>6||actor.z< -10)return empty
    const {x,y,z,vy}=actor,bank=bankAt(z)
    const airControl=p.control
    if(!bank)return {...empty,airControl}
    const i=bank-1,power=pulse(i,clock),a=phases[i],t=clock
    const rim=smooth((1.61-abs(z-centers[i]))/.34)*smooth((3-abs(x))/.36)
    const flow=power*rim*smooth((1-y/p.height)/.68)
    const xNoise=.67*sin(t*6.13+a+z*.74)+.33*cos(t*13.1+x*1.37-a)
    const zNoise=.66*cos(t*4.48-a+x*.93)+.34*sin(t*17.49-z*1.74+a)
    // As the runner's vertical speed approaches the air speed, upward
    // acceleration vanishes. Gravity is added separately by the motor.
    const upperSpeed=13
    const ay=flow*p.lift*max(0,1-(max(0,vy||0)/upperSpeed)**2)
    return {ay,ax:flow*(p.cross+p.jitter*xNoise),az:flow*p.jitter*zNoise,airControl,bank,pulse:power}
  }
  const gfx=scene?gustGraphics(scene,centers,p,phases,pulse,rand):null
  const snapshot=()=>[clock]
  function show(state){gfx?.draw(state?.[0]??clock)}
  function dispose(){gfx?.dispose()}
  show()
  return {sample,step,show,dispose,snapshot}
}

// Six recessed impellers, a walkable guard and a translucent stream field.
// All meshes are local to the section so its owner can attach it anywhere.
function gustGraphics(scene,centers,p,phases,pulse,rand){
  const T=THREE,{PI,abs,sin,cos,max,min,sqrt}=Math,TAU=2*PI
  const root=new T.Group()
  root.name='Updraft · three twin impeller banks'
  scene.add(root)
  const dark=0x102333,voidInk=0x07131c,cyan=0x50fff4,body=0x315364,
    metal=0x7794a4,edge=0xabbfc2,amber=0xffbe35,teal=0x138889
  const geometry=new T.BufferGeometry()
  const xyz=[],colour=[]
  const tri=(a,b,c,tint)=>{
    xyz.push(...a,...b,...c)
    const {r,g,b:k}=new T.Color(tint)
    colour.push(r,g,k,r,g,k,r,g,k)
  }
  function quad(a,b,c,d,ink){tri(a,b,c,ink);tri(c,d,a,ink)}
  function tile(x,y,z,w,d,ink){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2
    quad([l,y,b],[r,y,b],[r,y,f],[l,y,f],ink)
  }
  function disc(x,y,z,r,ir,ink,n=48){
    const v=(i,d)=>[x+sin(i*TAU/n)*d,y,z+cos(i*TAU/n)*d]
    for(let j=0;j<n;j++)quad(v(j,ir),v(j,r),v(j+1,r),v(j+1,ir),ink)
  }
  const fans=[]
  for(let i=0;i<3;i++){
    const mid=centers[i]
    for(let sign of [-1,1]){
      const x=1.5*sign,at=(a,r,y)=>[x+r*sin(a),y,mid+r*cos(a)]
      fans.push([x,mid,sign,i])
      const outer=a=>at(a,1.5/max(abs(sin(a)),abs(cos(a))),0)
      for(let j=0;j<48;j++){
        const a=TAU*j/48,b=TAU*(j+1)/48
        quad(at(a,1.24,0),outer(a),outer(b),at(b,1.24,0),body)
        quad(at(a,1.24,-.48),at(a,1.24,0),at(b,1.24,0),at(b,1.24,-.48),dark)
        if(j%4===0){
          const [u,,v]=at(a,1.37,0)
          disc(u,.004,v,.033,0,edge,6)
          disc(u,.005,v,.016,0,dark,6)
        }
      }
      disc(x,-.48,mid,1.245,0,voidInk)
      disc(x,-.078,mid,.275,0,metal,24)
      disc(x,-.076,mid,.22,0,dark,24)
      disc(x,-.075,mid,.11,0,amber,16)
      disc(x,.001,mid,1.43,1.41,dark)
      disc(x,.001,mid,1.336,1.235,metal)
      disc(x,.002,mid,1.312,1.274,dark)
      disc(x,.002,mid,1.252,1.205,teal)
      for(let j=-8;j<=8;j++){
        const d=j*.14,len=2*sqrt(1.233**2-d*d)
        tile(x+d,0,mid,j%4?.019:.032,len,metal)
        if(j%2===0)tile(x,.0008,mid+d,len,.017,edge)
      }
      for(const s of [-1,1]){
        tile(x+1.473*s,.001,mid,.035,3,dark)
        for(const end of [-1,1]){
          tile(x,.001,mid+1.476*end,2.98,.036,dark)
          for(let k=0;k<4;k++){
            const f=x+s*(.83+k*.145),z=mid+1.407*end
            quad([f,.002,z],[f+.073*s,.002,z],[f+.19*s,.002,z-.156*end],
              [f+.117*s,.002,z-.156*end],amber)
          }
        }
      }
    }
  }
  // Grippy steel gaps between banks and chevrons leading into the vents.
  for(const [near,far] of [[6,5.7],[2.7,-.5],[-3.5,-6.7],[-9.7,-10]]){
    const length=near-far,m=(near+far)/2
    tile(0,0,m,6,length,metal)
    for(let s of [-1,1]){
      tile(s*2.8,.001,m,.3,length,body)
      tile(s*2.98,.002,m,.038,length,cyan)
      tile(s*1.37,.001,m,.015,length,body)
      for(let d=far+.08;d<near;d+=.24)tile(s*2.8,.002,d,.19,.072,edge)
      for(let k=0;k<3&&length>1;k++){
        const z=m+k*.46-.84
        quad([0,.002,z],[s*.57,.002,z+.28],[s*.57,.002,z+.44],[0,.002,z+.16],k===1?body:dark)
      }
    }
    tile(0,.001,near-.032,6,.04,amber)
    tile(0,.001,far+.032,6,.04,amber)
  }
  function bake(g){
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
    g.computeVertexNormals()
    xyz.length=colour.length=0
  }
  bake(geometry)
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.67,metalness:.19})
  const deck=new T.Mesh(geometry,material)
  deck.receiveShadow=true
  root.add(deck)
  // The bright edge on each blade keeps the rotational phase legible.
  for(let j=0;j<8;j++){
    const a=TAU*j/8
    const v=(r,b,y)=>[r*sin(a+b),y,r*cos(a+b)]
    quad(v(.22,0,-.22),v(1.17,.2,-.21),v(1.17,.45,-.15),v(.22,.57,-.14),teal)
    quad(v(.22,.57,-.14),v(1.17,.45,-.15),v(1.17,.5,-.14),v(.22,.6,-.14),edge)
    quad(v(1.07,.18,-.20),v(1.17,.2,-.2),v(1.17,.46,-.142),v(1.07,.46,-.142),cyan)
  }
  const turbine=new T.BufferGeometry()
  bake(turbine)
  const rotors=new T.InstancedMesh(turbine,material,6)
  rotors.frustumCulled=false;root.add(rotors)
  const dummy=new T.Object3D()
  // One dynamic mesh for lights, floating arrows and curved streaks.
  const streaks=fans.map(()=>Array.from({length:22},()=>[rand(),rand()*TAU,.35+rand()*.77,.8+rand()*.55,.009+rand()*.014]))
  const nMax=6*(48+22*4+4)*6
  const g=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(nMax*3),3),
    col=new T.BufferAttribute(new Float32Array(nMax*4),4)
  g.setAttribute('position',pos);g.setAttribute('color',col)
  const lights=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,side:T.DoubleSide,forceSinglePass:true}))
  lights.frustumCulled=false
  root.add(lights)
  let n=0,last=-1
  function light(v,alpha,hot){
    pos.setXYZ(n,v[0],v[1],v[2])
    col.setXYZW(n,hot,1,.96,alpha);n++
  }
  function strip(a,b,c,d,alpha,beta,hot=.11){
    light(a,alpha,hot);light(b,alpha,hot);light(c,beta,hot)
    light(c,beta,hot);light(d,beta,hot);light(a,alpha,hot)
  }
  function draw(t){
    if(t===last)return
    last=t;n=0
    for(let j=0;j<6;j++){
      const [x,z,s,i]=fans[j]
      const power=pulse(i,t),v=power*min(1,p.lift/30),a=phases[i]
      // Angle is analytic in time so dragging the replay bar is reversible.
      const angle=s*(t*(1.8+p.lift*.08)-.26*cos(t*TAU/p.interval+i*TAU/3))
      dummy.position.set(x,0,z)
      dummy.rotation.y=angle
      dummy.updateMatrix();rotors.setMatrixAt(j,dummy.matrix)
      for(let k=0;k<48;k++){
        const v0=(b,d)=>[x+d*sin(TAU*b/48),.004,z+d*cos(TAU*b/48)]
        const opacity=.18+v*.79
        strip(v0(k,1.27),v0(k,1.31),v0(k+.92,1.31),v0(k+.92,1.27),opacity,opacity)
      }
      if(v<.001)continue
      // Efflux curls around each rotor, bends with the crosswind and fades
      // toward its configured height. Long dashes leave the avatar visible.
      for(const [offset,phi,r,speed,w] of streaks[j]){
        const f=(offset+speed*t*(1.4+p.lift*.02)/sqrt(p.height))%1
        const point=(q,side)=>{
          const y=p.height*q
          const swirl=phi+s*(q*1.45+t*1.75)
          const radius=r*(1+.16*q)
          const dx=.025*y*(p.cross+p.jitter*sin(6.13*t+a+z*.74))
          const dz=.019*y*p.jitter*cos(t*4.48-a+x*.93)
          return [x+radius*cos(swirl)+dx+side*w,.02+y,z+radius*sin(swirl)+dz+side*w*.54]
        }
        for(let k=0;k<4;k++){
          const q=f-.04*k,b=max(0,q-.04)
          if(q<=0)break
          const fade=u=>v*(1-u*.72)*.77
          strip(point(q,-1),point(q,1),point(b,1),point(b,-1),
            fade(q)*sin(k*PI/4),fade(b)*sin((k+1)*PI/4),j%2?.44:.72)
        }
      }
      for(let k=0;k<2;k++){
        const q=(t*.87+k*.5+i/3)%1
        const y=.18+q*min(2.7,p.height)
        const u=2.57*s+y*.025*p.cross
        const bright=sin(PI*q)*v
        for(const side of [-1,1]){
          const d=side*.23
          strip([u,y+.15,z],[u+d,y-.03,z+d*.43],[u+d,y+.064,z+d*.43],
            [u,y+.244,z],bright,bright,.27)
        }
      }
    }
    pos.needsUpdate=col.needsUpdate=rotors.instanceMatrix.needsUpdate=true
    g.setDrawRange(0,n)
  }
  function dispose(){
    scene.remove(root)
    rotors.dispose();geometry.dispose();turbine.dispose();g.dispose()
    material.dispose();lights.material.dispose()
  }
  return {draw,dispose}
}
