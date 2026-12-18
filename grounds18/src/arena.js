// Breakwater, a coastal gait testing platform. Y up, metres, start facing -Z.
function buildArena(scene) {
  const T = THREE, {sin,cos,PI,abs,max,min} = Math;
  const chalk=0xf2f3e8, warm=0xe4e1d5, granite=0xa1b0b4, asphalt=0x546e7c,
        blue=0x23394a, dark=0x162d40, steel=0x526b7a, glass=0x387181,
        orange=0xff6626, aqua=0x06c7c0, ice=0x94e7dc, slate=0x385163;
  let seed=713;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const color=c=>new T.Color(c), tint=(c,k)=>color(c).multiplyScalar(k);
  // Fine matte aggregate. Generate deterministic grain once and let the
  // renderer mipmap it for distant, shallow viewing angles.
  const pixels = new Uint8Array(256*256*4);
  for(let i=0; i<256*256; i++){
    const x=(i%256)*PI/128,y=Math.floor(i/256)*PI/128;
    const value=237+Math.floor(23*(rand()-.5)+3*sin(x*5+cos(y*4))*sin(7*y)
        +1.7*cos(x*14-y*9)*sin(37*x+y*15));
    pixels.fill(value,i*4,i*4+3);pixels[4*i+3]=255;
  }
  const grain=new T.DataTexture(pixels,256,256,T.RGBAFormat);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;
  grain.magFilter=T.LinearFilter;grain.colorSpace=T.SRGBColorSpace;
  grain.anisotropy=4;grain.needsUpdate=true;
  seed=713;
  // Bake independent meshes, markings and shade gradients into static vertex buffers.
  let xyz=[],rgb=[];
  function tri(a,b,c,col,cb=col,cc=col){
    xyz.push(...a,...b,...c);
    for(const v of [col,cb,cc])rgb.push(...color(v).toArray());
  }
  function quad(a,b,c,d,col,col2=col){tri(a,b,c,col,col,col2);tri(c,d,a,col2,col2,col)}
  function tile(x,y,z,w,d,c){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2;
    quad([l,y,b],[r,y,b],[r,y,f],[l,y,f],c);
  }
  function box(x,y,z,w,h,d,c){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2,s=y-h/2,t=y+h/2;
    tile(x,t,z,w,d,c);
    quad([l,s,b],[r,s,b],[r,t,b],[l,t,b],c);
    quad([r,s,f],[l,s,f],[l,t,f],[r,t,f],c);
    quad([l,s,f],[l,s,b],[l,t,b],[l,t,f],c);
    quad([r,s,b],[r,s,f],[r,t,f],[r,t,b],c);
    quad([l,s,f],[r,s,f],[r,s,b],[l,s,b],c);
  }
  function rod(a,b,r,c,r2=r,n=6) {
    const from=new T.Vector3(...a),to=new T.Vector3(...b),axis=to.clone().sub(from).normalize(),
      u=new T.Vector3().crossVectors(axis,abs(axis.y)>.99?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize(),
      v=new T.Vector3().crossVectors(axis,u);
    const point=(p,r,i)=>p.clone().addScaledVector(u,r*cos(i*2*PI/n)).addScaledVector(v,r*sin(i*2*PI/n)).toArray();
    for(let i=0;i<n;i++) quad(point(from,r,i),point(from,r,i+1),point(to,r2,i+1),point(to,r2,i),c);
  }
  function bake(name,cast=false,receive=false) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide}));
    if(receive){
      const uv=[];
      for(let i=0;i<xyz.length;i+=3)
        uv.push((xyz[i]+xyz[i+1]*.41)/3,(xyz[i+2]+xyz[i+1]*.87)/3);
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      m.material.map=grain;
      m.material.color.setRGB(1.115,1.115,1.115);
    }
    xyz=[];rgb=[];m.name=name;m.castShadow=cast;m.receiveShadow=receive;scene.add(m);return m;
  }

  // One texture atlas for floor lettering and the high-level wayfinding bands.
  const atlas=document.createElement('canvas');
  atlas.width=2048;atlas.height=1024;
  const paint=atlas.getContext('2d'), positions=[], uvs=[], slots=new Map();
  function stencil(x,y,z,width,h,text,ink,wall=false,reverse=false){
    const key=text+ink;
    if(!slots.has(key)){
      const id=slots.size, l=(id%4)*512,t=Math.floor(id/4)*128;
      paint.font='900 100px Arial, sans-serif';paint.textBaseline='middle';paint.textAlign='center';
      paint.fillStyle='#'+ink.toString(16).padStart(6,'0');
      paint.save();paint.translate(l+256,t+66);
      paint.scale(490/paint.measureText(text).width,1.32);paint.fillText(text,0,0);paint.restore();
      slots.set(key,[l/2048,1-t/1024]);
    }
    const [u,v]=slots.get(key);
    for (const [i,j] of [[0,1],[1,1],[1,0],[1,0],[0,0],[0,1]]){
      positions.push(x+(i-.5)*width*(reverse?-1:1),y+(wall?(.5-j)*h:0),z+(wall?0:(j-.5)*h));
      uvs.push(u+i/4,v-j/8);
    }
  }
  // Deep salt water, lit strips of ripples, and two layers of low-poly ridge lines.
  tile(0,-5,-75,260,460,0x338da2);
  for(let i=0;i<970;i++){
    const x=(rand()-.5)*120,z=(rand()-.5)*215-45;
    if(abs(x)>15||abs(z)>20)tile(x,-4.97,z,.35+rand()*3,rand()*.11,rand()>.88?0x99dcdb:0x52a9b9);
  }
  function coast(cx,cz,rx,rz,h,hue) {
    const rings=[],n=20;
    for(let i=0;i<n;i++){
      const t=i*PI*2/n,j=.72+rand()*.42,
        p=(scale,y,dx=0)=>[cx+rx*(dx+cos(t)*scale*j),y,cz+rz*sin(t)*scale*j];
      rings.push([p(1.06,-5.25),p(.8,-3+rand()*2),p(.5,h*(.14+rand()*.41),.07),p(.22,h*(.51+rand()*.35),.12)]);
    }
    for(let i=0;i<n;i++){
      const a=rings[i],b=rings[(i+1)%n];
      for(let k=0;k<3;k++){
        tri(a[k],a[k+1],b[k],tint(hue,.65+rand()*.5));
        tri(a[k+1],b[k+1],b[k],tint(hue,.8+rand()*.44));
      }
      tri(a[3],[cx+rx*.19,h,cz],b[3],tint(hue,1+rand()*.44));
    }
  }
  for(const [x,z,w,h,y] of [[-38,-53,25,14,26],[-40,-81,21,19,18],[39,-64,23,19,16],[36,-103,20,25,24],[-39,-110,22,25,14],[4,-202,43,17,16],[-37,-134,20,24,21],[37,-152,22,27,12],[-41,-175,22,21,17],[58,-18,28,25,24],
      [61,24,16,23,11],[-58,1,20,33,21],[-33,52,28,18,12],[6,72,26,15,23],[32,56,19,12,7]])
    coast(x,z,w,h,y,0x52768c);
  for(const [x,z,w,h,y] of [[-34,-32,11,11,5],[29,-34,8,6,2],[-34,21,10,20,8],[32,19,9,9,3],[15,40,9,6,1]])
    coast(x,z,w,h,y,0x49757a);
  const hubs=[],rotors=[];
  for(const [x,z,h] of [[16,-94,10],[-19,-88,9],[16,-121,6],[-20,-163,13],[10,-181,8],[22,-172,9],[14,-44,6.35],[24,-48,5.6],[-17,-47,6.8],[39,5,15],[-30,34,17],[2,52,14]]){
    rod([x,-5,z],[x,h,z],.46,chalk,.23,10);
    rod([x,-5,z],[x,-2,z],.56,orange,.55,10);
    box(x,h,z,.78,.69,1.72,chalk);
    box(x,h,z+.91,.44,.44,.16,orange);
    hubs.push([x,h,z+1.1]);
  }
  bake('Outer shoals');
  for (const [x,y,z] of hubs) {
    const len=y*.495;
    for(let i=0;i<3;i++) {
      const t=i*2*PI/3,p=(a,b)=>[a*cos(t)-b*sin(t),a*sin(t)+b*cos(t),0];
      quad(p(-.08,0),p(.15,0),p(.41,.3*len),p(-.13,.27*len),chalk);
      quad(p(-.13,.27*len),p(.41,.3*len),p(-.22,len),p(-.33,len),chalk);
      tri(p(-.33,len),p(-.22,len),p(-.34,1.05*len),orange);
    }
    const rotor=bake('Sea turbine');rotor.position.set(x,y,z);rotor.rotation.z=rand()*PI;
    rotor.userData.phase=rotor.rotation.z;
    rotors.push(rotor);
  }
  for(let part=0;part<6;part++){
  const gold=[0xffc424,0xc074ff,0x18dfdb,0xff6731,0x14e8ab,0x469bff][part], ink=0x162733
  const offset=part*-30
  const markStart=positions.length
  box(0,-1.6,-1,19,.72,30,steel)
  // Aperture in the deck isolates the active geometry from the apron.
  for(const s of [-1,1]){
    box(s*6.25,-.66,-1,6.5,1.28,30,steel)
    for(let i=0;i<10;i++){
      const z=-14.5+3*i
      box(s*6.85,-.032,z,5.29,.064,2.985,tint(granite,.88+rand()*.17))
      tile(8.93*s,.004,z,.115,2.994,chalk)
      tile(8.8*s,.004,z,.037,2.994,chalk)
      box(9.29*s,.52,z,.088,1.04,.088,steel)
      box(9.29*s,.1,z,.17,.25,.17,dark)
      box(9.29*s,1.04,z,.08,.07,3.002,gold)
      for(const h of [.34,.68])box(9.29*s,h,z,.036,.04,3.002,steel)
      if(i%2) {
        tile(6.5*s,.006,z,3.7,.054,warm)
        for(let k=0;k<7;k++) tile(s*(5+k*.5),.006,z-.29,.042,.39,slate)
      }
    }
    box(s*3.59,-.045,-1,1.18,.086,30,blue)
    tile(s*3.055,.004,-1,.105,30,gold)
    tile(s*3.187,.004,-1,.028,30,chalk)
    for(let k=-16;k<=13;k++){
      for(let n=0;n<5;n++)tile(s*3.42,.004,k+.2*n,n?.135:.36,n?.02:.045,chalk)
      if((k-6)%4===0)stencil(s*3.866,.01,k,.415,.52,String(Math.abs(6-k)).padStart(2,'0'),chalk)
    }
    for(let z of [7,-11]){
      box(3.71*s,.075,z,.43,.15,.54,dark)
      box(3.71*s,.64,z,.21,1.12,.27,chalk)
      box(3.71*s,1.22,z,.24,.38,.28,dark)
      box(3.71*s,1.29,z,.247,.125,.285,gold)
      box(3.71*s,.48,z,.218,.44,.28,gold)
    }
    for(let z of [3,-2,-7,12]){
      box(4.7*s,.23,z,.55,.46,3.8,steel)
      box(4.7*s,.47,z,.56,.1,3.79,warm)
      box(4.7*s,.22,z,.57,.18,3.18,ink)
      for(let k=-3;k<=3;k++)box(4.7*s,.22,z+k*.42,.58,.11,.11,gold)
    }
    // Cantilevered lamps, folded pennants and sensor cabinets.
    for(let z of [-13,-4,9]){
      let x=s*8.28
      box(x,.4,z,.51,.8,.52,dark)
      box(x,.63,z,.52,.12,.53,gold)
      box(x,2.8,z,.135,5.6,.135,slate)
      rod([x,5.5,z],[x-s*.64,5.9,z],.072,slate)
      box(x-s*.95,5.9,z,.87,.12,.36,dark)
      box(x-s*.95,5.82,z,.78,.044,.32,chalk)
      box(x+s*.45,3.74,z,.81,2.64,.04,z===-4?gold:blue)
      for(let k=0;k<3;k++)box(x+s*.45,2.7+k*.145,z,.816,.075,.052,chalk)
    }
    // Sheltered equipment bays on the outer floating pontoons.
    for(let j=0;j<(part===2?1:2);j++){
      let x=s*13,z=8-18*j
      box(x,-1.55,z,5.4,3,10,dark)
      box(x,1,z,5.2,2,9.92,blue)
      for(let k=-4;k<=4;k++){
        box(x-s*2.63,1.28,z+k,.08,.94,.92,tint(glass,.75+rand()*.65))
        box(x-s*2.71,1.25,z+k+.5,.14,1.5,.055,steel)
      }
      box(x,2.15,z,6.5,.28,10.24,chalk)
      box(x,2.03,z,6.2,.11,10.36,gold)
      for(let k=0;k<2;k++)box(x,2.63,z+k*1.7,2,.72,1.32,slate)
    }
  }
  if(part){
    for(const [z0,n] of [[6,4],[-16,3]])for(let i=0;i<n;i++)for(let x=-2;x<=2;x+=2){
      const z=z0+2*i+1
      box(x,-.25,z,1.995,.5,1.995,tint(0x7b909b,.92+.08*rand()))
      for(let dx of [-.93,.93])for(let dz of [-.93,.93])tile(x+dx,.001,z+dz,.022,.022,steel)
    }
    for(const x of [-2.92,2.92]){
      tile(x,.002,10,.042,8,chalk);tile(x,.002,-13,.042,6,chalk)
    }
    stencil(0,.006,9.7,3.1,.79,['','CHAOS','UPDRAFT','IMPACT','BREAKAWAY','SWING'][part],chalk)
    if(part===2)for(let x of [-5.75,5.75])for(let z of [-9,-2,5]){
      box(x,4.85,z,.17,9.7,.18,ink)
      for(let i=0;i<10;i++)box(x,i+.5,z,.29,.09,.27,gold)
      box(x,9.75,z,.28,.25,.3,chalk)
    }
  }
  if(!part)box(0,-.43,16.25,6,.855,4.5,asphalt)
  if(part===5)box(0,-.43,-18.25,6,.855,4.5,asphalt)
  for(let i=0;i<2;i++){
    const z=i?-11:7
    tile(0,.004,z,6,.092,chalk)
    tile(0,.004,z+.115,6,.035,chalk)
    for(let s of [-1,1]){
      stencil(s*2.14,.009,z+.53,1.16,.53,i?'END':'START',chalk)
      for(let k=0;k<7;k++){
        const x=s*(1.56+k*.18)
        quad([x,.005,z-.38],[x+s*.092,.005,z-.38],[x+s*.245,.005,z-.086],[x+s*.153,.005,z-.086],gold)
      }
    }
  }
  for(let z of [7.76,8.26,8.76,11.5,12,12.5,-13,-13.5,-14])for(let s of [-1,1])
    quad([0,.006,z-.25],[s*.37,.006,z-.03],[s*.37,.006,z+.11],[0,.006,z-.11],chalk)
  // Timing gantries. No crossbar over the active span.
  for(const z of (part?[-16.8]:[-16.8,15.75])){
    for(let s of [-1,1]){
      box(s*3.55,2,z,.46,4,.6,dark)
      box(s*3.55,.82,z,.55,1.64,.67,warm)
      for(let j=0;j<4;j++)box(s*3.55,.34+j*.32,z,.56,.13,.69,gold)
      rod([s*3.55,2.38,z],[s*2.12,3.86,z],.108,steel)
    }
    if(part===2)continue
    box(0,4,z,7.6,1.04,.67,ink)
    box(0,4.55,z,7.72,.108,.7,gold)
    box(0,3.48,z,7.62,.052,.71,steel)
    stencil(0,4,z+(z<0?.34:-.34),4.2,.8,['F I E L D L A B','A I R   L A B','I M P A C T','B R E A K A W A Y','P E N D U L U M S','F I N I S H'][part],chalk,true,z>0)
    for(const s of [-1,1])for(let k=0;k<3;k++)box(s*(2.77+.22*k),4,z,.114,.49,.71,gold)
  }
  for(let j=markStart+2;j<positions.length;j+=3)positions[j]+=offset
  bake('Test deck '+part,true,true).position.z=offset
  }
  const typeGeo=new T.BufferGeometry();
  typeGeo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  typeGeo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const tex=new T.CanvasTexture(atlas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  const type=new T.Mesh(typeGeo,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,transparent:true,depthWrite:false}));
  type.name='Markings';scene.add(type);
  return {update(t){for(const r of rotors)r.rotation.z=r.userData.phase+.37*t;}};
}
