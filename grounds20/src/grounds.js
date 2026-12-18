// Each module works in local coordinates with a 16 m surface and flat aprons.
// One persistent character and clock cross all the boundaries in world space.
const sections=['chaos','gust','mud','drop','pendulum']
const originOf=key=>-30*(1+sections.indexOf(key))
function createGrounds(scene,config){
  const course=config.course||[]
  const base=sections.includes(config.station)?course[0]?.station||'rocks':config.station
  const list=[base,...sections]
  const layers=list.map((key,i)=>{
    const group=scene?new THREE.Group():null
    const z=-30*i
    if(group){group.position.z=z;scene.add(group)}
    const cfg=key===config.station?config:course.find(q=>q.station===key)||defaultConfig(key)
    const {params,seed}=cfg
    const layer=i?[null,createChaos,createGust,createPit,createBreakaway,createPendulum][i](group,params,seed):createTerrain(group,key,params,seed)
    return {layer,key,z,group}
  })
  const index=z=>clamp(Math.floor((14-z)/30),0,list.length-1)
  const sample=(x,z)=>{
    const i=index(z),d=layers[i],w=z-d.z
    if(!i)return d.layer.sample(x,z)
    if(w< -10||w>6||Math.abs(x)>3)return {y:0,mu:.95,id:0,vx:0,vz:0,gx:0,gz:0}
    return d.layer.sample(x,w)
  }
  function forces(h,motor){
    const {x,y,z}=motor.root,v=motor.vel
    let result={}
    for(let i=1;i<layers.length;i++){
      const d=layers[i],local=z-d.z
      const actor={x,y,z:local,vx:v.x,vy:v.y,vz:v.z,air:motor.air}
      if(motor.swingBody&&d.key==='pendulum'&&Math.abs(local)<15)
        actor.swingBody=motor.swingBody.map(b=>({...b,z:b.z-d.z}))
      else if(motor.body&&(d.key==='mud'||d.key==='pendulum')&&Math.abs(local)<15)
        actor.body=motor.body.map(b=>({...b,z:b.z-d.z}))
      if(d.key==='drop'){
        const loads=motor.loads()
        actor.feet=motor.feet.map((foot,j)=>{
          const p=foot.patch.point
          return {x:p.x,y:p.y,z:p.z-d.z,load:loads[j],planted:foot.planted}
        })
      }
      const state=d.layer.step(h,actor)
      if(i===index(z)){
        result=state||{}
        // Stations share world X and Y. Only Z is local to each layer.
        if(result.pad)result.pad.z+=d.z
        if(result.hits&&Number.isFinite(result.hitZ)){
          result.hitZ+=d.z
          result.hitPart??=''
        }
      }
    }
    return result
  }
  return {minZ:-15.68-30*sections.length,sample,forces,height:(x,z)=>sample(x,z).y,section:z=>list[index(z)],
    step:h=>layers[0].layer.step(h),strike:(...args)=>layers[0].layer.strike(...args),
    snapshot:()=>layers.map(d=>d.layer.snapshot()),
    show:(state,near,wide=false)=>{
      layers.forEach(({layer,group,z},i)=>{
        if(group)group.visible=wide||Math.abs(z-near)<48
        if(group?.visible)layer.show(state?.[i])
      })
    },
    dispose(){layers.forEach(({layer,group})=>{layer.dispose();if(group)scene.remove(group)})}}
}
