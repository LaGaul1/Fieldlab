"""Generate a portable replay from measured rider and crowd data."""
import sys,csv,json
from pathlib import Path
src=Path(sys.argv[1])
def load(name):
    with (src/(name+'.csv')).open() as f:
        return list(csv.DictReader(f))
data={}
for key in ['original','trace']:
    rows=load(key)
    for mode in ['2','3']:
        series=[]
        for r in rows:
            if r['mode']!=mode: continue
            series.append([round(float(r[k]),6) for k in ['x','y','z','deck_x','deck_y','aboard','left_x','left_y','left_z','right_x','right_y','right_z']]+[r['clip']])
        assert len(series)==480
        data[key+mode]=series
page="""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<title>Fieldlab 11 · Riding together</title>
<style>
*{box-sizing:border-box}body{background:#0b151f;color:#edf5fc;font:15px/1.55 system-ui;max-width:1000px;padding:3vw;margin:auto;font-variant-numeric:tabular-nums}
small{font:600 13px monospace;letter-spacing:.12em;color:#58dfc3}
h1,h2{letter-spacing:-.035em;margin:6px 0}h1{font-size:clamp(28px,5vw,40px)}h2{font-size:21px}
section{background:#132435;padding:clamp(12px,3vw,24px);border:1px solid #284254;border-radius:14px;margin:16px 0}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}
select,button{font:inherit;background:#1c334a;border-radius:8px;color:inherit;border:1px solid #486072;cursor:pointer;padding:7px 11px}
button:hover{border-color:#5be1c6}#play{background:#62e6cc;color:#0b151f;font-weight:650}
svg{display:block;width:100%;background:#0e1b28;border-radius:10px;margin:12px 0}input{accent-color:#58dfc3;width:100%}
p,th{color:#b4c8dc;font-weight:400}b,td:last-child{color:#62e6cc}em{font-style:normal;color:#ffb86b}
table{width:100%;border-collapse:collapse;text-align:right}td,th{padding:9px 3px;border-bottom:1px solid #294155}
td:first-child,th:first-child{text-align:left}output{font:14px monospace} @media(max-width:550px){body{padding:12px}table{font-size:12px}button,select{font-size:13px;padding:6px}}
</style>
<small>FIELDLAB　/　11　·　MOTION REPLAY</small>
<h1>Two riders, one moving floor</h1>
<section><div class=row><h2>Measured path</h2><select id=mode aria-label="Deck motion"><option value=2>Combined motion</option><option value=3>Parked</option></select></div>
<svg id=pose viewBox="0 0 800 248" role=img aria-label="World side view and deck-relative overhead view"></svg>
<div class=row><b>● Player</b><span>○ Passenger</span><output id=clock></output></div>
<input id=slider type=range min=0 max=479 value=356 aria-label="Replay tick">
<div class=row><button id=play>Play</button><button data-i=58>Walk</button><button data-i=118>Reverse</button><button data-i=178>Stop</button><button data-i=208>Jump</button><button data-i=345>Contact</button>
<select id=speed aria-label="Speed"><option value=.25>¼ speed</option><option value=.5>½ speed</option><option value=1>Real time</option></select></div>
<p>The left panel follows world coordinates. The right panel removes deck translation. The white circle marks the passenger’s assigned spot. Small points show measured ankles with recovery enabled.</p>
<h2>Ankle movement per tick</h2>
<div class=row><em id=old></em><b id=now></b></div>
<svg id=graph viewBox="0 0 800 180" role=img aria-label="Original and recovery ankle movement over time"></svg>
<p>Each trace uses the larger of the two 3D ankle movements relative to the body. The shaded bands cover the first half second after each stop. The peak values above cover the passenger stop only.</p>
</section>
<section><div class=row><h2>Character contact cost</h2><select id=stat aria-label="Timing"><option value=p95_ms>95th percentile</option><option value=median_ms>Median</option></select></div>
<table><thead><tr><th>Actors</th><th>Off · ms</th><th>On · ms</th><th>Within 2.5 ms</th><th>Overlap ticks<br>off → on</th></tr></thead><tbody id=rows></tbody></table>
<p>360 measured ticks per setting in headless Godot. The last column counts each overlapping pair on each tick, so one encounter can count many times. The budget column uses contacts on. Rendering and engine frame advance are excluded.</p></section>
<script>
const data=SERIES,times=TIMES,$=id=>document.getElementById(id),teal='#62e6cc',gold='#ffb86b',white='#e6f1ff';
const circle=(x,y,r,c,fill=c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+c+'" stroke-width="2"/>';
const rect=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="3"/>';
const text=(x,y,s)=>'<text x="'+x+'" y="'+y+'" fill="#b4c8dc" font-size="17">'+s+'</text>';
const line=(a,c)=>'<polyline fill="none" stroke="'+c+'" stroke-width="2.4" points="'+a.join(' ')+'"/>';
const xx=i=>42+740*i/479;
function chart(){
 let m=$('mode').value,j=m==2?356:357;
 let svg=[180,j].map(i=>rect(xx(i),8,xx(30)-42,143,'#294257')).join('');
 for(let y of [0,10,20])svg+=text(8,154-6*y,y)+rect(42,150-6*y,740,1,'#385368');
 for(let k of [0,2,4,6,8])svg+=text(xx(59.875*k)-8,173,k+'s');
 for(let key of ['original','trace']){
 let a=data[key+m],v=a.map((p,i)=>i?100*Math.max(...[6,9].map(j=>Math.hypot(...[0,1,2].map(d=>p[j+d]-p[d]-a[i-1][j+d]+a[i-1][d])))):0);
 let old=key==='original';
 $(old?'old':'now').textContent=(old?'Original':'Recovery')+' · peak '+Math.max(...v.slice(j,j+30)).toFixed(1)+' cm';
 svg+=line(v.map((val,i)=>xx(i)+','+(150-val*6)),old?gold:teal)}
 $('graph').innerHTML=svg+'<path id=cursor stroke="white" stroke-dasharray="4 3"/>';
 draw()
}
function draw(){
 let n=+$('slider').value,a=data['trace'+$('mode').value],p=a[n],x=v=>250+37*v,y=v=>226-34*v,u=v=>645+45*v,w=v=>137+45*v;
 let svg=text(18,27,'WORLD · X / Y')+text(520,27,'ON DECK · X / Z')+rect(12,226,477,4,'#364d61')+rect(500,16,1,215,'#364d61');
 svg+=rect(x(p[3]-2.9),y(p[4]),214.6,10,'#397a81')+rect(u(-2.9),w(-1.9),261,171,'#214857');
 for(let i of [-2.7,-1.35,0,1.35,2.7])svg+=rect(u(i),w(-1.9),1,171,'#427888');
 svg+=line(a.slice(Math.max(0,n-69),n+1).map(q=>x(q[0])+','+y(q[1])),teal);
 for(let [px,py,c] of [[p[3]+1,p[4],white],[p[0],p[1],teal]])svg+=rect(x(px)-7,y(py)-46,14,46,c)+circle(x(px),y(py)-54,6,c);
 svg+=circle(u(1),w(0),10,white,'none')+circle(u(p[0]-p[3]),w(p[2]+22),10,teal,'none');
 for(let j of [6,9])svg+=circle(u(p[j]-p[3]),w(p[j+2]+22),3,teal);
 $('pose').innerHTML=svg;$('clock').textContent=(n/60).toFixed(2)+' s · '+p[12]+' · '+(p[5]?'aboard':'airborne');
 $('cursor').setAttribute('d','M'+xx(n)+' 8v142')
}
function table(){
 let key=$('stat').value;
 $('rows').innerHTML=times.filter(r=>r.contacts==1).map(b=>{
 let a=times.find(q=>q.count===b.count&&q.contacts==0);
 return '<tr><td>'+b.count+'</td><td>'+(+a[key]).toFixed(2)+'</td><td>'+(+b[key]).toFixed(2)+'</td><td>'+(+b.met_pct).toFixed(1)+'%</td><td>'+a.pair_ticks+' → '+b.pair_ticks+'</td></tr>'}).join('')
}
let timer=0,last=0,f=0;
function pause(){cancelAnimationFrame(timer);timer=0;$('play').textContent='Play'}
function frame(t){if(last)f+=(t-last)*.06*+$('speed').value;last=t;$('slider').value=Math.floor(f)%480;draw();timer=requestAnimationFrame(frame)}
$('play').onclick=()=>{if(timer)return pause();f=+$('slider').value;last=0;$('play').textContent='Pause';timer=requestAnimationFrame(frame)};
for(let b of document.querySelectorAll('[data-i]'))b.onclick=()=>{pause();$('slider').value=b.dataset.i;draw()};
$('slider').oninput=()=>{pause();draw()};$('mode').onchange=chart;$('stat').onchange=table;chart();table();
</script></html>"""
Path(sys.argv[2]).write_text(page.replace('SERIES',json.dumps(data)).replace('TIMES',json.dumps(load('timing'))),encoding='utf-8')
