import {duneCourse} from './dunes.js'
import {kerbside} from './core/graph'
import {brakingDistance} from './handling.js'
import paths from './trialPaths.json'
import introPaths from './introPaths.json'

// These are directed node sequences in the bundled SF graph. Interpolate even on
// long bridge spans, and put checkpoints on the exits of sharp turns.
const length=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const round=x=>Math.round(x*1000)/1000
export function time(t){
 const ms=Math.round(1000*t)
 return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0')
}
// Film routes use the actual street graph. Anchor the pursuit at a junction.
export function introCourses(nodes,on){
 return introPaths.map(def=>{
  const c=path(def,nodes,on)
  if(def.junction)c.junction=c.at(c.legs.find(l=>l.a.i===def.junction).d)
  else c.gates=Array.from({length:def.count},(_,i)=>c.at(c.distance*(i+1)/def.count))
  return c
 })
}

function path({name,nodes:ids},nodes,on){
 const legs=[]
 let distance=0
 for(let i=1;i<ids.length;i++){
  const a=nodes[ids[i-1]],b=nodes[ids[i]]
  const s=a.links.find(s=>!s.closed&&(s.a===a?s.b===b:s.a===b&&!s.flow))
  if(!s)throw Error('Broken course '+name+' at '+ids[i])
  const sign=s.a===a?1:-1,yaw=s.yaw+(sign>0?0:Math.PI)
  legs.push({a,b,s,d:distance,yaw,sign})
  distance+=s.l
 }
 function at(d,side=0){
  const leg=legs.findLast(a=>a.d<=d)||legs[0],{s,sign,yaw}=leg
  const p=on(s,sign>0?d-leg.d:s.l-d+leg.d,sign*side)
  return {...p,d,yaw,s,r:Math.min(10,s.r+1.3)}
 }
 return {name,legs,distance,at}
}

// SF's curves are often split into tiny segments. Combine changes in heading
// in the same direction, stopping at a reversal so each hairpin is preserved.
function turnsOf(legs){
 const bends=[]
 for(let i=1;i<legs.length;i++){
  const {d,s,yaw}=legs[i],delta=yaw-legs[i-1].yaw
  const angle=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(Math.abs(angle)<.045)continue
  const last=bends.at(-1)
  if(last&&angle*last.angle>0&&d-last.end<18&&d-last.start<40){
   last.d+=(d-last.d)*angle/(last.angle+angle)
   last.angle+=angle
   last.end=d
   last.name=s.n
  }else bends.push({d,start:d,end:d,angle,name:s.n})
 }
 const turns=bends.filter(b=>Math.abs(b.angle)>.78)
 for(const [i,b] of turns.entries()){
  b.tight=b.d-turns[i-1]?.d<32||turns[i+1]?.d-b.d<32
 }
 return turns
}

function checkpoints({turns,jumps,distance,at}){
 // Require the exit of each turn, the apex in a sequence of switchbacks,
 // and a clear landing zone on both sides of a ramp.
 const marks=turns.map(t=>t.tight?t.d:t.end+22)
 for(const j of jumps)marks.push(j.d-42,j.d+55)
 marks.sort((a,b)=>a-b)
 const gates=[]
 let last=0
 for(const d of [...marks,distance]){
  if(d!==distance&&(d-last<16||distance-d<35))continue
  const count=Math.ceil((d-last)/195)
  for(let i=1;i<=count;i++){
   const split=last+(d-last)*i/count
   if(jumps.some(j=>Math.abs(j.d-split)<35))continue
   gates.push(at(split))
  }
  last=d
 }
 return gates
}

