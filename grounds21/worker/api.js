// Only the page and append route are public to the private Site's browser.
// No request headers, account metadata, or free text are persisted.
const reply=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}})
const nat=n=>Number.isSafeInteger(n)&&n>=0
const finite=n=>Number.isFinite(n)&&Math.abs(n)<1e12
const short=s=>typeof s==='string'&&/^[A-Za-z0-9 _+./-]{1,40}$/.test(s)
const primitive=v=>typeof v==='boolean'||short(v)||finite(v)
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length<=40&&
  Object.entries(v).every(([k,x])=>short(k)&&primitive(x))
const numeric=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(finite)
const list=(a,n,ok)=>Array.isArray(a)&&a.length<=n&&a.every(ok)
const zone=k=>['flat','rocks','holes','split','stones','rollers','mixed','chaos','gust','mud','drop','pendulum'].includes(k)
const bit=v=>v===0||v===1
const knock=v=>v===undefined||(object(v)&&Object.entries(v).every(([k,x])=>
  k==='enabled'||k==='auto'?typeof x==='boolean'||bit(x):(k==='threshold'||k==='hold')&&finite(x)&&x>=0))
const ragdoll=v=>v===undefined||(object(v)&&Object.entries(v).every(([key,x])=>{
  switch(key){
    case 'mode':return ['Active','Passive','Classic'].includes(x)
    case 'pace':return ['Game','Capture'].includes(x)
    case 'soft':case 'tension':case 'spin':case 'drive':return finite(x)&&x>=0&&x<=100
    case 'grip':return finite(x)&&x>=0&&x<=2
    case 'substeps':return Number.isInteger(x)&&x>=1&&x<=4
    case 'height':return finite(x)&&x>=.4&&x<=1.8
    default:return false
  }
}))
const impact=v=>v===undefined||(object(v)&&Object.entries(v).every(([key,x])=>{
  switch(key){
    case 'hands':case 'enabled':return typeof x==='boolean'
    case 'reach':return finite(x)&&x>=.1&&x<=.8
    case 'delay':return finite(x)&&x>=.08&&x<=.45
    case 'brace':return finite(x)&&x>=0&&x<=100
    case 'steps':return Number.isInteger(x)&&x>=1&&x<=6
    case 'cadence':return finite(x)&&x>=.14&&x<=.45
    case 'settle':return finite(x)&&x>=.15&&x<=1.2
    default:return false
  }
}))
const optional=(v,min,max)=>v===undefined||finite(v)&&v>=min&&v<=max
const runner=v=>object(v)&&(v.pulses===undefined||Number.isInteger(v.pulses)&&v.pulses>=1&&v.pulses<=8)&&
  optional(v.gapMs,v.route==='Pulse test'?100:50,1500)&&
  (v.route!=='Pulse test'||optional(v.kick,0,4)&&optional(v.angle,-180,180)&&optional(v.second,-180,180))
