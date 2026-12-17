// Checkpoints [x,z,task,title]. Challenges only count while grounded.
const gates=[
 [0,8,'run','Build speed'],[0,3,'stop','Brake on ice'],[1.7,6,'run','Reverse on ice'],
 [-1.4,0,'stop','Hit the brakes'],[0,-5.6,'land','Jump the orange bar'],[0,-10,'land','Clear the high bar'],
 [-1.3,-16,'stop','Slide to a stop'],[1.4,-16,'stop','Cut to rubber'],
 [-6,-14,'run','Power through mud'],[-6,-6,'run','Charge the stairs'],[-3.77,-3,'stop','Hold the exposed edge'],
 [-2.4,-2,'run','Drop to the deck'],[-6,6,'run','Return to the steps'],[-6,-1,'run','Cut back uphill'],
 [-9.5,-1,'run','Leap off the side'],[-11,-5,'stop','Mount the beam'],[-11,-10,'stop','Fight the belt'],
 [-11,-.4,'run','Run the beam'],[-11,4,'run','Uneven footing'],[-11,10.4,'spring','Jump from purple'],
 [-11,15,'run','Land on the tower'],[-6,15,'run','Mount the stones'],[0,15,'run','Reach the high stone'],
 [6,15,'run','Skip across'],[11,10,'stop','Resist the gust'],[11,4,'run','Traverse the bank'],
 [11,-5,'run','Cross the turntable'],[12.4,-9,'run','Weave right'],[9.6,-11.6,'run','Weave left'],
 [12.4,-14.2,'run','Weave right'],[9.6,-16.8,'run','Weave left'],[6,-15,'stop','Brake on wet paint'],
 [6,0,'run','Accelerate uphill'],[3.8,1,'stop','Stop at the lip'],[2,1,'run','Drop onto rubber'],
 [0,0,'push','Stop for an impact'],[0,10,'run','Sprint home']
]
class Circuit{
 constructor(){this.reset()}
 reset(){this.i=0;this.t=0;this.age=0;this.hold=0;this.score=0;this.hits=0;this.skips=0;this.events=[];this.free=false;this.jump=-10;this.started=false;this.fired=false;this.flip=false}
 get goal(){return gates[this.i]}
 log(type){this.events.push([this.i,type,Math.round(this.age*100),this.score])}
 next(skip=false){
   if(!this.goal)return
   if(skip)this.skips++
   else{this.score+=100+Math.max(0,Math.round(100-this.age*10));this.hits++}
   this.log(skip?'skip':'hit');this.i++;this.hold=0;this.age=0;this.jump=-10;this.fired=false
 }
 tick(m,s,h){
   if(this.free||!this.goal)return
   if(!s.input.x&&!s.input.z&&!s.input.jump&&!this.started)return
   this.started=true;this.t+=h;this.age+=h
   const [x,z,task]=this.goal,d=Math.hypot(x-s.root.x,z-s.root.z)
   if(m.contact===-1)this.jump=this.age
   const inside=d<(task==='stop'?.83:1.02)
   const stable=s.grounded&&s.speed<.68
   if(task==='spring'){
     if(m.contact===-1&&surface(s.root.x,s.root.z)==='Spring')this.next()
     return
   }
   if(task==='push'&&this.fired){if(!s.push&&this.age>this.fired+.03)this.next();return}
   const ok=inside&&s.grounded&&Math.abs(s.root.y-m.height(x,z))<.25
   if(task==='push'||task==='stop'){
     this.hold=ok&&stable?this.hold+h:0
     if(this.hold>=(this.i===24?.19:.30)){
       if(task==='stop')this.next()
       else if(!m.disturb()){this.fired=this.age;this.log('auto-shove')}
     }
   }else if(ok&&(task!=='land'||this.age-this.jump<1.28))this.next()
 }
}
