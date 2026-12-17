'use strict'
const el=id=>document.getElementById(id), view=el('view')
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.035,145)
const render=new THREE.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance'})
render.shadowMap.enabled=true
render.shadowMap.type=THREE.PCFSoftShadowMap
scene.fog=new THREE.Fog(0xc9e0eb,23,97)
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
const arena=buildArena(scene), rig=buildRunner(scene), motor=new RunnerMotor(arena.height)
let low=false, quality=0, fps=60
function resize(){
  const w=innerWidth,h=innerHeight
  camera.aspect=w/h
  camera.fov=w/h<1?55:43;camera.updateProjectionMatrix()
  render.setPixelRatio(Math.min(devicePixelRatio,low?.85:1.6,(low?1200:2200)/w))
  render.setSize(w,h,false)
  render.shadowMap.enabled=!low
}
addEventListener('resize',resize);resize()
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
const tracks=[0x00ffdc,0xff8c49,0xffffff].map(color=>{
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
// Optional stroboscopic view uses the actual earlier skeletal poses.
const echoes=[]
let multi=false
function drawEchoes(index){
  if(multi&&scrub&&!echoes.length){
    for(let j=0;j<3;j++){
      const ghost=buildRunner(scene)
      const mat=new THREE.MeshBasicMaterial({color:0x50ffe2,transparent:true,opacity:[.33,.20,.10][j],depthWrite:false})
      ghost.root.traverse(o=>{if(o.isMesh){o.material=mat;o.castShadow=false}})
      echoes.push(ghost)
    }
  }
  echoes.forEach((e,j)=>{
    const past=index-(j+1)*22
    e.root.visible=multi&&scrub&&past>=0
    if(e.root.visible)e.update(historyFrames[past].pose)
  })
}
const controls=el('panel'), keys=new Set(), fixed=1/120
let yaw=0,pitch=.265,zoom=4.18,sideCam=false,lane=1,gamepad=false,padButtons=[],slow=false,trigger=false
let scrub=false,replaying=false,cursor=0,historyFrames=[],nowFrame,carry=0,pending=false,lastAction='',msgTime=0
let audio=null,sound=false,stepSoundAt=-1
function alertUser(txt){
  el('toast').textContent=txt;el('toast').style.opacity=1;msgTime=performance.now()+1850
}
function effect(kind){
  if(!sound||!audio||audio.state!=='running')return
  const t=audio.currentTime
  if(kind===1&&t-stepSoundAt<.115)return
  stepSoundAt=t
  const src=audio.createOscillator(),gain=audio.createGain()
  src.type='sine';src.frequency.setValueAtTime(kind===2?116:172,t)
  src.frequency.exponentialRampToValueAtTime(43,t+.08)
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(kind===2?.16:.063,t+.004)
  gain.gain.exponentialRampToValueAtTime(.0001,t+.11)
  src.connect(gain).connect(audio.destination);src.start();src.stop(t+.13)
}
function changeSound(){
  sound=!sound
  if(sound){audio??=new AudioContext();audio.resume();effect(1)}
  el('audio').textContent='Sound '+(sound?'on':'off')
}
const look=V(0,1,12)
function release(){keys.clear();pending=false;if(document.pointerLockElement)document.exitPointerLock()}
function toggleControls(){
  release()
  if(controls.open)controls.close();else controls.showModal()
}
function updateTips(){
  const items=gamepad?[['LS','Move'],['RT','Sprint'],['A','Jump'],['RB','Side'],['LS click','Flag'],['↓','Skip'],['LB','Compare'],['Menu','More']]:
    [['WASD','Move'],['Shift','Sprint'],['Space','Jump'],['C','Side'],['M','Flag'],['K','Skip'],['B','Compare'],['Click','Look']]
  el('tips').innerHTML=items.map(a=>'<span><kbd>'+a[0]+'</kbd>'+a[1]+'</span>').join('')
  el('shove').innerHTML='<kbd>'+(gamepad?'X':'F')+'</kbd>Shove'
  ;['slow','ghost','review','help'].forEach((id,i)=>el(id).firstChild.textContent=(gamepad?['LT','RS','View','Menu']:['T','V','R','H'])[i])
}
function saveData(){
  const file=new Blob([JSON.stringify({version:15,dt:fixed,units:'m, s, Y up',frames:historyFrames},
    (k,v)=>typeof v==='number'?+v.toFixed(5):v)],{type:'application/json'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file);a.download='Fieldlab-14-'+Date.now()+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function toggleReplay(){
  if(!scrub&&historyFrames.length<2)return
  scrub=!scrub;release();replaying=false;el('play').textContent='Play'
  el('review').classList.toggle('active',scrub)
  el('tips').hidden=scrub;el('timeline').hidden=!scrub;el('experiment').hidden=scrub
  cursor=historyFrames.length-1;el('scrub').max=cursor
  if(scrub){el('hud').hidden=false;alertUser('Replay  /  Orbit with the mouse or right stick')}
}
function play(){
  if(cursor>=historyFrames.length-1)cursor=0
  replaying=!replaying;el('play').textContent=replaying?'Pause':'Play'
}
const race=new Circuit()
const beacon=new THREE.Group();scene.add(beacon)
const ringMat=new THREE.MeshBasicMaterial({color:0x7affba,side:THREE.DoubleSide})
const halo=new THREE.Mesh(new THREE.RingGeometry(.86,1.00,64),ringMat)
halo.rotation.x=-Math.PI/2;beacon.add(halo)
const hazeMat=new THREE.MeshBasicMaterial({color:0x7affba,transparent:true,opacity:.17,side:THREE.DoubleSide,depthWrite:false})
const glow=new THREE.Mesh(new THREE.CylinderGeometry(.98,.98,1.55,48,1,true),hazeMat)
glow.position.y=.78;beacon.add(glow)
const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.26),ringMat)
beacon.add(gem)
const nextRing=new THREE.Mesh(new THREE.RingGeometry(.78,.84,48),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}))
nextRing.rotation.x=-Math.PI/2;scene.add(nextRing)
function mission(s){
 const a=race.goal,b=gates[race.i+1],active=!!a&&!race.free&&!scrub
 beacon.visible=active;nextRing.visible=active&&!!b
 el('mission').hidden=scrub
 if(scrub)return
 const badge=el('task'),stat=el('stat'),desc=el('instruction'),arrow=el('arrow')
 const ground=surface(s.root.x,s.root.z)
 const timer=race.t.toFixed(1)+'s'
 stat.textContent=(race.free?'Free roam':(Math.min(37,race.i+1)+' / 37   ·   '+race.score+' pts   ·   '+timer))
 arrow.hidden=!active
 if(!active){
   badge.textContent=race.free?ground:race.hits+' cleared  ·  '+race.skips+' skipped'
   desc.textContent=race.free?'Resume with N / D-pad ↑':'Restart with J / hold D-pad ↑'
   return
 }
 const [x,z,mode,msg]=a
 const dx=x-s.root.x,dz=z-s.root.z,d=Math.hypot(dx,dz)
 beacon.position.set(x,arena.height(x,z)+.04,z)
 if(b)nextRing.position.set(b[0],arena.height(b[0],b[1])+.035,b[1])
 const color=mode==='stop'||mode==='push'?0xffc23e:mode==='run'?0x32ffc4:0xff73dd
 ringMat.color.setHex(color);hazeMat.color.setHex(color)
 gem.position.y=2.18+.15*Math.sin(s.time*4);gem.rotation.y=s.time*2
 halo.scale.setScalar(mode==='stop'?.83:1)
 badge.textContent=msg
 arrow.style.transform='rotate('+wrap(Math.atan2(dx,-dz)-yaw-(sideCam?Math.PI/2:0))+'rad)'
 arrow.style.color='#'+color.toString(16).padStart(6,'0')
 const task=mode==='stop'||mode==='push'?'Hold still':mode==='spring'?'Jump here':mode==='land'?'Jump in':'Cross'
 desc.textContent=task+' · '+d.toFixed(1)+' m  /  '+ground
 el('progress').style.width=100*(race.i+Math.min(1,race.hold/.3))/gates.length+'%'
}
function courseAction(k){
 if(k==='KeyN'){race.free=!race.free;race.log(race.free?'roam':'resume')}
 if(k==='KeyK'&&!race.free&&race.goal){race.next(true);alertUser('Gate skipped')}
 if(k==='KeyJ'){reset(1);race.reset();alertUser('Circuit restarted')}
 if(k==='KeyM'){race.log('player-flag');alertUser('Moment flagged for review')}
}
let dpadTime=0

