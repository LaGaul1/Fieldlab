// Fieldlab 16. Metres, +Y up, forward is -Z. The test span runs from z=6 to -10.
// Each row specifies the setting key, label, min, max, step, default and unit.
const STATIONS={
  flat:{name:'Baseline',controls:[
    ['grip','Surface grip',.01,2,.01,.95,'μ'],
    ['grade','Ramp angle',-15,15,1,0,'°'],
    ['bank','Cross slope',-10,10,1,0,'°'],
    ['waves','Ramp cycles',2,6,1,2,'']
  ]},
  rocks:{name:'Rock garden',controls:[
    ['height','Rock height',.02,.65,.01,.22,'m'],
    ['size','Cell size',.28,1.6,.02,.72,'m'],
    ['tilt','Face tilt',0,40,1,12,'°'],
    ['gap','Gap fraction',0,45,1,6,'%'],
    ['variation','Height variation',0,100,1,80,'%'],
    ['grip','Rock grip',.01,2,.01,.95,'μ']
  ]},
  holes:{name:'Foot traps',controls:[
    ['width','Slot width',.04,1.1,.01,.26,'m'],
    ['length','Slot length',.07,1.2,.01,.44,'m'],
    ['depth','Depth',.02,1,.01,.26,'m'],
    ['bridge','Bridge length',.08,2,.01,.56,'m'],
    ['offset','Lane offset',-.4,.4,.01,0,'m'],
    ['stagger','Alternating offset',0,.36,.01,.12,'m'],
    ['grip','Rim grip',.01,2,.01,.95,'μ']
  ]},
  split:{name:'Split grip',controls:[
    ['left','Left grip',.01,2,.01,.12,'μ'],
    ['right','Right grip',.01,2,.01,1.2,'μ'],
    ['offset','Seam offset',-1.5,1.5,.01,0,'m'],
    ['angle','Seam angle',-9,9,1,0,'°'],
    ['period','Swap interval',0,8,.25,0,'m'],
    ['inset','Entry inset',0,4,.1,0,'m']
  ]},
  stones:{name:'Loose stones',controls:[
    ['count','Stones',1,140,1,92,''],
    ['radius','Stone radius',.015,.18,.005,.095,'m'],
    ['spread','Min. spread',.4,5.8,.1,2.8,'m'],
    ['mass','Stone mass',.25,16,.25,2,'kg'],
    ['drag','Rolling drag',0,4,.05,.55,'m/s²'],
    ['grip','Stone grip',.01,2,.01,.85,'μ'],
    ['locked','Lock stones',0,1,1,0,'toggle']
  ]},
  rollers:{name:'Rollers',controls:[
    ['count','Rollers',1,16,1,7,''],
    ['radius','Roller radius',.02,.4,.01,.1,'m'],
    ['spacing','Max. gap',0,3,.05,1.4,'m'],
    ['mass','Roller mass',2,120,1,20,'kg'],
    ['drag','Rolling drag',0,4,.05,.25,'m/s²'],
    ['grip','Roller grip',.01,2,.01,.95,'μ'],
    ['locked','Lock rollers',0,1,1,0,'toggle']
  ]},
  mixed:{name:'Mixed trail',controls:[
    ['height','Rock height',.02,.6,.01,.16,'m'],
    ['gap','Gap fraction',0,50,1,17,'%'],
    ['depth','Fissure depth',0,.6,.01,.12,'m'],
    ['left','Left grip',.01,2,.01,.25,'μ'],
    ['right','Right grip',.01,2,.01,1.1,'μ'],
    ['radius','Stone radius',.015,.18,.005,.075,'m'],
    ['roller','Roller radius',.02,.4,.01,.09,'m']
  ]}
}