function event(e){
  if(!Array.isArray(e)||e.length<2||!e.every(primitive))return false
  if(e[1]==='Catch'||e[1]==='Catch held'){
    if(e.length===11&&e[1]==='Catch')return true
    return e.length===14&&nat(e[11])&&nat(e[12])&&e[12]>=1&&e[12]<=6&&e[11]<=e[12]&&
      (e[13]==='-'||finite(e[13])&&e[13]>=0)
  }
  return e.length<=12||e[1]==='Strike'&&e.length===13&&finite(e[12])
}
function valid(p){
  const {session,run,seq,lastTick,ticks,poses,totals:t,flagTick,config:c}=p
  const inRange=tick=>nat(tick)&&tick>lastTick-ticks&&tick<=lastTick
  return typeof session==='string'&&/^[a-f0-9-]{32,36}$/.test(session)&&typeof run==='string'&&run.startsWith(session+'-')&&
    /^\d{1,10}$/.test(run.slice(session.length+1))&&nat(seq)&&seq>0&&nat(ticks)&&ticks<=120&&nat(lastTick)&&lastTick>=ticks&&
    (flagTick===null?ticks>0:nat(flagTick)&&flagTick<=lastTick)&&nat(p.fps)&&p.fps<=10000&&
    zone(c.station)&&(!c.course||list(c.course,6,v=>zone(v.station)&&nat(v.seed)&&object(v.params)&&Object.keys(v).length===3))&&short(c.mode)&&typeof c.adapt==='boolean'&&
    Number.isSafeInteger(c.seed)&&runner(c.runner)&&object(c.params)&&knock(c.knock)&&ragdoll(c.ragdoll)&&impact(c.impact)&&Object.keys(c).every(k=>['station','mode','adapt','course','seed','runner','params','knock','ragdoll','impact'].includes(k))&&
    ['ticks','peak','slip','balance','jumps','shoves','flags'].every(k=>nat(t[k]))&&finite(t.distance)&&t.distance>=0&&
    list(p.states,32,short)&&list(p.devices,16,short)&&list(p.events,49,event)&&
    list(p.controls,ticks,(c,j)=>(numeric(c,7)||numeric(c,9)&&bit(c[7])&&bit(c[8]))&&bit(c[4])&&inRange(c[0])&&
      (!j||p.controls[j-1][0]<c[0]))&&(!ticks||p.controls[0]?.[0]===lastTick-ticks+1)&&
    list(poses,15,q=>Array.isArray(q)&&q.length===12&&inRange(q[0])&&short(q[1])&&q.slice(2,6).every(nat)&&
      [3,12,21,21,18,18].every((n,j)=>numeric(q[6+j],n)))&&(!ticks||poses.at(-1)[0]===lastTick)
}
// Keep change records intact and each JSON array readable in the D1 viewer.
const limit=1750
function chunks(records){
  const parts=[]
  let group=[],size=2
  for(const record of records){
    const text=JSON.stringify(record)
    if(size+text.length>limit){
      parts.push('['+group.join(',')+']')
      group=[];size=2
    }
    group.push(text)
    size+=text.length+1
  }
  parts.push('['+group.join(',')+']')
  return parts
}

