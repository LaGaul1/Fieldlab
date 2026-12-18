// Run node tests/breakaway.cjs from a Fieldlab kit. No GPU required.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const THREE=require('../v14/three.min.js'),STATIONS={}
const read=file=>fs.readFileSync(path.resolve(__dirname,'../src',file),'utf8')
const create=new Function('THREE','STATIONS',read('breakaway.js')+';return createBreakaway')(THREE,STATIONS)
const h=1/120,scene=new THREE.Group()
const foot=(x,load=.5,z=5.5,y=0,planted=true)=>({x,y,z,load,planted})
const actor=(left=foot(-.15),right=foot(.15))=>({feet:[left,right],air:false})
const fresh={weak:100,delay:100,depth:.42,reset:.7,threshold:50}
const deck=create(scene,fresh),headless=create(null,fresh)
function next(a){
  const s=deck.step(h,a)
  assert.deepEqual(s,headless.step(h,a))
  assert.deepEqual(deck.snapshot(),headless.snapshot())
  return s
}
// A fall can only be triggered by a planted, weighted boot on the deck.
for(const a of [{...actor(),air:true},actor(foot(-.3,.49),foot(.3,.49)),
  actor(foot(-.3,.6,5.5,.1),foot(.3,.7,5.5,0,false)),
  actor(foot(0,.5),foot(0,.5))]){
  assert.equal(next(a).armed,0)
  assert.deepEqual(deck.snapshot(),[])
}
// Left foot remains loaded. Right goes airborne just before release.
assert.equal(next(actor()).armed,2)
for(let i=0;i<11;i++)assert.equal(next(actor()).drops,0)
const release=next(actor(foot(-.15,1),null))
assert.deepEqual([release.drops,release.lossL,release.lossR,release.active],[2,1,0,2])
assert.equal(deck.sample(.5,5.5).y,0)
const ray=new THREE.Raycaster()
ray.ray.direction.set(0,-1,0)
let difference=0,restored=0,checks=0
function measure(){
  scene.updateMatrixWorld(true)
  for(const [x,z] of [[.5,5.5],[-.5,5.5],[0,5.5],[.5,4.5],[1.71,1.33]]){
    const sim=deck.sample(x,z)
    assert.deepEqual(sim,headless.sample(x,z))
    ray.ray.origin.set(x,2,z)
    const v=ray.intersectObject(scene)[0]
    assert(v);checks++;difference=Math.max(difference,Math.abs(v.point.y-sim.y))
  }
}
let replay
for(let j=1;j<210;j++){
  const fx=next(null)
  restored+=fx.restores
  if(j===32){
    assert(Math.abs(deck.sample(.5,5.5).y+.42)<1e-9)
    assert.equal(deck.sample(1.5,5.5).y,0)
    replay=deck.snapshot()
  }
  if(j%8===0){deck.show();measure()}
}
assert.equal(restored,2)
assert.deepEqual(deck.snapshot(),[])
assert(difference<.004)
deck.show(replay);scene.updateMatrixWorld(true)
ray.ray.origin.set(.5,2,5.5)
assert(Math.abs(ray.intersectObject(scene)[0].point.y+.42)<.004)
assert.equal(deck.sample(.5,5.5).y,0)
deck.dispose();assert.equal(scene.children.length,0)
assert.equal(create(null,{weak:0,delay:0}).step(h,actor()).drops,0)
const combined=create(null,{weak:100,delay:0,threshold:95})
const trigger=combined.step(h,actor(foot(.14),foot(.42)))
assert.deepEqual([trigger.drops,trigger.lossL,trigger.lossR],[1,1,1])
function distribution(seed,weak){
  const d=create(null,{weak,delay:0},seed),out=[]
  for(let i=0;i<96;i++){
    const f=foot(i%6-2.5,1,5.5-Math.floor(i/6))
    if(d.step(h,actor(f,null)).drops)out.push(i)
  }
  return out
}
const weak=distribution(2048,40),more=distribution(2048,80)
assert.equal(weak.length,38)
assert.deepEqual(weak,distribution(2048,40))
assert.notDeepEqual(weak,distribution(29,40))
assert(weak.every(i=>more.includes(i)))
console.log('PASS Breakaway · weighted support, 100 ms release, reset, replay, seeded density and',checks,'surface rays within',(1000*difference).toFixed(2),'mm')
