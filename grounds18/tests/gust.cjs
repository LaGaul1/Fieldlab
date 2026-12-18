'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const THREE=require('../v14/three.min.js')
const {Trial,defaultConfig}=require('./env.cjs')
const src=name=>fs.readFileSync(path.join(__dirname,'..','src',name+'.js'),'utf8')
const create=vm.runInNewContext(src('motor')+'\n'+src('gust')+'\ncreateGust',{THREE,STATIONS:{}})
const h=1/120
const group=new THREE.Group(),a=create(group),b=create(null),c=create(null,{},16)
let different=false,peak=0
const points=new Map()
for(let k=0;k<930;k++){
  const actor={x:0,y:0,z:4.2,vy:0}
  const u=a.step(h,actor),v=b.step(h,actor),w=c.step(h,actor)
  assert.deepEqual(u,v)
  assert.equal(v.ay,w.ay)
  if(u.ax!==w.ax)different=true
  peak=Math.max(peak,v.ay)
  if(k%37===0){
    const snap=a.snapshot()
    a.show(snap)
    const [floor,rotor,fx]=group.children[0].children
    assert.ok(fx.geometry.drawRange.count<=fx.geometry.attributes.position.count)
    assert.ok(fx.geometry.attributes.position.array.every(Number.isFinite))
    const seq=()=>[...rotor.instanceMatrix.array,...fx.geometry.attributes.position.array.slice(0,fx.geometry.drawRange.count*3)]
    points.set(snap,seq())
  }
}
assert.ok(different)
assert.equal(peak,43)
for(const [snap,seq] of [...points].reverse()){
  a.show(snap)
  const [floor,rotor,fx]=group.children[0].children
  assert.deepEqual(seq,[...rotor.instanceMatrix.array,...fx.geometry.attributes.position.array.slice(0,fx.geometry.drawRange.count*3)])
}
a.dispose()
assert.equal(group.children.length,0)
const air=create(null,{duty:100,lift:80,height:8,control:0})
for(const z of [4.2,-2,-8.2]) {
  assert.equal(air.step(h,{x:0,y:0,z,vy:0}).ay,80)
  assert.equal(air.step(h,{x:0,y:8,z,vy:0}).ay,0)
  assert.equal(air.step(h,{x:0,y:0,z,vy:13}).ay,0)
  assert.equal(air.step(h,{x:0,y:0,z,vy:0}).airControl,0)
}
for(const z of [12,6.05,1,-5,-12])assert.equal(air.step(h,{x:0,y:0,z,vy:0}).ay,0)
function verify(speed,params){
  const cfg=defaultConfig('gust')
  cfg.runner.speed=speed
  Object.assign(cfg.params,params)
  const t=new Trial(cfg)
  let prev=t.frame,airFrames=0
  while(!t.done){
    const f=t.step()
    if(!f.grounded){
      assert.equal(f.contacts[0].load+f.contacts[1].load,0)
      assert.ok(f.root.y>=0&&f.root.y<15)
      airFrames++
    }
    if(!prev.grounded&&f.grounded)assert.equal(f.root.y,0)
    prev=f
  }
  assert.equal(t.stats.reason,'Finished')
  assert.equal(t.stats.airTicks,airFrames)
  if(params.lift===0)assert.equal(airFrames,0)
  else{
    assert.ok(airFrames>60)
    assert.ok(t.stats.landings>=1)
    assert.ok(t.stats.peakHeight>1)
  }
  console.log(speed+' m/s',params,'peak '+t.stats.peakHeight.toFixed(3)+' m',t.stats.landings+' landings')
}
for(const speed of [1.35,2.85,5.2,8])verify(speed,{})
verify(2.85,{lift:0})
verify(2.85,{lift:80,height:8,duty:100})
console.log('Updraft checks passed')
