// Node 20+, local only. Reconstruct headless and Three.js basins in lockstep.
const assert=require('node:assert/strict')
const THREE=require('../v14/three.min.js')
const read=f=>require('node:fs').readFileSync(__dirname+'/../src/'+f+'.js','utf8')
const {createPit}=new Function('THREE','const STATIONS={};'+read('motor')+'\n'+read('pit')+';return {createPit}')(THREE)
const scene=new THREE.Scene()
const basin=createPit(scene),plain=createPit(null),dry=createPit(null,{count:0,depth:0})
const stand={x:0,y:-.18,z:0,vx:0,vy:0,vz:0,air:false}
const dt=1/120
const away={...stand,z:12}
const airborne={...stand,y:2,air:true}
for(const z of [6,7,10,-10,-11]){
  assert.equal(Math.abs(basin.sample(0,z).y),0)
}
assert(basin.sample(0,1).y<-.12)
assert.equal(dry.step(dt,stand).drag,0)
assert.equal(dry.step(dt,stand).speedScale,1)
const quiet=createPit(null,{count:0})
assert(quiet.step(dt,stand).drag>.5)
assert(quiet.step(dt,stand).speedScale<1)
assert.equal(quiet.step(dt,airborne).drag,0)
assert.equal(quiet.step(dt,away).drag,0)
// Flight is ballistic with a constant horizontal launch force, independent
// of later changes to the runner's path.
const slow=createPit(null,{count:1,accel:4,scale:.4,interval:.65})
const track=[]
let slowHits=0
for(let i=0;i<480;i++){
  slowHits+=slow.step(dt,stand).hits
  const s=slow.snapshot()
  if(s[1]>=0&&track.length<12)track.push(s.slice(3,6))
}
const a3=track[0].map((x,i)=>(x-2*track[1][i]+track[2][i])/(dt*dt))
assert(Math.abs(Math.hypot(a3[0],a3[2])-4)<1e-6)
assert(Math.abs(a3[1]+9.81)<1e-6)
assert(slowHits>=3)
const events=[],kinds=new Set(),shots=[]
let hits=0,impulse=0
for(let i=0;i<1440;i++){
  const fx=basin.step(dt,stand)
  assert.deepEqual(fx,plain.step(dt,stand))
  assert.equal(quiet.step(dt,stand).shots,0)
  const s=basin.snapshot()
  assert.deepEqual(s,plain.snapshot())
  assert(s.every(Number.isFinite))
  if(i%11===0){events.push(s);basin.show(s)}
  for(let j=0;j<3;j++)if(s[1+13*j]>=0)kinds.add(s[1+13*j])
  if(fx.shots)shots.push(i)
  if(fx.hits){
    hits+=fx.hits
    impulse+=Math.hypot(fx.ix,fx.iz)
  }
}
assert.equal(kinds.size,4)
assert.equal(shots.length,18)
assert(hits>8&&hits<=shots.length)
assert(impulse>4)
for(let j=3;j<shots.length;j++)assert.equal(shots[j]-shots[j-3],240)
for(const s of events.reverse())basin.show(s)
assert.deepEqual(basin.snapshot(),plain.snapshot())
for(let k=0;k<450;k++){
  const fx=basin.step(dt,away)
  assert.equal(fx.hits+fx.shots,0)
  if(k>300)assert.equal(fx.active,0)
}
basin.dispose()
assert.equal(scene.children.length,0)
for(const cfg of [{count:6,accel:55,scale:2,interval:.65},{count:1,accel:4,scale:.4,interval:6}]){
  const a=createPit(scene,cfg,98)
  for(let i=0;i<720;i++){
    const s=a.step(dt,{...stand,x:Math.cos(i*.01)*2.64,vx:-3.168*Math.sin(i*.01)})
    assert(Object.values(s).every(Number.isFinite))
    assert(Math.hypot(s.ix,s.iz)<5.000001)
    assert(a.snapshot().every(Number.isFinite))
    a.show()
  }
  a.dispose()
}
assert.equal(scene.children.length,0)
console.log('PASS · Mud, gravity, replay, four shapes, two-second cadence, '+hits+'/'+shots.length+' contacts at rest, endpoint checks')
