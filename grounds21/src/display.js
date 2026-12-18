'use strict'
const el=id=>document.getElementById(id), view=el('view')
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.035,145)
const render=new THREE.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance'})
render.shadowMap.enabled=true
render.shadowMap.type=THREE.PCFSoftShadowMap
scene.fog=new THREE.Fog(0xcae0ea,26,126)
const sky=new THREE.Mesh(new THREE.SphereGeometry(118,32,20),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,
  vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 dir;void main(){
    vec3 n=normalize(dir);
    float f=smoothstep(-.05,.6,n.y);
    vec3 c=mix(vec3(.83,.93,.95),vec3(.19,.53,.79),pow(f,.5));
    c+=vec3(1.,.85,.60)*pow(max(0.,dot(n,normalize(vec3(.45,.48,-.72)))),20.)*.32;
    gl_FragColor=vec4(c,1.);
  }`}))
scene.add(sky)
const sun=new THREE.DirectionalLight(0xfff3d8,2.08)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:51})
sun.shadow.mapSize.set(1536,1536)
sun.shadow.bias=-.00022;sun.shadow.normalBias=.034
const rim=new THREE.DirectionalLight(0xc7e8ff,.72)
rim.position.set(-2,3,-4)
scene.add(sun,sun.target,new THREE.HemisphereLight(0xfffaff,0xb2cbde,1.45),rim)
const arena=buildArena(scene), rig=buildRunner(scene)
let low=false,fps=60
function resizeStage(){
  const w=view.clientWidth,h=view.clientHeight
  const offset=compact||w<721?0:Math.max(0,$('settings').getBoundingClientRect().right-10)*.46
  camera.fov=w/h<1?58:44
  camera.setViewOffset(w,h,-Math.round(offset),0,w,h)
  camera.aspect=w/h;camera.updateProjectionMatrix()
  render.setPixelRatio(Math.min(devicePixelRatio,low?.72:1.6,(low?990:2200)/w))
  render.setSize(w,h,false)
  render.shadowMap.enabled=!low
}
addEventListener('resize',resizeStage)
function radial(){
  const c=document.createElement('canvas');c.width=c.height=128
  const g=c.getContext('2d'),fill=g.createRadialGradient(64,64,0,64,64,64)
  fill.addColorStop(0,'#091420cc');fill.addColorStop(1,'#09142000')
  g.fillStyle=fill;g.fillRect(0,0,128,128)
  return new THREE.CanvasTexture(c)
}
const shade=radial()
const shadows=[0,1,2].map(i=>{
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(i? .30:1.25,i?.53:1.14),new THREE.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}))
  mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh
})
const traces=new THREE.Group()
scene.add(traces);traces.visible=false
const tracks=[0x65e5eb,0xffda43,0xffffff].map(color=>{
  const line=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(97*3),3)),
    new THREE.LineBasicMaterial({color,transparent:true,opacity:.92,depthTest:false}))
  line.frustumCulled=false;line.renderOrder=20;traces.add(line);return line
})
const points=tracks.map(line=>{
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.038,12,8),new THREE.MeshBasicMaterial({color:line.material.color,depthTest:false,transparent:true}))
  ball.renderOrder=21;traces.add(ball);return ball
})
function drawTracks(history,index){
  const n=Math.min(97,index+1)
  tracks.forEach((line,j)=>{
    const arr=line.geometry.attributes.position
    for(let k=0;k<n;k++){
      const p=history[index-k].pose, v=j===2?p.hip:j?p.R.ankle:p.L.ankle
      arr.setXYZ(k,v.x,v.y,v.z)
      if(k===0)points[j].position.copy(v)
    }
    arr.needsUpdate=true;line.geometry.setDrawRange(0,n)
  })
}
const rings=colors.map(c=>{
  const mesh=new THREE.Mesh(new THREE.RingGeometry(.077,.095,32),
    new THREE.MeshBasicMaterial({color:c,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}))
  mesh.rotation.x=-Math.PI/2;traces.add(mesh);mesh.renderOrder=23;return mesh
})
const normals=colors.map(c=>{
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(),V()]),new THREE.LineBasicMaterial({color:c,transparent:true,depthTest:false}))
  line.frustumCulled=false;line.renderOrder=22;traces.add(line);return line
})
// Pixel-sized markers keep the contacts readable across chase and orbit
// cameras. The joints share a single position buffer and a single draw.
function traceMarkers(count,ring){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  function circle(radius,color,width){
    ctx.beginPath();ctx.arc(48,48,radius,0,Math.PI*2)
    if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
    else{ctx.fillStyle=color;ctx.fill()}
  }
  if(ring){
    circle(36,'#241331',20);circle(36,'#ff3469',15);circle(36,'#fffbd1',6)
    circle(8,'#241331');circle(5,'#fffbd1')
  }else{
    circle(47,'#0b1627');circle(33,'#abff53');circle(15,'#ffffff')
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3))
  const dots=new THREE.Points(geometry,new THREE.PointsMaterial({
    map,size:11,sizeAttenuation:false,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false
  }))
  dots.visible=false;dots.frustumCulled=false;dots.renderOrder=ring?25:24
  traces.add(dots)
  return dots
}
const bodyTouches=traceMarkers(bodyJoints.length,false),strikeRing=traceMarkers(1,true)
function drawBodyContacts(f){
  const rag=f.rag
  bodyTouches.visible=false
  if(!rag)return
  const positions=bodyTouches.geometry.attributes.position
  let count=0
  if(rag.contacts.length){
    const joints=bodyPoints(f.pose)
    for(let i=0;i<joints.length;i++){
      if(!rag.contacts.includes(bodyJoints[i][0]))continue
      const p=joints[i]
      positions.setXYZ(count++,p.x,p.y,p.z)
    }
    positions.needsUpdate=true
  }
  bodyTouches.geometry.setDrawRange(0,count)
  bodyTouches.visible=count>0
}

// Allocate the trace graphics once. A dark keyline and light inner edge keep
// their shapes visible over both the grey concrete and the runner's kit.
function traceIcon(w,h,paint){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const g=canvas.getContext('2d')
  g.lineCap=g.lineJoin='round'
  paint(g)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  return map
}
const traceInk={depthTest:false,depthWrite:false,transparent:true,toneMapped:false,fog:false}
const stepAim=new THREE.Mesh(new THREE.PlaneGeometry(.38,.38),
  new THREE.MeshBasicMaterial({...traceInk,side:THREE.DoubleSide,map:traceIcon(160,160,g=>{
    g.translate(80,80)
    g.beginPath()
    for(let i=0;i<4;i++){
      g.moveTo(33,0);g.lineTo(71,0)
      g.moveTo(54*Math.cos(.21),54*Math.sin(.21));g.arc(0,0,54,.21,Math.PI/2-.21)
      g.rotate(Math.PI/2)
    }
    g.moveTo(-11,0);g.lineTo(11,0);g.moveTo(0,-11);g.lineTo(0,11)
    g.lineWidth=17;g.strokeStyle='#0a2135';g.stroke()
    g.lineWidth=9;g.strokeStyle='#69ff9e';g.stroke()
  })}))
stepAim.rotation.x=-Math.PI/2
stepAim.visible=false;stepAim.renderOrder=24;traces.add(stepAim)

const arrowMap=traceIcon(192,64,g=>{
  g.beginPath();g.moveTo(7,24);g.lineTo(120,24);g.lineTo(114,7)
  g.lineTo(185,32);g.lineTo(114,57);g.lineTo(120,40);g.lineTo(7,40);g.closePath()
  g.lineWidth=13;g.strokeStyle='#241331';g.stroke()
  g.lineWidth=6;g.strokeStyle='#fffbd1';g.stroke()
  g.fillStyle='#ff3469';g.fill()
})
// A near-axial impulse would have an indeterminate 2D direction. Show the
// point of the arrow when coming towards us and its tail when going away.
const axialMaps=[false,true].map(towards=>traceIcon(64,64,g=>{
  g.fillStyle='#241331';g.beginPath();g.arc(32,32,31,0,Math.PI*2);g.fill()
  g.strokeStyle=g.fillStyle='#fffbd1'
  g.beginPath()
  if(towards){g.arc(32,32,16,0,Math.PI*2);g.fill()}
  else{g.moveTo(18,18);g.lineTo(46,46);g.moveTo(46,18);g.lineTo(18,46);g.lineWidth=10;g.stroke()}
}))
const impulseArrow=new THREE.Sprite(new THREE.SpriteMaterial({...traceInk,map:arrowMap,sizeAttenuation:false}))
impulseArrow.visible=false;impulseArrow.frustumCulled=false;impulseArrow.renderOrder=26
traces.add(impulseArrow)
const hitDir=V(),hitFrom=V(),hitTo=V()
function drawStrike(history,index){
  strikeRing.visible=impulseArrow.visible=false
  // Use the most recent recorded strike, including glancing hits while
  // upright. A ragdoll point persists, so only use it on its trigger tick.
  for(let i=index;i>=0;i--){
    const s=history[i],age=(history[index].tick-s.tick)/(.42*HZ)
    if(age>=1)break
    const e=s.effects,p=s.rag?.point,origin=impulseArrow.position
    if(e&&Number.isFinite(e.hitX+e.hitY+e.hitZ))origin.set(e.hitX,e.hitY,e.hitZ)
    else if(p&&(s.fallEvent==='Knockdown'||e?.hits||e?.ix||e?.iy||e?.iz||s.input?.ix||s.input?.iz))origin.copy(p)
    else continue
    const at=strikeRing.geometry.attributes.position
    at.setXYZ(0,origin.x,origin.y,origin.z);at.needsUpdate=true
    const size=26+26*age,opacity=1-age*age
    strikeRing.material.size=size
    strikeRing.material.opacity=opacity
    strikeRing.visible=true
    if(!(e?.impulse>0)||!Number.isFinite(e.impulse+e.nx+e.ny+e.nz))return
    hitDir.set(e.nx,e.ny,e.nz)
    if(hitDir.lengthSq()<1e-10)return
    hitDir.normalize()
    const facing=hitFrom.subVectors(camera.position,origin).normalize().dot(hitDir)
    const arrow=impulseArrow,mat=arrow.material,strength=clamp(e.impulse/360)
    const pixel=2/(view.clientHeight*camera.projectionMatrix.elements[5])
    mat.opacity=opacity
    if(Math.abs(facing)>.985){
      mat.map=axialMaps[+(facing>0)];mat.rotation=0
      arrow.center.set(.5,.5);arrow.scale.setScalar((10+10*strength)*pixel)
    }else{
      // Project from the recorded point so an offset chase camera or an
      // orbit during a paused replay shows the same world-space direction.
      hitFrom.copy(origin).project(camera)
      hitTo.copy(origin).addScaledVector(hitDir,.01).project(camera).sub(hitFrom)
      mat.map=arrowMap;mat.rotation=Math.atan2(hitTo.y,hitTo.x*camera.aspect)
      const length=35+80*strength
      arrow.scale.set(length*pixel,(17+8*strength)*pixel,1)
      arrow.center.set(-size*.5/length,.5)
    }
    arrow.visible=true
    return
  }
}
const focus=V(),mode=$('cameraMode')
let yaw=0,pitch=.26,zoom=5.2,resetCam=true
function changeCam(){
  const a=[[0,.26,5.2],[Math.PI/2,.11,3.9],[1.25,.22,1.62],[0,1.54,6],[.34,.89,26]][mode.selectedIndex]
  ;[yaw,pitch,zoom]=a;resetCam=true
  mode.blur()
}
mode.onchange=changeCam
function orbit(x,y){
  yaw=wrap(yaw+x);pitch=clamp(pitch+y,.02,1.56)
}
function renderFrame(s,dt,index){
  const terrain=trial.terrain
  terrain.show(s.objects,s.root.z,mode.value==="Course")
  rig.update(s.pose,!!s.rag)
  arena.update(s.time)
  if(traces.visible){
    drawTracks(frames,index)
    drawBodyContacts(s)
    const aim=s.impact?.target
    stepAim.visible=!!aim&&Number.isFinite(aim.x+aim.y+aim.z)
    if(stepAim.visible){
      stepAim.position.copy(aim)
      stepAim.position.y-=.095 // saved ankle target to sole, independent of live terrain
    }
    s.contacts.forEach((c,i)=>{
      rings[i].visible=!s.rag&&(!stepAim.visible||c.target.distanceToSquared(aim)>.18*.18)
      rings[i].position.copy(c.target);rings[i].position.y-=.087
      const n=normals[i],a=n.geometry.attributes.position
      n.visible=!s.rag&&s.feet[i];a.setXYZ(0,...c.point.toArray());a.setXYZ(1,...c.point.clone().addScaledVector(c.normal,.27).toArray());a.needsUpdate=true
    })
  }
  for(let j=0;j<3;j++){
    const a=j?(j===1?s.pose.L:s.pose.R).ankle:s.root
    const b=shadows[j],g=j?s.contacts[j-1].point.y:s.root.y
    if(!j)b.scale.y=s.fall?1+clamp((.9-s.pose.hip.y+s.root.y)*1.25):1
    b.position.set(a.x,g+.009,a.z);b.rotation.z=-Math.atan2(s.pose.forward.x,-s.pose.forward.z)
    b.material.opacity=(j?.84:.52)*clamp(1-(a.y-g-(j?.095:0))/(j?.36:1.4))
  }
  const target=s.root.clone(),feet=mode.value==='Feet',wide=mode.value==='Course'
  target.y=s.pose.hip.y+(feet?-.58:mode.value==='Follow'?.33:.03)
  if(s.fall)target.y=Math.max(target.y,s.root.y+(feet?.24:.62))
  if(wide)target.set(0,0,originOf(s.zone)-1)
  const rise=mode.value==='Follow'?clamp(s.root.y/5):0
  if(resetCam||scrub||paused){focus.copy(target);resetCam=false}
  else{
    focus.x=mix(focus.x,target.x,1-Math.exp(-dt*24))
    focus.z=mix(focus.z,target.z,1-Math.exp(-dt*24))
    focus.y=mix(focus.y,target.y,1-Math.exp(-dt*10))
  }
  const tilt=mix(pitch,Math.max(pitch,.85),rise)
  const distance=zoom+rise*3.9,d=distance*Math.cos(tilt)
  camera.position.set(focus.x-Math.sin(yaw)*d,focus.y+distance*Math.sin(tilt),focus.z+Math.cos(yaw)*d)
  camera.position.y=Math.max(camera.position.y,.28)
  if(!wide&&Math.abs(camera.position.x)<3.75&&camera.position.y>=3.2&&camera.position.y<4.9){
    for(const z of [15.75,-16.8,-46.8,-106.8,-136.8,-166.8])
      if(Math.abs(camera.position.z-z)<.75)camera.position.y=5
  }
  camera.lookAt(focus);sky.position.copy(camera.position)
  if(traces.visible){camera.updateMatrixWorld();drawStrike(frames,index)}
  sun.target.position.copy(s.root);sun.position.copy(s.root).add(V(-8,14,5))
  render.render(scene,camera)
}
