const fs=require('fs'),vm=require('vm'),assert=require('assert')
const THREE=require(process.env.THREE_PATH||process.cwd()+'/../three.min.js'),CLIPS=require(process.env.CLIPS_PATH||process.cwd()+'/../clips.json'),TABLE=require(process.cwd()+'/../reference/response.json')
const base=vm.runInNewContext('const {abs,min,max}=Math;('+fs.readFileSync('arena.js','utf8').match(/function height\(x,z\) ?\{[\s\S]*?\n  \}/)[0]+')')
const {RunnerMotor,field,Circuit,surface,gates}=vm.runInNewContext(fs.readFileSync('motor.js','utf8')+fs.readFileSync('circuit.js','utf8')+';({RunnerMotor,field,Circuit,surface,gates})',{THREE,CLIPS,TABLE})
const m=new RunnerMotor(field(base)),c=new Circuit()
let i=0,prev=0
for(;i<40000&&c.goal;i++){
 const [x,z,type]=c.goal,r=m.root,dx=x-r.x,dz=z-r.z,d=Math.hypot(dx,dz)
 const front=m.height(r.x+dx/d*.48,r.z+dz/d*.48)
 const jump=!m.air&&(front>r.y+.165||type==='spring'&&d<.5||type==='land'&&d<1)
 const speed=Math.min(1,d*.9)
 const input={x:dx/(d||1)*speed,z:dz/(d||1)*speed,jump,sprint:d>3}
 let s=m.step(input);s.input=input;c.tick(m,s,1/120)
 if(c.i!==prev||c.age>14){console.log(prev,gates[prev][3],i,r.toArray().map(x=>x.toFixed(1)),c.age>14?'stuck':'');if(c.age>14)c.next(true);prev=c.i}
}
console.log(c.hits,c.skips,c.t)
assert.equal(c.hits,37)
assert.equal(c.skips,0)
let seed=89,frames=0,peak=0
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
for(let test=0;test<32;test++){
 const m=new RunnerMotor(field(base));m.adapt=test%2===0
 m.reset(gates[test][0],gates[test][1])
 let input
 for(let j=0;j<600;j++){
   if(j%27===0)input={x:2*rand()-1,z:2*rand()-1,sprint:rand()<.72,jump:rand()<.22}
   const s=m.step(input);input.jump=false
   assert(Number.isFinite(s.pose.head.y)&&s.root.y>=m.height(s.root.x,s.root.z)-.046)
   for(const side of [s.pose.L,s.pose.R]){
     const v=side.toe.clone().sub(side.ankle)
     assert(Math.abs(v.length()-.19)<.0001)
     peak=Math.max(peak,(Math.atan2(v.y,Math.hypot(v.x,v.z))+.317)*180/Math.PI)
   }
   frames++
 }
}
assert(peak<25)
console.log({frames,peak})
for(const [x,z] of [[0,6],[1,-16],[6,-14],[-6,-14]]){
 const m=new RunnerMotor(field(base));m.reset(x,z);m.vel.z=-3
 for(let i=0;i<180;i++)m.step({x:0,z:0})
 console.log(surface(x,z),'braking metres',z-m.root.z)
}
