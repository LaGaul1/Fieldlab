// Breakwater, a coastal gait testing platform. Y up, metres, start facing -Z.
function buildArena(scene) {
  const T = THREE, {sin,cos,PI,abs,max,min} = Math;
  const chalk=0xf2f3e8, warm=0xe4e1d5, granite=0xa1b0b4, asphalt=0x546e7c,
        blue=0x23394a, dark=0x162d40, steel=0x526b7a, glass=0x387181,
        orange=0xff6626, aqua=0x06c7c0, ice=0x94e7dc, slate=0x385163;
  let seed=713;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const color=c=>new T.Color(c), tint=(c,k)=>color(c).multiplyScalar(k);
  function height(x,z) {
    if (abs(z)>8) return 0;
    if(abs(x+6)<=2.5) return min(8,1+Math.floor((8-abs(z))/.45+1e-9))*.15;
    if(abs(x-6)<=2.5) return min(1.2,(8-abs(z))*.2);
    return 0;
  }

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
  atlas.width=2048;atlas.height=2048;
  const paint=atlas.getContext('2d'), positions=[], uvs=[], slots=new Map();
  function stencil(x,y,z,width,h,text,ink,wall=false,reverse=false){
    const key=text+ink;
    if(!slots.has(key)){
      const id=slots.size, l=(id%4)*512,t=Math.floor(id/4)*128;
      paint.font='900 100px Arial, sans-serif';paint.textBaseline='middle';paint.textAlign='center';
      paint.fillStyle='#'+ink.toString(16).padStart(6,'0');
      paint.save();paint.translate(l+256,t+66);
      paint.scale(490/paint.measureText(text).width,1.32);paint.fillText(text,0,0);paint.restore();
      slots.set(key,[l/2048,1-t/2048]);
    }
    const [u,v]=slots.get(key);
    for (const [i,j] of [[0,1],[1,1],[1,0],[1,0],[0,0],[0,1]]){
      positions.push(x+(i-.5)*width*(reverse?-1:1),y+(wall?(.5-j)*h:0),z+(wall?0:(j-.5)*h));
      uvs.push(u+i/4,v-j/16);
    }
  }
  // Deep salt water, lit strips of ripples, and two layers of low-poly ridge lines.
  tile(0,-5,0,230,230,0x338da2);
  for(let i=0;i<970;i++){
    const x=(rand()-.5)*120,z=(rand()-.5)*120;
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
  for(const [x,z,w,h,y] of [[-38,-53,25,14,21],[-11,-71,26,13,9],[33,-64,25,19,16],[58,-18,28,25,24],
      [61,24,16,23,11],[-58,1,20,33,21],[-33,52,28,18,12],[6,72,26,15,23],[32,56,19,12,7]])
    coast(x,z,w,h,y,0x557e91);
  for(const [x,z,w,h,y] of [[-34,-32,11,11,5],[29,-34,8,6,2],[-34,21,10,20,8],[32,19,9,9,3],[15,40,9,6,1]])
    coast(x,z,w,h,y,0x49757a);
  const hubs=[],rotors=[];
  for(const [x,z,h] of [[11,-49,16],[25,-54,13],[-7,-60,10],[39,5,15],[-30,34,17],[2,52,14]]){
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
  // Main deck. Expansion joints and flush lane paint.
  box(0,-.39,0,31,.72,43,steel);
  for(let i=0;i<10;i++)for(let j=0;j<14;j++)
    box(-13.5+3*i,-.02,-19.5+3*j,2.986,.04,2.986,tint(warm,.92+.075*rand()));
  for(const c of [-6,0,6]){
    tile(c,.002,0,5,40,c===0?asphalt:granite);
    for(const sign of [-1,1]) {
      tile(c+2.42*sign,.004,0,.064,40,chalk);
      tile(c+2.29*sign,.004,0,.016,40,chalk);
      for(let i=-19;i<=19;i++)tile(c+2.13*sign,.004,i,i%5?.134:.32,.033,chalk);
    }
    const ink=c===0?chalk:dark,acc=c<0?orange:c>0?aqua:chalk;
    tile(c,.005,10,4.98,.092,ink);tile(c,.005,-10,4.98,.092,ink);
    const name=c<0?'STAIRS':c>0?'GRADE':'SPRINT',index=c<0?'01':c>0?'03':'02';
    stencil(c-1.65,.009,9.13,.99,1.12,index,ink);
    stencil(c+.58,.009,9.12,2.4,.59,name,ink);
    tile(c-.87,.006,9.1,.067,.86,acc);
    stencil(c,.009,-14,2.62,3.20,index,ink);
    for(let i=0;i<3;i++) for(const sign of [-1,1]){
      const z=14+i*1.1;
      quad([c,.006,z],[c+sign*.84,.006,z+.46],[c+sign*.84,.006,z+.68],[c,.006,z+.22],acc);
    }
  }
  for (const sign of [-1,1]) {
    tile(3*sign,.002,0,.25,41,slate);
    for(let i=-100;i<=100;i++)tile(3*sign,.004,i*.2,.25,.034,granite);
    tile(13.5*sign,.002,0,.08,40,blue);
    tile(13.75*sign,.002,0,.18,40,orange);
    tile(9.3*sign,.002,0,.05,40,blue);
    tile(11.3*sign,.002,0,.044,40,chalk);
    for(let i=-18;i<=18;i+=6){
      tile(11.4*sign,.003,i,4.2,.048,chalk);
      stencil(12.95*sign,.007,i+.45,.58,.55,String(18-i).padStart(2,'0'),blue);
    }
    for(let i=-8;i<=8;i+=4) {
      const z=i+.15;
      stencil(1.83*sign,.007,z,.44,.39,String(10-i).padStart(2,'0'),chalk);
    }
    tile(0,.003,sign*19.6,27,.12,orange);
  }
  for (let i=-8;i<=8;i+=2)tile(0,.006,i,.054,.52,ice);
  // Contact shading along long side faces keeps support edges readable.
  for(const side of [-1,1])for (const lane of [-6,6]){
    const x=lane+side*2.5;
    quad([x,.004,7.84],[x,.004,-7.84],[x+side*.26,.004,-7.84],[x+side*.26,.004,7.84],
      tint(granite,.61),tint(warm,.96));
  }
  bake('Competition deck',false,true);

  for(const s of [-1,1]) {
    for(let i=0;i<8;i++) {
      const z=(8-.45*i)*s, y=.15*(i+1);
      box(-6,y/2,z-.225*s,5,y,.45,tint(warm,i%2?.99:.96));
      box(-6,y-.075,z,5,.15,.005,slate);
      tile(-6,y+.003,z-.035*s,5,.065,i===0||i===7?orange:chalk);
      for (const edge of [-1,1]) {
        tile(-6+2.34*edge,y+.004,z-.225*s,.18,.45,orange);
        box(-6+2.34*edge,y-.075,z+s*.004,.18,.15,.006,orange);
      }
    }
    const surface=(x,w,a,b,h,col)=>{
      const p=(side,d)=>[x+side*w/2,(8-d)*.2+h,d*s];
      quad(p(-1,a),p(1,a),p(1,b),p(-1,b),col);
    };
    surface(6,5,8,2,0,blue);
    for (const edge of [-1,1]){
      const x=6+edge*2.5;
      tri([x,0,8*s],[x,0,2*s],[x,1.2,2*s],steel);
      surface(6+2.31*edge,.22,8,2,.005,aqua);
      surface(6+2.12*edge,.045,8,2,.005,chalk);
    }
    for(let i=0;i<12;i++)surface(6,4.15,8-i*.5,7.975-i*.5,.005,steel);
    for(let i=0;i<3;i++)for(const edge of [-1,1]){
      const p=(x,d)=>[6+x*edge,(8-d)*.2+.01,d*s],z=6.8-i*1.75;
      quad(p(0,z-.52),p(1,z),p(1,z+.21),p(0,z-.31),ice);
    }
    box(-6+s*2.48,.55,0,.05,1.1,8.8,slate);
  }
  box(-6,.6,0,5,1.2,8.8,warm);
  box(6,.6,0,5,1.2,4,blue);
  for(const s of [-1,1]){
    tile(-6+2.34*s,1.205,0,.18,8.8,orange);
    tile(6+2.31*s,1.205,0,.22,4,aqua);
    tile(6+2.12*s,1.205,0,.045,4,chalk);
  }
  stencil(-6,1.21,0,2.33,1.2,'+1.20',steel);
  stencil(6,1.21,0,2.33,1.2,'+1.20',chalk);
  bake('Stair bank and incline',true,true);
  // Cable perimeter and warning bands. Beyond the walking bounds.
  for(const s of [-1,1]){
    for(const y of [.23,.48,.74,.98]){
      box(15*s,y,0,.06,.05,42,y===.98?blue:steel);
      box(0,y,21*s,30,.05,.06,y===.98?blue:steel);
    }
    for(let i=-21;i<=21;i+=3) {
      box(15*s,.5,i,.123,1.06,.139,blue);
      box(15*s,1,i,.14,.12,.16,orange);
      if(abs(i)<=12){
        box(i,.5,21*s,.14,1.06,.123,blue);
        box(i,1,21*s,.16,.12,.14,orange);
      }
    }
    box(14.97*s,.04,0,.44,.16,42,chalk);
    box(0,.04,20.96*s,30,.16,.44,chalk);
    for(let i=-18;i<=18;i+=6)box(14.97*s,.13,i,.44,.025,2,orange);
    for(let i=-12;i<=12;i+=6)box(i,.13,20.96*s,2,.025,.44,orange);
  }
  // The timing bridges leave the view open at track height.
  for(const sign of [-1,1]){
    const z=sign*27;
    box(0,5,z,31.8,1.54,1.84,blue);
    box(0,5.83,z,32.2,.17,2.19,chalk);
    box(0,4.24,z,31.7,.11,2.03,orange);
    box(0,5.98,z,31.7,.16,.71,granite);
    box(0,5,z-sign*.95,10.7,1.54,.105,dark);
    stencil(0,5,z-sign*1.015,8.6,.99,'F I E L D L A B',chalk,true,sign>0);
    for(const s of [-1,1]){
      box(13*s,.1,z,1.9,10.1,2.6,slate);
      box(13*s,3.02,z-1.33*sign,1.9,5.66,.12,orange);
      box(13*s,1.24,z-1.43*sign,1.9,1.65,.13,warm);
      box(13*s,5.1,z,2.16,1.82,2.84,chalk);
      box(13*s,6.6,z,.19,1.53,.2,steel);
      box(13*s,7.39,z,1.32,.45,.51,steel);
      for(const i of [-.44,-.15,.15,.44])box(13*s+i,7.4,z-.26*sign,.235,.32,.035,chalk);
      stencil(13*s,3.14,z-1.405*sign,1.45,1.43,'15',dark,true,sign>0);
      for(let i=0;i<3;i++) {
        const c=(6.5+i*.92)*s,y=4.56,f=z-.94*sign;
        quad([c,y,f],[c+.43*s,y,f],[c+.9*s,y+.88,f],[c+.47*s,y+.88,f],s===sign?orange:aqua);
      }
      for(let i=0;i<8;i++)box((9.83+i*.22)*s,5,z-sign*.93,.11,1.42,.1,steel);
      for(const a of [-1,1]) {
        rod([13*s,1,z+a*.64],[10*s,4.2,z+a*.64],.15,steel);
        rod([13*s,1,z+a*.64],[15*s,4.2,z+a*.64],.15,steel);
      }
    }
  }
  const westStart=xyz.length;
  // West pavilion: cantilever roof, mullion fins and split gallery.
  box(-22,-.67,0,9,1.22,37,blue);
  box(-24,3,0,5,6.1,36,slate);
  box(-21.34,3,0,.46,6.1,35.9,glass);
  for(let i=-18;i<=18;i++){
    box(-21.08,3,i,.19,6.1,.086,blue);
    if(i%4===0)box(-20.7,3.38,i,.99,6.7,.19,warm);
  }
  for (const y of [2.66,5.82]){
    box(-20.47,y+.44,0,1.35,.08,36,blue);
    box(-20.1,y,0,2.55,.55,36.4,chalk);
    box(-18.79,y,0,.1,.2,36.45,y>4?orange:slate);
  }
  for(let i=0;i<3;i++) {
    box(-17.75-i*.55,i*.23,0,1,.42,35.9,granite);
    box(-17.75-i*.55,i*.23+.196,0,1,.064,35.9,warm);
  }
  for(let i=-17;i<18;i+=4){
    box(-18.9,6.26,i,4.8,.19,.35,slate);
    rod([-20.5,3.63,i],[-16.77,6.27,i],.109,steel);
  }
  box(-20.3,6.53,0,9,.28,38,warm);
  box(-15.75,6.53,0,.19,.28,38,orange);
  for(const z of [-15,0,15]){
    box(-20.4,3,z,2.49,6.17,2.55,warm);
    box(-19.14,3,z,.3,5.65,1.65,slate);
    for(let i=0;i<8;i++)box(-18.95,i*.48+1,z,.1,.18,1.39,orange);
  }
  for(let i=westStart;i<xyz.length;i+=3) xyz[i]-=2;
  const eastStart=xyz.length;
  // East service towers and maritime signal masts.
  for(const z of [-15,15]){
    box(21,.05,z,5,10,5,warm);
    box(20.89,2.16,z,5,1.61,5.19,blue);
    box(20.77,4.85,z,5.5,.48,5.55,orange);
    box(21,5.36,z,2.7,.56,2.67,steel);
    rod([21,5.6,z],[21,10,z],.12,blue,.064);
    box(21,9.86,z,.22,.29,.22,orange);
    box(21,8.46,z,2.56,.09,.16,blue);
    box(20.2,7.92,z,1.8,.47,.14,steel);
    for(let i=0;i<6;i++)box(18.28,2.23,z+1.74-i*.7,.19,1.78,.095,steel);
  }
  // Perimeter decks remain clear of the orbit camera.
  for(let i=eastStart;i<xyz.length;i+=3) xyz[i]+=2.8;
  bake('Breakwater structures',true,true);

  for(const [name,x,z,w,d,h,c] of course){
    if(name==='Bank'){
      const a=x-w/2,b=x+w/2,f=z-d/2,g=z+d/2
      quad([a,.05,f],[a,.05,g],[b,.71,g],[b,.71,f],c)
      for(const v of [f,g])quad([a,0,v],[a,.05,v],[b,.71,v],[b,0,v],blue)
      for(const v of [a,b])box(v,v===a?.025:.355,z,.018,v===a?.05:.71,d,orange)
      continue
    }
    if(h>0)box(x,h/2,z,w,h,d,blue)
    tile(x,h+.011,z,w,d,c)
    for(const side of [-1,1]){
      tile(x+side*(w/2-.05),h+.014,z,.065,d,chalk)
      tile(x,h+.014,z+side*(d/2-.045),w,.05,chalk)
      if(h>.16)box(x,h*.7,z+side*d/2,w,.075,.015,c)
    }
    if(name==='Hurdle'||name==='Baffle'){
      for(let i=-4;i<=4;i++)for(const side of [-1,1])
        box(x+w*i/11,h*.38,z+side*(d/2+.007),w*.045,h*.37,.009,orange)
    }
    if(d>2&&name!=='Turntable'){
      stencil(x,h+.019,z,w*.78,.48,name.toUpperCase(),chalk)
      for(let i=-1;i<=1;i+=2)for(let j=0;j<4;j++)tile(x,h+.016,z+i*(d*.5-.2-.12*j),w*.75,.032,chalk)
    }
  }
  bake('Obstacle circuit',true,true)
  const disc=new T.Group();scene.add(disc)
  for(let i=0;i<12;i++){
    const mesh=new T.Mesh(new T.RingGeometry(1.65,2.19,10,1,i*PI/6,.45),new T.MeshBasicMaterial({color:i%3?aqua:orange,side:T.DoubleSide}))
    mesh.rotation.x=-PI/2;disc.add(mesh)
  }
  disc.position.set(11,.023,-5)
  const belt=[]
  for(let i=0;i<10;i++){
    const a=new T.Mesh(new T.BoxGeometry(3.8,.012,.09),new T.MeshBasicMaterial({color:aqua}))
    scene.add(a);belt.push(a)
  }
  const typeGeo=new T.BufferGeometry();
  typeGeo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  typeGeo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const tex=new T.CanvasTexture(atlas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  const type=new T.Mesh(typeGeo,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,transparent:true,depthWrite:false}));
  type.name='Markings';scene.add(type);
  return {height:field(height),update(t){disc.rotation.y=-1.2*t;belt.forEach((b,i)=>b.position.set(-11,.026,-6.5-((i*.7+t*2)%7)));for(const r of rotors)r.rotation.z=r.userData.phase+.37*t;}};
}
