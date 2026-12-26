// Survey coordinates on Ocean Beach. Run down the shore, fold north
// around the outer berm and take the inland leg back to the finish.
const {sin,cos,abs,min,max,hypot,atan2,PI}=Math
const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v)
const shore=(t,u)=>({x:-6540+.1*t+u,z:t-.1*u})
const legs=[],crests=[],corners=[],checkpoints=[]
let distance=0,tip=shore(-674,13)
function connect(b){
 const a=tip,l=hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/l,dz=(b.z-a.z)/l,yaw=atan2(dx,-dz)
 const s={dx,dz,l,yaw,r:7,n:'Ocean Beach',sand:true}
 legs.push({a,b,s,yaw,d:distance,sign:1})
 distance+=l;tip=b
}
function section(n,point){
 for(let i=1;i<=n;i++)connect(point(i/n))
}
function run(t,u){
 const end=shore(t,u),start=tip
 section(Math.ceil(hypot(end.x-start.x,end.z-start.z)/4),v=>({
  x:start.x+(end.x-start.x)*v,z:start.z+(end.z-start.z)*v
 }))
}
function gate(d=distance,skill,r=7){checkpoints.push({d,skill,r})}
function jump(t,u,rise,speed){
 run(t,u)
 crests.push({...tip,d:distance,rise,...legs.at(-1).s})
 gate(distance-65,speed?{kind:'speed',speed,side:0}:undefined)
 gate(distance+72,{kind:'air',side:0},8)
}
function bend(name,angle,radius,d){
 const last=corners.at(-1)
 if(last&&d-last.d<55&&angle*last.angle>0){
  last.angle+=angle
  last.radius=min(radius,last.radius)
 }else corners.push({name,angle,radius,d})
}
// Each change of line starts and ends tangent to the coast. Put gates
// near the outer limits so a straight chord misses both apexes.
function weave(t,u,end,v,name){
 const start=distance
 section(Math.ceil(abs(end-t)/3),f=>shore(t+(end-t)*f,u+(v-u)*(.5-.5*cos(PI*f))))
 const angle=-Math.sign(end-t)*Math.atan((v-u)*PI/(2*abs(end-t)))
 const radius=2*(end-t)**2/(PI*PI*abs(v-u))
 bend(name,angle,radius,start+(distance-start)*.11)
 bend(name,-angle,radius,distance-(distance-start)*.17)
 gate(distance-(start<30?44:7),undefined,6.4)
}
function hook(t,u,sign,name){
 // 40 m between adjacent straights. Gate the nose as well as the exit.
 const start=distance
 section(30,f=>shore(t+sign*20*sin(PI*f),u+20*(1-cos(PI*f))))
 bend(name,-sign*PI,20,start+6)
 gate(start-12)
 gate((start+distance)/2,undefined,7)
 gate(distance+18,{kind:'line',corner:true,width:3.4,side:0})
}
run(-652,13)
weave(-652,13,-554,-22,'Beach break')
jump(-477,-22,2.12)
run(-380,-22)
weave(-380,-22,-265,27,'Sea wall')
weave(-265,27,-147,-21,'Surf line')
jump(-37,-21,2.32,64)
run(70,-21)
weave(70,-21,195,21,'Beach grass')
weave(195,21,337,-14,'Driftwood')
jump(474,-14,2.21)
run(672,-14)
weave(672,-14,844,-54,'West bank')
gate(distance+138)
run(1226,-54)
hook(1226,-54,1,'Surf hairpin')
jump(1030,-14,2.16)
run(834,-14)
hook(834,-14,-1,'Inland hairpin')
run(892,26)
weave(892,26,1025,1,'Scrub hollow')
weave(1025,1,1160,26,'East bank')
jump(1312,26,2.38,78)
run(1470,26)
gate()