// Keep the highway open on the far side of the median. The trial side
// has three lanes, two jump lines and a fast bend off the north end.
const slowEdge=.52
export function onBridgeCourse(c,x,z){
 const a=c.legs[0].a
 if(z>a.z+45||z<c.legs.at(-1).b.z-40||Math.abs(x-a.x)>300)return false
 return c.legs.some(({a,b,s})=>{
  if(z>a.z+15||z<b.z-15)return false
  return Math.abs((x-a.x)*s.dz-(z-a.z)*s.dx)<s.r+1.2
 })
}
function bridgeCourse(c){
 const {at,distance}=c
 const jumps=[550,1380].map((d,i)=>{
  const spot=at(d)
  return {...spot,launch:{...spot,dx:Math.sin(spot.yaw),dz:-Math.cos(spot.yaw),rise:i?1.47:1.26}}
 })
 const gates=[]
 function add(d,kind,side=0,speed=0){
  const g=at(d)
  g.r=5.06
  if(kind)g.skill={kind,side,width:1.58,speed,chicane:kind==='line'&&side!==0&&d>700}
  gates.push(g)
 }
 // First teach the weave, then invite speed. Allow 80+ m to settle
 // after either jump and a full lane change before a takeoff.
 for(const [d,side] of [[98,-2.54],[197,2.54],[294,-2.54],[382,2.54]])add(d,'line',side)
 add(473,'speed',0,55)
 add(639,'air')
 for(const [d,side] of [[749,2.68],[834,-2.68],[912,0],[992,2.68],[1072,-2.68]])add(d,'line',side)
 add(1185,'speed',0,65)
 add(1290,'line',0)
 add(1471,'air')
 for(const [d,side] of [[1590,-2.6],[1674,2.6],[1752,0],[1828,-2.6],[1900,2.6]])add(d,'line',side)
 add(2012,'speed',0,68)
 add(2120,'line',0)
 add(distance)
 return {gates,jumps}
}

// Find straights from actual heading changes. A park road with 400 m of
// linked bends should play differently from 400 m of straight city grid.
function laneRoom(at,d,side,graph){
 let clear=4.1
 // The graph follows the survey line, often well off center. Reserve
 // the parking lane on the actual side of travel along the whole pad.
 for(let i=-12;i<=8;i+=2){
  const {s,yaw}=at(d+i),e=s.e
  const way=Math.cos(yaw-s.yaw)>0?side:-side
  const w=way>0?e.wr:e.wl
  const margin=kerbside(e)?4.96:graph.kerb(e,way)?2.78:.85
  clear=Math.min(clear,w-margin)
 }
 return clear
}
function tasks(c,turns,jumps,checkpoints,graph){
 const {at,distance}=c
 const bonus=[]
 const marks=[0,...turns.map(t=>t.d),...jumps.map(j=>j.d),distance].sort((a,b)=>a-b)
 const bend=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
 let direction=1
 for(let i=1;i<marks.length;i++){
  const start=marks[i-1],end=marks[i]
  const afterJump=jumps.some(j=>j.d===start)
  const first=start+(afterJump?156:start?86:92)
  const last=end-(end===distance?72:102)
  if(end-start<262)continue
  const n=1+Math.floor((last-first)/103)
  let previous=-Infinity,lines=0
  for(let k=0;k<n;k++){
   const d=n===1?(first+last)/2:first+(last-first)*k/(n-1)
   const g=at(d),road=g.s
   if(road.r<4.1||Math.max(bend(at(d-35).yaw,g.yaw),bend(at(d+35).yaw,g.yaw))>.31)continue
   if(jumps.some(j=>Math.abs(d-j.d)<96)||d-previous<80)continue
   const speed=lines>=2&&k===n-1&&d-start>330
   const room=laneRoom(at,d,direction,graph)
   const width=room<2.36?1.1:Math.min(1.5,room*.423)
   const side=room<2.36?0:direction*Math.min(2.5,room-width)
   g.skill=speed?{kind:'speed',speed:d-start>460?60:54,side:0}:
    {kind:'line',side,width}
   if(!speed){direction*=-1;lines++}
   previous=d;bonus.push(g)
  }
 }
 // Move a post-jump gate beyond the longest normal landing. Taking the
 // bypass is legal. Only an actual flight off this ramp pays a bonus.
 const plain=[]
 for(const g of checkpoints){
  const jump=jumps.find(j=>Math.abs(g.d-j.d-55)<1)
  if(jump){
   const next=turns.find(t=>t.d>jump.d)?.d??distance
   const d=Math.min(jump.d+80,next-12,distance-16)
   const landing=at(Math.max(g.d,d))
   landing.skill={kind:'air',side:0}
   plain.push(landing)
  }else if(g.d===distance||!bonus.some(b=>Math.abs(b.d-g.d)<67))plain.push(g)
 }
 return [...plain,...bonus].sort((a,b)=>a.d-b.d)
}

