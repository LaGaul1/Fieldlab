"""Build a standalone comparison from trial zero. Args: raw.csv output.html"""
import sys,csv,json
from pathlib import Path
data={}
with open(sys.argv[1]) as f:
    reader=csv.DictReader(f)
    coords=reader.fieldnames[14:]
    for r in reader:
        if r['trial']!='0': continue
        key=r['policy']+'-'+r['mode']
        rec=data.setdefault(key,dict(plan=r['plan'],kick=float(r['kick']),frames=[]))
        rec['frames'].append([round(1000*float(r['error']),2),int(r['hand']),int(r['landed']),*[round(float(r[k])*1000) for k in coords]])
assert len(data)==56 and all(len(x['frames'])==91 for x in data.values())
page="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Fieldlab 13 · Recovery replay</title>
<style>
*{box-sizing:border-box}body{background:#09131d;color:#e7f2f8;margin:0 auto;padding:4vh 4vw;max-width:1150px;font:16px system-ui}header,nav,footer{display:flex;gap:14px;align-items:center;flex-wrap:wrap}b{color:#64dfc5;letter-spacing:.15em;font-size:12px}h1{font-size:clamp(25px,4vw,40px);letter-spacing:-.04em;margin:12px 0}main{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:20px 0}article{background:#102233;border-radius:14px;border:1px solid #234256;padding:16px;min-width:0}select,button{font:inherit;color:#e8f0fc;background:#193347;border:1px solid #375369;border-radius:7px;padding:8px;max-width:100%}button{cursor:pointer}nav button:first-child{background:#64dfc5;color:#081c22;font-weight:650}article select{width:100%;margin:0 0 7px;font-size:15px}svg{display:block;width:100%}p,small,footer{color:#afc5d4;line-height:1.5}p{margin:4px 0 12px}strong{display:block;font-weight:600;font-size:17px}input{flex:1;min-width:80px;accent-color:#64dfc5}output{font-variant-numeric:tabular-nums;min-width:68px}footer{font-size:14px;margin-top:20px}span{margin-left:auto}button:hover{border-color:#64dfc5} @media(max-width:660px){main{grid-template-columns:1fr}article svg:first-of-type{max-height:235px}}
</style>
<header><b>FIELDLAB &nbsp; / &nbsp; 13</b><span>60 Hz &nbsp; · &nbsp; Godot joint traces</span></header>
<h1>When does a handrail help?</h1>
<p>Compare the same forward shove with and without a rail, or change the push and available responses on each side.</p>
<nav><button id=play>Play</button><button id=reset>Rail comparison</button><input aria-label="Replay frame" type=range min=0 max=90 value=20 id=time><output id=clock></output><select id=speed aria-label="Playback speed"><option value=".25">¼ speed</option><option value=".5" selected>½ speed</option><option value="1">Real time</option></select></nav>
<main><article></article><article></article></main>
<footer>Side view with a slight depth offset. The line shows simulated balance error over 1.5 seconds. A drop ends the upright model, so its line stops at the initial error. The crouch is an animated fallback. All distances are model values.</footer>
<script>
const data=DATA, modes=['Tap','Nudge','Push','Surge','Stumble','Shove · open','Shove · rail','Overload · rail'],policies=['Passive','Ankle','Add hip','Add spine','Add arms','Add step','Adaptive · all options']
const panels=[...document.querySelectorAll('article')], $=id=>document.getElementById(id), slider=$('time')
function select(title,items){return '<select aria-label="'+title+'">'+items.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select>'}
panels.forEach((p,i)=>{p.innerHTML=select('Push '+(i+1),modes.map((x,i)=>x+'  /  '+[40,82,120,140,180,220,220,300][i]+' mm'))+select('Policy '+(i+1),policies)+'<strong></strong><svg viewBox="0 0 400 300"></svg><b></b><svg viewBox="0 0 400 80"></svg><small></small>';p.onchange=draw})
function reset(){panels.forEach((p,i)=>{p.children[0].value=5+i;p.children[1].value=6});slider.value=20;draw()}
function draw(){
const n=+slider.value;$('clock').textContent=(n/60).toFixed(2)+' s'
panels.forEach((p,i)=>{
 const [mode,policy,title,pose,tag,plot,note]=p.children,r=data[policy.value+'-'+mode.value],f=r.frames[n],drop=r.plan==='Drop',color=drop?'#ffb674':'#64dfc5'
 title.textContent=r.plan.replaceAll('+',' + ')
 const xy=j=>[168+.16*f[3+3*j]+.044*f[5+3*j],273-.16*f[4+3*j]+.016*f[5+3*j]]
 let g='<path d="M0 274H400 M0 194H400 M0 114H400 M0 34H400" stroke="#244054"/><text x="2" y="108" fill="#96b3c8" font-size="11">1 m</text>'
 if(+mode.value>=6)g+='<path d="M200 78L271 104V274" fill="none" stroke="#e6a461" stroke-width="9" stroke-linejoin="round"/>'
 const circle=(j,size,c)=>{const [x,y]=xy(j);return '<circle cx="'+x+'" cy="'+y+'" r="'+size+'" fill="'+c+'"/>'}
 for(const [chain,col,w] of [[[0,9,10,11,12],'#7699b9',10],[[1,3,4,5],'#7699b9',9],[[0,1,2],color,15],[[0,13,14,15,16],color,10],[[1,6,7,8],color,9]]){
 g+='<polyline points="'+chain.map(xy).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>'
 for(const j of chain)g+=circle(j,3,'#f1fbff')
 }
 g+=circle(2,17,color)
 if(f[1])g+=circle(5,8,'#ffe091')
 if(f[2])g+=circle(15,7,'#ffe091')
 pose.innerHTML=g
 tag.textContent=drop?'DROP TO CROUCH':f[1]?'WRIST CONTACT':n>=59?'RECOVERED':f[2]?'FOOT PLANTED':'CORRECTING'
 tag.style.color=color
 let points='3,'+(73-200*r.kick)
 if(!drop)points+=' '+r.frames.map((v,j)=>[3+394*(j+1)/91,73-.2*v[0]]).join(' ')
 plot.innerHTML='<path d="M3 73H397" stroke="#638399"/><polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+points+'"/><circle cx="'+(drop?3:3+394*(n+1)/91)+'" cy="'+(73-.2*f[0])+'" r="4" fill="white"/>'
 note.textContent=drop?'No upright plan within 1 second':'Balance error   '+Math.round(f[0])+' mm   /   target ≤ 5 mm'
})}
let running=false,last=0,pos=0
function pause(){running=false;$('play').textContent='Play'}
function frame(t){if(!running)return;pos+=.06*(t-last)*+$('speed').value;last=t;slider.value=Math.floor(pos);draw();if(pos>=90)pause();else requestAnimationFrame(frame)}
$('play').onclick=()=>{if(running)return pause();pos=slider.value==90?0:+slider.value;last=performance.now();running=true;$('play').textContent='Pause';requestAnimationFrame(frame)}
slider.oninput=()=>{pause();draw()};$('reset').onclick=()=>{pause();reset()};reset()
</script></html>"""
Path(sys.argv[2]).write_text(page.replace('DATA',json.dumps(data,separators=(',',':'))))
