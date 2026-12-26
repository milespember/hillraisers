import {riders} from './channel.js'
const {abs,max}=Math
const pick=list=>list[Math.floor(Math.random()*list.length)]
export function crewLife(ctx){
 const {radio,read,save,dist,squad,player:p}=ctx
 let memory
 try{memory=JSON.parse(read('crewStats','null'))}catch{}
 if(!memory||memory.version!==1)memory={version:1,shows:0}
 const remember=()=>save('crewStats',JSON.stringify(memory))
 let ride,previous,quiet,scoutAt,watch,horn=0
 let chatAfter
 let gapFor,gapAt,waitingFor,propsAt,reaction,lastSync,synced,contactAt
 function reset(){
  ride={rotationTime:0,title:'Channel 07',order:'flow',until:0,split:null}
  chatAfter=8
  previous={air:0,wheel:0,spin:false,crash:false,heat:0,road:false}
  gapFor=gapAt=propsAt=synced=contactAt=0;lastSync=-20;reaction=waitingFor=null
  quiet=3;scoutAt=35+Math.random()*24;watch=0;horn=0
  for(const a of squad){
   a.who=riders[a.id];a.nearby=true;a.rejoinAt=0;a.accel=a.deflect=0;a.follow=null;a.nextTrick=undefined;a.stuck=0;a.circle=false
   Object.assign(a,{state:a.who.role,loft:0,freeAt:1+a.id+Math.random()*3,peel:null,blocked:0,waiting:0,glance:0,
    dodge:0,nextLook:0,returningToPack:false})
  }
 }
 // Give optional chatter some space after the mic closes. Commands,
 // replies, danger calls and live dispatch do not wait on this timer.
 function canChat(t){return t>=quiet&&t>=chatAfter&&!radio.active}
 function explain(t,name,detail='',answer=null){
  quiet=t+5.5
  radio.cue(name,detail,answer)
 }
 function fold(){
  ride.split=null
  for(const a of squad){
   a.lead=false;a.repath=0
   if(a.peel)a.returningToPack=true
   a.peel=null
  }
 }
 function command(n,s){
  if(![1,3,4].includes(n))return
  const {t,cops,street}=s
  if(n!==1&&(s.dispatch||cops.length||s.crash))return
  if(n===3&&(p.deck||s.road.fw)){ctx.message('Call a sideshow on a city street');return}
  fold()
  scoutAt=t+35+Math.random()*24
  if(n===1){
   ride.order='pack';ride.until=t+18
   quiet=t+3;if(!s.dispatch&&!cops.length)radio.cue('group',street)
  }else if(n===3){
   const destination=ctx.sideshow()
   ride.order='show';ride.until=Infinity
   quiet=t+3;radio.cue('party',destination,'turnTogether')
  }else if(n===4)split(s)
 }
 function split(s){
  const a=pick([squad[2],squad[3]])
  const route=ctx.branch(a)
  a.peel=route||{scout:true}
  a.repath=0;a.lead=false
  ride.split=a.id;ride.order='split';ride.until=s.t+(route?7:5)
  if(route)explain(s.t,a.id===2?'scoutAce':'scoutMarz',route.name+' · Rejoining soon','sweep')
  else explain(s.t,'sweep',a.who.name+' scouting ahead · '+s.street)
 }
 function stunt(name,t,detail=''){
  const special=name==='longWheel'||name==='circleDone'||name==='close'
  if(!ride||t<propsAt||reaction?.special&&!special)return
  reaction={name,detail,expires:t+2.55,special}
 }
 function together(s,dt){
  const t=s.t,fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw)
  let near=0,rear=0,furthest=0,partner=null
  for(const a of squad){
   const d=dist(a,p),here=a.root.visible&&d<23&&abs(a.root.position.y-p.y)<4
   if(here){
    near++
    if(a.type==='crew'&&a.body.rotation.x>.38&&a.v>5&&Math.cos(a.yaw-p.yaw)>.65&&!partner)partner=a
   }else if(!a.peel&&!a.circle&&((a.x-p.x)*fx+(a.z-p.z)*fz< -12||!a.root.visible)){
    rear++;furthest=max(furthest,d)
   }
   a.nearby=here
  }
  ride.near=near
  const normal=!s.dispatch&&!s.crash&&!s.cops.length&&ride.split===null&&!s.block
  const moving=normal&&p.v>6&&p.donut<.1&&!p.air
  gapFor=moving&&(rear>=2||furthest>32)?gapFor+dt:0
  if(waitingFor){
   if(!normal||t>waitingFor.until)waitingFor=null
   else{
    if(!waitingFor.eased&&(p.v<waitingFor.speed-3||ride.order==='pack')){
     waitingFor.eased=true
     if(ride.order==='flow'){
      ride.order='pack';ride.until=t+9
      if(canChat(t)&&near<3){radio.cue('catching');contactAt=t+2.7}
     }
    }
    if(near===4&&t>=contactAt&&!radio.active){
     const bonus=waitingFor.eased
     if(bonus)ctx.bonus('Back together',125)
     if(canChat(t))radio.cue('allHere',bonus?'Back together   +125 rep':'')
     waitingFor=null;quiet=t+4
    }
   }
  }else if(gapFor>.78&&t>gapAt){
   // The formation reacts immediately, even while the scanner is talking.
   waitingFor={until:t+15,speed:p.v};contactAt=t+3.5;gapAt=t+38
  }
  if(waitingFor&&!waitingFor.called&&!waitingFor.eased&&gapFor>2&&canChat(t)){
   radio.cue('gap')
   waitingFor.called=true
  }
  ride.away=!!waitingFor
  synced=moving&&partner&&s.wheel>.36?synced+dt:0
  if(synced>.82&&t-lastSync>14){
   lastSync=t;ctx.bonus('Tandem wheelie',175)
   if(t<propsAt||reaction?.special)radio.award('Tandem wheelie   +175 rep')
   else if(s.wheel>=3)stunt('tandem',t,'Tandem wheelie   +175 rep')
  }
 }
 function update(s,dt){
  const {t,meet,cops,road,street}=s,hot=!!cops.length||s.dispatch
  const d=dist(p,meet)
  if(radio.active)chatAfter=t+(t<60?6:3.5)
  for(const a of squad){
   if(a.returningToPack&&dist(a,p)<15){
    a.returningToPack=false
    if(ride.split===a.id){ride.split=null;ride.order='flow'}
    if(canChat(t)&&!hot&&!waitingFor&&!a.peel&&!reaction){
     if(a.id===2)radio.cue('welcome')
     else if(a.id===3)explain(t,'backInPack')
     else radio.cue('together')
    }
   }
  }
  if(t>ride.until||hot&&ride.split!==null){
   if(ride.split!==null)fold()
   ride.order='flow';ride.until=Infinity
  }
  together(s,dt)
  if(hot||s.crash||(reaction&&t>reaction.expires))reaction=null
  else{
   if(s.landing>.85)stunt('landing',t,s.landing.toFixed(2)+' s in the air')
   if(s.wheel>=5&&previous.wheel<5&&!reaction)stunt('wheel',t)
   if(s.wheel>=10&&previous.wheel<10)stunt('longWheel',t)
   if(p.twist>=4*Math.PI&&!previous.spin)stunt(Math.random()<.5?'circleDone':'spin',t)
   if(reaction&&canChat(t)){
    radio.cue(reaction.name,reaction.detail);quiet=t+3.5;propsAt=t+7;reaction=null
   }
  }
  ride.title=ride.order==='pack'?'Form up':ride.order==='split'?'Split ride':ride.order==='show'?'Sideshow':'Channel 07'
  if(!hot&&s.heat<45&&!s.crash&&!s.pin&&!s.block&&!s.wheel&&!p.air&&p.donut<.1&&abs(p.lean)<.28&&
    ride.order==='flow'&&t>scoutAt&&d>Math.max(85,p.v*5)&&p.v>5&&p.v<22&&
    ride.near>=2&&canChat(t)&&!waitingFor&&!reaction){
   scoutAt=t+45+Math.random()*20
   if(!p.deck&&!road.fw&&Math.random()<.23)split(s)
  }
  const can=canChat(t)&&!hot&&!waitingFor&&!reaction
  if(!hot&&s.crash&&!previous.crash&&radio.last?.id!==4){
   if(s.carHit)explain(t,'carHit',street)
   else if(Math.random()<.88)radio.cue('crash',street)
   else explain(t,'checkIn','Crew waiting · '+street)
  }
  else if(can){
   const bus=s.bus
   if(s.block&&!previous.road)explain(t,'closed','Turn around')
   else if(bus&&t>watch){radio.cue('bus',street);watch=t+26}
   else if(horn>t&&s.blocked>0)explain(t,'horn')
   else if(t>watch&&squad.some(a=>a.waiting>1.6)){explain(t,'traffic',street+' · Wait for the crew');watch=t+17}
  }
  previous={wheel:s.wheel,crash:s.crash,spin:p.twist>=4*Math.PI,road:!!s.block}
 }
 function lift(a,s,dt){
  if(a.type!=='crew')return
  const t=s.t
  const clear=!a.circle&&!a.dodge&&a.speedCap>8&&a.waiting<.01&&a.v>5&&abs(a.rate)<.65&&!s.crash&&!s.cops.length&&!a.peel&&!s.block
  if(!clear){a.loft=0;return}
  a.loft=max(0,a.loft-dt)
  if(s.wheel>.34&&a.id===0&&t>1&&a.freeAt>t&&a.nextTrick===undefined)a.freeAt=t-.01
  if(!a.loft&&t>a.freeAt&&(s.wheel>.34||a.nextTrick<t||a.nextTrick===undefined)){
   a.loft=a.id===0?1.6+Math.random()*1.7:1.1+Math.random()*1.3
   a.freeAt=t+a.loft+2;a.nextTrick=t+(a.id?13:7)+Math.random()*7
  }
 }
 function newMeet(){
  if(!ride)return
  if(ride.order==='show')ride.order='flow'
 }
 function showWon(){
  memory.shows++;remember()
 }
 return {reset,command,canChat,update,stunt,lift,newMeet,showWon,get ride(){return ride},memory,
  honk(t){horn=t+1.5}}
}