function reset(index){
  if(scrub)toggleReplay()
  lane=(index+3)%3;motor.reset((lane-1)*6,12);historyFrames.length=0
  nowFrame=motor.step({x:0,z:0});historyFrames.push(nowFrame)
  look.copy(nowFrame.root);look.y=1.035;lastAction='';pending=false
  yaw=0;pitch=.265;sideCam=false;zoom=4.18
}
function act(k){
  if(k==='KeyH'){toggleControls();return}
  if(controls.open)return
  if(k==='KeyR')toggleReplay()
  if(k==='KeyU')el('hud').hidden=!el('hud').hidden
  if(k==='KeyT')slow=!slow
  if(k==='KeyC'){sideCam=!sideCam;pitch=sideCam?.065:.158;alertUser(sideCam?'Side view  /  Movement axes held':'Follow view')}
  if(k==='KeyV'){
    traces.visible=!traces.visible;el('ghost').classList.toggle('active',traces.visible)
    el('debug').hidden=!traces.visible
  }
  if(k==='Enter'){
    if(document.fullscreenElement)document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(()=>alertUser('Fullscreen is unavailable here'))
  }
  if(scrub){
    if(k==='KeyB'){multi=!multi;el('echo').classList.toggle('active',multi)}
    if(k==='Space')play()
    if(k==='ArrowLeft'||k==='ArrowRight'){
      cursor=clamp(Math.round(cursor)+(k==='ArrowRight'?1:-1),0,historyFrames.length-1)
      replaying=false;el('play').textContent='Play'
    }
    return
  }
  courseAction(k)
  if(k==='Space')pending=true
  if(k==='KeyB'){motor.adapt=!motor.adapt;alertUser(motor.adapt?'Adaptive  /  Terrain & foot planting':'Clip  /  Foot planting off')}
  if(k==='KeyF'){
    const err=motor.disturb()
    if(err)alertUser(err)
    else{
      const c=motor.push.cell;lastAction=c.ok?(c.step?Math.round(c.step*100)+' cm step':'No step'):'Low catch'
      effect(2)
    }
  }
  if((k==='KeyG'||k==='KeyQ')&&motor.push){alertUser('Finish or interrupt the shove first');return}
  if(k==='KeyG'){motor.grip=motor.grip===.75?.25:.75;lastAction=''}
  if(k==='KeyQ'){
    const options=[.25,.65,.95,1.25]
    motor.kick=options[(options.indexOf(motor.kick)+1)%options.length];lastAction=''
  }
  if(/^Digit[123]$/.test(k))reset(+k[5]-1)
  if(k==='Home')reset(lane)
}
for(const [id,key] of Object.entries({echo:'KeyB',slow:'KeyT',ghost:'KeyV',review:'KeyR',live:'KeyR',shove:'KeyF',grip:'KeyG',force:'KeyQ',help:'KeyH',close:'KeyH'})){
  el(id).onclick=()=>{act(key);el(id).blur()}
}
document.addEventListener('click',e=>e.target.closest('button')?.blur())
el('audio').onclick=changeSound;el('play').onclick=play
el('export').onclick=el('save').onclick=saveData
el('quality').onclick=()=>{
  quality=(quality+1)%3;low=quality===2;resize()
  el('quality').textContent='Quality: '+['Auto','High','Lite'][quality]
}
el('scrub').oninput=()=>{replaying=false;el('play').textContent='Play';cursor=+el('scrub').value}
addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey&&e.code!=='ControlLeft'&&!['KeyW','KeyA','KeyS','KeyD','Space','ControlRight'].includes(e.code))return
  if(controls.open&&!['KeyH','Escape'].includes(e.code))return
  if(e.code==='Escape'){release();return}
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
  if(e.code!=='Tab')e.preventDefault()
  if(gamepad){gamepad=false;updateTips()}
  keys.add(e.code)
  if(!e.repeat||e.code.startsWith('Arrow'))act(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',release)
let down=false,dragged=false
view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);down=true;dragged=false}
view.onpointerup=()=>{down=false}
view.onpointercancel=()=>{down=false}
view.onclick=()=>{
  if(!scrub&&!dragged&&!document.pointerLockElement&&view.requestPointerLock){
    try{view.requestPointerLock()?.catch(()=>alertUser('Drag to orbit in this browser'))}catch{}
  }
}
function orbit(dx,dy){
  yaw=wrap(yaw+dx);pitch=clamp(pitch+dy,-.04,1.24)
}
addEventListener('mousemove',e=>{
  if((document.pointerLockElement===view||down)&&!controls.open){
    if(Math.abs(e.movementX)+Math.abs(e.movementY)>1)dragged=true
    orbit(e.movementX*.003,e.movementY*.003)
  }
})
view.onwheel=e=>zoom=clamp(zoom+e.deltaY*.002,2.05,8)
function getInput(dt){
  let x=+keys.has('KeyD')-keys.has('KeyA'),z=+keys.has('KeyS')-keys.has('KeyW'),sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')
  const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)
  trigger=false
  if(pad){
    const btn=i=>!!pad.buttons[i]?.pressed
    const edge=i=>btn(i)&&!padButtons[i]
    const axis=i=>pad.axes[i]||0
    const dead=v=>Math.sign(v)*clamp((Math.abs(v)-.14)/.86)
    const len=Math.hypot(axis(0),axis(1))
    if(!gamepad&&(len>.18||pad.buttons.some(b=>b.pressed))){gamepad=true;updateTips()}
    if(edge(9))act('KeyH')
    if(!controls.open){
      const binds={0:'Space',1:'KeyQ',2:'KeyF',3:'KeyG',4:'KeyB',5:'KeyC',8:'KeyR',11:'KeyV'}
      for(const [i,k] of Object.entries(binds))if(edge(i))act(k)
      if(!scrub&&edge(10))act('KeyM')
      if(!scrub&&edge(13))act('KeyK')
      if(!scrub&&btn(12)){
        dpadTime+=dt
        if(dpadTime>=.9&&dpadTime<10){act('KeyJ');dpadTime=11}
      }else if(dpadTime){
        if(dpadTime<.9&&!scrub)act('KeyN')
        dpadTime=0
      }
      if(!scrub&&(edge(14)||edge(15)))reset(lane+(edge(15)?1:-1))
      if(scrub)zoom=clamp(zoom+dt*3*(+btn(13)-btn(12)),2.05,8)
      orbit(dead(axis(2))*dt*3,dead(axis(3))*dt*1.8)
      trigger=btn(6);sprint||=btn(7)
      if(scrub&&Math.abs(axis(0))>.2){
        cursor=clamp(cursor+dt*300*dead(axis(0)),0,historyFrames.length-1)
        replaying=false;el('play').textContent='Play'
      }else if(len>.16&&!x&&!z){
        x=axis(0)*dead(len)/len;z=axis(1)*dead(len)/len
      }
    }
    padButtons=pad.buttons.map(b=>b.pressed)
  }else{padButtons=[];if(gamepad){gamepad=false;updateTips()}}
  return {x:x*Math.cos(yaw)-z*Math.sin(yaw),z:z*Math.cos(yaw)+x*Math.sin(yaw),
    sprint,walk:keys.has('KeyZ')||keys.has('ControlLeft')||keys.has('ControlRight'),jump:false}
}
function hud(s){
  el('velocity').textContent=s.speed.toFixed(2);el('fill').style.width=(100*s.speed/5.2)+'%'
  el('state').textContent=s.state;el('mode').textContent=s.adapt?'Adaptive':'Clip'
  el('left').classList.toggle('on',s.feet[0]);el('right').classList.toggle('on',s.feet[1])
  el('slow').classList.toggle('active',slow||trigger)
  el('grip').textContent=motor.grip>.5?'Firm grip':'Low grip'
  el('force').textContent=motor.kick.toFixed(2)+' m/s'
  el('result').textContent=lastAction||'Stand still'
  if(performance.now()>msgTime)el('toast').style.opacity=0
  if(scrub){el('scrub').value=Math.round(cursor);el('time').textContent=((cursor-historyFrames.length+1)*fixed).toFixed(2)+' s'}
  if(traces.visible){
    el('debug').textContent='L ankle · R ankle · hip\n'+
      'Ground  '+s.root.y.toFixed(2)+' m\nPhase   '+Math.floor(s.phase*100)+'%\n'+
      'Turn    '+(s.turn*180/Math.PI).toFixed(0)+'°/s\n'+
      (s.push?'Grip μ  '+s.push.grip+'\nTravel  '+(100*s.push.travel).toFixed(1)+' cm\n':'')+
      Math.round(fps)+' fps  /  '+(low?'Lite':'High')
  }
}
function display(s,dt,index){
  rig.update(s.pose)
  drawEchoes(index)
  arena.update(s.time)
  if(traces.visible)drawTracks(historyFrames,index)
  for(let j=0;j<3;j++){
    const a=j?(j===1?s.pose.L:s.pose.R).ankle:s.root
    const b=shadows[j],g=arena.height(a.x,a.z)
    b.position.set(a.x,g+.013,a.z);b.rotation.z=-Math.atan2(s.pose.forward.x,-s.pose.forward.z)
    b.material.opacity=(j?.84:.49)*clamp(1-(a.y-g-(j?.095:0))/(j?.36:1.4))
  }
  const target=s.root.clone();target.y=s.pose.hip.y+ .13
  if(scrub||dt===0)look.copy(target)
  else{
    look.x=mix(look.x,target.x,1-Math.exp(-dt*19))
    look.z=mix(look.z,target.z,1-Math.exp(-dt*19))
    look.y=mix(look.y,target.y,1-Math.exp(-dt*8.6))
  }
  const dir=yaw+(sideCam?Math.PI/2:0),d=zoom*Math.cos(pitch)
  camera.position.set(look.x-Math.sin(dir)*d,look.y+zoom*Math.sin(pitch),look.z+Math.cos(dir)*d)
  // Clear the stair bank and ramp when the camera crosses an adjacent lane.
  for(let j=2;j<=12;j++){
    const a=j/12,h=arena.height(mix(look.x,camera.position.x,a),mix(look.z,camera.position.z,a))
    camera.position.y=Math.max(camera.position.y,look.y+(h+.16-look.y)/a)
  }
  camera.position.y=Math.max(camera.position.y,1.09)
  camera.lookAt(look);sky.position.copy(camera.position)
  sun.target.position.copy(s.root);sun.position.copy(s.root).add(V(7,13,5))
  mission(s);hud(s);render.render(scene,camera)
}
let prevTime=0,frameNo=0
function loop(ms){
  const raw=prevTime?(ms-prevTime)*.001:1/60;prevTime=ms
  const dt=clamp(raw,0,.16),input=getInput(dt)
  fps=mix(fps,1/Math.max(.001,raw),.05)
  if(!quality&&!low&&((frameNo>22&&fps<21)||(frameNo>65&&fps<37))){low=true;resize()}
  if(!controls.open&&!document.hidden){
    const elapsed=dt*((slow||trigger)?.25:1)
    if(scrub){
      if(replaying){
        cursor=Math.min(historyFrames.length-1,cursor+elapsed/fixed)
        if(cursor===historyFrames.length-1)playEnd()
      }
    }else{
      carry+=elapsed
      while(carry>=fixed){
        input.jump=pending;pending=false
        const pushing=!!motor.push
        nowFrame=motor.step(input,fixed)
        if(pushing&&!motor.push&&(input.jump||input.x||input.z))lastAction='Cancelled'
        if(motor.contact>0)effect(motor.contact)
        nowFrame.input={...input}
        const gate=race.i
        race.tick(motor,nowFrame,fixed)
        if(gate!==race.i){effect(2);if(!race.goal)alertUser('Circuit complete · '+race.score+' points')}
        historyFrames.push(nowFrame)
        if(historyFrames.length>960)historyFrames.shift()
        carry-=fixed
      }
    }
    const index=scrub?Math.round(cursor):historyFrames.length-1
    display(historyFrames[index],dt,index);frameNo++
  }
  requestAnimationFrame(loop)
}
function playEnd(){replaying=false;el('play').textContent='Play'}
reset(1);updateTips();requestAnimationFrame(loop)