// Index by world Z. A bend can have three parallel lines and two
// directions of travel. The closest segment sets the sand and shoulders.
const strips=new Map()
for(const l of legs){
 const lo=Math.floor((min(l.a.z,l.b.z)-20)/16),hi=Math.floor((max(l.a.z,l.b.z)+20)/16)
 for(let i=lo;i<=hi;i++){
  if(!strips.has(i))strips.set(i,[])
  strips.get(i).push(l)
 }
}
export function beachWidth(x,z){
 if(x< -6680||x> -6340||z< -690||z>1510)return Infinity
 const list=strips.get(Math.floor(z/16))
 if(!list)return Infinity
 let best=400
 for(const {a,s} of list){
  const X=x-a.x,Z=z-a.z
  if(abs(X)>25||abs(Z)>25)continue
  const d=max(0,min(s.l,X*s.dx+Z*s.dz))
  best=min(best,(X-s.dx*d)**2+(Z-s.dz*d)**2)
 }
 return best<400?Math.sqrt(best):Infinity
}
export function dune(x,z,apron=false){
 if(x> -6340||x< -6680)return 0
 for(const c of crests){
  const X=x-c.x,Z=z-c.z
  if(abs(Z)>32)continue
  const d=abs(X*c.dx+Z*c.dz),w=abs(X*c.dz-Z*c.dx)
  if(d>26||w>17)continue
  const side=smooth((17-w)/10)
  return side*(apron?smooth((26-d)/8):c.rise*smooth(1-d/20))
 }
 return 0
}
export function scrub(x,z){
 if(x> -6150 || z< -720 || z>2880)return false
 const side=x+6540-.1*z,w=beachWidth(x,z)
 if(w<9||side< -69||side>47)return false
 return sin(.29*x+.14*z)+cos(.41*z-.13*x)+.6*sin(.8*x+.44*z)>(w<13?1.42:.54)
}

// Modify the same four-metre grid for mesh, wheels, shadows and collisions.
// Windrows along the racing line build up into soft banks at the edge.
export function shapeBeach(x,z,y){
 const side=x+6540-.1*z
 if(z< -720||z>2840||side< -78||side>55)return y
 const w=beachWidth(x,z)
 const ripple=.5+.25*sin(z*.18+x*.09)+.25*cos(x*.28-z*.082)
 const bank=2.6*ripple*ripple*smooth((42-abs(side))/14)*smooth(min(z+720,2840-z)/60)
 if(w>=20)return y+bank
 const base=4.28+.39*sin(z*.046)+.19*cos(z*.081)+.12*sin(.1*x+.14*z)
 const berm=(1+.82*ripple)*smooth((w-5.5)/7)
 const mix=smooth((20-w)/10)
 return (y+bank)*(1-mix)+(base+berm)*mix+dune(x,z)
}
export function duneCourse(id,height){
 function at(d,side=0){
  let lo=0,hi=legs.length
  while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(legs[mid].d>d)hi=mid
   else lo=mid
  }
  const l=legs[lo],{a,s,yaw}=l
  const x=a.x+(d-l.d)*s.dx-side*s.dz,z=a.z+(d-l.d)*s.dz+side*s.dx
  return {x,z,d,y:height(x,z),deck:null,s,yaw,r:s.r}
 }
 const jumps=crests.map(c=>at(c.d))
 const gates=checkpoints.map(({d,skill,r})=>({...at(d),skill,r}))
 const turns=corners.map(c=>({...c,...at(c.d)}))
 const cues=[...turns,...jumps.map((j,i)=>({...j,jump:true,name:'Dune '+(i+1)}))].sort((a,b)=>a.d-b.d)
 for(let i=0;i<cues.length;i++){
  const a=cues[i],b=cues[i+1]
  if(a.jump)a.then='Land straight'
  else if(b&&b.d-a.d<160)a.then=b.jump?'Line up the jump':b.angle>0?'Right turn':'Left turn'
 }
 return {id,name:'Dune Hopper',key:'sf.tt.dune.2',group:0,dunes:true,gold:107,
  brief:'Carve the S-turns and brake for two hairpins. Fly over five dunes. Deep sand and brush cost speed.',
  at,legs,distance,gates,jumps,cues,start:at(3),turns,bends:[],skills:gates.filter(g=>g.skill).length,
  profile:Array.from({length:321},(_,i)=>{const p=at(distance*i/320);return shapeBeach(p.x,p.z,4.5)})}
}