// Add navigation calls for sweeping corners whose short component
// segments never individually qualify as a city turn.
function sweeps(c,turns,jumps){
 const out=[]
 for(let d=52;d<c.distance-42;d+=12){
  const a=c.at(d-36).yaw,b=c.at(d+36).yaw
  const angle=Math.atan2(Math.sin(b-a),Math.cos(b-a))
  if(Math.abs(angle)<.46||[...turns,...jumps].some(t=>Math.abs(t.d-d)<100))continue
  if(d-(out.at(-1)?.d??-150)<105)continue
  out.push({d,angle,name:c.at(d).s.n,sweep:true})
 }
 return out
}
// Survey nodes can be right on the apex. A post across that node faces
// the next street instead of the arriving rider. Fit a short straight
// on the exit, preserving order, jump clearance and all timed skills.
function alignGates(course,gates,jumps){
 const at=d=>course.at(Math.max(0,Math.min(d,course.distance)))
 const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
 const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
 for(let i=0;i<gates.length-1;i++){
  const g=gates[i],d=g.d
  if(g.skill||g.deck)continue
  if(angle(g.yaw,bearing(at(d-9),g))<.31&&angle(g.yaw,bearing(at(d-5),at(d+5)))<.23)continue
  const room=Math.min(17,(gates[i+1].d-d)*.65)
  let best=Infinity
  for(let k=0;k<=room;k+=.5){
   const p=at(d+k)
   if(p.deck||p.s.e.tunnel||jumps.some(j=>Math.abs(j.d-p.d)<35))continue
   const here=n=>at(p.d+n)
   const entry=bearing(here(-9),p),cross=bearing(here(-5),here(5))
   const yaw=bearing(here(-7),here(4))
   const cost=2.5*angle(entry,yaw)+angle(cross,yaw)+angle(p.yaw,yaw)+
    .6*angle(bearing(here(-15),p),yaw)+.4*angle(bearing(p,here(5)),yaw)+k*.012
   if(cost<best){gates[i]={...p,yaw};best=cost}
  }
 }
}
// On hill roads reward the line out of a bend. Use already aligned
// checkpoints, keep the posts away from blind crests and parking lanes,
// and leave room for the rider to switch sides before the next target.
function cornerLines(course,gates,turns,graph){
 const {at}=course
 const marked=gates.filter(g=>g.skill)
 for(const g of gates.slice(0,-1)){
  if(g.d<64||g.skill||g.deck||marked.some(m=>Math.abs(m.d-g.d)<92))continue
  const turn=turns.find(t=>g.d-t.d>13&&g.d-t.d<55)
  const delta=at(g.d+4).yaw-at(g.d-52).yaw
  const bend=turn?.angle??Math.atan2(Math.sin(delta),Math.cos(delta))
  if(Math.abs(bend)<.38)continue
  const sign=Math.sign(bend)
  if([-12,-7,5].some(n=>Math.cos(at(g.d+n).yaw-g.yaw)<.94))continue
  const space=laneRoom(at,g.d,sign,graph)
  if(space<1.95)continue
  const width=1.14
  g.skill={kind:'line',side:sign*Math.min(1.7,space-width),width,corner:true}
  marked.push(g)
 }
}
export function courses(nodes,on,base,graph){
 return paths.map((def,id)=>{
  const c=path(def,nodes,on),{legs,distance,at}=c
  const profile=Array.from({length:97},(_,i)=>{
   const p=at(i*distance/96)
   return p.deck?p.y:base(p.x,p.z)
  })
  const turns=turnsOf(legs)
  const span=!!def.span
  const bridge=span?bridgeCourse(c):null
  const jumps=bridge?.jumps??legs.filter(l=>l.s.ramp).map(l=>at(l.d+l.s.l/2))
  const bends=sweeps(c,turns,jumps)
  if(span&&!bends.length){
   const exit=legs.find(l=>l.d>1900&&Math.abs(l.yaw-legs[0].yaw)>.12)
   if(exit)bends.push({d:exit.d,angle:Math.sin(exit.yaw-legs[0].yaw),name:'Marin',sweep:true})
  }
  const gates=bridge?.gates??tasks(c,turns,jumps,checkpoints({...c,turns,jumps}),graph)
  if(!span){
   // A removed plain checkpoint can leave a bend unmarked between
   // two distant bonuses. Lead the rider in before the turn disappears.
   if(def.hill){
    for(let i=gates.length-1;i>=0;i--){
     const from=gates[i-1]?.d||0,end=gates[i].d
     if(end-from>200&&!jumps.some(j=>j.d>from&&j.d<end))gates.splice(i,0,c.at((from+end)/2))
    }
   }
   alignGates(c,gates,jumps)
   if(def.hill)cornerLines(c,gates,turns,graph)
   // On single-lane hairpins the usual sidewalk allowance buries
   // both posts inside the hedge. Keep the feet just inside the kerb.
   for(const g of gates)if(!g.deck&&!g.skill&&g.s.r<3)g.r=Math.max(2.12,g.s.r-.09)
  }
  const cues=[...turns,...bends,...jumps.map(j=>({d:j.d,jump:true,name:j.s.n}))].sort((a,b)=>a.d-b.d)
  const start=at(3,span||jumps[0]?.d<120?0:Math.min(1.4,legs[0].s.r*.3))
  const skills=gates.filter(g=>g.skill).length
  // Separate leaderboards: adjusted times cannot be ranked against
  // earlier gate-only runs. The original saves remain untouched.
  const gold=def.gold??[58,115,123,112,166,263,315,284,295][id]
  // Precompute the sequence so a second instruction can appear before
  // a hairpin or a short slalom change without searching at frame rate.
  const actions=[...cues,...gates.filter(g=>g.skill&&g.skill.kind!=='air')].sort((a,b)=>a.d-b.d)
  for(let i=0;i<actions.length-1;i++){
   const a=actions[i],b=actions[i+1]
   if(b.d-a.d>125)continue
   a.then=b.jump?'Center for jump':b.skill?taskName(b.skill):b.angle>0?'Right turn':'Left turn'
  }
  return {...c,id,group:def.hill?2:id<5?0:1,hill:def.hill,brief:def.brief,span,turns,jumps,bends,cues,start,profile,gates,skills,gold,key:'sf.tt.3.'+id}
 }).concat(duneCourse(paths.length,base))
}
export function podium(c,t){
 if(!Number.isFinite(t))return ''
 return t<=c.gold?'Gold':t<=c.gold*1.19?'Silver':t<=c.gold*1.46?'Bronze':'Finisher'
}
export function taskName(skill){
 if(skill.kind==='speed')return skill.speed+' MPH'
 if(skill.kind==='air')return 'Jump'
 return skill.side<0?'Left lane':skill.side>0?'Right lane':'Middle lane'
}
export const net=(run,t)=>Math.max(0,t-run.saved)
export function times(course,read){
 try{
  const a=JSON.parse(read(course.key,'[]'))
  return a.filter(r=>r.time>0&&Array.isArray(r.splits)&&r.splits.length===course.gates.length)
 }catch{return []}
}
// Project onto the active section only. Looking several gates ahead for
// instructions is useful, but snapping to a parallel return leg is not.
export function pastGate(g,p){
 return (p.x-g.x)*Math.sin(g.yaw)-(p.z-g.z)*Math.cos(g.yaw)>.1
}
export function guidance(run,p){
 const {gates,legs,cues,at}=run.course
 const end=gates[run.index].d,start=gates[run.index-1]?.d||0
 let d=start,error=Infinity,heading=0
 for(const leg of legs){
  if(leg.d>end)break
  const {a,s,sign}=leg
  if(leg.d+s.l<start-12)continue
  const x=p.x-a.x,z=p.z-a.z
  const u=Math.max(0,Math.min(s.l,(x*s.dx+z*s.dz)*sign))
  const lateral=Math.hypot(x-u*s.dx*sign,z-u*s.dz*sign)
  if(lateral<error){error=lateral;d=leg.d+u;heading=leg.yaw}
 }
 if(error>13||d>end+1||Math.cos(p.yaw-heading)<.1)return null
 // The final leg projection clamps to the finish even after a miss.
 if(d>end-4&&pastGate(gates[run.index],p))return null
 const speed=Math.max(0,p.v)
 const next=cues.find(c=>c.d>d+1)
 if(next&&(!run.course.dunes||next.d<=end||!next.jump&&next.d-end<42)&&next.d-d<Math.max(108,speed*5)){
  const distance=next.d-d
  const brake=!next.jump&&!next.sweep&&distance<brakingDistance(p,next)
  const target=gates[run.index]
  if(target.skill&&end-d>0&&end-d<distance-32&&!brake)return {d:end-d,aim:at(end,target.skill.side),skill:target.skill,after:target.then}
  return {d:distance,aim:run.course.dunes&&next.jump?at(next.d):undefined,brake,sweep:next.sweep,right:next.angle>0,jump:next.jump,name:next.name,after:next.then}
 }
 const skill=gates[run.index].skill
 const aim=at(Math.min(end,d+Math.max(18,speed*1.6)),skill?.side??0)
 return {d:end-d,aim,skill,after:gates[run.index].then}
}
export function race(course,read){
 return {course,records:times(course,read),index:0,splits:[],count:3,delta:'',until:0,
  saved:0,chain:0,bestChain:0,hits:0,reward:'',rewardUntil:0,respawns:0,flight:null}
}

