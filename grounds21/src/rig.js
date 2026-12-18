// R21. Each rigid link has one merged enamel mesh and optionally one luminous mesh.
// The pose solver supplies body landmarks in metres. Link +Y points toward the
// proximal joint, +X is the wearer's right, -Z is the front.
function buildRunner(scene) {
  const T=THREE, vec=()=>new T.Vector3(), root=new T.Group()
  root.name='Fieldlab / R21'
  root.visible=false
  scene.add(root)
  const jet=0x102032, boot=0x182c40, rubber=0x0b1521, steel=0x526781,
    ice=0xf2efe0, ash=0xb5c3c4, orange=0xff5614, flare=0xff8a27,
    mint=0x6bfff0, visor=0x071528
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.18})
  const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  let bins
  function add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const b=bins[+(c===mint)], col=new T.Color(c)
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    const p=g.attributes.position.array,n=g.attributes.normal.array, off=b.p.length/3
    for(let i=0;i<p.length;i+=3) {
      b.p.push(p[i],p[i+1],p[i+2])
      b.n.push(n[i],n[i+1],n[i+2])
      b.c.push(col.r,col.g,col.b)
    }
    if(g.index) for(const i of g.index.array) b.i.push(off+i)
    else for(let i=0;i<p.length/3;i++) b.i.push(off+i)
    g.dispose()
  }
  function part(name,build) {
    const group=new T.Group()
    group.name=name
    bins=[0,1].map(()=>({p:[],n:[],c:[],i:[]}))
    build()
    bins.forEach((a,i)=>{
      if(!a.i.length) return
      const g=new T.BufferGeometry()
      for(const [k,arr] of [['position',a.p],['normal',a.n],['color',a.c]])
        g.setAttribute(k,new T.Float32BufferAttribute(arr,3))
      g.setIndex(a.i)
      const node=new T.Mesh(g,i?glow:paint)
      node.castShadow=!i
      node.receiveShadow=!i
      group.add(node)
    })
    root.add(group)
    return group
  }
  // Rounded polygon rings [elevation, lateral radius, depth radius, aft offset, lateral offset].
  function shell(c,rows,power=.75,count=16) {
    const g=new T.BufferGeometry(), pos=[],index=[]
    const curve=x=>Math.sign(x)*Math.abs(x)**power
    rows.forEach(([y,w,d,z=0,x=0],r)=>{
      for(let j=0;j<count;j++) {
        const angle=2*Math.PI*j/count
        pos.push(x+w*curve(Math.cos(angle)),y,z+d*curve(Math.sin(angle)))
        if(!r) continue
        const a=(r-1)*count+j,b=(r-1)*count+(j+1)%count
        index.push(a,a+count,b,b,a+count,b+count)
      }
    })
    // Separate cap vertices keep the flat ends independent from the bevel normals.
    for(const end of [0,1]) {
      const start=end*(rows.length-1)*count*3,base=pos.length/3
      pos.push(...pos.slice(start,start+3*count))
      for(let i=1;i<count-1;i++) index.push(base,base+i+end,base+i+1-end)
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(index)
    g.computeVertexNormals()
    add(g,c)
  }
  function box(c,w,h,d,x,y,z,roll=0,tilt=0) {
    add(new T.BoxGeometry(w,h,d),c,x,y,z,tilt,0,roll)
  }
  function round(c,w,h,d,x,y,z) {
    add(new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z)
  }
  function bearing(s,y,r,x,z=0) {
    for(const [c,radius,dx,depth] of [[rubber,1,0,.020],[steel,.78,.011,.01],
      [jet,.59,.017,.008],[ice,.25,.021,.004]])
      add(new T.CylinderGeometry(r*radius,r*radius,depth,16),c,(x+dx)*s,y,z,0,0,Math.PI/2)
  }
  function id(y,z) {
    // 21, read from the chase camera.
    for(const h of [-.044,0,.044])box(ice,.056,.015,.004,-.034,y+h,z)
    for(const s of [-1,1]){
      box(ice,.015,.029,.004,-.034+s*.0205,y+s*.022,z)
    }
    box(ice,.016,.102,.004,.035,y,z)
    box(ice,.032,.015,.004,.027,y+.044,z)
    box(ice,.051,.015,.004,.035,y-.044,z)
  }
  const body=part('Core',()=>{
    shell(jet,[[-.064,.093,.080],[-.016,.139,.093],[.057,.134,.100],[.134,.097,.077],[.28,.114,.088],[.459,.158,.106],[.51,.15,.091]])
    shell(boot,[[-.075,.06,.054],[-.028,.114,.092],[.028,.134,.100],[.06,.122,.090]],.62)
    for(let i=0;i<4;i++) {
      const y=.091+i*.046,r=.107+.006*Math.abs(i-1)
      shell(i===0?steel:boot,[[y-.019,r-.01,.079],[y-.012,r,.087],[y+.014,r,.090],[y+.020,r-.01,.082]])
    }
    box(rubber,.118,.050,.031,0,.092,.087)
    box(orange,.071,.020,.004,0,.092,.104)
    for(const s of [-1,1]){
      shell(orange,[[.002,.016,.053,0,s*.118],[.032,.028,.069,0,s*.116],[.079,.024,.068,0,s*.114],[.095,.014,.06,0,s*.103]])
      box(steel,.011,.126,.007,s*.051,.188,.084,-s*.08)
    }
    shell(ice,[[.23,.074,.078],[.277,.127,.099],[.344,.151,.113],[.436,.17,.111],[.497,.145,.089],[.506,.110,.082]],.78)
    shell(orange,[[.296,.145,.104],[.328,.17,.120],[.446,.193,.126],[.502,.171,.115],[.545,.117,.084],[.552,.086,.077]],.75)
    shell(boot,[[.282,.060,.008,.098],[.314,.093,.015,.114],[.456,.10,.02,.113],[.492,.073,.014,.109]],.45)
    box(jet,.151,.149,.014,0,.389,.130)
    id(.389,.139)
    box(mint,.076,.007,.006,0,.477,.126)
    for(const s of [-1,1]){
      box(ice,.024,.115,.015,s*.119,.403,-.104,s*.27,.06)
      box(jet,.044,.013,.016,s*.059,.450,-.119)
      box(boot,.007,.059,.017,s*.116,.395,.104,-s*.06)
    }
    box(rubber,.063,.057,.02,0,.42,-.124)
    box(mint,.044,.009,.004,0,.426,-.135)
    shell(rubber,[[.513,.098,.084],[.553,.10,.087],[.561,.092,.078]])
    shell(steel,[[.56,.078,.07],[.57,.076,.067]])
  })
  const neck=part('Neck',()=>{
    shell(boot,[[0,.062,.06],[.09,.055,.05],[.153,.067,.064]])
  })
  const helmet=part('Telemetry helmet',()=>{
    shell(jet,[[-.116,.053,.055,-.024],[-.088,.082,.098,-.016],[-.027,.103,.115],[.062,.088,.088],[.094,.065,.07]])
    shell(visor,[[-.066,.058,.069,-.050],[-.036,.091,.103,-.032],[.022,.105,.112,-.024],[.047,.103,.101,-.022]],.78)
    shell(ice,[[-.016,.10,.066,.046],[.026,.113,.109,.004],[.068,.107,.127,-.006],[.109,.084,.103],[.133,.047,.062],[.136,.023,.03]],.91)
    shell(orange,[[-.057,.055,.021,.084],[-.03,.087,.04,.078],[.041,.095,.052,.079],[.052,.077,.032,.094]])
    box(jet,.103,.029,.019,0,.002,.124)
    box(mint,.081,.008,.005,0,.003,.135)
    for(const s of [-1,1]){
      bearing(s,-.014,.043,.095,.008)
      box(mint,.057,.007,.005,.032*s,-.009,-.131,s*.08)
      box(orange,.018,.056,.022,.072*s,-.064,-.058,-s*.36)
    }
  })
  const limbs={}
  for(const side of ['L','R']) {
    const s=side==='L'?-1:1
    const thigh=part(side+' femur',()=>{
      round(rubber,.073,.076,.075,0,.42,0)
      shell(jet,[[.002,.053,.055],[.096,.068,.067],[.26,.076,.071],[.34,.073,.073],[.408,.067,.057]])
      shell(ice,[[.070,.058,.064],[.099,.072,.081,-.003],[.208,.084,.09,-.004],[.307,.089,.094],[.349,.074,.078]],.80)
      shell(orange,[[.142,.014,.037,0,s*.064],[.21,.017,.068,-.002,s*.072],[.327,.017,.061,0,s*.077],[.350,.011,.034,0,s*.06]])
      shell(boot,[[.124,.034,.018,.069],[.282,.050,.021,.073],[.303,.042,.019,.076]],.6)
      for(let j=0;j<3;j++) box(steel,.053,.008,.007,0,.25-j*.017,.093)
    })
    const shin=part(side+' tibia',()=>{
      round(rubber,.068,.071,.071,0,.424,0)
      bearing(s,.424,.050,.059)
      shell(jet,[[0,.043,.038],[.196,.05,.050,.007],[.317,.058,.066,.006],[.415,.058,.060]])
      shell(orange,[[.078,.045,.054],[.109,.053,.061],[.253,.072,.081,.012],[.319,.071,.078,.011],[.359,.059,.061,.002]],.82)
      shell(boot,[[.098,.023,.018,.044],[.202,.038,.023,.069],[.314,.04,.027,.067],[.351,.031,.019,.051]])
      shell(ice,[[.294,.033,.02,-.053],[.359,.063,.034,-.053],[.422,.070,.039,-.052],[.465,.05,.032,-.047]],.7)
      box(mint,.017,.041,.007,0,.261,.092)
      shell(ash,[[.052,.051,.054],[.075,.051,.053]])
    })
    const foot=part(side+' outsole',()=>{
      round(boot,.048,.05,.05,0,0,0)
      shell(rubber,[[-.095,.055,.139,-.069],[-.085,.067,.151,-.068],[-.065,.066,.154,-.070]],.56)
      shell(ice,[[-.071,.067,.153,-.070],[-.051,.069,.154,-.07],[-.043,.064,.147,-.069]],.55)
      shell(boot,[[-.047,.064,.149,-.069],[-.023,.062,.137,-.064],[.005,.056,.088,-.026],[.028,.052,.065,-.003]],.67)
      shell(orange,[[-.048,.059,.032,.054],[-.014,.065,.029,.055],[.01,.047,.023,.05]])
      for(let j=0;j<3;j++) box(ash,.072,.008,.012,0,.003-j*.011,-.092-j*.021,0,-.46)
    })
    const upper=part(side+' humerus',()=>{
      round(rubber,.069,.069,.071,0,.302,0)
      shell(jet,[[.002,.042,.044],[.138,.055,.060],[.235,.059,.061],[.286,.055,.054]])
      shell(s===1?ice:orange,[[.053,.039,.046],[.087,.053,.06],[.181,.064,.065],[.218,.056,.057]],.76)
      shell(orange,[[.211,.059,.067,0,s*.01],[.242,.081,.085,0,s*.01],[.302,.09,.095,0,s*.01],[.349,.078,.079,0,s*.01],[.378,.042,.044,0,s*.01]])
      shell(boot,[[.204,.056,.06],[.216,.064,.066]])
      box(ice,.036,.023,.01,s*.019,.291,.092)
    })
    const lower=part(side+' radius',()=>{
      round(rubber,.049,.052,.052,0,.258,0)
      bearing(s,.258,.037,.039)
      shell(boot,[[0,.034,.036],[.175,.048,.052],[.253,.046,.04]])
      shell(ice,[[.044,.035,.036],[.059,.041,.044],[.169,.057,.060],[.220,.049,.051]],.66)
      shell(orange,[[.022,.036,.038],[.046,.038,.042]])
      box(jet,.029,.078,.009,0,.149,.053,0,.135)
      box(mint,.010,.038,.006,0,.149,.059,0,.135)
    })
    const hand=part(side+' grip',()=>{
      round(jet,.036,.046,.043,0,-.018,0)
      shell(boot,[[-.102,.026,.037,-.002],[-.079,.041,.054,-.005],[-.033,.032,.05,-.004],[0,.026,.035]],.71)
      round(ash,.013,.034,.040,s*.032,-.056,-.004)
      for(let i=0;i<4;i++)
        round(rubber,.026,.035,.010,-s*.005,-.095+.004*i,-.036+i*.023)
      round(jet,.019,.043,.021,-s*.023,-.057,-.042)
    })
    limbs[side]={thigh,shin,foot,upper,lower,hand}
  }
  const ax=vec(),ay=vec(),az=vec(),matrix=new T.Matrix4(),torsoRight=vec(),
    belt=vec(),headRight=vec(),footDir=vec(),worldUp=new T.Vector3(0,1,0)
  function orient(node,x,y,z) {
    node.quaternion.setFromRotationMatrix(matrix.makeBasis(x,y,z))
  }
  // A fallen arm can point along the shoulder line while both point up.
  // Use a second axis when world up cannot determine the roll either.
  const worldBack=new T.Vector3(0,0,1)
  function link(node,from,to,right,len,physical) {
    node.position.copy(from)
    ay.subVectors(to,from)
    const size=ay.length()
    if(size<1e-6) return
    ay.divideScalar(size)
    az.crossVectors(right,ay)
    if(az.lengthSq()<1e-6) az.crossVectors(worldUp,ay)
    if(physical&&az.lengthSq()<1e-6) az.crossVectors(worldBack,ay)
    az.normalize()
    ax.crossVectors(ay,az)
    orient(node,ax,ay,az)
    node.scale.y=size/len
  }
  function update(p,physical=false) {
    root.visible=true
    belt.subVectors(p.R.hip,p.L.hip).normalize()
    torsoRight.subVectors(p.R.shoulder,p.L.shoulder).normalize()
    headRight.copy(p.right).lerp(torsoRight,.18).normalize()
    link(body,p.hip,p.chest,torsoRight,.51,physical)
    link(neck,p.chest,p.head,torsoRight,.18,physical)
    helmet.position.copy(p.head)
    const hu=p.headUp||worldUp
    az.crossVectors(headRight,hu)
    if(physical&&az.lengthSq()<1e-6)az.crossVectors(Math.abs(hu.y)<.9?worldUp:worldBack,hu)
    az.normalize()
    ax.crossVectors(hu,az)
    orient(helmet,ax,hu,az)
    for(const side of ['L','R']) {
      const q=p[side],b=limbs[side]
      link(b.thigh,q.knee,q.hip,belt,.42,physical)
      link(b.shin,q.ankle,q.knee,belt,.424,physical)
      b.foot.position.copy(q.ankle)
      footDir.subVectors(q.ankle,q.toe)
      ay.copy(q.normal || worldUp).normalize()
      if(physical){
        // The simulated ankle-to-toe link already includes the 59 mm drop
        // of the toe below the ankle. Remove that pitch from the shoe frame
        // so the rendered toe stays on its particle, including on a roll.
        footDir.normalize()
        ay.addScaledVector(footDir,-ay.dot(footDir))
        if(ay.lengthSq()<1e-6){
          ay.copy(Math.abs(footDir.y)<.9?worldUp:worldBack)
          ay.addScaledVector(footDir,-ay.dot(footDir))
        }
        ay.setLength(.18).addScaledVector(footDir,.059).normalize()
      }
      ax.crossVectors(ay,footDir).normalize()
      az.crossVectors(ax,ay).normalize()
      orient(b.foot,ax,ay,az)
      link(b.upper,q.elbow,q.shoulder,torsoRight,.302,physical)
      link(b.lower,q.wrist,q.elbow,torsoRight,.258,physical)
      b.hand.position.copy(q.wrist)
      b.hand.quaternion.copy(b.lower.quaternion)
    }
  }
  return {root,update}
}