// The transaction already contains the current poses and any marker. Refresh
// affected flags, including delayed replay markers and out-of-order packets.
// Eight observations per row keep retrieved cells short, even for rapid flags.
const traceSQL=`
WITH marks AS (
  SELECT run,seq,flag_tick AS mark FROM intervals WHERE run=?1 AND flag_tick IS NOT NULL
    AND (seq=?2 OR flag_tick BETWEEN ?3-120 AND ?4+120)
), packets AS (
  SELECT m.seq,m.mark,i.run,i.seq AS packet,i.events AS data FROM marks m
  JOIN intervals i ON i.run=m.run AND i.last_tick BETWEEN m.mark-120 AND m.mark+239
  WHERE i.ticks>0 AND i.last_tick-i.ticks<m.mark+120
), pages AS (
  SELECT seq,mark,1 AS page,data FROM packets
  UNION ALL
  SELECT p.seq,p.mark,c.part,c.data FROM packets p
    JOIN packet_parts c ON c.run=p.run AND c.seq=p.packet AND c.field='events'
), entries AS (
  SELECT m.seq,m.mark,p.tick,0 AS kind,p.id,
    json_array(p.tick-m.mark,p.state,p.bits,json(p.root),p.speed_mm_s,p.balance,p.phase) AS body,
    json_array(p.tick-m.mark,
      json_extract(p.left_limb,'$[7]'),json_extract(p.left_contact,'$[0]','$[1]','$[2]','$[4]','$[6]'),
      json_extract(p.right_limb,'$[7]'),json_extract(p.right_contact,'$[0]','$[1]','$[2]','$[4]','$[6]')) AS soles,
    NULL AS event
  FROM marks m JOIN poses p ON p.run=m.run AND p.tick BETWEEN m.mark-120 AND m.mark+120
  UNION ALL
  SELECT a.seq,a.mark,json_extract(e.value,'$[0]'),1,a.page*100+e.key,NULL,NULL,
    CASE WHEN length(e.value)<=200 THEN e.value ELSE json_extract(e.value,'$[0]','$[1]') END
  FROM pages a JOIN json_each(a.data) e
  WHERE json_extract(e.value,'$[0]') BETWEEN a.mark-120 AND a.mark+120 AND json_extract(e.value,'$[1]')!='flag'
), numbered AS (
  SELECT *, (row_number() OVER (PARTITION BY seq ORDER BY tick,kind,id)-1)/8+1 AS part
  FROM entries
), summaries AS (
  SELECT seq, mark, part, min(tick) AS first_tick,max(tick) AS last_tick,
    '['||coalesce(group_concat(body),'')||']' AS path,
    '['||coalesce(group_concat(soles),'')||']' AS feet,
    '['||coalesce(group_concat(event),'')||']' AS events
  FROM (SELECT * FROM numbered ORDER BY seq,part,tick,kind,id) GROUP BY seq,mark,part
)
INSERT INTO flag_traces
SELECT (SELECT coalesce(min(id),0) FROM flag_traces)-row_number() OVER (ORDER BY seq,part DESC),
  ?1,seq,mark,?5,part,first_tick,last_tick,path,feet,events FROM summaries WHERE true
ON CONFLICT(run,seq,part) DO UPDATE SET first_tick=excluded.first_tick,last_tick=excluded.last_tick,
  path=excluded.path,feet=excluded.feet,events=excluded.events
`
export default {
  async fetch(req,env){
    const url=new URL(req.url)
    if(req.method==='GET'&&url.pathname==='/')return new Response(page,{headers:{'content-type':'text/html;charset=UTF-8','cache-control':'no-store'}})
    if(req.method!=='POST'||url.pathname!=='/api/playtest')return new Response(null,{status:404})
    if(req.headers.get('sec-fetch-site')==='cross-site')return reply({},403)
    if(req.headers.get('content-type')!=='application/json')return reply({},415)
    if(+req.headers.get('content-length')>52000)return reply({},413)
    const raw=await req.text()
    if(raw.length>52000)return reply({},413)
    let batch,run,seq
    try{
      const p=JSON.parse(raw)
      if(!valid(p))throw Error()
      const {config:c,totals:t}=p, J=JSON.stringify
      run=p.run;seq=p.seq
      const db=env.DB
      // Negative ascending keys put the newest rows first during investigation.
      const insert=(table,args,tail='ON CONFLICT DO NOTHING')=>db.prepare('INSERT INTO '+table+
        ' SELECT (SELECT COALESCE(MIN(id),0)-1 FROM '+table+'),'+args.map(()=>'?').join(',')+' WHERE true '+tail).bind(...args)
      const cols=['devices','latest','seconds','distance_m','peak_mps','peak_slip_mps','peak_balance','jumps','shoves','flags']
      const updates=cols.map(k=>k+'=CASE WHEN excluded.latest>latest THEN excluded.'+k+' ELSE '+k+' END').join(',')
      const commands=chunks(p.controls),events=chunks(p.events),config=J(c)
      const configSize=Math.ceil(config.length/limit)
      batch=[
        insert('playtests',[run,p.session,new Date(p.started).toISOString(),new Date().toISOString(),'21',c.station,c.mode,c.seed,
          configSize===1?config:J({parts:configSize}),p.devices.join(','),seq,1,t.ticks/120,t.distance,t.peak/1000,t.slip/1000,t.balance/1000,t.jumps,t.shoves,t.flags],
          'ON CONFLICT(run) DO UPDATE SET received=received+1,updated=excluded.updated,'+updates+
          ' WHERE NOT EXISTS (SELECT 1 FROM intervals WHERE run=excluded.run AND seq=excluded.latest)'),
        insert('intervals',[run,seq,p.lastTick,p.ticks,p.flagTick,p.states.join(','),p.fps,events[0],commands[0],events.length,commands.length])]
      for(const [field,values] of [['controls',commands],['events',events]]){
        for(let j=1;j<values.length;j++)batch.push(insert('packet_parts',[run,seq,field,j+1,values[j]]))
      }
      // Config is shared by a run, so store an oversized copy only once.
      if(configSize>1&&seq===1){
        for(let j=0;j<configSize;j++)batch.push(insert('packet_parts',[run,0,'config',j+1,config.slice(j*limit,(j+1)*limit)]))
      }
      for(const [tick,state,bits,speed,balance,phase,...data] of p.poses){
        batch.push(insert('poses',[run,tick,state,bits,speed,balance,phase,...data.map(J)]))
      }
      batch.push(db.prepare(traceSQL).bind(run,seq,p.lastTick-p.ticks+1,p.lastTick,c.station))
    }catch{return reply({},400)}
    await env.DB.batch(batch)
    return reply({run,seq})
  }
}
