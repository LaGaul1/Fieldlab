'use strict'
// Node 20+, no browser required. Validate the physical surface against actual
// rendered geometry, as well as unilateral pushes and snapshot restoration.
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const THREE=require('../v14/three.min.js')
const src=fs.readFileSync(path.join(__dirname,'../src/terrain.js'),'utf8')
const {STATIONS,createTerrain}=new Function('THREE',src+';return {STATIONS,createTerrain}')(THREE)
let seed=4100,peak=0,samples=0,rayTests=0
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
for(const name in STATIONS){
  const stage=new THREE.Scene(),params=name==='flat'?{bank:-10,grade:15}:{}
  const t=createTerrain(stage,name,params,8394),headless=createTerrain(null,name,params,8394)
  const start=t.snapshot()
  assert.deepEqual(start,headless.snapshot())
  assert.equal(t.height(0,10),0)
  assert.equal(t.height(0,-13),0)
  const ray=new THREE.Raycaster()
  ray.ray.direction.set(0,-1,0)
  stage.updateMatrixWorld(true)
  for(let i=0;i<1000;i++){
    const x=5.9*(rnd()-.5),z=6-16*rnd()
    const sample=t.sample(x,z)
    samples++
    assert.deepEqual(sample,headless.sample(x,z))
    assert(Object.values(sample).every(Number.isFinite))
    if(i>=100||sample.id>0)continue
    ray.ray.origin.set(x,2,z)
    const hits=ray.intersectObject(stage.children[0].getObjectByName('Lane'))
    assert(hits.length,name+' missing surface')
    const dy=Math.abs(hits[0].point.y-sample.y)
    assert(dy<=.006,name+' geometry mismatch '+dy+' at '+[x,z])
    peak=Math.max(peak,dy);rayTests++
  }
  if(start.length){
    const x=start[0],z=start[1],center=t.sample(x,z)
    assert.equal(center.id,1)
    t.strike(1,1,1);t.step()
    const updated=t.snapshot()
    assert.notDeepEqual(start,updated)
    assert.equal(start[0],x)
    assert.equal(start[1],z)
    t.show(start)
    assert.deepEqual(t.snapshot(),updated,'rendering a previous state changed simulation')
    const obj=stage.children[0].children.find(o=>o.isInstancedMesh)
    const m=new THREE.Matrix4()
    obj.getMatrixAt(0,m)
    assert(Math.abs(m.elements[14]-z)<1e-6)
    t.show()
    obj.getMatrixAt(0,m)
    assert(Math.abs(m.elements[14]-updated[1])<1e-6)
  }
  t.dispose();headless.dispose()
  assert.equal(stage.children.length,0)
}
for(const key of ['stones','rollers']){
  for(const locked of [0,1]){
    const t=createTerrain(null,key,{locked,drag:0,count:1,mass:3,radius:.12},4)
    const a=t.snapshot()
    t.strike(1,1,1);t.step()
    const b=t.snapshot(),s=t.sample(b[0],b[1])
    if(locked)assert.deepEqual(a,b)
    else{
      assert.equal(s.id,1)
      assert.equal(s.y,.24)
      assert(s.vz>0)
      assert(Math.abs(s.vz-240*(b[1]-a[1]))<1e-8,'moving surface velocity')
      assert(Math.abs(Math.hypot(...b.slice(2))-1)<1e-8,'rotation quaternion')
      if(key==='rollers')assert.equal(a[0],b[0])
      else assert(b[0]>a[0])
    }
  }
}
const swap=createTerrain(null,'split',{period:2,inset:1})
assert.equal(swap.sample(-.1,5.8).mu,.95)
assert.equal(swap.sample(-.1,4.5).mu,.12)
assert.equal(swap.sample(.1,4.5).mu,1.2)
assert.equal(swap.sample(-.1,2.5).mu,1.2)
assert.equal(swap.sample(.1,2.5).mu,.12)
const slots=createTerrain(null,'holes',{depth:.83})
assert.equal(slots.height(.12,5.5),-.83)
assert.equal(slots.height(-.12,5.5),0)
assert.equal(slots.height(-.12,4.5),-.83)
assert.equal(slots.height(.12,4.5),0)
console.log('Full and headless surfaces agree at '+samples+' probes. '+rayTests+' vertical ray checks, including painted markings, worst deviation '+(peak*1000).toFixed(2)+' mm. Impulse, locked support, point velocity, replay, seam and slot tests passed.')
