"""Build a portable viewer from raw Fieldlab 09 measurements."""
from pathlib import Path
import csv,json,sys
src=Path(sys.argv[1])
def read(name):
    with (src/name).open() as f:
        return list(csv.DictReader(f))
rows=read('population.csv')+read('floor.csv')
data={}
for r in rows:
    data.setdefault(r['count'],[[],[],[]])[int(r['adaptive'])].append(int(r['us']))
for groups in data.values():
    for values in groups:
        assert len(values)==240
        values.sort()
vel=read('velocity.csv')
Path(sys.argv[2]).write_text("""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Fieldlab 09 · Population costs</title>
<style>
*{box-sizing:border-box}body{background:#0b1420;color:#ecf4fe;font:15px/1.55 system-ui;margin:0 auto;padding:4vw;max-width:1020px}
section{padding:clamp(12px,3vw,30px);background:#122133;border:1px solid #2b4054;border-radius:15px;margin:18px 0}
small{color:#66e4ce;letter-spacing:.12em;font-weight:700}h1{font-size:clamp(25px,5vw,42px);letter-spacing:-.04em;margin:5px 0}
h2{margin:0;font-size:20px}p,label{color:#b6c9da}b,output{color:#75e7d1}input{accent-color:#66e4ce;width:min(45vw,250px);vertical-align:middle}
.row{display:flex;gap:14px;justify-content:space-between;align-items:center;flex-wrap:wrap}
table{width:100%;border-collapse:collapse;text-align:right;font-variant-numeric:tabular-nums}
td,th{border-bottom:1px solid #26394b;padding:11px 3px}th{color:#adc1d4;font-weight:500}
td:first-child,th:first-child{text-align:left}td:last-child{color:#7ae6d3}
i{display:block;height:6px;background:#62dcc8;border-radius:4px;margin:4px 0 0 auto}
select{padding:8px;color:inherit;background:#20354b;border-radius:6px} @media(max-width:550px){table{font-size:12px}body{padding:12px}}
</style>
<small>FIELDLAB　/　09　·　60 HZ</small><h1>How many characters fit?</h1>
<p>One player plus moving NPCs. Each cell uses 240 timed ticks from headless Godot. All times are milliseconds per tick.</p>
<section><div class=row><label>Budget　<input id=budget type=range min=.5 max=16.5 step=.5 value=2.5>　<output id=val></output></label><select id=stat aria-label="Time statistic"><option value=.5>Median</option><option value=.95>95th percentile</option></select></div>
<table><thead><tr><th>Actors</th><th>Full rate</th><th>Adaptive</th><th>NPC poses off</th><th>Adaptive within budget</th></tr></thead><tbody id=perf></tbody></table>
<p id=note></p>Changing the threshold reclassifies recorded ticks. The adaptive run used a 2.5 ms target throughout. Rendering and full physics-server frame costs are excluded.</section>
<section><div class=row><h2>Does ankle velocity help?</h2><select id=part aria-label="Test set"><option value=confirm>Confirmation</option><option value=heldout>Second phase set</option></select></div>
<p>Mean absolute error predicting acceleration across six commands. Lower is better, in m/s².</p>
<table><thead><tr><th>Approach</th><th>Radius</th><th>Radius + velocity</th><th>Error reduction</th></tr></thead><tbody id=errors></tbody></table>
<p>12 unseen poses per condition on one rig. Each model learned from 12 separate calibration poses per condition. Negative reduction means prediction worsened.</p></section>
<script>
const data=DATA,velocity=VELOCITY,$=id=>document.getElementById(id);
function draw(){
 let budget=+$('budget').value,p=+$('stat').value,fit=[];
 $('val').textContent=budget.toFixed(1)+' ms';
 $('perf').innerHTML=Object.entries(data).map(([n,groups])=>{
 let rates=groups.map(a=>{let j=p*(a.length-1),l=Math.floor(j);return (a[l]+(a[l+1]-a[l])*(j-l))/1000});
 let met=100*groups[1].filter(t=>t<=budget*1000).length/groups[1].length;
 if(rates[1]<=budget)fit.push(n);
 return '<tr><td>'+n+'</td>'+rates.map(v=>'<td>'+v.toFixed(2)+'</td>').join('')+'<td>'+met.toFixed(1)+'%<i style="width:'+met+'%"></i></td></tr>'}).join('');
 $('note').textContent='Largest tested population within this threshold at the chosen statistic is '+(fit.at(-1)||'none')+'.';
 let v=velocity.filter(r=>r.set===$('part').value);
 $('errors').innerHTML=v.filter(r=>r.model==='radius').map(r=>{
 let a=+r.mae,b=+v.find(q=>q.model==='motion'&&q.terrain===r.terrain&&q.gait===r.gait).mae;
 return '<tr><td>'+r.terrain+' · '+r.gait+'</td><td>'+a.toFixed(2)+'</td><td>'+b.toFixed(2)+'</td><td>'+(100*(1-b/a)).toFixed(1)+'%</td></tr>'}).join('')
}
document.oninput=draw;draw()</script></html>""".replace('DATA',json.dumps(data)).replace('VELOCITY',json.dumps(vel)),encoding='utf8')
