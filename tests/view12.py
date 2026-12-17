"""Build the split-floor viewer from recorded Godot joint positions."""
from pathlib import Path
import sys,csv,json
src=Path(sys.argv[1])
def read(name):
    with (src/(name+'.csv')).open() as f:
        return list(csv.DictReader(f))
data={}
for name in ['split','instant']:
    for r in read(name):
        if name=='instant' and r['policy']!='2':continue
        key=r['mode']+('3' if name=='instant' else r['policy'])
        vals=[round(float(r[k]),5) for k in 'distance speed accel load margin reach supported_margin steps err_r'.split()]
        for part in ['pelvis','left','right','knee_l','knee_r']:
            vals.append([round(float(r[part+('' if part.startswith('knee') else '_')+axis]),5) for axis in 'xyz'])
        vals.append(r['state'])
        data.setdefault(key,[]).append(vals)
assert len(data)==24 and all(len(v)==300 for v in data.values())
page="""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Fieldlab 12 · Split floor</title>
<style>
*{box-sizing:border-box}body{background:#0c1620;color:#eef7ff;font:15px/1.55 system-ui;max-width:1040px;margin:auto;padding:3vw;font-variant-numeric:tabular-nums}
small{font:600 13px monospace;color:#6ce6cd;letter-spacing:.13em}h1,h2{margin:5px 0;letter-spacing:-.035em}h1{font-size:clamp(27px,4.5vw,42px)}h2{font-size:21px}p,label,th{color:#b9cddd;font-weight:400}
section{background:#122334;border:1px solid #294155;padding:clamp(12px,2vw,24px);border-radius:14px;margin:18px 0}
.row{display:flex;gap:9px;align-items:center;justify-content:space-between;flex-wrap:wrap}
select,button{background:#1a334b;color:inherit;font:inherit;border:1px solid #436079;border-radius:7px;padding:7px 10px;cursor:pointer}
button:hover{border-color:#6ce6cd}button:disabled{opacity:.45;cursor:default}#play{color:#092221;background:#6ce6cd;font-weight:bold;min-width:70px}
svg{display:block;width:100%;background:#0d1a27;border-radius:10px;margin:13px 0}
input{width:100%;accent-color:#6ce6cd}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.stats div{background:#0d1b29;padding:10px 12px;border-radius:8px;color:#b9cddd}
b{color:#68e4c9}.stats b{display:block;font-size:21px}em{font-style:normal;color:#ffbe79}
table{width:100%;border-collapse:collapse;text-align:right}td,th{padding:8px 2px;border-bottom:1px solid #284053}td:first-child,th:first-child{text-align:left}td:nth-child(3){color:#6ce6cd}
@media(max-width:620px){body{padding:12px}.stats{grid-template-columns:1fr 1fr}table,button,select{font-size:13px}label{display:block}.stats b{font-size:18px}}
</style>
<small>FIELDLAB　/　12　·　BALANCE LAB</small>
<h1>When is a step necessary?</h1>
<p>One foot stays on solid ground. The other rides a moving strip. Compare how the same motion plays out when the character can hold, shift weight or take a step.</p>
<section>
<div class=row><label>Floor　<select id=course><option value=0>Slow</option><option selected value=1>Moderate</option><option value=2>Fast</option><option value=3>Reverse</option><option value=4>Short pulse</option><option value=5>Still</option></select></label>
<label>Response　<select id=policy><option value=0>Hold only</option><option value=1>Shift only</option><option value=2 selected>Shift + step</option><option value=3>Immediate trigger</option></select></label></div>
<svg id=bodyview viewBox="0 0 880 308" role=img aria-label="Top and side projections of measured leg joints"></svg>
<div class=stats><div>Response<b id=state></b></div><div>Floor travel<b id=travel></b></div><div>Fixed load estimate<b id=load></b></div><div>Right ankle error<b id=error></b></div></div>
<p><b>Teal</b> follows the stationary-side leg. <em>Amber</em> follows the moving-side leg. The white dot marks the pelvis. Lines connect recorded joint positions. The dashed circle marks the moving target while planted.</p>
<div class=row><h2>Estimated fixed-side load</h2><output id=time></output></div>
<svg id=chart viewBox="0 0 880 132" role=img aria-label="Estimated load with highlighted swing intervals"></svg>
<input id=tick type=range min=0 max=299 value=150 aria-label="Replay frame">
<div class=row><button id=play>Play</button><button id=transfer>First shift</button><button id=step>First step</button><button id=peak>Peak error</button>
<select id=rate aria-label="Playback speed"><option value=.25>¼ speed</option><option value=.5 selected>½ speed</option><option value=1>Real time</option></select></div>
<p id=summary></p>
<details><summary>How to read the replay</summary><p>Each recording covers five seconds at 60 Hz. The load estimate uses lateral pelvis shift, with equal loading at rest. It is a control signal, not measured pressure. Amber bands show steps. The forecast uses a 180 ms horizon. A low reserve normally has to persist for about 100 ms to trigger a step. Try the short pulse with the immediate trigger, then switch back.</p></details></section>
<section><h2>How much room is left to recover?</h2>
<p>Eight independent ramp tests. Distances are absolute floor travel in cm. The last column shows when the moving ankle first missed its target by more than 5 mm with stepping disabled.</p>
<table><thead><tr><th>Speed (m/s)</th><th>Shift</th><th>Step</th><th>Miss without step</th></tr></thead><tbody id=rows></tbody></table>
<p>Negative speeds reverse the direction. Each motion ramps up over 0.75 s, so faster trials also accelerate harder. The values apply to this animation rig and these settings.</p></section>
<script>
const data=CAPTURES,tbl=LIMITS,$=id=>document.getElementById(id),green='#6ce6cd',amber='#ffbe79',white='#eff6ff';
const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'" font-size="18" fill="#c5d9ec">'+s+'</text>';
const rect=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>';
const line=(p,c,w=3)=>'<polyline points="'+p.join(' ')+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
const dot=([x,y],r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
let frames,request=0,last=0,frame=0;
const xx=i=>56+i*2.69;
function draw(){
 let i=+$('tick').value,r=frames[i],x=a=>130+a*($('course').value==='2'?315:500),y=a=>170+a*590,sx=a=>602+a*242,sy=a=>273-a*242;
 let svg=label(15,26,'TOP  /  X–Z')+label(524,26,'SIDE  /  X–Y')+rect(12,40,486,130,'#263e54')+rect(12,170,486,130,'#32403e')+rect(517,273,350,5,'#52687b');
 for(let k=-12;k<=12;k++){let pos=x(k*.1+r[0]);if(pos>14&&pos<495)svg+=rect(pos,171,1.5,k%5?15:30,'#8e927a')}
 let a=frames.slice(Math.max(0,i-35),i+1);
 if(r[14]!=='Step'){
 let target=x(r[0]-.05);
 for(let j=1;j<=i;j++)if(frames[j][7]>0&&frames[j][14]==='Step'&&(j===299||frames[j+1][14]!=='Step'))target=x(frames[j][11][0]+r[0]-frames[j][0]);
 if(target<490&&target>20)svg+='<circle cx="'+target+'" cy="'+y(.125)+'" r="12" fill="none" stroke="'+white+'" stroke-dasharray="3 3"/>';
 }
 for(let side of [false,true]){
 let project=p=>side?[sx(p[0]),sy(p[1])]:[x(p[0]),y(p[2])];
 for(let j of [0,1]){
 let c=j?amber:green,ankle=project(r[10+j]),knee=project(r[12+j]);
 svg+=line(a.map(q=>project(q[10+j])),j?'#996e41':'#338983',2);
 svg+=line([project(r[9]),knee,ankle],c,5)+dot(knee,6,c)+dot(ankle,8,c)
 }svg+=dot(project(r[9]),8,white)
 }
 $('bodyview').innerHTML=svg;
 $('state').textContent=r[14]+' · '+r[7];$('travel').textContent=(100*r[0]).toFixed(1)+' cm';$('load').textContent=Math.round(100*r[3])+'%';$('error').textContent=(100*r[8]).toFixed(2)+' cm';
 $('time').textContent=(i/60).toFixed(2)+' s · '+r[1].toFixed(2)+' m/s';
 $('cursor').setAttribute('d','M'+xx(i)+' 5v119')
}
function stop(){cancelAnimationFrame(request);request=0;$('play').textContent='Play'}
function seek(i){stop();$('tick').value=i;draw()}
function refresh(){
 stop();frames=data[$('course').value+$('policy').value];
 let svg=label(5,22,'100')+label(15,115,'50');
 let f=frames.findIndex(r=>r[14]==='Shift'),k=frames.findIndex(r=>r[14]==='Step'),peak=frames.reduce((m,r,i)=>r[8]>frames[m][8]?i:m,0);
 for(let [id,t] of [['transfer',f],['step',k],['peak',peak]]){$(id).disabled=t<0;$(id).onclick=()=>seek(t)}
 svg+=frames.map((r,i)=>r[14]==='Step'?rect(xx(i),6,2.8,117,'#634c32'):'').join('');
 svg+=line(frames.map((r,i)=>[xx(i),206-190*r[3]]),green)+'<path stroke="white" id="cursor"/>';
 $('chart').innerHTML=svg;
 $('summary').textContent='Total steps '+frames.at(-1)[7]+' · Peak ankle error '+(100*frames[peak][8]).toFixed(2)+' cm'+(k>=0?' · First lift at '+Math.abs(100*frames[k][0]).toFixed(1)+' cm of travel':'');
 draw()
}
function animate(t){if(last)frame+=(t-last)*.06*+$('rate').value;last=t;$('tick').value=Math.floor(frame)%300;draw();request=requestAnimationFrame(animate)}
$('play').onclick=()=>{if(request)return stop();frame=+$('tick').value;last=0;$('play').textContent='Pause';request=requestAnimationFrame(animate)};
$('course').onchange=refresh;$('policy').onchange=refresh;$('tick').oninput=()=>seek($('tick').value);
$('rows').innerHTML=tbl.map(q=>'<tr>'+['speed','shift_cm','step_cm','no_step_miss_cm'].map(k=>'<td>'+Number(q[k]).toFixed(k==='speed'?2:1)+'</td>').join('')+'</tr>').join('');
refresh()</script></html>"""
Path(sys.argv[2]).write_text(page.replace('CAPTURES',json.dumps(data,separators=(',',':'))).replace('LIMITS',json.dumps(read('thresholds'))),encoding='utf-8')
