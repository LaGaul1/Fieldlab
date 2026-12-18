'use strict'
// node tests/mocap.cjs [path/to/bvh-folder [--save]]
// With no input folder, check the shipped curves and their measured timings.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {createHash}=require('node:crypto')
const target=path.resolve(__dirname,'../src/rise-reference.js')
const sources={
  front:['01',57,125,'3de5376a9099f72b5ac02bff1597c4ac089cc610372ef26560fa0550456a5a45'],
  back: ['08',71,156,'5601e83c40e3bff24e74224ef2c05b5542d3ac906d1fc019bddd3fdf2e0fba5c'],
  side: ['03',88,177,'4f675a0c643cf45f3741b67347ca70c3865842b7e411fffa15c371cf30b5d438']
}
function median(values){
  values.sort((a,b)=>a-b)
  const i=Math.floor(values.length/2)
  return values.length%2 ? values[i] : (values[i-1]+values[i])/2
}
const round=x=>Number(x.toFixed(4))

// Equal-weight isotonic regression by pooling adjacent decreasing blocks.
// Keep the time of each sample. A short dip becomes a plateau, not a rewind.
function monotone(values){
  const blocks=[]
  for(const v of values){
    let sum=v,n=1
    while(blocks.length && blocks.at(-1).mean>sum/n){
      const b=blocks.pop()
      sum+=b.sum
      n+=b.n
    }
    blocks.push({sum,n,mean:sum/n})
  }
  return blocks.flatMap(b=>Array(b.n).fill(b.mean))
}

// World Y projection of the three local hip axes in this BVH's X-Z-Y order.
function vertical([,,,x,z,y]){
  const [rx,rz,ry]=[x,z,y].map(a=>a*Math.PI/180)
  const {sin:s,cos:c}=Math
  return [c(rx)*s(rz)*c(ry)+s(rx)*s(ry), c(rx)*c(rz), c(rx)*s(rz)*s(ry)-s(rx)*c(ry)]
}
function extract(folder,pose){
  const [id,start,end,digest]=sources[pose]
  const file='cmu_140_'+id+'.bvh'
  const data=fs.readFileSync(path.join(folder,file),'utf8').replace(/\r\n/g,'\n')
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,file+' differs from pinned conversion')
  const [header,body]=data.split(/\nMOTION\s*\n/)
  assert.match(header,/ROOT hip\s+\{\s+OFFSET 0\.0+ 0\.0+ 0\.0+\s+CHANNELS 6 Xposition Yposition Zposition Xrotation Zrotation Yrotation/)
  const [frames,time,...lines]=body.trim().split('\n')
  const dt=Number(time.split(':')[1])
  assert.equal(dt,.033333)
  const rows=lines.map(s=>s.trim().split(/\s+/).map(Number))
  assert.equal(rows.length,Number(frames.split(':')[1]))
  assert(rows.every(r=>r.length===60 && r.every(Number.isFinite)))
  assert(rows[0].slice(3).every(v=>v===0),'missing neutral frame')
  assert(rows.slice(1).every(r=>r.slice(3).some(v=>v!==0)),'unexpected neutral padding')
  const [left,,forward]=vertical(rows[1])
  assert(({front:-forward,back:forward,side:Math.abs(left)})[pose]>.9,'unexpected initial pose')
  assert(vertical(rows.at(-1))[1]>.9,'expected upright finish')

  // Keep BVH indices. Exclude frame zero from every measurement.
  const y=rows.map((_,i)=>median(rows.slice(Math.max(1,i-2),i+3).map(r=>r[1])))
  const base=Math.min(...y.slice(1)),stand=median(y.slice(-15))
  assert(stand>base)
  const height=y.map(v=>(v-base)/(stand-base))
  const lastLow=height.findLastIndex(v=>v<.02)
  const firstHigh=height.findIndex((v,i)=>i>lastLow && i+6<=height.length &&
    v>=.98 && height.slice(i,i+6).every(x=>x>=.98))
  assert.deepEqual([lastLow+1,firstHigh],[start,end],file+' lift interval')
  const lift=height.slice(start,end+1).map(v=>(v-height[start])/(height[end]-height[start]))
  const smooth=monotone(lift)
  const curve=Array.from({length:11},(_,k)=>{
    const t=(end-start)*k/10,i=Math.floor(t)
    return round(smooth[i]+(t-i)*(smooth[Math.ceil(t)]-smooth[i]))
  })
  const correction=Math.max(...lift.map((v,i)=>Math.abs(v-smooth[i])))
  console.log(file,rows.length+' frames',start+'–'+end,'max fit correction',(100*correction).toFixed(2)+'%')
  return {curve,seconds:round((end-start)*dt)}
}

const poses=Object.keys(sources),[folder,flag]=process.argv.slice(2)
assert(!folder?.startsWith('--') && (!flag || flag==='--save') && process.argv.length<=4,
  'Usage: node tests/mocap.cjs [path/to/bvh-folder [--save]]')
assert.deepEqual(monotone([0,.5,.25,.75,1]),[0,.375,.375,.75,1])
if(folder){
  const results=poses.map(p=>extract(folder,p))
  const js=[
    '// Derived by tests/mocap.cjs from CMU Graphics Lab subject 140, cgspeed BVH.',
    '// NSF EIA-0196217. See reports/mocap.md for sources, methods and limitations.',
    '// Fraction of hip elevation at 0, 10, ... 100 percent of each lift interval.',
    'const RISE_REFERENCE={',
    poses.map((p,i)=>'  '+p+':'+JSON.stringify(results[i].curve)).join(',\n'),
    '}',
    'const RISE_SECONDS={'+poses.map((p,i)=>p+':'+results[i].seconds).join(',')+'}',
    ''
  ].join('\n')
  if(flag==='--save')fs.writeFileSync(target,js)
  else assert.equal(js,fs.readFileSync(target,'utf8'),'shipped references differ from BVH measurements')
}
const {RISE_SECONDS,RISE_REFERENCE}=vm.runInNewContext(fs.readFileSync(target,'utf8')+'\n;({RISE_SECONDS,RISE_REFERENCE})')
for(const pose of poses){
  const curve=RISE_REFERENCE[pose],[,a,b]=sources[pose]
  assert.equal(curve.length,11)
  assert.equal(curve[0],0)
  assert.equal(curve[10],1)
  assert(curve.every((v,i)=>Number.isFinite(v)&&(!i||v>=curve[i-1])))
  assert.equal(RISE_SECONDS[pose],round((b-a)*.033333))
}
assert(RISE_REFERENCE.front[5]>.5 && RISE_REFERENCE.back[5]<.3 && RISE_REFERENCE.side[5]<.3)
console.log('Three hip elevation curves verified'+(folder?' using the pinned BVHs.':' (bundled values only).'))