function createTerrain(scene,key,params={},seed=1){
  const {abs,min,max,floor,ceil,round,cos,sin,tan,sqrt,PI}=Math
  const rad=PI/180,clip=(a,l,h)=>min(h,max(l,a))
  const p={}
  for(const [id,,lo,hi,,initial] of STATIONS[key].controls){
    const n=Number(params[id]??initial)
    p[id]=Number.isFinite(n)?clip(n,lo,hi):initial
  }
  let rng=seed>>>0
  const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296)
  const bodies=[], strata=new Map(), graphics=scene?terrainGraphics(scene):null
  const mixed=key==='mixed', split=mixed||key==='split'
  const inset=p.inset||0,start=6-inset, gradient=tan((p.angle||0)*rad)
  const seam=z=>(p.offset||0)+(z+2)*gradient
  const material=(x,z)=>{
    if(!split)return p.grip
    const odd=p.period&&floor((start-z)/p.period)%2!==0
    return (x<seam(z))!==!!odd?p.left:p.right
  }
  const surface=(y=0,mu=.95,id=0,gx=0,gz=0,vx=0,vz=0)=>({y,gx,gz,mu,id,vx,vz})
  // Each bucket holds candidate support triangles. Collision and rendering
  // consume exactly the same vertices even on beveled rims and folded ramps.
  const bucket=(i,j)=>i+j*64
  function face(a,b,c,id,ink){
    const ax=a[0],ay=a[1],az=a[2],bx=b[0]-ax,by=b[1]-ay,bz=b[2]-az,
      cx=c[0]-ax,cy=c[1]-ay,cz=c[2]-az,k=bx*cz-bz*cx
    if(abs(k)<1e-10)return
    const tri={ax,ay,az,id,ux:cz/k,uz:-cx/k,vx:-bz/k,vz:bx/k,gx:(by*cz-cy*bz)/k,gz:(bx*cy-cx*by)/k}
    for(let i=floor(min(ax,b[0],c[0])*2);i<=floor(max(ax,b[0],c[0])*2);i++){
      for(let j=floor(min(az,b[2],c[2])*2);j<=floor(max(az,b[2],c[2])*2);j++){
        const ind=bucket(i,j)
        if(!strata.has(ind))strata.set(ind,[])
        strata.get(ind).push(tri)
      }
    }
    graphics?.surface(a,b,c,ink)
  }
  function facets(x,z,base=0){
    const list=strata.get(bucket(floor(x*2),floor(z*2)))
    const s=surface(base,material(x,z))
    if(list)for(const t of list){
      const dx=x-t.ax,dz=z-t.az,u=t.ux*dx+t.uz*dz,v=t.vx*dx+t.vz*dz
      if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue
      const y=t.ay+t.gx*dx+t.gz*dz
      if(y>=s.y){s.y=y;s.id=t.id;s.gx=t.gx;s.gz=t.gz}
    }
    return s
  }
  const rows=[]
  function cutSlots(){
    const pitch=p.length+p.bridge
    for(let i=0;i<floor(16/pitch);i++){
      const z=6-p.bridge/2-i*pitch,c=p.offset+(i%2?-p.stagger:p.stagger)
      const x=[-2.315+(c+.76)*.22,c,2.315+(c-.76)*.22]
      rows.push({z,x})
    }
    graphics?.slots(rows,p)
  }
  function ramps(){
    const cycles=round(p.waves),pitch=16/cycles,grade=tan(p.grade*rad),bank=tan(p.bank*rad)
    const n=cycles*4,half=3
    const corner=(i,x)=>[x,grade*(pitch/4)*[0,1,0,-1][i%4]+bank*x*min(1,i,n-i),6-i*pitch/4]
    for(let i=0;i<n;i++){
      const a=corner(i,-half),b=corner(i,half),c=corner(i+1,half),d=corner(i+1,-half)
      face(a,b,c,-1,0x768690);face(c,d,a,-1,0x768690)
      graphics?.ramp(a,b,c,d,i)
    }
  }
  function garden(){
    const tile=p.size||.72,depth=mixed?p.depth:0,length=mixed?8:16
    const cols=max(1,round(6/tile)),rows=max(1,round(length/tile))
    const w=6/cols,d=length/rows
    const points=[]
    // Start with stratified seeds. Voronoi bisectors give matching outlines.
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      points.push([-3+w*(i+.15+random()*.7),6-d*(j+.15+random()*.7)])
    }
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const n=i+j*cols,[x,z]=points[n]
      let poly=[[-3,6],[3,6],[3,6-length],[-3,6-length]]
      for(let jj=max(0,j-3);jj<=min(rows-1,j+3);jj++)for(let ii=max(0,i-3);ii<=min(cols-1,i+3);ii++){
        if(i===ii&&j===jj)continue
        const [u,v]=points[ii+jj*cols],dx=u-x,dz=v-z,m=.5*(dx*(u+x)+dz*(v+z))
        const kept=[]
        for(let a=0;a<poly.length;a++){
          const A=poly[a],B=poly[(a+1)%poly.length],l=A[0]*dx+A[1]*dz-m,r=B[0]*dx+B[1]*dz-m
          if(l<=0)kept.push(A)
          if((l<0&&r>0)||(l>0&&r<0)){
            const f=l/(l-r)
            kept.push([A[0]+f*(B[0]-A[0]),A[1]+f*(B[1]-A[1])])
          }
        }
        poly=kept
      }
      const id=-n-1,h=p.height*(1-random()*(p.variation??80)/100),theta=random()*2*PI
      const slope=tan((p.tilt??12)*rad*(.27+.73*random()))
      const bevel=1-.06-random()*.095,shrink=1-p.gap/100
      const edge=poly.map(([u,v])=>{
        const dx=(u-x)*shrink,dz=(v-z)*shrink
        const y=clip(h+slope*(dx*cos(theta)+dz*sin(theta))*bevel,.01,p.height)
        const ly=max(.003,y-min(.06,h*.2)*(.4+random()*.6))
        return [[x+dx*bevel,y,z+dz*bevel],[x+dx,ly,z+dz],[x+dx,-depth,z+dz]]
      })
      const top=[x,h,z],tone=graphics?.rockColor(mixed?(x<0?p.left:p.right):null,h/p.height)
      for(let k=0;k<edge.length;k++){
        const [a,b,c]=edge[k],[d,e,f]=edge[(k+1)%edge.length]
        face(top,a,d,id,tone)
        face(a,b,e,id,tone);face(e,d,a,id,tone)
        graphics?.wall(b,c,f,e,tone)
      }
    }
    graphics?.bed(-depth,length,mixed)
  }

  function add(x,z,r,mass,roll,lo,hi,grip){
    const id=bodies.length+1
    bodies.push({id,x,z,r,roll,mass,vx:0,vz:0,mu:grip,lo:lo+r,hi:hi-r,
      spin:[0,0,0,1],inv:p.locked?0:1/(mass*(roll?1.5:1.4))})
  }
  function gravel(){
    const n=mixed?28:round(p.count),r=p.radius,span=mixed?4:16,front=mixed?-2:6
    // Guaranteed non-overlap at the largest radius. Retain one centre stone
    // even for a single-object trial and shuffle the unoccupied cell order.
    const cols=max(ceil(n/floor(span/(2*r))),floor((p.spread||2.8)/(2*r)))
    let width=max(2*r*cols,p.spread||2.8)
    const rows=max(ceil(n/cols),floor(span/(2*r)))
    const cells=new Map(),count=rows*cols,cell=i=>cells.get(i)??i
    for(let i=0;i<n;i++){
      const j=i+floor(random()*(count-i)),v=cell(i)
      cells.set(i,cell(j));cells.set(j,v)
    }
    const w=width/cols,d=span/rows
    const center=floor(cols/2)+cols*floor(rows*.2)
    for(let k=0;k<n;k++)if(cell(k)===center){cells.set(k,cell(0));break}
    cells.set(0,center)
    for(let i=0;i<n;i++){
      const a=cell(i)%cols,b=floor(cell(i)/cols)
      let x=(a+.5)*w-width/2+(random()-.5)*(w-2*r)
      const z=front-(b+.5)*d+(random()-.5)*(d-2*r)
      if(!i)x=cols%2?0:r
      add(x,z,r,p.mass||2,false,front-span,front,p.grip)
    }
  }
  function cylinders(){
    const n=mixed?2:round(p.count),r=mixed?p.roller:p.radius,front=mixed?-6:6
    const span=mixed?4:16,gap=n>1?min(p.spacing??1.15,(span-n*2*r)/(n-1)):0
    const first=front-r-min(1.25,(span-n*r*2-(n-1)*gap)/2)
    for(let i=0;i<n;i++)add(0,first-i*(gap+r*2),r,p.mass||20,true,front-span,front,p.grip)
  }
  const ramping=key==='flat'&&(p.grade||p.bank)
  if(ramping)ramps()
  if(key==='holes')cutSlots()
  if(key==='rocks'||mixed)garden()
  if(key==='stones'||mixed)gravel()
  if(key==='rollers'||mixed)cylinders()
  const cover=(x,z)=>{
    if(abs(x)>3||z>start||z< -10)return surface()
    if(ramping)return facets(x,z,-1.1)
    if(key==='rocks'||(mixed&&z>=-2))return facets(x,z,mixed?-p.depth:0)
    if(key==='holes'){
      const n=floor((6-z)/(p.length+p.bridge)),row=rows[n]
      if(row&&row.z>=z&&row.z-p.length<=z){
        for(let j=0;j<3;j++)if(abs(x-row.x[j])<p.width/2)return surface(-p.depth,p.grip,-(1+n*3+j))
      }
    }
    if(split)return surface(0,material(x,z),x<seam(z)?-1:-2)
    return surface(0,key==='flat'||key==='holes'?p.grip:.95)
  }
  function sample(x,z){
    const s=cover(x,z)
    for(const b of bodies){
      const dz=z-b.z
      if(abs(dz)>b.r)continue
      const dx=b.roll?0:x-b.x
      if(abs(dx)>b.r||abs(x)>3||(b.roll&&abs(x)>2.98))continue
      const h2=b.r*b.r-dz*dz-dx*dx
      if(h2<=0)continue
      const h=sqrt(h2),y=b.r+h
      if(y<=s.y)continue
      // Velocity of the instantaneous contact point = v + omega x radius.
      const scale=1+h/b.r
      Object.assign(s,{id:b.id,y,gx:clip(-dx/h,-6,6),gz:clip(-dz/h,-6,6),
        mu:mixed?material(x,z):b.mu,vx:scale*b.vx,vz:scale*b.vz})
    }
    return s
  }
  function height(x,z){return sample(x,z).y}
  function strike(id,ix,iz){
    const b=bodies[id-1]
    if(!b||!b.inv)return
    b.vx+=b.roll?0:ix*b.inv
    b.vz+=iz*b.inv
    const k=min(1,4.5/(Math.hypot(b.vx,b.vz)||1))
    b.vx*=k;b.vz*=k
  }
  function spin(b,dx,dz){
    const d=Math.hypot(dx,dz)
    if(d<1e-10)return
    const k=sin(d/(2*b.r))/d,ax=dz*k,az=-dx*k,aw=cos(d/(2*b.r))
    const [x,y,z,w]=b.spin
    b.spin[0]=aw*x+ax*w-az*y
    b.spin[1]=aw*y+az*x-ax*z
    b.spin[2]=aw*z+az*w+ax*y
    b.spin[3]=aw*w-ax*x-az*z
  }
  function bound(b){
    if(b.x< -3+b.r||b.x>3-b.r){b.x=clip(b.x,-3+b.r,3-b.r);b.vx*=-.35}
    if(b.z<b.lo||b.z>b.hi){b.z=clip(b.z,b.lo,b.hi);b.vz*=-.35}
  }
  let cached=null
  function step(h=1/120){
    if(p.locked||!bodies.length)return
    let active=false
    for(const b of bodies){
      if(!b.vx&&!b.vz)continue
      active=true
      b.x+=b.vx*h;b.z+=b.vz*h
      spin(b,b.vx*h,b.vz*h)
      bound(b)
      const drag=max(0,1-(p.drag??.55)*h/(Math.hypot(b.vx,b.vz)||1))
      b.vx*=drag;b.vz*=drag
    }
    if(!active)return
    cached=null
    // Contact in the horizontal plane. Cylinders share an axis and roll
    // only along Z. Mixed stations have separate retainer zones.
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j],r=a.r+b.r,dz=b.z-a.z
      if(abs(dz)>=r||a.roll!==b.roll)continue
      const dx=b.x-a.x,d2=dx*dx+dz*dz
      if(d2>=r*r)continue
      const d=sqrt(d2),nx=d?dx/d:0,nz=d?dz/d:1
      const pen=(r-d)/(a.inv+b.inv)
      a.x-=nx*pen*a.inv;a.z-=nz*pen*a.inv
      b.x+=nx*pen*b.inv;b.z+=nz*pen*b.inv
      const m=1.32*min(0,(b.vx-a.vx)*nx+(b.vz-a.vz)*nz)/(a.inv+b.inv)
      a.vx+=nx*m*a.inv;a.vz+=nz*m*a.inv
      b.vx-=nx*m*b.inv;b.vz-=nz*m*b.inv
      bound(a);bound(b)
    }
  }
  function snapshot(){
    if(cached)return cached
    cached=[]
    for(const b of bodies)cached.push(b.x,b.z,...b.spin)
    return cached
  }
  function show(state=null){if(graphics)graphics.show(state||snapshot())}
  function dispose(){graphics?.dispose()}
  if(graphics){
    graphics.deck(key,p,ramping,seam,material)
    graphics.finish(bodies,p)
    show()
  }
  return {sample,height,strike,step,dispose,snapshot,show}
}

