// Hooligan Mode as a contest. Five stages against Jax, Nova,
// Ace and Marz, then a getaway with every unit out. Rep earned on the road is
// loose until it is banked at a stage finish or by losing the police.
import {cos,sqrt,abs,min,max,hypot,clamp,damp,dist,angle,wrap} from './maths.js'
import {G,player} from './game.js'
import {ringEdge,crossGate,wheelieBonus} from './rings.js'
import {passingLane} from './driving.js'
import {riders} from './channel.js'

export const STAGES=5
export const PLACE=[600,360,220,120,60]
export const MULTIPLIER=[1,1.5,2,2.5,3,4]
// Top pace in m/s, how hard they lean on a corner, and how much they gamble.
const form=[{pace:28.6,corner:10.8,nerve:.9},{pace:26.4,corner:9,nerve:.35},{pace:29.2,corner:10.2,nerve:1},{pace:27.2,corner:8.8,nerve:.6}]
const names=riders.map(r=>r.name)
export const ordinal=n=>n+(['th','st','nd','rd'][n]||'th')

export function createRace({squad,wanted,hunted,say,banner,tone,trick}){
 const hero={i:0}
 let stage,leg,tally,finale,over,lead,called
 function reset(){
  stage=0;leg=null;finale=false;over=null;lead=0;called=0
  tally=squad.map(()=>0);G.pot=0;G.rep=0;G.boost=.35;G.chargeSource='';G.chargeUntil=0;G.refilling=false;G.boosting=false;G.rush=0
 }
 const level=()=>wanted.engaged||wanted.level?wanted.level:0
 const multiplier=()=>MULTIPLIER[level()]
 function earn(points){
  if(points>0)G.pot+=points*multiplier()
 }
 function bank(label,share=1){
  const sum=Math.round(G.pot*share)
  G.pot=max(0,G.pot-sum)
  if(sum<1)return 0
  G.rep+=sum;G.banked={sum,label,at:G.elapsed}
  if(label==='Stage'){
   tone(155,.13,.12);tone(880,.11,.085);tone(1320,.16,.08,.07);tone(1760,.24,.06,.14)
  }else{tone(784,.1,.05);tone(1046,.12,.05,.08);tone(1568,.22,.045,.17)}
  return sum
 }
 // A fall costs a quarter of what is loose. An arrest takes all of it.
 function drop(share){
  const lost=Math.round(G.pot*share)
  G.pot=max(0,G.pot-lost)
  if(lost>20)G.lost={sum:lost,at:G.elapsed}
  return lost
 }
 function begin(meet,path,replace=false){
  if(!replace)stage=min(STAGES,stage+1)
  const nodes=path.map(n=>({x:n.x,z:n.z}))
  const last=nodes.at(-1)
  if(!last||hypot(last.x-meet.x,last.z-meet.z)>2)nodes.push({x:meet.x,z:meet.z})
  let sum=0;const rest=nodes.map(()=>0)
  for(let i=nodes.length-1;i>0;i--){sum+=dist(nodes[i],nodes[i-1]);rest[i-1]=sum}
  // A crew-requested sideshow replaces the destination within this stage.
  const arrivals=replace&&leg&&!leg.closed?leg.arrivals.slice():[]
  leg={meet,nodes,origin:{x:player.x,z:player.z},rest,arrivals,start:G.elapsed,total:sum+dist(player,nodes[0]),hero:sum+dist(player,nodes[0]),closed:false}
  for(const a of squad){
   a.race={i:0,left:leg.total,lane:0,pace:form[a.id].pace+stage*.45,surge:2+Math.random()*7,push:0,home:arrivals.includes(a.id),delay:.12+Math.random()*.4}
  }
  hero.i=0;called=0;lead=0
  banner('Stage '+stage+' / '+STAGES,meet.brief.name+'   ·   '+meet.name)
 }
 // Metres of road still ahead, measured along the shared line.
 function remaining(p,mark){
  const {nodes,rest}=leg
  while(mark.i<nodes.length-1){
   const a=nodes[mark.i],b=nodes[mark.i+1]
   const dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz)||1,t=((p.x-a.x)*dx+(p.z-a.z)*dz)/l
   if(dist(p,a)<9||t>0&&dist(p,a)<l+9&&abs((p.x-a.x)*dz-(p.z-a.z)*dx)/l<16)mark.i++
   else break
  }
  return dist(p,nodes[mark.i])+rest[mark.i]
 }
 function step(dt){
  // arrive() has already awarded every outstanding place. Late crossings
  // during the getaway must not pay those riders twice.
  if(!leg||leg.closed||over)return
  leg.hero=remaining(player,hero)
  for(const a of squad){
   const r=a.race
   if(!r||r.home)continue
   r.left=a.root.visible?remaining(a,r):leg.hero+60
   const reached=leg.meet.gate?
    a.root.visible&&r.x!=null&&crossGate(leg.meet,a,r.x,r.z):r.left<=ringEdge
   r.x=a.x;r.z=a.z
   if(reached&&!leg.arrivals.includes(a.id)){
    r.home=true;leg.arrivals.push(a.id)
    const pay=PLACE[leg.arrivals.length-1]||40
    tally[a.id]+=pay
    if(leg.arrivals.length===1&&!leg.arrivals.includes('you'))say('first',names[a.id]+' arrives first   +'+pay)
   }
   // Somebody always has a go. It fades unless it pays off.
   r.surge-=dt
   if(r.surge<0){r.push=2.2+form[a.id].nerve*3;r.surge=7+Math.random()*9}
   r.push=max(0,r.push-dt*.7)
   if(a.loft>.2&&G.started)tally[a.id]+=dt*42
  }
  const place=position()
  if(G.elapsed-leg.start>4&&lead&&place!==lead&&!leg.arrivals.includes('you')){
   if(place<lead){tone(988,.08,.035);G.flashPlace=1}else{tone(494,.1,.035);G.flashPlace=-1}
   G.placeAt=G.elapsed
  }
  lead=place
 }
 function position(){
  if(!leg)return 1
  const done=leg.arrivals.indexOf('you')
  if(done>=0)return done+1
  return 1+leg.arrivals.length+squad.filter(a=>a.race&&!a.race.home&&a.race.left<leg.hero-.6).length
 }
 // Where a rival steers, and how fast. The point runs along the route a
 // second or so ahead, offset into that rider's own lane.
 function aim(a,room,dt){
  const r=a.race,{nodes,origin}=leg
  // Project onto the route before adding the lane offset. Offsetting a
  // fresh ray from the bike every frame walked it toward the parked cars.
  let i=r.i,from=nodes[i-1]||origin,to=nodes[i]
  let need=clamp(4.5+a.v*.52,5,20)
  for(;;){
   const l=dist(from,to),dx=(to.x-from.x)/(l||1),dz=(to.z-from.z)/(l||1)
   const along=i===r.i?clamp((a.x-from.x)*dx+(a.z-from.z)*dz,0,l):0
   if(i===nodes.length-1||along+need<=l){
    const d=min(l,along+need)
    const base=a.who.side*min(room,a.id<2?1.05:2.18)*clamp((r.left-8)/22,0,1)
    const lane=passingLane(a,base,room,Math.atan2(dx,-dz),[player,...squad],dt)
    r.lane=damp(r.lane,lane,3.5,dt)
    return {x:from.x+dx*d-dz*r.lane,z:from.z+dz*d+dx*r.lane,yaw:Math.atan2(dx,-dz),deck:a.deck}
   }
   need-=l-along;from=to;to=nodes[++i]
  }
 }
 function pace(a){
  const r=a.race,{nodes}=leg,f=form[a.id]
  if(r.home)return 0
  if(G.elapsed-leg.start<r.delay&&!G.started)return 0
  // Close racing. Rivals ease off when clear and dig in when dropped, and
  // the elastic lets go near the finish so the last sprint is an honest one.
  const gap=r.left-leg.hero,late=clamp((leg.hero-60)/170,0,1)
  const band=gap>0?min(.26,gap/105):-min(.42,-gap/95)
  let v=(r.pace+r.push)*(1+band*(.25+.75*late))
  if(gap<-70)v=min(v,max(9,abs(player.v)*.8))
  if(wanted.level)v+=1.5
  let length=dist(a,nodes[r.i])
  for(let i=r.i;i<nodes.length-1&&length<85;i++){
   const back=i?nodes[i-1]:a,bend=abs(wrap(angle(nodes[i],nodes[i+1])-angle(i===r.i?a:back,nodes[i])))
   if(bend>.16){
    const apex=max(6.2,sqrt(f.corner*(4.6/max(.12,1-cos(min(bend,1.7)/2))-1)))
    // Carry braking into turn-in on dry pavement. The tyre and
    // obstacle limits in raceRide still apply throughout the bend.
    const braking=G.weather===2?8.5:10.1
    v=min(v,sqrt(apex*apex+2*braking*max(0,length-2)))
   }
   length+=dist(nodes[i],nodes[i+1])
  }
  if(r.left<34)v=min(v,sqrt(26+2*7*max(0,r.left-9)))
  return v
 }
 const racing=a=>!!leg&&!leg.closed&&!over&&!!a.race
 // Put back on the road behind the player: rejoin the line from here.
 function rejoin(a){if(a.race)Object.assign(a.race,{i:leg?hero.i:0,pass:null,x:null,z:null})}
 function arrive(){
  if(!leg?.meet.arrived||leg.closed||leg.arrivals.includes('you'))return null
  leg.arrivals.push('you')
  const extra=leg.meet.wheelie?wheelieBonus:0
  const place=leg.arrivals.length,base=(PLACE[place-1]||40)+leg.meet.brief.reward+extra
  const pay=Math.round(base*multiplier())
  earn(base)
  // Whoever is still on the road is paid for the order they are in.
  squad.filter(a=>a.race&&!a.race.home).sort((x,y)=>x.race.left-y.race.left).forEach((a,i)=>{
   const p=place+i;tally[a.id]+=PLACE[p]||40
  })
  leg.closed=true
  const hot=hunted(),banked=bank('Stage',hot?.5:1)
  if(stage>=STAGES)finale=true
  return {place,pay,bonus:extra*multiplier(),banked,hot,last:stage>=STAGES}
 }
 function standings(){
  return [{name:'You',you:true,score:Math.round(G.rep),color:'#ddff30'},...squad.map(a=>({name:a.who.name,score:Math.round(tally[a.id]),color:a.who.color}))]
   .sort((a,b)=>b.score-a.score)
 }
 // The order on the road, with gaps to the riders either side.
 function order(){
  if(!leg)return []
  const rows=squad.filter(a=>a.race).map(a=>({name:a.who.name,color:a.who.color,left:a.race.home?-1e3+leg.arrivals.indexOf(a.id):a.race.left}))
  const done=leg.arrivals.indexOf('you')
  // Use the same close-pass tolerance as the position badge.
  rows.sort((a,b)=>a.left-b.left)
  rows.splice(position()-1,0,{name:'You',you:true,color:'#ddff30',left:done>=0?-1e3+done:leg.hero})
  return rows.map(r=>({...r,gap:r.left<-500?null:r.left-leg.hero}))
 }
 // Event rewards refill 50% faster. Remember the activity long enough
 // to read, even for a one-frame landing or pass.
 function charge(n,source='Sprint'){
  if(G.tt||G.crashTimer||G.boost>=1)return
  G.boost=min(1,G.boost+n*1.5)
  G.chargeSource=source;G.chargeUntil=G.elapsed+1.15
 }
 function boost(dt,want){
  const p=player,ok=want&&!G.crashTimer&&!p.air&&p.v>12&&p.donut<.05&&(G.boosting?G.boost>0:G.boost>.12)
  if(ok&&!G.boosting)tone(180,.35,.09,0,2.6)
  G.boosting=ok
  G.refilling=!G.keys.ShiftLeft&&!G.keys.ShiftRight&&!ok&&!G.crashTimer&&!p.air&&p.v>4&&G.boost<1
  if(G.refilling)G.boost=min(1,G.boost+dt*.06)
  if(ok)G.boost=max(0,G.boost-dt*.30)
  G.rush=damp(G.rush||0,ok?1:0,ok?6:3,dt)
 }
 function finish(won){over={won};return over}
 return {reset,begin,step,rejoin,aim,pace,racing,arrive,earn,bank,drop,position,order,standings,charge,boost,multiplier,finish,
  startFinale(){finale=true},get stage(){return stage},get leg(){return leg},get finale(){return finale},get over(){return over},tallyFor:i=>tally[i]}
}
