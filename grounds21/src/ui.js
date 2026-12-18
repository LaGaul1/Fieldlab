const $=id=>document.getElementById(id)
const paths={
 fall:'M17 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 7L9 10L15 9L15 14L19 16M15 9L10 5L6 4M9 10L6 15H2M2 20H22',
 history:'M3 4V10H9M3 10A9 9 0 1 1 4 17M12 7V12L16 14',
 db:'M4 6C4 1 20 1 20 6S4 11 4 6M4 6V18C4 23 20 23 20 18V6M4 12C4 17 20 17 20 12',
 key:'M2 5H22V19H2ZM5 9H5.2M9 9H9.2M13 9H13.2M17 9H18M5 12H5.2M9 12H9.2M13 12H13.2M17 12H18M8 15H16',
 full:'M9 4H4V9M15 4H20V9M9 20H4V15M15 20H20V15',close:'M5 5L19 19M19 5L5 19',
 down:'M6 9L12 15L18 9',minus:'M5 12H19',plus:'M5 12H19M12 5V19',
 tune:'M3 7H8M12 7H21M3 17H13M17 17H21M8 4H12V10H8ZM13 14H17V20H13Z',
 runner:'M14 4a2 2 0 1 1 4 0a2 2 0 1 1-4 0M4 10L8 7L13 8L17 12H21M13 8L10 14L15 16L17 22M10 14L7 19H2',
 play:'M6 4V20L20 12Z',pause:'M7 5h2v14H7ZM15 5h2v14H15Z',
 reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',replay:'M3 5V10H8M3 10a9 9 0 1 1 .7 6M11 9V15L16 12Z',
 camera:'M2 7H7L9 4H15L17 7H22V20H2ZM8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
 trace:'M5 5a2 2 0 1 1-.1 0M7 5h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h9M18 17a2 2 0 1 1-.1 0',
 flag:'M5 22V3M5 4Q9 1 13 4T21 4V14Q17 17 13 14T5 14',
 save:'M4 15V20H20V15M12 3V15M7 10L12 15L17 10',check:'M4 12L9 17L20 6',
 dice:'M4 3H20Q21 3 21 4V20Q21 21 20 21H4Q3 21 3 20V4Q3 3 4 3ZM8 8h.2M12 12h.2M16 16h.2M8 16h.2M16 8h.2',
 mirror:'M12 3V21M3 7V17L9 12ZM21 7V17L15 12Z',
 sole:'M7 14C5 10 4 3 11 2C18 1 18 7 16 11L15 14ZM8 17H15V19C15 23 8 23 8 19Z'
}
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path '+(['pause','play','sole'].includes(name)?'fill="currentColor" ':'')+'d="'+paths[name]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const stations=Object.keys(STATIONS),saved={}, colors=['#65e5eb','#ffda43']
let precision='rocks',station='pendulum',knock=knockDefaults(),ragdoll=ragDefaults(),impact=impactDefaults(),runner=defaultConfig().runner,adapt=true,tab=4,compact=innerWidth<721||innerHeight<530,expanded=false,timer
for(const key of stations)saved[key]=defaultConfig(key)
function notice(s,timeout=2000){
  clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,timeout)
}
function panel(){
  $('settings').classList.toggle('compact',compact)
  $('collapse').innerHTML=icon(compact?'plus':'minus')
  if(typeof resizeStage==='function')resizeStage()
}
function menu(open){
  $('menu').hidden=!open;$('choose').setAttribute('aria-expanded',open)
}
$('choose').onclick=()=>menu($('menu').hidden)
$('collapse').onclick=()=>{compact=!compact;panel();menu(false)}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu,#choose'))menu(false)})
function selectStation(k){
  if(k!==station&&['Stand test','Palm test','Pulse test'].includes(runner.route)){
    runner=defaultConfig().runner;impact.hands=false
  }
  station=k;if(!sections.includes(k))precision=k
  menu(false);tab=0;drawUI();start()
}
for(const k of ['precision',...sections])$(k).onclick=()=>selectStation(k==='precision'?precision:k)
function paintRange(e){
  e.style.setProperty('--n',100*(e.value-e.min)/(e.max-e.min)+'%')
}
const impactKnobs=[
 ['enabled','Balance model',0,1,1,1,'toggle'],
 ['steps','Max steps',1,6,1,3,''],
 ['cadence','Follow-up duration',.14,.45,.01,.24,'s'],
 ['settle','Stop stepping below',.15,1.20,.05,.40,'m/s'],
 ['hands','Hands forward',0,1,1,0,'toggle'],
 ['reach','Step reach',.1,.8,.01,.42,'m'],
 ['delay','Reaction time',.08,.45,.01,.18,'s'],
 ['brace','Bracing strength',0,100,1,55,'%']
]
const bodyKnobs=[
 ['drive','Active bracing',0,100,1,55,'%'],
 ['soft','Soft limits',0,100,1,70,'%'],
 ['tension','Resting tension',0,100,1,35,'%'],
 ['spin','Limb recoil',0,100,1,45,'%'],
 ['grip','Body grip',0,2,.05,1,'×'],
 ['height','Shove height',.4,1.8,.05,1.25,'m']
]
const fallKnobs=[
 ['enabled','Impact knockdowns',0,1,1,1,'toggle'],['threshold','Impact threshold',.3,6,.05,1.15,'m/s'],
 ['auto','Automatic get-up',0,1,1,1,'toggle'],['hold','Time down',.2,6,.05,.85,'s']
]
const knobs=[
 ['speed','Target speed',.6,8,.05,2.85,'m/s'],['offset','Start offset',-2.5,2.5,.05,0,'m'],
 ['phase','Gait phase',0,1,.01,.5,'cycle'],['brake','Brake at',4,19,.05,7,'m'],
 ['cut','Reverse at',9,15,.1,11,'m'],['returnAt','Turn back at',4,8,.1,5,'m'],
 ['pulses','Shoves',1,8,1,3,''],['gapMs','Push interval',50,1500,25,275,'ms'],['second','Relative angle',-180,180,5,180,'°'],
 ['kick','Auto shove',0,4,.05,0,'m/s'],['angle','Shove angle',-180,180,5,90,'°'],['at','Shove at',0,19,.1,5,'m']
]
function drawUI(){
  $('stationName').textContent=STATIONS[station].name
  for(const k of ['precision',...sections])$(k).setAttribute('aria-pressed',(k==='precision'?!sections.includes(station):station===k))
  $('stationNo').textContent=String(stations.indexOf(station)+1).padStart(2,'0')
  $('menu').innerHTML=stations.map((k,i)=>'<button data-key="'+k+'" aria-pressed="'+(station===k)+'"><b>'+String(i+1).padStart(2,'0')+'</b>'+STATIONS[k].name+(station===k?icon('check'):'')+'</button>').join('')
  for(const b of $('menu').children)b.onclick=()=>selectStation(b.dataset.key)
  $('terrainTab').classList.toggle('pressed',!tab);$('runnerTab').classList.toggle('pressed',tab===1);$('fallTab').classList.toggle('pressed',tab===2)
  $('bodyTab').classList.toggle('pressed',tab===3)
  $('impactTab').classList.toggle('pressed',tab===4)
  const config=saved[station], settings=tab===4?impact:tab===3?ragdoll:tab===2?knock:tab?runner:config.params, body=$('tuning')
  body.innerHTML=tab===1?'<div class="control row"><label for="route" class="grow">Auto route</label><div class="field"><label class="select"><select id="route"><option>Cross</option><option>Brake</option><option>Weave</option><option>Cutback</option><option>Double push</option><option>Fall drill</option><option>Gauntlet</option><option>Stand test</option><option>Pulse test</option>'+(station==='pendulum'?'<option>Palm test</option>':'')+'</select>'+icon('down')+'</label></div></div>':''
  if(tab===3){
    const choice=(key,label,values)=>{
      const div=document.createElement('div');div.className='control row'
      div.innerHTML='<label class="grow" for="rag_'+key+'">'+label+'</label><div class="field"><label class="select"><select id="rag_'+key+'">'+values.map(v=>'<option>'+v+'</option>').join('')+'</select>'+icon('down')+'</label></div>'
      body.append(div)
      const node=$('rag_'+key)
      node.value=ragdoll[key]
      node.onchange=()=>{ragdoll[key]=key==='substeps'?+node.value:node.value;drawUI();start()}
    }
    choice('mode','Response',['Active','Passive','Classic'])
    choice('pace','Rise timing',['Game','Capture'])
    if(ragdoll.mode!=='Classic')choice('substeps','Substeps',[1,2,4])
  }
  if(tab===1||tab===4){
    const quick=document.createElement('div')
    quick.className='control row'
    quick.innerHTML='<label class="grow" for="preset">Quick run</label><div class="field"><label class="select"><select id="preset"><option disabled selected>Choose test</option>'+
      '<optgroup label="Recovery steps">'+experiments.slice(recoveryTests).map(([name],i)=>'<option value="'+(recoveryTests+i)+'">'+name+'</option>').join('')+'</optgroup>'+
      '<optgroup label="Impact &amp; balance">'+experiments.slice(impactTests,recoveryTests).map(([name],i)=>'<option value="'+(impactTests+i)+'">'+name+'</option>').join('')+'</optgroup>'+
      (tab===1?'<optgroup label="Course &amp; recovery">'+experiments.slice(0,impactTests).map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</optgroup>':'')+'</select>'+icon('down')+'</label></div>'
    body.prepend(quick)
    $('preset').onchange=event=>{
      const idx=Number(event.target.value),cfg=experimentConfig(idx)
      station=cfg.station;if(!sections.includes(station))precision=station
      saved[station]=cfg;knock={...cfg.knock};ragdoll={...cfg.ragdoll};impact={...cfg.impact};runner={...cfg.runner};adapt=cfg.adapt
      drawUI();start(true);$('preset').value=String(idx);notice(experiments[idx][0],950)
    }
  }
  if(tab===1){
    $('route').value=runner.route
    $('route').onchange=e=>{const next=e.target.value
      if(runner.pairDefault){runner.kick=0;delete runner.pairDefault}
      if((next==='Double push'||next==='Fall drill')&&!runner.kick){runner.kick=next==='Double push'?1.8:2.6;runner.pairDefault=true}
      if(next==='Stand test'&&!runner.kick){runner.kick=1;runner.pairDefault=true}
      if(next==='Pulse test'){
        if(!runner.kick){runner.kick=1.1;runner.pairDefault=true}
        runner.gapMs=Math.max(100,runner.gapMs);runner.pulses??=3;impact.enabled=true
      }
      if(next==='Palm test'){impact.enabled=true;impact.hands=true}
      runner.route=next;drawUI();start()}
  }
  const controls=tab===4?impactKnobs.filter(([k])=>k==='enabled'||impact.enabled&&(k!=='hands'||station==='pendulum')):tab===3?(ragdoll.mode==='Classic'?[]:bodyKnobs.filter(([k])=>k!=='drive'||ragdoll.mode==='Active')):tab===2?fallKnobs:tab?knobs:STATIONS[station].controls
  for(const [key,label,min,max,step,val,unit] of controls){
    if(tab===1&&runner.route==='Pulse test'&&!['offset','phase','kick','angle','second','gapMs','pulses'].includes(key))continue
    if(tab===1&&key==='pulses'&&runner.route!=='Pulse test')continue
    if(tab===1&&runner.route==='Stand test'&&!['offset','phase','kick','angle'].includes(key))continue
    if(tab===1&&runner.route==='Palm test'&&key!=='offset')continue
    if(tab&&key==='brake'&&runner.route!=='Brake')continue
    if(tab&&['gapMs','second'].includes(key)&&!['Double push','Pulse test'].includes(runner.route))continue
    if(tab&&['cut','returnAt'].includes(key)&&runner.route!=='Cutback')continue
    const toggle=unit==='toggle',pulse=tab===1&&runner.route==='Pulse test'
    const caption=pulse&&key==='second'?'Turn per shove':label
    const div=document.createElement('div');div.className='control'
    div.innerHTML='<div class="row"><label class="grow" for="k_'+key+'">'+caption+'</label><output class="val"></output></div>'
    const e=document.createElement('input');e.id='k_'+key
    if(toggle){e.type='checkbox';e.checked=!!settings[key];div.firstChild.append(e)}
    else{e.type='range';e.min=pulse&&key==='gapMs'?100:min;e.max=max;e.step=step;e.value=settings[key];div.append(e)}
    const refresh=()=>{
      if(!toggle){
        const v=+e.value
        div.querySelector('output').textContent=(!v&&['period','kick'].includes(key))?'Off':v.toFixed((String(step).split('.')[1]||'').length)+(unit&&unit!=='%'&&unit!=='°'?' ':'')+unit
        paintRange(e)
      }
    }
    e.oninput=()=>{if(key==='kick')delete runner.pairDefault;settings[key]=toggle?((tab===2||tab===4)?e.checked:+e.checked):+e.value;refresh();queueStart()}
    e.onchange=()=>{if(tab===4&&key==='enabled')drawUI();if(pendingReset)start()}
    if(!toggle)e.ondblclick=()=>{e.value=val;e.oninput()}
    refresh();body.append(div)
  }
  if(station==='split'&&!tab){
    const b=document.createElement('button');b.id='mirror';b.innerHTML=icon('mirror')+'Mirror grip'
    b.onclick=()=>{const p=config.params;[p.left,p.right]=[p.right,p.left];p.angle*=-1;p.offset*=-1;drawUI();start()}
    body.append(b)
  }
  if(tab===3){
    const tips=document.createElement('div')
    tips.className='fallhelp'
    const msg={Active:'Braces during a fall. Reduce active bracing to let momentum take over.',Passive:'No bracing. Set all three joint sliders to zero for hard limits only.',Classic:'Replays the original fall motion. Use Game timing to match build 18.'}
    tips.innerHTML='<b>'+ragdoll.mode+'</b> · '+msg[ragdoll.mode]+'<br><br>Capture follows measured hip lift timing. Shove height applies to test pushes. Pendulums and projectiles hit where they touch.'
    body.append(tips)
  }
  if(tab===2){
    const tips=document.createElement('div')
    tips.className='fallhelp'
    tips.innerHTML='<b>Try it now</b><br>K or LT + X to fall. Press Space or A to stand. A lower threshold makes impacts more likely to knock you down.<br><br>Turn off automatic get-up to stay down until you choose to rise.'
    body.append(tips)
  }
  if(tab===4){
    const tip=document.createElement('div')
    tip.className='impactGuide'
    tip.innerHTML=impact.enabled?'<b>Same shove, different step limits</b><br>Compare one and three steps on slick ground. Tune the pulse sequence in Trial.' : '<b>Build 19 comparison</b><br>The standing runner uses a single capsule and a fixed knockdown threshold.'
    const buttons=document.createElement('div')
    for(const [label,test] of [['1 step','Limit · 1 step'],['3 steps','Limit · 3 steps'],['Pulses','Pulse · repeat']]){
      const b=document.createElement('button');b.textContent=label;b.title='Run '+test
      b.onclick=()=>{const q=$('preset');q.value=String(experiments.findIndex(e=>e[0]===test));q.onchange({target:q})}
      buttons.append(b)
    }
    tip.append(buttons);body.insertBefore(tip,body.children[1])
  }
  const seed=document.createElement('div');seed.className='row seedrow'
  seed.innerHTML=(tab===4?'<span class="label grow">Impact defaults</span>':tab===3?'<span class="label grow">Body defaults</span>':tab===2?'<span class="label grow">Fall defaults</span>':tab?'<span class="label grow">Trial defaults</span>':['rocks','stones','mixed',...sections].includes(station)?
    '<label class="grow" for="seed">Seed</label><input id="seed" type="number" min="1" max="999999" value="'+config.seed+'"><button id="shuffle" title="Randomize seed" aria-label="Randomize seed" class="square">'+icon('dice')+'</button>':'<span class="label grow">Terrain defaults</span>')+'<button title="Restore defaults for this tab" aria-label="Restore defaults" class="square" id="defaults">'+icon('reset')+'</button>'
  body.append(seed)
  if($('seed')){
    $('seed').onchange=e=>{config.seed=clamp(Math.round(+e.target.value),1,999999);e.target.value=config.seed;start()}
    $('shuffle').onclick=()=>{config.seed=1+Math.floor(Math.random()*999999);$('seed').value=config.seed;start()}
  }
  $('defaults').onclick=()=>{if(tab===4)impact=impactDefaults();else if(tab===3)ragdoll=ragDefaults();else if(tab===2)knock=knockDefaults();else if(tab)runner=defaultConfig().runner;else saved[station]=defaultConfig(station);drawUI();start();notice('Defaults restored')}
  body.scrollTop=0
}
$('impactTab').onclick=()=>{tab=4;drawUI()}
$('bodyTab').onclick=()=>{tab=3;drawUI()}
$('fallTab').onclick=()=>{tab=2;drawUI()}
$('terrainTab').onclick=()=>{tab=0;drawUI()}
$('runnerTab').onclick=()=>{tab=1;drawUI()}
$('feet').innerHTML=colors.map((color,i)=>'<div class="shoe" style="color:'+color+'"><div class="row">'+icon('sole')+'<b>'+(i?'Right':'Left')+'</b><span id="stance'+i+'"></span></div><div class="meter"><div id="bar'+i+'"></div></div><output id="grip'+i+'"></output></div>').join('')
$('meters').onclick=()=>{
  expanded=!expanded;$('meters').setAttribute('aria-expanded',expanded);$('detail').hidden=!expanded
}
$('meters').onkeydown=e=>{if(e.code==='Enter')$('meters').click()}
function showMeters(f){
  const fx=f.effects||{},live=$('fx')
  live.hidden=!sections.includes(f.zone)&&f.recoveryMs==null&&!f.fall&&!f.fallCount
  const tall=f.root.y.toFixed(2),vy=f.velocity.y.toFixed(1)
  if(!live.hidden){
    const detail=f.zone==='drop'?(fx.active||0)+' active · '+(f.dropCount||0)+' drops<br>'+(f.lossCount||0)+' support losses':
      f.zone==='pendulum'?(f.swingCount||0)+(f.swingCount===1?' strike':' strikes')+(fx.hits?' · '+fx.bobSpeed.toFixed(1)+' m/s<br>Contact '+fx.strikeHeight.toFixed(2)+' m':' · 4 gates'):
      f.zone==='gust'?'Lift '+(fx.ay||0).toFixed(1)+' m/s² · '+tall+' m<br>Vertical '+vy+' m/s':
      f.zone==='mud'?'Depth '+Math.round((fx.depth||0)*100)+' cm · '+(fx.active||0)+' flying<br>Hits '+(f.hitCount||0)+' / '+(f.shotCount||0)+' thrown':
      f.zone!=='chaos'?'':'Belt '+(fx.belt||0).toFixed(1)+' m/s · '+(f.shockCount||0)+' shocks'
    live.innerHTML='<b>'+STATIONS[f.zone].name+'</b>'+detail+
      (f.fall?'<em class="injury">'+f.fall.support+' · '+f.fall.time.toFixed(2)+' s<br>'+f.fall.cause+' · '+(f.fall.cause==='Manual'?'forced':f.fall.power.toFixed(2)+' m/s')+(f.rag?'<br>'+f.rag.mode+' · '+f.rag.speed.toFixed(2)+' m/s<br>'+(f.rag.first?'First '+f.rag.first+' · '+Math.round(f.rag.firstAt*1000)+' ms':'Hit '+f.rag.strike):'')+'</em>':
      (f.fallCount?'<em>Falls '+f.fallCount+' · Get-ups '+f.riseCount+'</em>':'')+
      (f.recoveryMs==null?'':'<em>'+(f.trigger||f.recoveryEvent||'Recovering')+' · '+f.recoveryMs+' ms</em>'))
  }
  const a=f.impact
  $('force').hidden=!a
  if(a){
    const sign=a.margin>=0?'+':''
    $('force').innerHTML='<div><b>'+a.part+'</b><strong class="'+(a.reaction==='Fall'?'lost':'')+'">'+a.reaction+'</strong></div>'+
      '<div><span>'+a.impulse.toFixed(1)+' N·s</span><span>Δv '+a.dv.toFixed(2)+' m/s</span></div>'+
      '<div><small>Margin '+sign+(a.margin*100).toFixed(0)+' cm</small><small>'+(a.foot?a.foot+' · '+a.step:'')+'</small></div>'+
      (a.index?'<div class="stepcount"><b>Step '+a.index+' / '+a.budget+'</b><small>'+a.residual.toFixed(2)+' m/s left</small></div>':'')
  }
  $('meters').classList.toggle('fallen',!!f.fall)
  $('state').textContent=f.state;$('speed').textContent=f.speed.toFixed(2)
  f.contacts.forEach((c,i)=>{
    $('bar'+i).style.width=clamp(c.load)*100+'%'
    $('stance'+i).textContent=f.feet[i]?'Plant':f.fall?'Free':'Swing'
    $('grip'+i).textContent='μ '+(f.feet[i]?c.mu.toFixed(2):'—')
  })
  if(expanded){
    const row=(name,fn)=>'<div>'+name+f.contacts.map((c,i)=>'<span>'+fn(c,i)+'</span>').join('')+'</div>'
    $('detail').innerHTML=row('Surface',c=>'#'+c.id)+row('Load',c=>Math.round(c.load*100)+'%')+
      row('Support',(c,i)=>f.feet[i]?Math.round(c.coverage*100)+'%':'—')+row('Slip m/s',c=>c.slip.toFixed(2))+
      row('Drift cm',c=>(c.drift*100).toFixed(1))+row('Clip mm',c=>Math.round(c.penetration*1000))+
      '<div class="hair"></div>Tick '+f.tick+' · '+Math.round(f.balance*100)+'% stress'+
      (a?'<br>Spin '+a.torque.toFixed(1)+' N·m·s'+(a.closing?'<br>Closing '+a.closing.toFixed(2)+' m/s':'')+'<br>Reach '+((a.extension+a.edge)*100).toFixed(0)+' / need '+(a.demand*100).toFixed(0)+' cm':'')+
      (f.rag?'<br>'+f.rag.orientation+' · Link error '+(1000*f.rag.stretch).toFixed(1)+' mm<br>Floor overlap '+(1000*f.rag.depth).toFixed(1)+' mm':'')
  }
}