// Build a single opaque mesh for the slab, rock faces, slots and painted
// markings. Dynamic objects are instanced separately so replay can move them.
function terrainGraphics(scene){
  const T=THREE,{min,max,floor,abs,sin,cos,PI}=Math,group=new T.Group()
  group.name='Test surface';scene.add(group)
  const stone=0x7f929e,steel=0x435563,black=0x243543,snow=0xeaf1eb,amber=0xffb437
  let seed=235
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const col=c=>c?.isColor?c:new T.Color(c)
  const tint=(c,k)=>col(c).clone().multiplyScalar(k)
  function gripColor(mu){
    const t=min(1,max(0,(mu-.01)/1.19))
    return t<.65?col(0x62cdf3).lerp(col(0x879ca4),t/.65):col(0x879ca4).lerp(col(0xff9e3f),(t-.65)/.35)
  }
  const xyz=[],rgb=[],uv=[]
  function tri(a,b,c,ca,cb=ca,cc=ca){
    xyz.push(...a,...b,...c)
    for(const p of [a,b,c])uv.push(p[0]*.55+p[1]*.41,p[2]*.55+p[1]*.28)
    for(const ink of [ca,cb,cc]){
      const k=col(ink);rgb.push(k.r,k.g,k.b)
    }
  }
  function quad(a,b,c,d,k,l=k){tri(a,b,c,k,l,l);tri(c,d,a,l,k,k)}
  function tile(l,r,f,b,y,c){
    if(r<=l||b<=f)return
    quad([l,y,b],[r,y,b],[r,y,f],[l,y,f],c)
  }
  function surface(a,b,c,k){tri(a,b,c,k)}
  function rockColor(mu,t){
    const c=col([0x7e8790,0x989da1,0x808b93,0x9e9e99,0x91a1a6,0x667c89,0x7b8b91,0xa8aaa6][floor(rand()*8)])
    if(mu!==null)c.lerp(gripColor(mu),.58)
    return tint(c,.63+.42*t+rand()*.12)
  }
  function wall(a,b,c,d,ink){
    const ledge=tint(ink,.65),base=tint(ink,.19)
    tri(a,b,c,ledge,base,base);tri(c,d,a,base,ledge,ledge)
  }
  function bed(y,length,mixed){
    tile(-3,3,6-length,6,y,0x394954)
    if(mixed)for(const z of [6,6-length])quad([-3,0,z],[3,0,z],[3,y,z],[-3,y,z],steel)
  }
  function ramp(a,b,c,d,i){
    const bottom=v=>[v[0],0,v[2]]
    wall(a,bottom(a),bottom(d),d,steel);wall(b,bottom(b),bottom(c),c,steel)
    const at=(t,u)=>{
      const v=a.map((n,j)=>n+(b[j]-n)*t+(d[j]-n)*u+(c[j]-b[j]-d[j]+n)*max(0,t+u-1))
      v[1]+=.003;return v
    }
    // Brush a line across each fold and carry the side index on the incline.
    for(const [l,r] of [[.015,.044],[.956,.985]]){
      const p=(t,u)=>{
        const v=a.map((n,j)=>n+(b[j]-n)*t+(d[j]-n)*u+(c[j]-b[j]-d[j]+n)*min(t,u))
        v[1]+=.005;return v
      }
      const k=i%2?steel:amber
      for(const [f,b] of [[0,l],[l,r],[r,1]])quad(p(l,f),p(r,f),p(r,b),p(l,b),k)
    }
    quad(at(0,0),at(1,0),at(1,.003),at(0,.003),steel)
  }
  function slots(rows,p){
    let end=6
    for(const {x,z} of rows){
      const f=z-p.length,b=z
      tile(-3,3,z,end,0,stone)
      let start=-3
      for(const mid of x){
        const l=mid-p.width/2,r=mid+p.width/2
        tile(start,l,f,b,0,stone)
        const top=[[l,0,b],[r,0,b],[r,0,f],[l,0,f]]
        for(let j=0;j<4;j++){
          const a=top[j],d=top[(j+1)%4]
          wall(a,[a[0],-p.depth,a[2]],[d[0],-p.depth,d[2]],d,0x65839b)
          if(p.depth>.12){
            const bot=[a[0]+(mid-a[0])*.002,-.08,a[2]+((b+f)*.5-a[2])*.002]
            const bot2=[d[0]+(mid-d[0])*.002,-.08,d[2]+((b+f)*.5-d[2])*.002]
            quad(bot,bot2,[bot2[0],-.095,bot2[2]],[bot[0],-.095,bot[2]],amber)
          }
        }
        tile(l,r,f,b,-p.depth,0x16242d)
        tile(l-.022,l,f,b,.001,amber);tile(r,r+.022,f,b,.001,amber)
        tile(l-.022,r+.022,b,b+.022,.001,amber);tile(l-.022,r+.022,f-.022,f,.001,amber)
        for(const e of [l-.065,r+.065])for(const dz of [f,b]){
          tile(e-.018,e+.018,dz-.018,dz+.018,.0008,steel)
        }
        start=r
      }
      tile(start,3,f,b,0,stone);end=f
    }
    tile(-3,3,-10,end,0,stone)
  }
  function joints(near,far,paint=true){
    // Flush panel seams and small recessed fasteners at the corners.
    for(let z=far;z<near-1e-6;z+=2){
      const b=min(z+2,near)
      for(let x=-3;x<3;x+=2){
        if(paint)tile(x,x+2,z,b,0,tint(stone,.93+rand()*.09))
        tile(x,x+.009,z,b,.0004,tint(steel,1.1))
        tile(x,x+2,z,z+.009,.0005,tint(steel,1.1))
        if(b-z<.25)continue
        for(const u of [x+.076,x+1.924])for(const v of [z+.076,b-.076]){
          tile(u-.014,u+.014,v-.014,v+.014,.0007,steel)
          tile(u-.01,u+.01,v-.01,v+.01,.0008,0xa4aeb4)
        }
      }
    }
    for(const s of [-1,1]){
      const x=s*2.865,outer=s*2.95
      tile(x-.024,x+.024,far,near,.001,snow)
      for(let z=far;z<near;z+=.25){
        tile(outer-.033,outer+.033,z,min(z+.038,near),.001,snow)
      }
    }
  }
  function gripDeck(p,front,seam,material){
    const period=p.period||16
    for(let b=front;b> -10.00001+1e-4;b-=period){
      const f=max(-10,b-period),l=seam(b),r=seam(f),z=(b+f)/2
      for(const [a,c,side] of [[-3,-3,-1],[3,3,1]]){
        const hue=gripColor(material(a,z))
        if(side<0)quad([a,0,b],[l,0,b],[r,0,f],[c,0,f],hue)
        else quad([l,0,b],[a,0,b],[c,0,f],[r,0,f],hue)
        const x=2.6*side
        const chevron=tint(hue,.68)
        if(b-f>.36)for(let j=f+.1;j<b-.27;j+=.5){
          const end=side*min(2.72,max(2.2,side*seam(j)+.05))
          if(abs(end)>2.5)continue
          quad([end,.001,j],[end,.001,j+.109],[x,.001,j+.261],[x,.001,j+.152],chevron)
        }
      }
      quad([l-.011,.001,b],[l+.011,.001,b],[r+.011,.001,f],[r-.011,.001,f],snow)
      tile(-3,3,b-.016,b,.0015,black)
    }
    joints(front,-10,false)
  }
  function deck(key,p,ramping,seam,material){
    joints(14,6);joints(-10,-16)
    if(key==='split'||key==='mixed'){
      const entry=key==='split'?6-p.inset:-2
      if(p.inset)joints(6,entry)
      gripDeck(p,entry,seam,material)
    }else if(!ramping&&key!=='rocks'&&key!=='holes'){
      joints(6,-10)
      for(let z=-9.75;z<6;z++)tile(-.021,.021,z,z+.48,.0013,snow)
    }
    for(const s of [-1,1]){
      const x=s*2.65
      for(let z=6.08;z<6.7;z+=.14){
        tile(x-.13,x+.13,z,z+.049,.002,amber)
      }
      for(const z of [8,8.55,9.1]){
        const t=1.82*s
        for(const d of [-1,1])quad([t,.002,z],[t+.345*d,.002,z+.19],[t+.345*d,.002,z+.284],[t,.002,z+.094],snow)
      }
    }
    tile(-3,3,6,6.037,.001,amber)
    tile(-3,3,-10.037,-10,.001,amber)
    for(const s of [-1,1])quad([3*s,0,14],[3*s,0,-16],[3*s,-1.10,-16],[3*s,-1.10,14],steel)
  }

  let batch=[]
  function finish(bodies,p){
    const grain=new Uint8Array(256*256*4)
    for(let i=0;i<65536;i++){
      const x=(i%256)*PI/128,y=floor(i/256)*PI/128
      const v=234+floor(31*(rand()-.5)+4*sin(9*x+sin(y*12))*cos(4*y))
      grain.fill(v,i*4,i*4+3);grain[i*4+3]=255
    }
    const tex=new T.DataTexture(grain,256,256,T.RGBAFormat)
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
    tex.anisotropy=4;tex.needsUpdate=true
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.computeVertexNormals()
    const deck=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9,map:tex,side:T.DoubleSide}))
    deck.name='Lane';deck.receiveShadow=true;deck.castShadow=true
    group.add(deck)
    for(const roll of [false,true]){
      const list=bodies.filter(b=>b.roll===roll)
      if(!list.length)continue
      const r=list[0].r
      const geo=roll?new T.CylinderGeometry(r,r,5.96,32,72).rotateZ(PI/2).toNonIndexed():new T.IcosahedronGeometry(r,2)
      const attr=geo.getAttribute('position'),ink=[]
      for(let i=0;i<attr.count;i+=3){
        const x=abs((min(attr.getX(i),attr.getX(i+1),attr.getX(i+2))+max(attr.getX(i),attr.getX(i+1),attr.getX(i+2)))/2)
        let c
        if(roll){
          const y=attr.getY(i),z=attr.getZ(i)
          c=x>2.89||abs(x-2.38)<.105||abs(x-1.26)<.053?black:
            x>2.72?steel:abs(x-2.55)<.05?snow:(abs(z)<r*.15&&y>0?0xffde8c:amber)
        }else c=tint(snow,.68+.27*rand())
        for(let j=0;j<3;j++)ink.push(...col(c).toArray())
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(ink,3))
      geo.computeVertexNormals()
      const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.69}),list.length)
      mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
      for(let i=0;i<list.length;i++){
        if(!roll)mesh.setColorAt(i,col([0x625852,0x5e6570,0x8a7c6a,0x958d82,0x536477][floor(rand()*5)]))
      }
      group.add(mesh)
      const shadow=new T.InstancedMesh(new T.CircleGeometry(1,24).rotateX(-PI/2),
        new T.MeshBasicMaterial({color:0x08121c,transparent:true,opacity:.3,depthWrite:false}),list.length)
      shadow.frustumCulled=false;group.add(shadow)
      batch.push({mesh,shadow,list})
    }
  }
  const dummy=new T.Object3D()
  function show(state){
    for(const {mesh,shadow,list} of batch){
      for(let i=0;i<list.length;i++){
        const b=list[i],k=(b.id-1)*6
        dummy.position.set(state[k],b.r,state[k+1]);dummy.scale.set(1,1,1)
        dummy.quaternion.fromArray(state,k+2);dummy.updateMatrix()
        mesh.setMatrixAt(i,dummy.matrix)
        dummy.position.y=.002
        dummy.quaternion.identity();dummy.scale.set(b.roll?2.98:b.r,1,b.r)
        dummy.updateMatrix()
        shadow.setMatrixAt(i,dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate=true
      shadow.instanceMatrix.needsUpdate=true
    }
  }
  function dispose(){
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose()
      if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}
    })
    scene.remove(group)
  }
  return {surface,wall,rockColor,bed,ramp,slots,deck,finish,show,dispose}
}
