'use strict'
const keys=new Set(),timeline=$('timeline'),rate=$('rate'),info=$('info')
const records=$('records'),historyKey='fieldlab21-results'
let recent=[]
try{recent=JSON.parse(localStorage.getItem(historyKey)||'[]');if(!Array.isArray(recent))recent=[]}catch{}
function recordTrial(){
  recent.unshift({config:trial.config,stats:trial.stats,tick:trial.tick})
  recent=recent.slice(0,20)
  try{localStorage.setItem(historyKey,JSON.stringify(recent))}catch{}
}
$('results').onclick=()=>{
  release();flight.end()
  const list=$('recordlist');list.replaceChildren()
  if(!recent.length)list.textContent='Run a trial to see its results here.'
  for(const {config,stats,tick} of recent){
    const spec=STATIONS[config.station],r=config.runner
    if(!spec||!r||!stats)continue
    const line=document.createElement('div')
    line.className='record'
    line.innerHTML='<div><strong></strong><div class="stats"></div><span></span></div><button class="action">Load</button>'
    line.querySelector('strong').textContent=spec.name+' · '+r.route+' · '+stats.reason
    line.querySelector('.stats').textContent=(tick/HZ).toFixed(2)+' s · '+stats.travel.toFixed(2)+' m · Peak slip '+Math.max(...stats.peakSlip).toFixed(2)+' m/s'+
      (stats.stopDistance===null?'':' · Brake travel '+stats.stopDistance.toFixed(3)+' m')+' · Clip '+Math.round(stats.peakDepth*1000)+' mm'
    if(stats.airTicks||stats.shots||stats.shocks||stats.drops||stats.eventCount)line.querySelector('.stats').textContent+=' · '+hazardSummary(stats)
    const p=spec.controls.map(([key,label,,,,,unit])=>label+' '+(unit==='toggle'?(config.params[key]?'on':'off'):config.params[key]+unit)).join(' · ')
    line.querySelector('span').textContent=r.speed+' m/s · Phase '+r.phase+' · Offset '+r.offset+' m'+(r.route==='Brake'?' · Brake at '+r.brake+' m':'')+
      (r.route==='Cutback'?' · Turn at '+r.cut+' / '+r.returnAt+' m':r.route==='Pulse test'?' · '+r.pulses+' pushes · '+r.gapMs+' ms · '+r.second+'° per push':r.route==='Double push'?' · '+r.gapMs+' ms apart · '+r.second+'° relative':'')+
      (r.kick?' · Shove '+r.kick+' m/s'+(['Stand test','Pulse test'].includes(r.route)?' at 1 s':' at '+r.at+' m')+', '+r.angle+'°':'')+' · '+(config.adapt?'Adaptive':'Clip')+(config.knock?' · '+(config.knock.enabled?'Fall threshold '+config.knock.threshold+' m/s':'Impact falls off')+(config.knock.auto?' · '+config.knock.hold+' s down':' · Manual rise'):'')+(config.ragdoll?' · '+config.ragdoll.mode+' / '+config.ragdoll.pace+' · Soft '+config.ragdoll.soft+'% · Tension '+config.ragdoll.tension+'% · Recoil '+config.ragdoll.spin+'%':'')+(config.impact?(config.impact.enabled?' · '+config.impact.steps+' steps · '+config.impact.cadence+' s follow-up · '+config.impact.settle+' m/s cutoff · Reach '+config.impact.reach+' m · '+config.impact.delay+' s · Brace '+config.impact.brace+'%'+(config.impact.hands?' · Hands forward':''):' · Legacy threshold'):'')+' · Seed '+config.seed+' · '+p
    line.querySelector('button').onclick=()=>{
      const cfg=JSON.parse(JSON.stringify(config))
      if(cfg.course?.length){
        precision=cfg.course[0].station
        for(const part of cfg.course)saved[part.station]={...defaultConfig(part.station),...part}
      }
      saved[cfg.station]={...defaultConfig(cfg.station),params:cfg.params,seed:cfg.seed}
      station=cfg.station;impact={...impactDefaults(),...cfg.impact};ragdoll={...ragDefaults(),...cfg.ragdoll};runner=cfg.runner;knock={...knockDefaults(),...cfg.knock};adapt=cfg.adapt;records.close();selectStation(cfg.station);compact=false;panel();notice('Trial settings loaded')
    }
    list.append(line)
  }
  records.showModal()
}
let trial,frames=[],cursor=0,carry=0,auto=false,active=false,paused=false,scrub=false,pendingReset=0
let dropNow=false,riseNow=false,milestones=[],jump=false,shove=false,stickX=0,stickZ=0,padButtons=[],usingPad=false,idle=0,flags=[]
function queueStart(){
  clearTimeout(pendingReset);pendingReset=setTimeout(()=>start(),85)
}
function updateFallButton(){
  const b=$('fallButton'),f=trial.frame
  b.hidden=!!scrub
  const down=!!f.fall
  b.classList.toggle('down',down)
  b.disabled=paused||scrub||f.state==='Rising'||(!down&&auto&&!trial.done)
  b.innerHTML=down?(f.state==='Rising'?'Rising':trial.falls.queued?'Queued':'Get up'):'Fall <kbd>'+(usingPad?'LT + X':'K')+'</kbd>'
}
function updateButtons(){
  updateFallButton()
  $('badge').hidden=!paused&&!scrub
  $('badge').textContent=scrub?(paused?'Replay paused':'Replay')+' · Exit':'Paused · Resume'
  $('run').innerHTML=auto&&!trial.done?icon('reset')+'End trial':icon('play')+(trial.done?'Run again':'Run trial')
  $('pause').innerHTML=icon(paused||trial.done&&!scrub?'play':'pause')
  $('replay').setAttribute('aria-pressed',scrub)
  $('replay').title=scrub?'Return to live (R)':'Replay (R)'
  $('pause').title=scrub?(paused?'Play replay':'Pause replay'):trial.done?'Play replay':paused?'Resume':'Pause'
  $('trace').setAttribute('aria-pressed',traces.visible)
  $('adaptive').setAttribute('aria-pressed',adapt)
  $('quality').setAttribute('aria-pressed',low)
  $('toggleLog').textContent=flight.enabled?'Pause logging':'Enable logging'
  $('toggleLog').hidden=location.protocol==='file:'
  if(location.protocol==='file:')$('privacy').textContent='Offline build. Recordings stay in this tab. Use the download button to export.'
  $('tips').hidden=active||scrub||trial.done||trial.tick>0||paused
  $('tips').innerHTML=usingPad?'<kbd>LS</kbd> Move <kbd>RT</kbd> Sprint <kbd>A</kbd> Jump':'<kbd>WASD</kbd> Move <kbd>Shift</kbd> Sprint <kbd>Space</kbd> Jump'
}
function start(run=false){
  clearTimeout(pendingReset);pendingReset=0
  if(trial)trial.terrain.dispose()
  auto=run;paused=scrub=false;active=run;cursor=carry=idle=0;flags=[];milestones=[]
  dropNow=riseNow=jump=shove=false;resetCam=true
  const course=[precision,...sections].map(k=>({station:k,params:saved[k].params,seed:saved[k].seed}))
  const config={...saved[station],runner,knock,ragdoll,impact,mode:run?'auto':'manual',adapt,course}
  trial=new Trial(config,scene)
  flight.reset(config)
  trial.frame.objects=trial.terrain.snapshot()
  frames=[trial.frame];lastEvent=-1;hideEvents();refreshEvents()
  $('summary').hidden=true
  $('save').disabled=$('replay').disabled=timeline.disabled=true
  updateButtons()
}
function hazardSummary(s){
  return [s.knockdowns?s.knockdowns+(s.knockdowns===1?' fall · ':' falls · ')+s.getups+(s.getups===1?' get-up':' get-ups')+(s.longestFallMs?' · Longest '+(s.longestFallMs/1000).toFixed(2)+' s':''):'',s.airTicks?(s.airTicks/HZ).toFixed(2)+' s in air · Peak '+s.peakHeight.toFixed(2)+' m':'',
    s.responses?'Peak '+s.peakImpulse.toFixed(1)+' N·s · '+s.peakPart+' · '+s.catches+' planted · '+s.missed+' failed'+(s.steps?' · Longest sequence '+s.longestChain:''):'',
    s.shocks?s.shocks+' shocks':'',s.shots?(s.hits-s.swings)+' hits / '+s.shots+' thrown':'',
    s.swings?s.swings+(s.swings===1?' pendulum hit':' pendulum hits'):'',s.drops?s.drops+' drops · '+s.losses+' support losses':'',
    s.eventCount?s.recovered+' of '+s.eventCount+' recovered'+(s.worstMs?' · Slowest '+s.worstMs+' ms':'')+(s.interrupted?' · '+s.interrupted+' interrupted':''):''].filter(Boolean).join(' · ')
}
function finishTrial(){
  active=false;flight.end();recordTrial()
  const s=trial.stats,box=$('summary')
  box.hidden=false
  box.innerHTML='<strong>'+s.reason+'</strong> · '+(trial.tick/HZ).toFixed(2)+' s · '+s.travel.toFixed(2)+' m'+
    '<button aria-label="Close results">'+icon('close')+'</button><br>Peak slip '+Math.max(...s.peakSlip).toFixed(2)+' m/s'+
    (s.stopDistance===null?'':' · Brake travel '+s.stopDistance.toFixed(2)+' m')+
    (s.brakeTick&&frames[0].tick<=s.brakeTick?'<br><button id="inspectBrake">Inspect brake · tick '+s.brakeTick+'</button>':'')
  if(s.shots||s.shocks||s.airTicks||s.drops||s.eventCount){
    box.innerHTML+='<br>'+hazardSummary(s)
    for(const [label,tick] of [['Last step',s.lastStep],['Peak',s.peakTick],['Last hit',s.hitTick],['Peak hit',s.peakStrike]]){
      if(tick&&tick>=frames[0].tick){
        const b=document.createElement('button')
        b.textContent=label+' · '+tick;b.onclick=()=>seek(tick-frames[0].tick);box.append(b)
      }
    }
  }
  box.querySelector('button').onclick=()=>box.hidden=true
  if($('inspectBrake'))$('inspectBrake').onclick=()=>{seek(s.brakeTick-frames[0].tick);if(!expanded)$('meters').click()}
  updateButtons()
}
function seek(n,play=false){
  if(frames.length<2)return
  flight.end();scrub=true;cursor=clamp(n,0,frames.length-1)
  paused=!play;carry=0;dropNow=riseNow=jump=shove=false;$('summary').hidden=true;updateButtons()
}
function live(){
  scrub=paused=false;cursor=frames.length-1;resetCam=true;carry=0;updateButtons()
}
function togglePause(){
  if(trial.done&&!scrub||scrub&&cursor>=frames.length-1)seek(0,true)
  else{paused=!paused;flight.end();updateButtons()}
}
function release(){
  keys.clear();dropNow=riseNow=jump=shove=false;stickX=stickZ=0
  if(document.pointerLockElement)document.exitPointerLock()
}
function help(){
  release();flight.end();updateButtons()
  if(info.open)info.close();else info.showModal()
}
function flag(){
  if(!trial.tick)return notice('Start moving to mark a frame')
  const tick=frames[Math.round(cursor)].tick
  flags.push(tick);refreshEvents();notice('Tick '+tick+(flight.flag(tick)?' flagged':' marked locally'))
}
let lastEvent=-1
const incidentList=$('incidents'),eventButton=$('events')
function availableEvents(){
  const first=frames[0].tick
  return trial.stats.events.concat(milestones,flags.map(tick=>({tick,kind:'Flag'}))).filter(e=>e.tick>=first).sort((a,b)=>a.tick-b.tick)
}
function hideEvents(){
  incidentList.hidden=true;eventButton.setAttribute('aria-expanded',false)
}
function refreshEvents(){
  const n=availableEvents().length
  eventButton.hidden=!n
  eventButton.textContent='Events · '+n
}
function inspectEvent(e){
  hideEvents();lastEvent=e.tick
  seek(e.tick-frames[0].tick)
  if(!expanded&&innerHeight>620)$('meters').click()
  notice(e.kind+' · '+(e.tick/HZ).toFixed(2)+' s'+(e.outcome?' · '+(e.outcome==='Recovered'?e.ms+' ms to recover':e.outcome):''),1600)
}
function nextEvent(){
  const events=availableEvents()
  if(!events.length)return notice('No events in this replay yet')
  inspectEvent(scrub?events.find(e=>e.tick>lastEvent)||events[0]:events.at(-1))
}
eventButton.onclick=()=>{
  if(!incidentList.hidden)return hideEvents()
  if(!paused&&!trial.done)togglePause()
  incidentList.replaceChildren()
  for(const e of availableEvents().reverse()){
    const b=document.createElement('button')
    b.innerHTML='<time>'+(e.tick/HZ).toFixed(2)+' s</time><span>'+(e.part?e.part+' · '+e.reaction:e.kind)+'</span><small class="'+(e.outcome==='Interrupted'?'warn':'')+'">'+
      (e.impulse!=null?e.impulse.toFixed(1)+' N·s':e.outcome==='Recovered'?e.ms+' ms':e.outcome||(e.kind==='Flag'?'Marked':'Pose'))+'</small>'
    b.onclick=()=>inspectEvent(e);incidentList.append(b)
  }
  incidentList.hidden=false;incidentList.scrollTop=0;eventButton.setAttribute('aria-expanded',true)
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#events,#incidents'))hideEvents()})
function action(k){
  hideEvents()
  if(k==='Minus')return selectStation('drop')
  if(k==='Equal')return selectStation('pendulum')
  if(k==='KeyE')return nextEvent()
  if(k==='KeyH'){help();return}
  if(info.open)return
  if(/^Digit[0-9]$/.test(k))return selectStation(stations[(+k.at(-1)+9)%10])
  switch(k){
    case 'Space':case 'KeyK':
      if(paused||scrub)return
      if(trial.frame.fall)riseNow=true
      else if(!auto||trial.done){if(k==='Space')jump=true;else dropNow=true}
      break
    case 'KeyF':if((!auto||trial.done)&&!paused&&!scrub)shove=true;break
    case 'KeyQ':start();break
    case 'KeyC':mode.selectedIndex=(mode.selectedIndex+1)%mode.options.length;changeCam();break
    case 'KeyT':traces.visible=!traces.visible;updateButtons();break
    case 'KeyM':flag();break
    case 'KeyV':rate.value=rate.value==='1'?'.25':'1';break
    case 'Enter':start(!(auto&&!trial.done));break
    case 'KeyP':togglePause();break
    case 'KeyR':if(scrub)live();else seek(0,true);break
    case 'Period':case 'Comma':seek(Math.round(cursor)+(k==='Period'?1:-1));break
    case 'Tab':$('collapse').click();break
    case 'Escape':menu(false);if(scrub)live();break
    case 'KeyB':$('adaptive').click();break
  }
}
$('badge').onclick=()=>scrub?live():togglePause()
$('run').onclick=()=>action('Enter')
$('restart').onclick=()=>start()
$('pause').onclick=togglePause
$('replay').onclick=()=>action('KeyR')
$('trace').onclick=()=>action('KeyT')
$('mark').onclick=flag
$('fallButton').onclick=()=>action('KeyK')
$('helpButton').onclick=$('logs').onclick=$('close').onclick=help
$('quality').onclick=()=>{qualityManual=true;low=!low;resizeStage();updateButtons()}
$('adaptive').onclick=()=>{adapt=!adapt;start();notice(adapt?'Adaptive feet':'Clip foot placement')}
$('toggleLog').onclick=()=>{flight.toggle();updateButtons()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('Use browser fullscreen (F11)')}}
$('save').onclick=()=>{
  const data={build:21,hz:HZ,config:trial.config,stats:trial.stats,flags,frames}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  a.download='Fieldlab21-'+station+'-'+Date.now()+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
timeline.oninput=()=>seek(+timeline.value)
rate.onchange=()=>rate.blur()
document.addEventListener('click',e=>{if(e.detail&&e.target.closest('button'))e.target.closest('button').blur()})
addEventListener('keydown',e=>{
  const code=e.code
  if(records.open)return
  if(info.open&&code!=='KeyH')return
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.target.matches('input[type=number]')){
    if(code==='Enter'||code==='Escape')e.target.blur()
    return
  }
  if(e.target.matches('button,select,[role=button]')&&['Enter','Space'].includes(code))return
  if(code==='Tab'&&e.target!==document.body&&e.target!==view)return
  if(['Space','Tab','Enter'].includes(code))e.preventDefault()
  if(usingPad){usingPad=false;updateButtons()}
  keys.add(code)
  if(!e.repeat||code==='Period'||code==='Comma')action(code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{release();flight.end()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
let drag=null
view.onpointerdown=e=>{
  view.focus();view.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,d:0}
}
view.onpointermove=e=>{
  if(!drag||document.pointerLockElement)return
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.d+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;orbit(dx*.005,dy*.005)
}
view.onpointerup=async e=>{
  const lock=drag&&drag.d<4&&e.pointerType==='mouse'&&!document.pointerLockElement
  drag=null
  if(lock)try{await view.requestPointerLock({unadjustedMovement:true})}catch{try{await view.requestPointerLock()}catch{notice('Drag the scene to orbit')}} 
}
view.onpointercancel=()=>drag=null
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===view)orbit(e.movementX*.0023,e.movementY*.0023)})
view.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.0008),.88,36)},{passive:false}
$('jump').onpointerdown=()=>action('Space')
const padArea=$('stick')
padArea.onpointerdown=e=>{padArea.setPointerCapture(e.pointerId);padArea.onpointermove(e)}
padArea.onpointermove=e=>{
  if(!padArea.hasPointerCapture(e.pointerId))return
  const r=padArea.getBoundingClientRect()
  let x=(e.clientX-r.left-r.width/2)/36,z=(e.clientY-r.top-r.height/2)/36,d=Math.max(1,Math.hypot(x,z))
  stickX=x/d;stickZ=z/d;padArea.firstChild.style.transform='translate('+stickX*28+'px,'+stickZ*28+'px)'
}
padArea.onlostpointercapture=()=>{stickX=stickZ=0;padArea.firstChild.style.transform=''}
function readControls(dt){
  let x=+keys.has('KeyD')-keys.has('KeyA')+stickX,z=+keys.has('KeyS')-keys.has('KeyW')+stickZ
  let walk=keys.has('KeyZ'),sprint=keys.has('ShiftLeft')||keys.has('ShiftRight')
  let pad
  try{pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
  if(pad&&!records.open){
    const held=i=>!!pad.buttons[i]?.pressed,edge=i=>held(i)&&!padButtons[i]
    const axis=i=>{const v=pad.axes[i]||0;return Math.sign(v)*clamp((Math.abs(v)-.15)/.85)}
    if(!usingPad&&(axis(0)||axis(1)||pad.buttons.some(b=>b.pressed))){usingPad=true;updateButtons()}
    if(edge(9))action('KeyH')
    if(!info.open){
      const map=['Space','KeyQ',held(6)?'KeyK':'KeyF',scrub?'KeyE':'Enter','KeyT','KeyC',null,null,'KeyR',null,'KeyM','KeyV','Tab','KeyP']
      map.forEach((k,i)=>{if(k&&edge(i))action(k)})
      if(edge(14)||edge(15))selectStation(stations[(stations.indexOf(station)+(edge(14)?stations.length-1:1))%stations.length])
      orbit(axis(2)*dt*2.9,axis(3)*dt*1.9)
      if(scrub&&axis(0))seek(cursor+axis(0)*dt*380)
      x+=axis(0);z+=axis(1);sprint||=held(7);walk||=held(6)
    }
    padButtons=pad.buttons.map(b=>b.pressed)
  }else padButtons=[]
  const a=mode.value==='Follow'||mode.value==='Overhead'?yaw:0
  return {x:x*Math.cos(a)-z*Math.sin(a),z:z*Math.cos(a)+x*Math.sin(a),speed:walk?1.35:sprint?Math.max(5.2,runner.speed):runner.speed}
}
function advance(i){
  const a=runner.angle*Math.PI/180,k=shove?(runner.kick||1.6):0
  const cmd={...i,jump,fall:dropNow,rise:riseNow,ix:k*Math.sin(a),iz:-k*Math.cos(a)}
  dropNow=riseNow=jump=shove=false
  if(auto&&cmd.rise)trial.requestRise=true
  const f=trial.step(auto?null:cmd)
  const firstTouch=f.rag?.first&&(!frames.at(-1).rag?.first||f.fallEvent==='Knockdown')
  const catchEvent=f.impact?.step&&f.impact.step!=='Reaching'&&frames.at(-1).impact?.step!==f.impact.step
  if(catchEvent)trial.stats.lastStep=f.tick
  if(catchEvent&&!f.fallEvent){
    milestones.push({tick:f.tick,kind:'Step '+f.impact.index+' · '+f.impact.foot+' '+f.impact.step,outcome:f.impact.residual.toFixed(2)+' m/s'})
    if(milestones.length>300)milestones.shift()
  }
  if(firstTouch){
    milestones.push({tick:f.tick,kind:'First · '+f.rag.first})
    if(milestones.length>300)milestones.shift()
  }
  if(f.fallEvent||cmd.rise){
    if(f.fallEvent&&f.fallEvent!=='Knockdown'){
      milestones.push({tick:f.tick,kind:f.fallEvent})
      if(milestones.length>300)milestones.shift()
    }
    updateFallButton()
  }
  f.hitCount=trial.stats.hits-trial.stats.swings;f.shotCount=trial.stats.shots;f.shockCount=trial.stats.shocks
  f.objects=trial.terrain.snapshot();f.input=trial.input;f.fps=Math.round(fps)
  f.device=auto?'auto':usingPad?'controller':stickX||stickZ?'touch':'keyboard'
  flight.record(f,f.input)
  frames.push(f)
  if(frames.length>90*HZ+1)frames.shift()
  if(catchEvent||firstTouch||f.trigger||f.fallEvent||f.tick%HZ===0)refreshEvents()
  cursor=frames.length-1
  if(trial.tick===1)$('save').disabled=$('replay').disabled=timeline.disabled=false
  if(trial.done)finishTrial()
  else if(!auto){
    idle=f.fall||i.x||i.z||k||f.input.jump||f.speed>.01||!f.grounded?0:idle+1
    if(idle>180&&!(sections.includes(f.zone)&&10+originOf(f.zone)-f.root.z>=4&&10+originOf(f.zone)-f.root.z<=20)){active=false;flight.end()}
  }
}
let prev=0,lastHud=0,lastDraw=0,lastPose=null,renderKey='',slowFrames=0,qualityManual=false
function loop(ms){
  const raw=prev?(ms-prev)*.001:1/60;prev=ms
  const dt=clamp(raw,0,.16),i=readControls(dt)
  fps=mix(fps,1/Math.max(.001,raw),.05)
  if(!document.hidden&&!records.open&&!info.open&&!pendingReset){
    const ticks=dt*HZ*Number(rate.value)
    if(!paused){
      if(scrub){
        cursor=Math.min(cursor+ticks,frames.length-1)
        if(cursor>=frames.length-1){paused=true;updateButtons();notice('Replay ended · R returns to live')}
      }else{
        if(auto&&trial.done&&(i.x||i.z||jump||shove||dropNow)){const j=jump,k=shove,d=dropNow;start(false);jump=j;shove=k;dropNow=d}
        if(!active&&!auto&&(jump||shove||dropNow||riseNow||i.x||i.z)){active=true;idle=0;updateButtons()}
        if(active){
          carry+=ticks
          while(carry>=1&&active){advance(i);carry--}
        }
      }
    }
    const idx=Math.round(cursor),f=frames[idx]
    const cameraKey=[view.width,view.height,yaw,pitch,zoom,traces.visible,mode.value,compact,low].join('/')
    if(f!==lastPose||cameraKey!==renderKey||resetCam||ms-lastDraw<260){
      if(f!==lastPose||cameraKey!==renderKey||resetCam)lastDraw=ms
      lastPose=f;renderKey=cameraKey
      if(!qualityManual&&!low&&active){
        slowFrames=raw>.048?slowFrames+1:Math.max(0,slowFrames-1)
        if(slowFrames>=9){low=true;resizeStage();updateButtons();notice('Low graphics · change in Controls')}
      }
      renderFrame(f,dt,idx)
    }
    if(ms-lastHud>40&&(lastHud<lastDraw+100||expanded)){
      timeline.max=Math.max(1,frames.length-1);timeline.value=idx;paintRange(timeline)
      $('clock').textContent=f.time.toFixed(2)+' s'
      showMeters(f);lastHud=ms
    }
  }
  requestAnimationFrame(loop)
}
panel();drawUI();start();requestAnimationFrame(loop)
