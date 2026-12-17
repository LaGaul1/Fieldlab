// Exercise the browser gamepad mapping against a synthetic standard-layout pad.
// No WebGL or hardware latency is covered by this check.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const src=fs.readFileSync(require.resolve('../demo/main.js'),'utf8')
const capture=src.slice(src.indexOf('function getInput'),src.indexOf('function hud'))
const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))}
let actions=[],look=[],lanes=[]
const ctx={dpadTime:0,navigator:{getGamepads:()=>[pad]},keys:new Set(),padButtons:[],gamepad:false,controls:{open:false},scrub:false,
  yaw:0,zoom:4,lane:1,trigger:false,updateTips(){},act:k=>actions.push(k),reset:n=>lanes.push(n),orbit:(x,y)=>look=[x,y],
  clamp:(x,a=0,b=1)=>Math.max(a,Math.min(b,x))}
const input=vm.runInNewContext(capture+';getInput',ctx)
pad.axes=[.08,-.1,.08,.1]
let i=input(1/60)
assert(Math.abs(i.x)+Math.abs(i.z)===0)
pad.axes=[0,-1,-1,.5]
pad.buttons[7].pressed=true
i=input(1/60)
assert(i.sprint&&i.z===-1&&look[0]<0&&look[1]>0)
ctx.yaw=Math.PI/2
i=input(1/60)
assert(Math.abs(i.x-1)<1e-6)
pad.buttons[6].pressed=true
for(const [n,action] of [[0,'Space'],[1,'KeyQ'],[2,'KeyF'],[3,'KeyG'],[4,'KeyB'],[5,'KeyC'],[8,'KeyR'],[9,'KeyH'],[11,'KeyV']]){
  actions=[];pad.buttons[n].pressed=true
  input(1/60);input(1/60)
  assert.deepEqual(actions,[action]);pad.buttons[n].pressed=false
}
assert(ctx.trigger)
for(const n of [14,15]){
  pad.buttons[n].pressed=true;input(1/60);pad.buttons[n].pressed=false
}
assert.deepEqual(lanes,[0,2])
console.log('PASS synthetic standard pad, axes, camera, dead zone, sprint, slow motion, nine button edges and lane selection')
actions=[]
for(const n of [10,13,12]){
 pad.buttons[n].pressed=true;input(.05);pad.buttons[n].pressed=false;input(.05)
}
pad.buttons[12].pressed=true
for(let i=0;i<22;i++)input(.05)
pad.buttons[12].pressed=false;input(.05)
assert.deepEqual(actions,['KeyM','KeyK','KeyN','KeyJ'])
console.log('PASS flag, skip, roam, restart')
