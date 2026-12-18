// Fieldlab 21. Private per-run log, independent of presentation and replay.
// Controls are lossless change records. Poses are sampled at 15 Hz.
const flight=(()=>{
  const badge=document.getElementById('logstate')
  const local=location.protocol==='file:', prefix='fieldlab21.packet.', preference='fieldlab21.paused'
  const out=new Map(), volatile=new Set()
  let rejected=0,rag=null,priorReaction=null,priorStep=null,priorIndex,priorFoot,priorX,priorZ
  let paused=false, sending=false, retryAt=0, session, runNo=0, run, seq, config, started, last, totals
  let brakeArmed=false,poses=[], events=[], controls=[], ticks=0, lastCommand, fps, states=new Set(), devices=new Set()
  const label=msg=>{if(badge&&badge.textContent!==msg)badge.textContent=msg}
  function status(){
    label(local?'Local only':paused?'Logging off':out.size>=512?'Log full':volatile.size?'Keep open':out.size?
      (retryAt?'Pending '+out.size:'Saving…'):rejected?'Rejected '+rejected:totals?.ticks?'Saved':'Log ready')
  }
  const rnd=n=>Math.round((Number.isFinite(n)?n:0)*1000)
  const tag=value=>String(value??'').replace(/[^A-Za-z0-9 _+./-]/g,' ').trim().slice(0,40)||'Unknown'
  const vec=p=>[rnd(p?.x),rnd(p?.y),rnd(p?.z)]
  const limb=q=>[q.hip,q.knee,q.ankle,q.toe,q.shoulder,q.elbow,q.wrist].flatMap(vec)
  const foot=c=>[c?.id??0,...[c?.mu,c?.load,c?.coverage,c?.slip,c?.drift,c?.penetration,c?.vx,c?.vz].map(rnd),
                 ...vec(c?.normal),...vec(c?.point),...vec(c?.target)]
  const enabled=()=>!local&&!paused&&out.size<512
  async function flush(){
    if(local||sending||!out.size||Date.now()<retryAt)return
    sending=true
    try{
      while(out.size){
        const [key,data]=out.entries().next().value
        const response=await fetch('/api/playtest',{method:'POST',headers:{'content-type':'application/json'},body:data,keepalive:true})
        if(!response.ok){
          // A structurally invalid packet cannot improve with retries. Preserve
          // its bytes locally when possible without blocking later runs.
          if(response.status!==400&&response.status!==413)throw Error()
          rejected++
          try{localStorage.setItem('fieldlab21.rejected.'+key.slice(prefix.length),data)}catch{}
        }else{
          const ack=await response.json(), packet=JSON.parse(data)
          if(ack.run!==packet.run||ack.seq!==packet.seq)throw Error()
        }
        out.delete(key);volatile.delete(key)
        try{localStorage.removeItem(key)}catch{}
        retryAt=0
      }
    }catch{retryAt=Date.now()+4000}
    finally{sending=false;status()}
  }
  // Values here describe the game solver. They are sampled at motor ticks,
  // independent of pose sampling, and carry no inferred forces or injury.
  function peaks(tick,status){
    if(!rag?.samples||events.length>=48)return
    events.push([tick,'Rag peaks',rag.start,status,rag.stretch,rag.stretchAt,
      rag.depth,rag.depthAt,rag.speed,rag.speedAt])
    rag.dirty=false
  }
  function diagnostics(s,previous,note){
    if(!previous)rag=null
    const q=s.rag
    if(s.fall&&(q||config.ragdoll||rag)){
      const mode=tag(q?.mode||rag?.mode||config.ragdoll?.mode)
      const start=!rag||s.fallEvent==='Knockdown'||mode!==rag.mode
      if(start){
        rag={mode,start:s.tick,first:false,target:'-',orientation:'-',samples:0}
        note('Fall model',mode)
      }
      if(q){
        const target=q.strike?tag(q.strike):'-'
        if(q.orientation)rag.orientation=tag(q.orientation)
        if((target!=='-'&&target!==rag.target)||s.fallEvent==='Hit again')
          note('Rag strike',target,rag.orientation)
        if(target!=='-')rag.target=target
        if(!rag.first&&q.first){
          rag.first=true
          const contacts=Array.isArray(q.contacts)?q.contacts:[]
          note('First contact',tag(q.first),rnd(q.firstAt??s.fall.time),rag.orientation,contacts.length,...contacts.slice(0,3).map(tag))
        }
        for(const k of ['stretch','depth','speed']){
          const v=q[k]
          if(Number.isFinite(v)&&Math.abs(v)<1e12&&(rag[k]===undefined||v>rag[k])){
            rag[k]=v;rag[k+'At']=s.tick;rag.dirty=true
          }
        }
        if(rag.stretch!==undefined&&rag.depth!==undefined&&rag.speed!==undefined)rag.samples++
      }
      if(s.fallEvent==='Rising'||(s.fall.phase==='Rising'&&previous?.fall?.phase!=='Rising'))
        note('Rise orientation',rag.orientation)
    }
    if(rag&&(!s.fall||s.fallEvent==='Get up')){
      peaks(s.tick,'End');rag=null
    }
  }
  // Preserve SI units and signed values while bounding the packed event size.
  // Missing measurements stay distinct from measured zeros.
  const metric=x=>Number.isFinite(x)&&Math.abs(x)<1e12?+x.toFixed(6):'-'
  function impacts(s,previous,note){
    const e=s.effects,a=s.impact
    if(!previous)priorReaction=null
    if(e&&(e.hits||e.impulse>0)&&(Number.isFinite(e.impulse)||e.hitPart||Number.isFinite(e.hitX))){
      note('Strike',e.hitPart?tag(e.hitPart):'-',
        ...[e.impulse,e.closing,e.effectiveMass,e.nx,e.ny,e.nz,e.hitX,e.hitY,e.hitZ].map(metric),
        ...(Number.isFinite(e.approach)?[metric(e.approach)]:[]))
    }
    if(a?.reaction){
      if(a.age===0||priorReaction!==a.reaction){
        note(a.age===0?'Impact':'Reaction',tag(a.reaction),a.part?tag(a.part):'-',
          ...[a.impulse,a.closing,a.dv,a.torque,a.margin,a.grip].map(metric),
          a.foot==='L'||a.foot==='R'?a.foot:'-',metric(a.age))
      }
      // The hit clock resets on a brush during a reach. Compare the plan
      // itself so that neither a second step nor a continuing reach is lost.
      const changed=!priorReaction||a.step!==priorStep||a.index!==priorIndex||a.foot!==priorFoot
      if(a.step&&(a.age===0||changed)){
        const extended=a.index!==undefined
        const held=extended&&!changed&&a.target?.x===priorX&&a.target?.z===priorZ
        note(held?'Catch held':'Catch',tag(a.step),a.foot==='L'||a.foot==='R'?a.foot:'-',metric(a.age),
          ...[a.target?.x,a.target?.y,a.target?.z,a.edge,a.demand,a.extension].map(metric),
          ...(extended?[a.index,a.budget??config.impact?.steps??3,metric(a.residual)]:[]))
      }
      priorStep=a.step;priorIndex=a.index;priorFoot=a.foot
      priorX=a.target?.x;priorZ=a.target?.z
      priorReaction=a.reaction
    }else if(priorReaction){
      note('Reaction end',tag(priorReaction))
      priorReaction=null
    }
  }
  function queue(flagTick=null){
    // A partial snapshot also survives stopping or flagging a run mid-fall.
    if(ticks&&rag?.dirty)peaks(last.tick,'Open')
    const key=prefix+run+'.'+String(++seq).padStart(8,'0')
    const data=JSON.stringify({run,session,started,seq,config,ticks,lastTick:last.tick,poses,events,controls,flagTick,
      states:[...states],devices:[...devices],fps,totals:{...totals,distance:Math.round(1000*totals.distance)/1000}})
    try{localStorage.setItem(key,data)}catch{volatile.add(key)}
    out.set(key,data)
    poses=[];events=[];controls=[];ticks=0;lastCommand=null;states.clear()
    status();flush()
  }
  function sample(s){
    const p=s.pose
    poses.push([s.tick,s.state,Number(!!s.feet[0])+2*!!s.feet[1]+4*!!s.grounded+8*!!s.adapt,rnd(s.speed),rnd(s.balance),rnd(s.phase),
      vec(s.root),[p.hip,p.chest,p.head,p.forward].flatMap(vec),limb(p.L),limb(p.R),foot(s.contacts?.[0]),foot(s.contacts?.[1])])
  }
  function end(){
    if(ticks){
      if(poses.at(-1)?.[0]!==last.tick)sample(last)
      queue()
    }
    flush()
  }
  function reset(settings){
    end()
    config=JSON.parse(JSON.stringify(settings))
    run=session+'-'+(++runNo)
    started=null;last=null;brakeArmed=false;rag=null;priorReaction=null;seq=0;fps=0;devices.clear()
    totals={ticks:0,distance:0,peak:0,slip:0,balance:0,jumps:0,shoves:0,flags:0}
    status()
  }
  function flag(tick=last?.tick){
    if(!enabled()||!last||!Number.isSafeInteger(tick)||tick<0||tick>last.tick)return false
    if(ticks&&poses.at(-1)?.[0]!==last.tick)sample(last)
    totals.flags++
    events.push([tick,'flag']);queue(tick)
    return true
  }
  function record(s,i){
    if(!enabled()||!config)return
    if(!started){started=new Date().toISOString();label('Recording')}
    if(ticks&&last&&s.tick!==last.tick+1)end()
    const speed=i.speed??(i.sprint?5.2:i.walk?1.35:2.85)
    const cmd=[i.x||0,i.z||0,speed,+!!i.jump,i.ix||0,i.iz||0,+!!i.fall,+!!i.rise]
    if(!lastCommand||cmd.some((n,j)=>lastCommand[j]!==n))controls.push([s.tick,...cmd])
    lastCommand=cmd
    ticks++;totals.ticks++
    states.add(s.state);devices.add(s.device||'unknown')
    fps=Math.max(0,Math.min(10000,Math.round(s.fps||0)))
    totals.peak=Math.max(totals.peak,rnd(s.speed))
    totals.balance=Math.max(totals.balance,rnd(s.balance))
    if(totals.ticks===1&&s.tick===1){
      const origin={chaos:-30,gust:-60,mud:-90,drop:-120,pendulum:-150}[config.station]??0
      const spawn={'Pulse test':4.5,'Stand test':4.5,'Palm test':5}[config.runner?.route]??10
      totals.distance=Math.hypot(s.root.x-(config.runner?.offset||0),s.root.z-origin-spawn)
    }
    const previous=last&&last.tick+1===s.tick?last:null
    const note=(name,...args)=>{if(events.length<48)events.push([s.tick,name,...args])}
    if(s.zone&&s.zone!==previous?.zone)note('zone',s.zone)
    // Some get-up frames already cleared the fall. Use the last recorded
    // impact details then, and keep the new upright state as the phase.
    const f=s.fall||previous?.fall
    const event=s.fallEvent||(s.fall&&s.fall.phase!==previous?.fall?.phase?'Fall phase':null)
    if(event)note(event,tag(s.fall?.phase||s.state),tag(f?.cause),
                  Number.isFinite(f?.power)?f.power:0,rnd(f?.time),tag(f?.support))
    diagnostics(s,previous,note)
    impacts(s,previous,note)
    const e=s.effects
    if(e?.drops)note('drops',e.drops,e.dropId||0)
    if(e?.lossL)note('lossL',e.lossL,e.dropId||0)
    if(e?.lossR)note('lossR',e.lossR,e.dropId||0)
    if(e?.restores)note('restores',e.restores)
    if(e?.pendulum&&e.hits)note('pendulum',e.pendulum,e.hits,rnd(e.strikeHeight),e.side??0,rnd(e.bobSpeed))
    if(s.trigger)note('trigger',s.trigger)
    if(s.recoveryEvent)note(s.recoveryEvent,s.recoveryMs)
    if(e?.shots)note('throw',e.shots)
    if(e?.hits)note('hit',e.hits,rnd(e.ix),rnd(e.iy),rnd(e.iz))
    if(e?.plate&&(e.ix||e.iz))note('shock',e.plate,rnd(e.ix),rnd(e.iz))
    if(e?.ay>12.6&&!(previous?.effects?.ay>12.6))note('updraft',e.bank,rnd(e.ay))
    if(s.velocity?.y<=0&&previous?.velocity?.y>0)note('apex',rnd(s.root.y))
    if(i.jump){totals.jumps++;note('jump')}
    if(i.ix||i.iz){totals.shoves++;note('shove')}
    // Filter only the annotation. Every raw analog change still reaches replay.
    const demand=Math.hypot(cmd[0],cmd[1])
    if(!previous||previous.fall||s.fall)brakeArmed=false
    if(demand<=.05){
      if(brakeArmed&&previous.speed>=.1&&previous.state!=='Idle')
        note('brake',rnd(previous.root.z),...previous.contacts.flatMap(c=>[rnd(c.load),rnd(c.mu)]))
      brakeArmed=false
    }else if(demand>=.20&&!s.fall&&s.speed>=.1&&s.state!=='Idle')brakeArmed=true
    if(previous){
      totals.distance+=Math.hypot(s.root.x-last.root.x,s.root.z-last.root.z)
      if(last.grounded!==s.grounded)note(s.grounded?'landing':'air')
      if(s.state!==last.state&&!event)note(s.state)
      if(last.adapt!==s.adapt)note(s.adapt?'adaptive':'clip')
    }
    for(let j=0;j<2;j++){
      const c=s.contacts?.[j], prev=previous?.contacts?.[j], side=j?'R':'L'
      if(c&&s.feet[j]){
        totals.slip=Math.max(totals.slip,rnd(c.slip))
        if(c.slip>.2&&(!previous?.feet[j]||!(prev?.slip>.2)))note('slip',side,rnd(c.slip))
        if(c.id>0&&(!previous?.feet[j]||prev?.id!==c.id))note('object',side,c.id)
      }
      if(c?.penetration>.01&&!(prev?.penetration>.01))note('sink',side,rnd(c.penetration))
      if(previous){
        const a=s.pose[side].ankle,b=previous.pose[side].ankle
        const jump=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
        if(jump>.115)note('snap',side,rnd(jump))
      }
    }
    last=s
    if(ticks%8===0)sample(s)
    // Leave capacity for a simultaneous burst of impacts and contact transitions.
    if(ticks===120||events.length>=24)end()
  }
  function toggle(){
    if(local)return false
    if(!paused)end()
    paused=!paused
    try{localStorage.setItem(preference,paused?'1':'0')}catch{}
    status()
    return enabled()
  }
  if(!local){
    session=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
    try{
      paused=localStorage.getItem(preference)==='1'
      for(const key of Object.keys(localStorage).sort())if(key.startsWith(prefix))out.set(key,localStorage.getItem(key))
    }catch{}
    addEventListener('pagehide',end)
    addEventListener('online',()=>{retryAt=0;flush()})
    document.addEventListener('visibilitychange',()=>{if(document.hidden)end()})
    setInterval(flush,4500);flush()
  }
  status()
  return {record,end,reset,flag,toggle,get enabled(){return enabled()}}
})()
