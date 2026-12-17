"""Build offline comparison using the recorded, root-relative left ankle."""
import json, csv, sys
from pathlib import Path
src=Path(sys.argv[1])
def read(name):
    with (src/(name+'.csv')).open() as f:
        return list(csv.DictReader(f))
data={}
for r in read('smoothing'):
    key = r['gait']+r['tier']+r['smooth']
    data.setdefault(key,[]).append([round(100*float(r[k]),3) for k in 'xyz'])
page="""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Fieldlab 10 · Crowd test</title>
<style>
*{box-sizing:border-box}body{margin:auto;background:#0b151f;color:#eff7ff;max-width:980px;padding:4vw;font:16px/1.5 system-ui;font-variant-numeric:tabular-nums}
small{font:600 13px monospace;letter-spacing:.13em;color:#5ce1c3}
h1,h2{letter-spacing:-.035em;margin:6px 0}h1{font-size:clamp(27px,5vw,42px)}h2{font-size:21px}
section{background:#132332;border:1px solid #2b3f50;border-radius:14px;margin:20px 0;padding:clamp(13px,3vw,25px)}
.row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
select{background:#1a3046;color:inherit;border:1px solid #42566a;border-radius:7px;padding:8px;font-size:14px}
label,p,th{color:#b2c6d7;font-weight:400}p{font-size:14px}
table{width:100%;border-collapse:collapse;text-align:right;margin:14px 0}
td,th{padding:10px 2px;border-bottom:1px solid #263949}td:first-child,th:first-child{text-align:left}
.a{color:#ffbb72}.b,td:last-child{color:#5ce1c3}svg{display:block;width:100%;margin:14px auto}
input{width:100%;accent-color:#5ce1c3}output{font:14px monospace}
@media(max-width:560px){body{padding:12px}td,th{font-size:12px}}
</style>
<small>FIELDLAB　/　10　·　MOVEMENT LAB</small>
<h1>What fits in 2.5 milliseconds?</h1>
<section><div class=row><h2>Crowd timing</h2><select aria-label="Course" id=course>
<option value=open>Open deck</option><option value=mixed>Two walls</option><option value=live>Two walls · physics frames</option></select>
<select aria-label="Statistic" id=stat><option value=p95>95th percentile</option><option value=median>Median</option></select></div>
<table><thead><tr><th>Actors</th><th>Sweeps</th><th>Shared</th><th>Shared + smooth</th><th>Within target</th></tr></thead><tbody id=timing></tbody></table>
<p>Milliseconds per tick for movement and animation in headless Godot. The right column counts Shared + smooth ticks within 2.5 ms out of 240. The physics frames test advances the engine between samples. Rendering and engine frame advance are outside the timer.</p>
<p>Sweeps uses the earlier adaptive schedule. Both shared modes check the deck once per tick and leave extra time for scheduling spikes. Smooth also samples the animation between decisions.</p></section>
<section><div class=row><h2>Left ankle travel</h2><div><select id=gait aria-label="Gait"><option value=jog>Jog</option><option value=walk>Walk</option></select>
<select id=tier aria-label="Detail"><option value=4>L4 · distant</option><option value=3>L3 · midrange</option></select></div></div>
<p>Forward position in cm relative to the moving body, over four seconds. Drag the slider to compare the size of each step.</p>
<div class=row><b class=a id=base></b><b class=b id=newer></b></div>
<svg id=plot viewBox="0 0 760 230" role=img aria-label="Ankle position over time"></svg>
<input type=range min=1 max=239 value=59 aria-label="Sample tick" id=tick>
<output id=info></output>
<p>Peak changes and the values below the slider use 3D distance between consecutive ticks. These measure visible stepping, not foot slip against the ground.</p></section>
<script>
const data=SERIES, times=TABLE, $=id=>document.getElementById(id);
function draw(){
let t=times.filter(r=>r.course===$('course').value),stat=$('stat').value;
$('timing').innerHTML=t.filter(r=>r.mode==='2').map(r=>'<tr><td>'+r.count+'</td>'+t.filter(q=>q.count===r.count).map(q=>'<td>'+Number(q[stat]).toFixed(2)+'</td>').join('')+'<td>'+Math.round(r.met_pct*2.4)+' / 240</td></tr>').join('');
let n=+$('tick').value,key=$('gait').value+$('tier').value, x=i=>42+i*2.94,y=v=>109-v*1.42, dist=(a,i)=>Math.hypot(...a[i].map((v,j)=>v-a[i-1][j]));
let chart=[-60,0,60].map(v=>'<path d="M42 '+y(v)+'h704" stroke="#33475a"/><text x="2" y="'+(y(v)+5)+'" fill="#b1c5d5">'+v+'</text>').join('');
let text=[];
for(let j=0;j<2;j++){
let a=data[key+j],c=j?'#5ce1c3':'#ffbb72';
let peak=Math.max(...a.slice(1).map((_,i)=>dist(a,i+1)));
$(j?'newer':'base').textContent=(j?'Smooth':'Held')+' · peak '+peak.toFixed(1)+' cm';
chart+='<polyline points="'+a.map((p,i)=>x(i)+','+y(p[0])).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.6"/><circle cx="'+x(n)+'" cy="'+y(a[n][0])+'" r="5" fill="'+c+'"/>';
text.push((j?'Smooth ':'Held ')+dist(a,n).toFixed(1)+' cm');
}
$('plot').innerHTML=chart+'<path d="M'+x(n)+' 7v201" stroke="#e6f5ff" stroke-dasharray="4 4"/>';
$('info').textContent=(n/60).toFixed(2)+' s   ·   '+text.join('   ·   ')
}
document.oninput=draw;draw()</script></html>"""
Path(sys.argv[2]).write_text(page.replace('SERIES',json.dumps(data)).replace('TABLE',json.dumps(read('timing'))),encoding='utf-8')
