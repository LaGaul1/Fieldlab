'use strict'
// Run node tests/chaos.cjs. No WebGL context or third-party setup needed.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const THREE=require('../v14/three.min.js')
const src=fs.readFileSync(path.resolve(__dirname,'../src/chaos.js'),'utf8')
const STATIONS={}
const create=new Function('THREE','STATIONS',src+';return createChaos')(THREE,STATIONS)
const h=1/120
const tops=[],seed=2048
const group=new THREE.Group()
const deck=create(group,{},seed),headless=create(null,{},seed),other=create(null,{},seed+1)
const actor={x:0,z:5.5,y:0,air:false}
const ray=new THREE.Raycaster()
ray.ray.direction.set(0,-1,0)
let peak=0,shocks=0,checked=0
assert.equal(deck.sample(0,6.1).y,0)
assert.equal(deck.sample(0,-10.1).y,0)
assert.notDeepEqual(deck.sample(0,5.5),other.sample(0,5.5))
for(let tick=1;tick<=720;tick++){
  actor.y=deck.sample(actor.x,actor.z).y
  const fx=deck.step(h,actor)
  assert.deepEqual(fx,headless.step(h,actor))
  if(fx.ix||fx.iz){
    assert(Math.abs(Math.hypot(fx.ix,fx.iz)-1.2)<1e-7)
    shocks++
  }
  if(tick%120!==0)continue
  deck.show();group.updateMatrixWorld(true)
  const frame=[]
  for(let j=0;j<80;j++){
    const x=(j%5-2)*1.2+.16,z=5.5-Math.floor(j/5)-.1
    const s=deck.sample(x,z)
    assert.equal(s.id,-801-j)
    assert.deepEqual(s,headless.sample(x,z))
    frame.push(s.y)
    ray.ray.origin.set(x,2,z)
    const hit=ray.intersectObject(group)[0]
    assert(hit)
    peak=Math.max(peak,Math.abs(hit.point.y-s.y))
    checked++
  }
  tops.push({snapshot:deck.snapshot(),frame})
}
assert(shocks>1)
assert(peak<.005)
assert.notDeepEqual(tops[0].frame,tops[1].frame)
const final=deck.snapshot()
deck.show(tops[0].snapshot)
group.updateMatrixWorld(true)
ray.ray.origin.set(.16,2,5.4)
assert(Math.abs(ray.intersectObject(group)[0].point.y-tops[0].frame[2])<.005)
assert.deepEqual(final,deck.snapshot())
deck.dispose()
assert.equal(group.children.length,0)
for(const extreme of [2,3]){
  const settings=Object.fromEntries(STATIONS.chaos.controls.map(row=>[row[0],row[extreme]]))
  const test=create(null,settings,seed)
  for(let j=0;j<600;j++){
    const fx=test.step(h,{...actor,air:true})
    assert.equal(fx.ix,0)
    assert.equal(fx.iz,0)
    const s=test.sample(0,5.5)
    assert(Object.values(s).every(Number.isFinite))
    if(extreme===2){
      assert.equal(Math.abs(s.y),0)
      assert.equal(s.mu,.95)
      assert.equal(Math.hypot(s.vx,s.vz),0)
    }
  }
}
console.log('PASS chaos. Surface probes',checked,'peak render deviation mm',(peak*1000).toFixed(3),'shocks',shocks)
