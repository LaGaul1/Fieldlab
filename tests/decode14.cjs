// Validate the actual browser response() function against the chosen traces.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const TABLE=require('../reference/response.json'),cells=TABLE.rows.flat()
const response=vm.runInNewContext(fs.readFileSync(require.resolve('../demo/motor.js'),'utf8')+';response',{THREE:require(require('node:path').resolve(process.env.THREE_PATH||'three.min.js'))})
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).slice(1)
let errors=[]
for(const row of rows){
  const [i,tick,t,x]=row.split(',').map(Number)
  if(!cells[i].ok||tick%2)continue
  errors.push(Math.abs(response(cells[i],tick/240)-x)*1000)
}
errors.sort((a,b)=>a-b)
assert.equal(errors.length,59*181)
const rms=Math.sqrt(errors.reduce((s,x)=>s+x*x,0)/errors.length)
assert(rms<.17&&errors.at(-1)<1)
console.log(JSON.stringify({samples:errors.length,rms_mm:rms,p95_mm:errors[Math.floor(.95*errors.length)],max_mm:errors.at(-1)},null,2))