export function landing(run,p,jump,t){
 const gate=run.course.gates[run.index]
 if(gate?.skill?.kind!=='air'||jump.seconds<.26||jump.distance<4)return
 const lip=run.course.jumps.find(j=>gate.d>j.d&&gate.d-j.d<100)
 if(!lip||length(lip,p)>jump.distance+16||Math.cos(lip.yaw-p.yaw)<.55)return
 run.flight={gate,t,clean:jump.clean}
}
export function resetChain(run){
 run.flight=null;run.chain=0;run.rewardUntil=0
}
function award(run,p,g,t,side){
 const s=g.skill
 const forward=Math.cos(p.yaw-g.yaw)>.3&&p.v>1
 const mph=Math.round(p.v*2.23694)
 const win=forward&&(s.kind==='line'?Math.abs(side-s.side)<=s.width:
  s.kind==='speed'?mph>=s.speed:run.flight?.gate===g&&t-run.flight.t<9)
 let label=''
 if(win){
  run.hits++;run.chain++;run.bestChain=Math.max(run.bestChain,run.chain)
  const reward=(s.kind==='air'?(run.flight.clean?2.5:1.5):1)+Math.min(2,run.chain-1)*.25
  run.saved+=reward
  label=s.kind==='air'?(run.flight.clean?'Clean landing':'Air time'):s.kind==='speed'?mph+' MPH':s.corner?'Corner exit':'On line'
  run.reward=label+'   −'+reward.toFixed(2)+' s'
 }else{
  run.chain=0
  if(s.chicane&&forward&&side*Math.sign(s.side)<slowEdge&&Math.abs(side)<=4.93&&!p.air){
   // The progressively tighter second half has soft slalom obstacles.
   // Crossing the red mat scrubs speed but never causes a crash or reset.
   p.v*=.73
   run.reward='Slow strip'
  }else run.reward=s.kind==='speed'?mph+' / '+s.speed+' MPH':s.kind==='air'?'Jump bypassed':'Line missed'
 }
 run.rewardUntil=t+1.28;run.flight=null
}
// Test the wheel path against the stripe. The old radius test could
// advance a gate a full street width early or from another level.
export function checkGate(run,p,t,x0,z0,roadHeight){
 const g=run.course.gates[run.index]
 if(!g||length(p,g)>g.r+1)return false
 const dx=p.x-g.x,dz=p.z-g.z,c=Math.cos(g.yaw),s=Math.sin(g.yaw)
 const along=dx*s-dz*c,before=(x0-g.x)*s-(z0-g.z)*c
 if(before>0||along<0||along<=before||p.v<=0||Math.cos(p.yaw-g.yaw)<=0)return false
 const u=along/(along-before)
 const side=(dx+(x0-p.x)*u)*c+(dz+(z0-p.z)*u)*s
 if(Math.abs(side)>g.r+.28)return false
 const ground=roadHeight({x:g.x+side*c,z:g.z+side*s,deck:g.deck})
 if(!Number.isFinite(ground)||Math.abs(p.y-ground)>(p.air?5.8:2.1))return false
 if(g.skill)award(run,p,g,t,side)
 const old=run.records[0]?.splits[run.index],clock=net(run,t)
 run.splits.push(round(clock))
 run.delta=old==null?time(clock):(clock<old?'−':'+')+Math.abs(clock-old).toFixed(2)+' s'
 run.until=t+2.4
 run.index++
 return true
}
export function finish(run,save){
 const entry={time:run.splits.at(-1),splits:run.splits,saved:run.saved,hits:run.hits,chain:run.bestChain}
 const prior=run.records[0]?.time
 const list=[entry,...run.records].sort((a,b)=>a.time-b.time).slice(0,5)
 save(run.course.key,JSON.stringify(list))
 return {entry,list,prior}
}
// Two reusable batches, one for this gate and one for the approach beyond.
// Sample every vertex on the same loaded pavement as the wheels, including
// the grade, crown and joints between consecutive deck sections.
function racingPaint(T,scene,preview,revision){
 const geo=new T.BufferGeometry()
 const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
 const mesh=new T.Mesh(geo,material)
 scene.add(mesh);mesh.name=preview?'Next racing line':'Racing line';mesh.visible=false
 const pos=new T.BufferAttribute(new Float32Array(3*720),3)
 const rgb=new T.BufferAttribute(new Float32Array(3*720),3)
 geo.setAttribute('position',pos);geo.setAttribute('color',rgb)
 const yellow=new T.Color(0xffcf33),cream=new T.Color(0xfff5bd)
 const ink=new T.Color(0x142335),amber=new T.Color(0xf8850c),red=new T.Color(0xff5224)
 let last=null,base=0,stamp=-1
 return (course,g,p,height,loaded)=>{
  const skill=g?.skill
  mesh.visible=!!skill&&skill.kind!=='air'&&length(p,g)<(preview?185:240)&&loaded(g)
  if(!mesh.visible){last=null;return}
  const y=height(g),built=revision()
  if(g===last&&Math.abs(base-y)<.008&&stamp===built)return
  base=y;last=g;stamp=built
  mesh.position.set(g.x,y,g.z)
  let n=0
  function point(x,z,lift=.035){
   const a=course.at(g.d-z,x)
   return [a.x-g.x,height(a)-y+lift,a.z-g.z]
  }
  function quad(color,a,b,c,d){
   for(const v of [a,b,c,a,c,d]){
    pos.setXYZ(n,...v);rgb.setXYZ(n++,color.r,color.g,color.b)
   }
  }
  function stripe(color,l,r,a,b,h){
   quad(color,point(l,a,h),point(r,a,h),point(r,b,h),point(l,b,h))
  }
  function arrow(mid,z,w,col){
   for(const sign of [-1,1]){
    const x=mid+sign*w
    quad(ink,point(mid,z-.2),point(x,z+.6),point(x,z+1.68),point(mid,z+.88))
    quad(col,point(mid,z,.054),point(x,z+.8,.054),point(x,z+1.35,.054),point(mid,z+.55,.054))
   }
  }
  const mid=skill.side,w=skill.width??1.54
  if(skill.kind==='line'){
   for(const sign of [-1,1]){
    const x=mid+sign*w
    for(let i=0;i<5;i++)stripe(i%2?amber:yellow,x-.085,x+.085,i*2,i*2+1.96)
    // Breakaway marker poles. Only the timing stripe is scored.
    for(const [lo,hi,r,col] of [[-.055,.14,.235,ink],[.14,1.63,.118,yellow],[.45,.68,.124,ink],[1.29,1.54,.125,cream]]){
     for(let j=0;j<4;j++){
      const a=j<2?1:-1,b=j===1||j===2?1:-1
      quad(col,point(x+r*a,r*b,lo),point(x-r*b,r*a,lo),point(x-r*b,r*a,hi),point(x+r*a,r*b,hi))
     }
    }
    stripe(cream,x-.12,x+.12,-.12,.12,1.63)
   }
   stripe(yellow,mid-w,mid+w,-.25,.3)
   for(const z of [1.2,4.25,7.3])arrow(mid,z,w*.8,z===1.2?cream:yellow)
   if(skill.chicane){
    const side=Math.sign(mid),a=-side*4.93,b=side*slowEdge
    // High contrast rumble strip on the inside of the slalom.
    for(let i=0;i<8;i++)stripe(i%2?red:ink,a,b,i*.52,i*.52+.52)
    for(let i=0;i<5;i++){
     const x=a+(b-a)*(i+.5)/5
     for(const sign of [-1,1])quad(cream,point(x-side*.42,2+sign*.6,.06),point(x+side*.17,2,.06),
       point(x+side*.46,2,.06),point(x-side*.13,2+sign*.6,.06))
    }
   }
  }else{
   const span=Math.min(g.s.r-.42,4.7)
   for(const side of [-1,0,1])for(const z of [1.1,4,6.9])arrow(span*side*.66,z,span*.26,z===1.1?cream:yellow)
   stripe(yellow,-span,span,-.22,.18)
  }
  geo.setDrawRange(0,n)
  pos.needsUpdate=rgb.needsUpdate=true
  geo.boundingSphere=new T.Sphere(new T.Vector3(),25)
 }
}
// An arch remains at its crossing after the rider passes it. Draw nearby
// completed frames in one batch and keep only the active timing pane lit.
function passedGates(T,scene){
 const pose=new T.Object3D(),frame=new T.Color(0x68bcbd),trim=new T.Color(0x14283b)
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),6*64)
 mesh.name='Passed trial gates';mesh.frustumCulled=false;mesh.visible=false
 scene.add(mesh)
 let n=0
 function box(x,y,z,w,h,d,color){
  pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix()
  mesh.setMatrixAt(n,pose.matrix);mesh.setColorAt(n++,color)
 }
 return (run,p,height,loaded)=>{
  mesh.visible=false
  if(!run?.index)return
  n=0
  for(let i=run.index-1;i>=0&&n+6<=mesh.instanceMatrix.count;i--){
   const g=run.course.gates[i]
   // A completed arch on a neighbouring switchback can look like
   // the next checkpoint. Only retain the last one on tight sections.
   if((i<run.index-1&&run.course.gates[i+1].d-g.d<40)||length(g,p)>225||!loaded(g))continue
   const y=height(g),dx=g.r*Math.cos(g.yaw),dz=g.r*Math.sin(g.yaw)
   pose.rotation.y=-g.yaw
   for(const sign of [-1,1]){
    const x=g.x+sign*dx,z=g.z+sign*dz
    const base=Math.min(y+4.8,height({x,z,deck:g.deck}))-.09
    box(x,(base+y+5.95)*.5,z,.3,y+5.95-base,.3,frame)
    box(x,base+1.3,z,.45,2.6,.45,trim)
   }
   box(g.x,y+5.65,g.z,g.r*2+.3,.25,.3,frame)
   box(g.x,y+5.38,g.z,g.r*2,.27,.26,trim)
  }
  if(n){
   mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true
   mesh.visible=true
  }
 }
}
export function gateModel(T,scene,revision=()=>0){
 const passed=passedGates(T,scene),behind=racingPaint(T,scene,false,revision)
 const primary=racingPaint(T,scene,false,revision),next=racingPaint(T,scene,true,revision)
 const group=new T.Group(),ink=new T.MeshBasicMaterial({color:0x102233})
 const paint=new T.MeshBasicMaterial({color:0x74ffff,toneMapped:false})
 const pane=new T.MeshBasicMaterial({color:0x4af7ff,transparent:true,opacity:.105,depthWrite:false,side:T.DoubleSide})
 function box(material){
  const m=new T.Mesh(new T.BoxGeometry(),material)
  group.add(m)
  return (x,y,w,h,d)=>{m.position.set(x,y,0);m.scale.set(w,h,d)}
 }
 const sides=[-1,1].map(sign=>({sign,post:box(paint),rim:box(ink)}))
 const screen=box(pane),beam=box(paint),cap=box(ink)
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=128
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const tag=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
 group.name='Active trial gate';group.add(tag);scene.add(group);group.visible=false
 let previous
 return (run,p,height,loaded=()=>true)=>{
  passed(run,p,height,loaded)
  const prior=run?.course.gates[run.index-1]
  behind(run?.course,prior,p,height,loaded)
  const active=run?.course.gates[run.index]
  const target=active&&loaded(active)?active:null
  primary(run?.course,target,p,height,loaded)
  next(run?.course,run?.course.gates[run.index+1],p,height,loaded)
  group.visible=!!target&&length(target,p)<450
  if(!group.visible)return
  const {x,z,r,yaw}=target,end=run.index+1===run.course.gates.length
  const y=height(target)
  group.position.set(x,y,z)
  group.rotation.y=-yaw
  // The translucent sheet fills the entire lens on approach. Leave the
  // frame and sign in place while the centre clears for the rider.
  const distance=length(p,target)
  pane.opacity=.105*Math.min(1,Math.max(0,(distance-3)/10))
  const scale=Math.min(3.2,1+distance/70)
  tag.scale.set(5*scale,1.25*scale,1);tag.position.y=6.3+.6*scale
  // A gate can straddle a crowned street, a hill or a bridge. Recheck
  // the feet when the tile replaces the preview elevation.
  for(const {sign,post,rim} of sides){
   const side=sign*r
   const base=height({x:x+Math.cos(yaw)*side,z:z+Math.sin(yaw)*side,deck:target.deck})-y
   const floor=Math.min(4.8,base)-.09
   post(side,(5.95+floor)*.5,.3,5.95-floor,.3)
   rim(side,floor+1.3,.45,2.6,.45)
  }
  if(previous===target)return
  previous=target
  beam(0,5.65,2*r+.3,.25,.3);cap(0,5.38,2*r,.27,.26)
  screen(0,2,2*r,6.7,.03)
  const skill=target.skill
  const color=end?'#dcfc2b':'#58fcff'
  paint.color.set(color);pane.color.set(color)
  const g=canvas.getContext('2d')
  g.fillStyle='#081725';g.fillRect(0,0,512,128)
  g.fillStyle=skill?'#ffce4b':color;g.fillRect(0,0,512,10)
  g.font='italic 80px Race';g.textAlign='center'
  const label=skill?.kind==='line'?(skill.side<0?'LEFT':skill.side>0?'RIGHT':'CENTER'):
   skill?.kind==='speed'?skill.speed+' MPH':skill?'LAND':end?'FINISH':'GATE  '+(run.index+1)
  g.fillText(label,256,97,470)
  if(skill?.kind==='line'&&skill.side){
   const sign=Math.sign(skill.side)
   g.strokeStyle='#ffce4b';g.lineWidth=13
   for(let i=0;i<2;i++){
    const x=256+sign*(154+43*i)
    g.beginPath();g.moveTo(x,39);g.lineTo(x+sign*28,68);g.lineTo(x,97);g.stroke()
   }
  }
  map.needsUpdate=true
 }
}

