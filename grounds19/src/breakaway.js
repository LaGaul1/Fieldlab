// Fieldlab 17 · Load-triggered trap deck, local metres. Each of the two
// feet contributes the estimated load at its previous contact centroid.
// The threshold latches once, so running off a tile cannot cancel release.
STATIONS.drop={name:'Breakaway',controls:[
  ['weak','Weak tiles',0,100,1,82,'%'],
  ['threshold','Trip load',1,100,1,34,'%'],
  ['delay','Release delay',0,800,5,60,'ms'],
  ['depth','Drop depth',.05,.85,.01,.21,'m'],
  ['reset','Reset delay',.1,6,.1,1.4,'s'],
  ['gap','Panel gap',0,.38,.01,.04,'m'],
  ['grip','Panel grip',.05,2,.01,.95,'μ']
]}
function createBreakaway(scene,params={},seed=2048){
  const {min,max,abs,floor,sqrt}=Math,p={}
  for(const [key,,lo,hi,,value] of STATIONS.drop.controls){
    const v=Number(params[key]??value)
    p[key]=Number.isFinite(v)?min(hi,max(lo,v)):value
  }
  const n=96,half=(1-p.gap)/2,bed=-p.depth-.15,delay=p.delay*.001
  // Spring-assisted descent with a hard stop and a slower eased hydraulic return.
  const fall=sqrt(2*p.depth/25),rise=.15+p.depth/.95,end=delay+fall+p.reset+rise
  const panels=Array.from({length:n},(_,i)=>({
    x:i%6-2.5,z:5.5-floor(i/6),id:-1101-i,weak:false,age:-1,y:0,load:0
  }))
  let random=seed>>>0
  const order=panels.slice()
  for(let i=n-1;i>0;i--){
    random=(Math.imul(random,1664525)+1013904223)>>>0
    const j=floor((i+1)*random/4294967296)
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  // Keep each seed's weakness ranking stable while sweeping density.
  for(let i=0;i<Math.round(n*p.weak/100);i++)order[i].weak=true
  const moving=new Set()
  function locate(x,z){
    if(!(x>=-3&&x<=3&&z>=-10&&z<=6))return -2
    const i=min(5,floor(x+3))+6*min(15,floor(6-z)),d=panels[i]
    return abs(x-d.x)>half+1e-9||abs(z-d.z)>half+1e-9?-1:i
  }
  function level(t){
    if(t<=delay)return 0
    if(t<delay+fall)return -12.5*(t-delay)**2
    const u=min(1,max(0,(end-t)/rise))
    return -p.depth*u*u*(3-2*u)
  }
  function sample(x,z){
    const i=locate(x,z),d=panels[i]
    return {y:d?d.y:i===-1?bed:0,gx:0,gz:0,mu:d?p.grip:.95,id:d?d.id:0,vx:0,vz:0}
  }
  function step(h=1/120,actor){
    const out={drops:0,restores:0,lossL:0,lossR:0,active:0,armed:0,dropId:0}
    const feet=actor?.feet
    function contact(f){
      if(!f?.planted||actor.air||!(f.load>0))return
      const d=panels[locate(f.x,f.z)]
      if(!d?.weak||abs(f.y-d.y)>.033)return
      d.load+=min(1,f.load)
      return d
    }
    const left=contact(feet?.[0]),right=contact(feet?.[1])
    for(const d of [left,right]){
      if(!d)continue
      if(d.age<0&&100*d.load+1e-8>=p.threshold)moving.add(d)
      d.load=0
    }
    for(const d of moving){
      const t=d.age
      d.age=t<0?0:t+h
      if(t<delay&&d.age+1e-9>=delay){
        d.age=max(delay,d.age)
        out.drops++;out.dropId=d.id
        if(left===d)out.lossL=1
        if(right===d)out.lossR=1
      }
      if(d.age>=end-1e-9){
        d.age=-1;moving.delete(d);out.restores++
      }else if(d.age<delay)out.armed++
      else out.active++
      d.y=level(d.age)
    }
    return out
  }
  // Sparse age pairs suffice to reconstruct visual state in either direction.
  function snapshot(){
    const a=[]
    for(const d of moving)a.push(-1101-d.id,d.age)
    return a
  }
  const graphics=scene?drawDeck():null
  function show(state){graphics?.update(state??snapshot())}
  function dispose(){graphics?.dispose()}
  show()
  return {sample,step,snapshot,show,dispose}

  function drawDeck(){
    const T=THREE,root=new T.Group(),matrix=new T.Matrix4(),tint=new T.Color()
    root.name='Breakaway pistons';scene.add(root)
    const bedMesh=new T.Mesh(new T.BoxGeometry(6,.08,16),
      new T.MeshStandardMaterial({color:0x192c34,roughness:.84}))
    bedMesh.position.set(0,bed-.04,-2)
    bedMesh.receiveShadow=true;root.add(bedMesh)
    function batch(name,lit,build){
      const verts=[],colors=[]
      function tri(a,b,c,color){
        verts.push(...a,...b,...c)
        const ink=new T.Color(color)
        for(let i=0;i<3;i++)colors.push(ink.r,ink.g,ink.b)
      }
      function quad(a,b,c,d,color){tri(a,b,c,color);tri(c,d,a,color)}
      function rect(x0,x1,z0,z1,h,color){
        quad([x0,h,z1],[x1,h,z1],[x1,h,z0],[x0,h,z0],color)
      }
      function ring(r1,r2,y1,y2,color,count=12){
        const p=(r,y,i)=>[r*Math.cos(i*2*Math.PI/count),y,r*Math.sin(i*2*Math.PI/count)]
        for(let i=0;i<count;i++){
          const ink=Array.isArray(color)?color[i%color.length]:color
          quad(p(r1,y1,i),p(r1,y1,i+1),p(r2,y2,i+1),p(r2,y2,i),ink)
        }
      }
      build(tri,quad,rect,ring)
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.computeVertexNormals()
      const mat=lit?new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.19,side:T.DoubleSide})
        :new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
      const mesh=new T.InstancedMesh(g,mat,n)
      mesh.castShadow=mesh.receiveShadow=lit;mesh.name=name;mesh.frustumCulled=false
      root.add(mesh)
      return mesh
    }
    // Plungers extend below the plate with a flanged foot against the tray.
    const stem=batch('Pressure struts',true,(_,q,r,ring)=>{
      ring(.34,.34,0,.25,0x304356)
      ring(.34,.27,.25,.32,0x748e9a)
      ring(.27,.27,.32,.51,0x1b494e)
      ring(.27,.21,.51,.55,0x9db3b4)
      ring(.21,.21,.55,1,0xa1c7ce)
      ring(.345,.345,.09,.16,0xffaf37)
    })
    const steel=0x395462,jet=0x122b34,silver=0xacc5c8
    const panel=batch('Lift frames',true,(tri,q,r,ring)=>{
      r(-1,1,-1,1,-.007,steel);r(-.93,.93,-.93,.93,-.006,jet)
      const corners=[[-1,1],[1,1],[1,-1],[-1,-1]]
      for(let i=0;i<4;i++){
        const [x,z]=corners[i],[a,b]=corners[(i+1)%4]
        const edge=(bottom,top,c)=>q([x,bottom,z],[a,bottom,b],[a,top,b],[x,top,z],c)
        edge(-.135,-.074,jet);edge(-.074,-.025,steel);edge(-.025,-.007,silver)
        r(x*.83-.072,x*.83+.072,z*.83-.072,z*.83+.072,.0005,silver)
        r(x*.83-.028,x*.83+.028,z*.83-.028,z*.83+.028,.0015,jet)
      }
      for(const side of [-1,1]){
        r(.853*side-.034,.853*side+.034,-.63,.63,-.002,steel)
        for(let j=-2;j<=2;j++){
          const a=j*.18
          r(side*.853-.037,side*.853+.037,a-.027,a+.027,-.001,silver)
        }
      }
    })
    const face=batch('Emerald pressure glass',true,(tri,q,r,ring)=>{
      const v=[[-.765,-.003,.765],[.765,-.003,.765],[.765,-.003,-.765],[-.765,-.003,-.765]]
      for(let i=0;i<4;i++)tri(v[i],v[(i+1)%4],[0,-.003,0],[0x8cacb7,0x769c9f,0xd0ebef,0x99b6cc][i])
      for(const a of [-.6,-.3,0,.3,.6]){
        r(-.747,.747,a-.006,a+.006,-.002,0x557c86)
        r(a-.006,a+.006,-.746,.746,-.0015,0x557c86)
      }
      ring(.545,.475,-.001,.001,0xdeeced,8)
      ring(.475,.365,.001,.001,0x547d8c,8)
      ring(.365,0,.001,.001,0x304f60,8)
    })
    const lamps=batch('Release warnings',false,(tri,q,r)=>{
      for(const s of [-1,1]){
        for(let j=-2;j<=2;j++){
          const x=.26*j
          r(x-.115,x+.115,.847*s-.036,.847*s+.036,.002,0xffffff)
        }
        for(const offset of [-.13,.06])
          q([0,.0025,offset+.18],[s*.22,.0025,offset+.045],[s*.22,.0025,offset-.06],[0,.0025,offset+.065],0xffffff)
      }
    })
    const age=new Float64Array(n)
    const mint=new T.Color(0x54ffbb),amber=new T.Color(0xffc03f),red=new T.Color(0xff5931)
    const steelGlass=new T.Color(0x74909b),emerald=new T.Color(0x24d79a)
    const off=new T.Color(0x566977),returning=new T.Color(0x7bd9ee)
    function update(state){
      age.fill(-1)
      for(let i=0;i<state.length;i+=2)age[state[i]]=state[i+1]
      for(let i=0;i<n;i++){
        const d=panels[i],t=age[i],y=level(t)
        matrix.makeScale(half,1,half).setPosition(d.x,y,d.z)
        panel.setMatrixAt(i,matrix);face.setMatrixAt(i,matrix);lamps.setMatrixAt(i,matrix)
        matrix.makeScale(half,y-.12-bed,half).setPosition(d.x,bed,d.z)
        stem.setMatrixAt(i,matrix)
        const ready=t<0,warning=t>=0&&t<delay,returningNow=t>end-rise
        const progress=warning?t/delay:1
        if(ready)tint.copy(d.weak?mint:off)
        else if(warning)tint.copy(amber).lerp(red,progress)
        else tint.copy(returningNow?returning:red)
        lamps.setColorAt(i,tint)
        if(ready)tint.copy(d.weak?emerald:steelGlass)
        else if(warning)tint.copy(amber).lerp(red,progress)
        else tint.copy(returningNow?returning:red).multiplyScalar(.5)
        face.setColorAt(i,tint)
      }
      for(const m of [panel,face,stem,lamps]){
        m.instanceMatrix.needsUpdate=true
        if(m.instanceColor)m.instanceColor.needsUpdate=true
      }
    }
    function dispose(){
      for(const child of root.children){if(child.isInstancedMesh)child.dispose();child.material.dispose();child.geometry.dispose()}
      scene.remove(root)
    }
    return {update,dispose}
  }
}
