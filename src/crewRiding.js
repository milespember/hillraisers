// How Jax, Nova, Ace and Marz ride: formation, traffic, getting unstuck.
import {feetText} from './units.js'
import {RADAR} from './heat.js'
import {inTheWay as trackClearance} from './features/cablecar/clear.ts'
import {riders} from './channel.js'
import {crewRecovery,resetBackout,vulnerable} from './crewRecovery.js'
import {makeMotor} from './motors.js'
import {pi,sin,cos,sqrt,abs,min,max,floor,hypot,atan2,clamp,mix,sm,damp,dist,angle,wrap} from './maths.js'
import {G,player,speedLimit} from './game.js'

import {riderDrive} from './driving.js'
import {planner} from './hunter.js'
import {rail} from './bodywork.js'

export function createCrewRiding({ctx,T,empty,mesh,nearbyRoads,world,other,route,deckProjection,nextDeck,surface,nearest,
 closestNode,sampleHeight,ground,heightOf,on,insideLot,streetName,squad,cops,returning,rng,
 rampHeight,wanted,arrest,relativeSide,inCamera,hunting,warning,race}){
function actor(type,id){
 const root=new T.Group(),body=new T.Group();G.scene.add(root);root.add(body);
 const motor=makeMotor(body,type,id);
 const a={type,id,root,body,motor,long:type==='cop'?2.575:1,v:0,x:0,z:0,yaw:0,rate:0};
 if(type!=='cop'){
  a.shade=mesh(new T.PlaneGeometry(type==='crew'?1.22:1.94,2.95,2,4).rotateX(-pi/2),G.shadowMat,root,false);
  a.shade.name='Tyre contact';
 }
 return a
}
function showActor(a){
 const {x,z,yaw,root}=a,dx=sin(yaw),dz=-cos(yaw),s=a.type==='cop'?1.53:a.type==='crew'?.746:.655;
 // Sample across both axles. A quad or patrol car has four contact
 // patches, even where a side street crosses a steep hill.
 const half=a.type==='cop'?.82:a.type==='atv'?.478:0;
 const contactAt=(d,u)=>sampleHeight(x+dx*d-dz*u,z+dz*d+dx*u,a.deck);
 const fl=contactAt(s,-half),bl=contactAt(-s,-half);
 const fr=half?contactAt(s,half):fl,br=half?contactAt(-s,half):bl;
 const pitch=Math.atan(clamp((fl+fr-bl-br)/(4*s),-.52,.52));
 const roll=half?Math.atan(clamp((fr+br-fl-bl)/(4*half),-.31,.31)):0;
 const height=(fl+fr+bl+br)*.25;
 const dt=clamp(G.clock-(a.lastClock??G.clock),0,.1),travel=min(dt*42,hypot(root.position.x-x,root.position.z-z));
 root.position.set(x,height+.004,z);
 root.rotation.set(pitch,-yaw,roll,'YXZ');
 if(a.shade){
  const g=a.shade.geometry.attributes.position;
  for(let i=0;i<g.count;i++){
   const u=g.getX(i),v=g.getZ(i);
   const offset=contactAt(-v,u)-height+v*sin(pitch)-u*sin(roll)*cos(pitch);
   g.setY(i,offset+.022)
  }
  g.needsUpdate=true
 }
 a.motor.update(a,G.clock,dt,ctx.night||0,travel);a.lastClock=G.clock
}
const crewTraffic=[];
function sendCrew(){
 crewTraffic.length=0;
 for(let a of squad){
  if(!a.root.visible)continue;
  const w=a.traffic??={id:-110-a.id,kind:'crew',len:a.type==='crew'?2.1:2.18,wide:a.type==='crew'?.86:1.36};
  crewTraffic.push(w);
  w.x=a.x;w.z=a.z;w.y=heightOf(a);w.yaw=pi-a.yaw;w.speed=G.started||G.mode==='tour'?a.v:0;w.brake=a.motor.braking;w.pitch=a.body.rotation.x
 }
 ctx.crewTraffic=crewTraffic
}
function formationPoint(q,heading,d,lateral,radius){
 let s=q.s,dir=cos(heading-s.yaw)>0?1:-1;
 let u=hypot(q.x-s.x,q.z-s.z)+dir*d;
 const forward=Math.sign(d);
 for(let i=0;u<0||u>s.l;i++){
  if(i>=18)return;
  const n=u<0?s.a:s.b,extra=u<0?-u:u-s.l;
  let next=null,alignment=.52;
  for(const b of n.links){
   if(b===s||!b.main||b.closed||b.plaza)continue;
   const sign=(b.a===n?1:-1)*forward;
   const dot=cos(s.yaw-b.yaw)*dir*sign;
   if(dot>alignment){alignment=dot;next=b}
  }
  if(!next)return;
  s=next;dir=(s.a===n?1:-1)*forward;u=s.a===n?extra:s.l-extra
 }
 const side=clamp(lateral,-s.r+radius+.31,s.r-radius-.31);
 const b=on(s,u,dir*side);
 return {...b,s,dir,side,d:dir>0?u:s.l-u,yaw:s.yaw+(dir<0?pi:0)}
}
// Leave the existing steering and rider spacing alone. Guard the edge
// because the city's physical rail proxies only follow the player.
const edgeRoom=a=>a.type==='atv'?.8:.55
const railTiles=new Map()
function onRails(b,radius){
 if(b.deck)return false
 const i=floor(b.x/256),j=floor(b.z/256),key=i+'/'+j+'/'+radius
 if(!railTiles.has(key))railTiles.set(key,trackClearance(i*256,j*256,1.35+radius))
 return !!railTiles.get(key)?.(b.x,b.z,pi-b.yaw)
}
function crewStart(a,q,rel,lane){
 const radius=a.type==='atv'?.74:.44;
 const side=riders[a.id].side;
 // Keep the line ahead of the player clear. Fall back to a staggered
 // single file on narrow streets or where the kerb is fully parked.
 for(const offset of [0,3.4,-3.4,7,-7,11,-11,16,-16,21,-21,28,-28]){
  const along=rel+offset;
  if(abs(along)<3)continue;
  for(const lateral of [lane,side*1.7,side*.65,0,-side*1.75,side*4.1,-side*4.1]){
   const b=formationPoint(q,player.yaw,along,lateral,radius);
   if(!b||dist(b,player)<3||!b.deck&&world.surface(b.x,b.z)!==0||onRails(b,radius))continue;
   if(ctx.patrolGroups?.some(group=>group.some(u=>dist(u,b)<4.4)))continue;
   if(squad.some(c=>c!==a&&c.root.visible&&dist(c,b)<2.96))continue;
   if(!b.deck&&rampHeight(b.x,b.z)>.04)continue;
   if(![-.72,0,.72].every(d=>{
    const x=b.x+sin(b.yaw)*d,z=b.z-cos(b.yaw)*d;
    const g=world.ground(x,z,b.y);
    return (!b.deck||g.deck)&&abs(g.y-b.y)<.68&&world.free(x,z,b.y,radius)
   }))continue;
   return {...b,slotZ:along,lead:along>0}
  }
 }
}
let orders=null
function resetActors(){
 orders=null
 player.crewTapUntil=0;ctx.crewTraffic=[];
 for(const a of squad)a.root.visible=false;
 if(!hunting()||G.mode==='home')return;
 const q=nearest(player),s=q.s;
 for(const a of squad){
  resetBackout(a);a.motor.reset();a.lastClock=G.clock;
  const lateral=(player.x-q.x)*cos(player.yaw)+(player.z-q.z)*sin(player.yaw)
  const lane=lateral+riders[a.id].side*(a.type==='crew'?2.05:2.42)
  const rel=[3.4,-3.8,6.8,-7.2][a.id]
  const pos=crewStart(a,q,rel,lane);
  // If a junction is completely full, wait off camera for a clear slot.
  Object.assign(a,{contactSide:0},pos||{x:player.x,z:player.z,yaw:player.yaw,deck:player.deck,slotZ:rel,lead:false},
   {v:0,rate:0,accel:0,rolling:false,targetSpeed:0,plan:0,deflect:0,follow:null,rejoinAt:0,pause:0,wait:0,age:0,echo:0,path:[],repath:0,stuck:0,waiting:0,nextLook:0,dodge:0,speedCap:42});
  a.root.visible=!!pos;
  if(pos)showActor(a)
 }
 sendCrew()
}
const parkedUnits=[];
function clearLine(a,p){
 if(!!a.deck!==!!p.deck&&abs(heightOf(a)-heightOf(p))>3&&dist(a,p)<120)return false;
 let n=Math.ceil(dist(a,p)/2);
 for(let i=1;i<n;i++){let t=i/n,x=mix(a.x,p.x,t),z=mix(a.z,p.z,t);if(insideLot(x,z,.74)||ground(x,z)<.5)return false}return true
}
function crewContact(a,x,z,y,yaw){
 const radius=a.type==='atv'?.68:.39;
 const dx=.68*sin(yaw),dz=-.68*cos(yaw);
 for(const end of [1,-1,0]){
  const h=world.collide(x+dx*end,z+dz*end,radius,y);
  if(h.hit)return {h,end}
 }
}
function clearBackout(a,q,reversing){
 const R=a.type==='atv'?.72:.43,prev=heightOf(a)
 const deck=nextDeck(a,q.x,q.z)
 if(!!deck!==!!a.deck)return false
 q.deck=deck
 const y=heightOf(q)
 if(!Number.isFinite(y)||y<.7||abs(y-prev)>.26*dist(a,q)+.18||G.blocks.test(a,q.x,q.z,1.6))return false
 if(!deck&&(!world.settled(q.x,q.z,2,false)||world.within(q.x,q.z,y)||onRails(q,R)))return false
 for(const end of [-.76,0,.68]){
  const x=q.x+sin(q.yaw)*end,z=q.z-cos(q.yaw)*end
  if(!deck&&![0,1,8,9].includes(world.surface(x,z)))return false
  if(deck&&deckProjection(deck,x,z).d> -R)return false
  const hit=world.collide(x,z,R,y)
  if(hit.hit){
   // An already touching front tire may move out of contact, never
   // deeper into it. Rear and middle probes must always be clear.
   if(!reversing||end<=0)return false
   const u=a.x+sin(a.yaw)*end,v=a.z-cos(a.yaw)*end
   const old=world.collide(u,v,R,prev)
   if(!old.hit||hypot(hit.x-x,hit.z-z)>=hypot(old.x-u,old.z-v))return false
  }
  for(const b of [player,...squad,...cops,...returning]){
   if(b===a||b!==player&&!b.root.visible||abs(y-(b===player?b.y:b.root.position.y))>2.25)continue
   const dx=x-b.x,dz=z-b.z,fx=sin(b.yaw),fz=-cos(b.yaw)
   const along=dx*fx+dz*fz,across=dz*fx-dx*fz
   const l=b.type==='cop'?2.65:1.12,w=b.type==='cop'?1.1:b.type==='atv'?.74:.5
   if(abs(across)<w+R+.14&&along> -l-R-.25&&along<l+R+.25+max(0,b.v)*.36)return false
  }
 }
 return true
}
const backout=crewRecovery(clearBackout,nearest)
// Sprint riders use the same traffic scan and checked reverse as the pack.
// Keep the race line unless braking distance or the swept path says otherwise.
const lines=planner({world,nearest,barrier:(u,x,z)=>G.blocks.test(u,x,z,1.6),
 others:u=>squad.filter(b=>b!==u&&b.root.visible).concat(cops),size:.73,edge:.55,lockout:.3,spacing:1.15})
function raceRide(a,dt,goal,limit){
 if(backout(a,goal,dt,limit>1)){a.plan=0;a.rolling=false;a.targetSpeed=a.v;return}
 a.y=heightOf(a)
 const grip=G.weather===2?9.4:12.6
 if(a.exitFor>0){
  goal={x:a.x+sin(a.exitYaw)*4,z:a.z-cos(a.exitYaw)*4}
  limit=min(limit,4)
 }
 a.plan=(a.plan||0)-dt
 if(a.plan<=0){
  const prior=a.curve
  lines.plan(a,goal,grip)
  const clear=!a.frontHit&&a.cap>=60&&a.v>10&&!a.exitFor
  // Let a straight run settle. Recheck a developing bend or hazard sooner.
  a.plan=clear&&abs(a.curve)<.006?.12:.055
  if(clear&&abs(a.curve)<.002&&abs(prior)<.002)a.curve=0
 }
 const curve=a.curve,turnLimit=sqrt(grip/max(.0012,abs(curve)))
 // Only relax a straight-line warning if the chosen arc clears the obstacle.
 const avoiding=a.frontHit&&a.cap>=60&&abs(curve)>.01&&!vulnerable(a.frontHit)
 const target=min(limit,a.cap,turnLimit,avoiding?max(a.speedCap,10):a.speedCap)
 const emergency=target<a.v-2&&(a.frontHit||a.cap<60)
 const roll=!a.frontHit&&a.cap>=60&&target===limit&&turnLimit>a.v&&a.speedCap>a.v
 a.accel=riderDrive(a,target,roll,max(3.2,(10.6-a.v*.17)*a.who.pace),emergency?20:12)
 a.v=max(0,a.v+a.accel*dt)
 a.rate=damp(a.rate,clamp(a.v*curve,-2.6,2.6),12,dt)
 // Keep each move shorter than a tyre probe even on a slow frame.
 const steps=Math.max(1,Math.ceil(a.v*dt/.55)),step=dt/steps
 for(let i=0;i<steps;i++){
  const yaw=a.yaw+a.rate*step,fx=sin(yaw),fz=-cos(yaw)
  let x=a.x+fx*a.v*step,z=a.z+fz*a.v*step,deck=nextDeck(a,x,z)
  const held=deck&&rail(deckProjection,deck,a,x,z,edgeRoom(a))
  if(held){x=held.x;z=held.z;deck=nextDeck(a,x,z);a.plan=0}
  const h=sampleHeight(x,z,deck)
  if(G.blocks.test(a,x,z,1.6)||h<.7||abs(h-a.y)>1.6){
   a.v=0;a.stuck+=dt;a.plan=0;return
  }
  const contact=crewContact(a,x,z,h,yaw)
  if(contact){
   // Scrub normal speed, keep a glancing slide only if the whole bike
   // fits. A square hit brakes to a stop and the rider can paddle back.
   const {h:o,end}=contact,into=max(0,-fx*o.nx-fz*o.nz)
   const tx=x+o.nx*into*a.v*step,tz=z+o.nz*into*a.v*step
   const turn=Math.sign((fx*o.nz-fz*o.nx)*(end||1))||a.who.side
   const safe=a.yaw+turn*dt*1.5
   if(into<.6&&!vulnerable(o.hit)&&!G.blocks.test(a,tx,tz,1.6)&&!crewContact(a,tx,tz,h,safe)){
    a.x=tx;a.z=tz;a.deck=nextDeck(a,tx,tz);a.yaw=safe;a.v*=.86*(1-into)
   }else a.v=0
   a.accel=0;a.rate=0;a.plan=a.nextLook=0;a.stuck+=dt;a.loft=0
   return
  }
  a.x=x;a.z=z;a.y=h;a.deck=deck;a.yaw=yaw
 }
 a.stuck=a.v<.5&&limit>1?a.stuck+dt:max(0,a.stuck-dt*2)
}
function rideWithCrew(a,dt,goal,limit,formation){
 let d=dist(a,goal);a.repath-=dt;
 if(a.repath<=0){
  a.repath=.36+rng()*.29;
  a.path=(d<120&&clearLine(a,goal)||nearest(a).s===nearest(goal).s)?[]:route(closestNode(a),closestNode(goal));
  while(a.path.length>1&&dist(a,a.path[1])<dist(a,a.path[0])+dist(a.path[0],a.path[1])*.94&&clearLine(a,a.path[1]))a.path.shift();
  if(a.path.length&&dist(a.path.at(-1),goal)>1&&a.path.length>1&&nearest(goal).s===a.path.at(-2).links.find(s=>other(s,a.path.at(-2))===a.path.at(-1)))a.path.pop()
 }
 while(a.path.length&&dist(a,a.path[0])<4.3)a.path.shift();
 const t=a.path[0]||goal,speed=abs(player.v)
 let delta=wrap(angle(a,t)-a.yaw),target=min(limit,d*1.3+speed*.68)
 // Track a moving slot by its signed error. Steering looks farther along
 // the road, so overtaking the slot never commands an instant U-turn.
 if(formation&&!a.path.length&&d<48){
  const fx=sin(goal.yaw),fz=-cos(goal.yaw),dx=goal.x-a.x,dz=goal.z-a.z
  const ahead=dx*fx+dz*fz,across=dz*fx-dx*fz
  const lead=3.4+speed*.47
  const yaw=goal.yaw+atan2(across,lead+max(0,ahead)*.58)
  delta=wrap(yaw-a.yaw)
  // Allow the pack to stretch slightly instead of matching every lift.
  const error=speed>9?Math.sign(ahead)*max(0,abs(ahead)-.75):ahead
  target=clamp(speed+error*1.08+clamp(player.ax||0,-6,7)*.16,0,limit)
  if(speed<1&&d<1.15)target=0
  if(abs(delta)>1.45&&d>5)target=max(target,3)
 }else if(a.circle)target=min(limit,d*1.8+1.2)
 else if(a.peel)target=min(limit,d*1.4+2)
 else if(d<1&&speed<1)delta=wrap(player.yaw-a.yaw)
 if(G.crashTimer||limit<=0){
  if(a.backout)a.v=0
  resetBackout(a)
 }else if(backout(a,goal,dt,d>2.4&&(target>1||a.circle||a.stuck>.1))){a.rolling=false;a.targetSpeed=a.v;return}
 if(a.exitFor>0){
  delta=wrap(a.exitYaw-a.yaw)
  target=min(4,max(2,target))
 }
 a.deflect=damp(a.deflect||0,a.dodge,10,dt)
 delta+=a.deflect
 if(!a.circle)target*=1-.79*clamp((abs(delta)-.15)/1.34,0,1)
 target=min(target,a.speedCap)
 const brake=a.speedCap<a.v
 const roll=formation&&!a.path.length&&!a.frontHit&&!brake&&abs(delta)<.12&&target>8
 const accel=riderDrive(a,target,roll,10.8*a.who.pace,brake?22:12,brake?5.2:4.15)
 a.accel=damp(a.accel||0,accel,brake?21:12,dt)
 a.v=clamp(a.v+a.accel*dt,0,speedLimit+7)
 const previousYaw=a.yaw
 const maxTurn=min(a.who.rate,(a.type==='atv'?10.8:13.6)/max(1,a.v))
 const turn=clamp(delta*(a.v>10?4.6:5.6),-maxTurn,maxTurn)
 a.rate=damp(a.rate,turn,11,dt)
 if(a.v<.1&&!a.dodge)a.rate=0
 a.yaw+=a.rate*dt
 let nx=a.x+sin(a.yaw)*a.v*dt,nz=a.z-cos(a.yaw)*a.v*dt;
 let deck=nextDeck(a,nx,nz)
 const held=deck&&rail(deckProjection,deck,a,nx,nz,edgeRoom(a))
 if(held){nx=held.x;nz=held.z;deck=nextDeck(a,nx,nz)}
 const h=sampleHeight(nx,nz,deck);
 {
  const blocked=crewContact(a,nx,nz,h,a.yaw);
  if(blocked){
   const {h:hit,end}=blocked;
   a.v=0;a.accel=0;a.speedCap=0;a.stuck=(a.stuck||0)+dt;
   const turn=(hit.nx*cos(previousYaw)+hit.nz*sin(previousYaw)>0?1:-1)*(end||1);
   const safe=previousYaw+dt*damp(a.rate,turn*1.8,14,dt);
   a.yaw=crewContact(a,a.x,a.z,heightOf(a),safe)?previousYaw:safe;
   a.rate=wrap(a.yaw-previousYaw)/dt;
   return
  }
 }
 if(!G.blocks.test(a,nx,nz,1.6)&&!world.within(nx,nz,h)&&h>.7&&abs(h-heightOf(a))<1.6){a.deck=deck;a.x=nx;a.z=nz;a.stuck=0}
 else{a.v*=.5;a.stuck=(a.stuck||0)+dt}
}
function leaveRoom(a,b,dt){
 if(a===b||b!==player&&!b.root.visible)return;
 // After a fall, steer clear of the sliding rider. The contact solver
 // separately keeps the bike solid as it spins away.
 const rider=b===player,fall=rider&&G.downed,center=fall?.eye||b
 const dx=a.x-center.x,dz=a.z-center.z
 if(dx*dx+dz*dz>225)return
 if(abs(a.root.position.y-(rider?center.y:b.root.position.y))>2.4)return
 const yaw=fall?fall.heading:b.yaw
 const patrol=b.type==='cop',x=cos(yaw),z=sin(yaw),left=dx*x+dz*z,along=dx*z-dz*x
 const rel=a.yaw-yaw,s=abs(sin(rel)),c=abs(cos(rel))
 const half=a.type==='atv'?.69:.41
 const riderSpace=fall ? .98 : rider ? .38+abs(player.lean)*.68 : 0
 const wide=(patrol?1.06:b.type==='atv'?.69:.41)+half*c+1.04*s+.11+riderSpace
 const long=(patrol?2.62:1.06)+half*s+1.04*c+.13
 const gap=wide-abs(left),end=long-abs(along)
 if(gap<=0)return
 // Give a passing rider room until the rear wheel clears, too. Taper
 // the correction instead of bouncing between the racing line and a
 // hard contact every time the handlebars start to overlap.
 const closing=max(0,Math.sign(along)*(b.v-a.v*cos(rel)))
 const passing=rider&&(fall||cos(rel)>.65)&&abs(a.v)>2&&abs(left)>.35
 const lead=passing?sm(clamp((end+1+closing*.47)/(1+closing*.47),0,1)):
  end>0?0:clamp(1+end/max(.01,closing*.47),0,1)
 if(lead<=0)return
 const rate=passing?min(gap*9,abs(a.v)*.22,4.6):4.6
 const side=(left<0?-1:1)*min(gap,dt*rate*lead)
 const u=a.x+side*x,v=a.z+side*z;
 if(a.deck&&rail(deckProjection,a.deck,a,u,v,edgeRoom(a)))return
 if(!G.blocks.test(a,u,v,1.6)&&!world.within(u,v,heightOf(a))&&abs(sampleHeight(u,v,a.deck)-heightOf(a))<.55&&
    !crewContact(a,u,v,heightOf(a),a.yaw)){
  a.x=u;a.z=v;
 }
}
function crewBranch(a){
 if(player.deck||nearest(player).s.fw)return null;
 const choices=[];
 for(const s of nearbyRoads(player.x,player.z,88)){
  const n=s.a,d=dist(a,n);
  if(!s.main||n.links.length<3||d<6||d>72||cos(angle(a,n)-player.yaw)<.79)continue;
  for(const b of n.links){
   const dir=b.a===n?1:-1;
   if(b.bridge||b.fw||b.e.tunnel||b.r<2.4||!b.e.name||b.flow&&dir<0||b.l<12)continue;
   const turn=wrap(angle(n,other(b,n))-player.yaw)
   if(abs(turn)<.6||abs(turn)>2.2)continue
   const length=min(34,b.l-1);
   choices.push({name:streetName(b.n),corner:n,exit:on(b,dir>0?length:b.l-length,dir*1.25),cost:d+12*abs(turn)})
  }
 }
 return choices.sort((a,b)=>a.cost-b.cost)[0]||null
}
function crewSituation(){
 const {heat,level,searching,hiddenTime,duration}=wanted
 const lane=nearest(player),road=lane.s;
 const unit=cops.length?cops.reduce((a,b)=>dist(a,player)<dist(b,player)?a:b):null
 const side=unit?relativeSide(unit):null,gap=unit?dist(player,unit):Infinity
 const location=unit?streetName(nearest(searching&&G.lastSeen?G.lastSeen:unit).s.n):streetName(road.n)
 const summary=unit?(searching?'Last seen · '+location:location+' · '+feetText(gap)+' '+side):
   wanted.active?'Responding near '+location:heat>=RADAR?'Heat '+Math.floor(heat)+'% · Ride clean to lose heat':'No patrol assigned'
 return {lane,road,dispatch:wanted.active,responding:wanted.active&&!wanted.engaged,street:streetName(road.n),t:G.elapsed,cops,meet:G.meet,pin:G.pin,crash:!!G.crashTimer,carHit:G.crashTimer>0&&G.carHit,block:G.blocks.approach(player),
  threat:cops.length&&!searching?warning():null,summary,location,gap,side,level,heat,visible:!!unit?.seen,detained:arrest.held>.15,spinning:player.donut>.1,left:duration-hiddenTime,
  searching,wheel:G.wheelTime,landing:G.crewAir,blocked:G.blockTime,bus:false}
}
function scanCrew(a){
 const side=a.who.side,R=a.type==='atv'?.67:.41,fx=sin(a.yaw),fz=-cos(a.yaw),y=heightOf(a)
 const range=clamp(a.v*.87+a.who.space+2,4.5,23)
 a.speedCap=42;a.dodge=0;a.frontHit=null
 const look=(d,l)=>world.collide(a.x+fx*d-fz*l,a.z+fz*d+fx*l,R,y).hit
 for(let d=1.32;d<range;d+=1.54){
  const hit=look(d,0)
  if(!hit)continue
  a.frontHit=hit
  const person=vulnerable(hit)
  const clearance=max(0,d-1.48-a.who.space*.52)
  a.speedCap=min(32,sqrt(12*clearance),clearance*1.5)
  // For a tree or post close to the front tire, turn toward the
  // carriageway at walking speed instead of waiting for it to move.
  if(d<1.5&&['tree','pole','sign','wall','post','lamp'].includes(hit.kind)){
   const lane=nearest(a)
   const toward=(lane.x-a.x)*(-fz)+(lane.z-a.z)*fx>0?1:-1
   if(!look(.8,toward*.9)&&!look(1,toward*1.6)){
    a.dodge=toward*1.42;a.speedCap=a.waiting>.2?1.4:0
   }
  }else if(!person&&d>1.5){
   for(const l of [-side*2.34,side*2.34]){
    const x=a.x+fx*d-fz*l,z=a.z+fz*d+fx*l
    const q=a.deck?deckProjection(a.deck,x,z):surface(x,z)
    if(q.d> -R-.15||look(1.5,l*.4)||look(d,l)||look(d+2.4,l)||abs(heightOf(a)-sampleHeight(x,z,a.deck))>max(.8,d*.18))continue;
    a.dodge=clamp(l/max(3.6,d),-.55,.55);a.speedCap=max(a.speedCap,min(a.v+2,d*1.56));break
   }
  }
  break
 }
}
function planCrew(dt){
 const s=crewSituation(),speed=abs(player.v),road=s.road
 if(!player.deck&&G.elapsed>G.busScan){
  G.busScan=G.elapsed+.44
  s.bus=(ctx.traffic?.cars||empty).some(b=>(b.duty||b.kind==='bus'||b.len>10)&&dist(b,player)<29&&abs((b.y??player.y)-player.y)<4&&cos(angle(player,b)-player.yaw)>.75)
 }
 // Process live warnings before optional crew chatter.
 s.dt=dt;G.scanner.update(s);G.radio.status(s)
 G.life.update(s,dt);G.crewAir=0
 const group=G.life.ride,together=group.order==='pack'
 const lateral=(player.x-s.lane.x)*cos(player.yaw)+(player.z-s.lane.z)*sin(player.yaw)
 const bends=abs(player.lean)>.44||abs(cos(road.yaw-player.yaw))<.82
 const canGather=!G.pin&&!s.dispatch&&!player.deck&&!cops.length
 const atMeet=canGather&&dist(G.meet,player)<24
 const area=ctx.takeover
 const ring=canGather&&area&&dist(area,player)<22
 const spinning=canGather&&!ring&&player.donut>.34&&road.r>5
 const tight=road.r<2.95||s.block
 const heading=spinning?road.yaw:player.yaw
 if(group.order==='flow'&&!s.crash&&!s.cops.length&&!ring&&!spinning&&!tight&&!bends&&speed>5){
  group.rotationTime+=dt
 }
 const swap=sm(clamp(.5-cos(group.rotationTime*.126)*1.15,0,1))
 const moves=[]
 const exchanging=!together&&!s.cops.length&&!tight&&!bends&&swap>0&&swap<1
 for(const a of squad){
  const id=a.id,who=a.who,d=dist(a,player)
  a.age+=dt
  if(!a.root.visible){
   if(a.age<.55||G.keys.KeyB)continue;
   a.age=0;
   const pos=crewStart(a,nearest(player),-20-id*3.3,who.side*1.5);
   if(!pos||inCamera(pos))continue;
   Object.assign(a,pos,{contactSide:0,v:speed*.8,plan:0});a.root.visible=true;showActor(a);continue
  }
  // A rival races his own line to the ring. He is not in formation, and he
  // only gets put back on the road if he is stuck out of sight.
  const rival=race().racing(a)&&!a.peel&&!G.pin&&!a.race.home&&!(ring&&dist(G.meet,a)<24)
  // Off-camera recovery uses the same validated road and free-space
  // checks as the starting grid, even on bridges and short links.
  if(!a.backout&&!a.peel&&!ring&&!spinning&&d>35&&(rival?(a.stuck>1.1||a.waiting>2.4||a.race.left-race().leg.hero>85||d>230):d>84||a.stuck>.78||a.waiting>1.25)&&
     !G.keys.KeyB&&G.elapsed>=(a.rejoinAt||0)&&!inCamera(a)){
   a.rejoinAt=G.elapsed+.55
   const pos=crewStart(a,s.lane,-11-id*2.8,lateral+who.side*1.85)
   if(pos&&dist(pos,player)>7&&!inCamera(pos)&&![...cops,...returning].some(b=>dist(b,pos)<5)){
    Object.assign(a,pos,{contactSide:0,v:speed*.96,rate:0,accel:0,stuck:0,waiting:0,nextLook:0,path:[],repath:0,
     dodge:0,deflect:0,follow:null,returningToPack:true})
    resetBackout(a);a.motor.reset();showActor(a);a.plan=0;race().rejoin(a)
   }
  }
  // Two outriders flank the sightline. Leave a larger stagger between
  // quads, tightening the formation gradually under braking or on bends.
  // The quads trade the forward and sweep positions along their own
  // flanks. Give a passing quad a separate line from the bike beside it.
  let slot=[6.5+1.35*sin(G.clock*.48),mix(14.6,-5.5,swap),9.7+1.75*cos(G.clock*.38),mix(-5.5,14.6,swap)][id]
  if(together)slot=[5,11.8,7.7,-3.9][id]
  if(s.cops.length)slot=[6.4,12.8,9.2,-5.2][id]
  if(bends)slot=[3.7,-4.5,7.6,-8.5][id]
  if(atMeet&&G.meet.gate)slot=[4.3,-4.8,7.5,-8.7][id]
  if(tight)slot=[7,-4,11.5,-8.5][id]
  if(a.peel?.scout)slot=24
  a.slotZ=damp(a.slotZ??slot,slot,1.95,dt)
  const offset=who.side*(tight?1.05:together?1.75:a.type==='crew'?(exchanging?1.66:2.18):(exchanging?3.38:2.48))
  const t=G.clock*(spinning?.84:1.03)+id*pi/2
  const radius=id===3?7.9:id===1?8.4:6.7,center=ring?area:player
  const post=ring&&area.posts[id]&&!a.peel?area.posts[id]:null
  let target=ring||spinning?{x:center.x+sin(t)*radius,z:center.z+cos(t)*radius}:
   {x:player.x+cos(heading)*offset+sin(heading)*a.slotZ,z:player.z+sin(heading)*offset-cos(heading)*a.slotZ}
  if(post){
   const current=atan2(a.x-center.x,a.z-center.z)
   const turn=wrap(atan2(post.x-center.x,post.z-center.z)-current)
   // Go round the outside to reach the far arm, leaving the stunt line open.
   const arc=current+clamp(turn,-.72,.72)
   target=abs(turn)>.72?{x:center.x+sin(arc)*9,z:center.z+cos(arc)*9}:{...post}
  }else if(ring){
   // Chase a point just ahead on the perimeter. A fixed phase would make
   // late arrivals cut straight through the rider to reach the far side.
   const arc=atan2(a.x-center.x,a.z-center.z)+.64
   target={x:center.x+sin(arc)*radius,z:center.z+cos(arc)*radius}
  }
  a.state=s.crash?'Waiting':post?'Holding entrance':ring||spinning?'Circling':a.returningToPack?'Rejoining':
   d>31?'Catching up':abs(a.slotZ)<3?'Alongside':a.slotZ>0?'Leading':a.type==='atv'?'On sweep':'Following'
  target.deck=player.deck
  if(a.peel){
   if(a.peel.scout)a.state='Scouting'
   else{
    if(dist(a,a.peel.corner)<5)a.peel.turned=true
    target=a.peel.turned?a.peel.exit:a.peel.corner
    a.state='Split off'
    if(dist(a,a.peel.exit)<3){a.peel=null;a.returningToPack=true;a.repath=0}
   }
  }else if(rival){
   target=race().aim(a,max(.35,(nearest(a).s?.r||3)-2.15),dt)
   a.state=a.race.left<race().leg.hero?'Ahead':'Chasing'
  }else if(!ring&&!spinning){
   const margin=a.type==='atv'?1.58:1.27
   const width=max(.35,road.r-margin)
   // Anticipate curves using the road graph. Translate a whole pair
   // inward near parked cars instead of aiming both at the same kerb.
   const center=clamp(lateral,-max(0,width-abs(offset)),max(0,width-abs(offset)))
   const aligned=abs(cos(road.yaw-heading))>.88
   // Let the outriders show the turn before the player reaches it.
   // Behind the bike, or during an evasive move, follow the rider as usual.
   const lead=!s.crash&&!s.dispatch&&!a.peel&&!G.missed&&a.slotZ>1&&
    G.guide.lead(player,a.slotZ,center+offset,margin)
   const line=lead||aligned&&!s.crash&&formationPoint(s.lane,heading,a.slotZ,center+offset,margin-.31)
   if(line)target=line
   else target.yaw=heading
   const prev=a.follow
   if(prev&&dist(prev,target)<7){
    const k=1-Math.exp(-dt*7.5)
    target.x=mix(prev.x+sin(prev.yaw)*speed*dt,target.x,k)
    target.z=mix(prev.z-cos(prev.yaw)*speed*dt,target.z,k)
    target.yaw=prev.yaw+wrap(target.yaw-prev.yaw)*k
   }
   a.follow=target
  }
  if(world.within(target.x,target.z,heightOf(a))||heightOf(target)<1)target=ring?{x:a.x,z:a.z,deck:a.deck}:player
  a.nextLook-=dt
  if(a.nextLook<=0){scanCrew(a);a.nextLook=.105+id*.011}
  if(rival){a.path=[];a.repath=0}
  a.circle=!rival&&!!((ring&&!post)||spinning)
  const postLimit=post?clamp((dist(a,post)-.9)*1.5,0,11):0
  const formation=!post&&!a.circle&&!a.peel&&!rival&&target!==player&&!s.crash
  if(!formation)a.follow=null
  const limit=post?postLimit:rival?race().pace(a):a.circle?9:min(speedLimit+7,speed+(a.peel||d>19?13:8))
  a.driveGoal=target
  if(s.crash&&!rival){
   // Brake straight, never send a lead rider back through the fallen bike.
   a.path=[];a.repath=0;a.circle=false;a.loft=0
   a.speedCap=0;a.dodge=0
   const ahead={x:a.x+sin(a.yaw)*4,z:a.z-cos(a.yaw)*4,deck:a.deck}
   a.driveGoal=ahead; moves.push(step=>rideWithCrew(a,step,ahead,0,false))
  }else if(rival)moves.push(step=>raceRide(a,step,target,limit))
  else moves.push(step=>rideWithCrew(a,step,target,limit,formation))
 }
 return {s,moves}
}
// Steering targets and radio decisions can be shared for four ticks. The
// actual bikes must move alongside the player and patrols on EVERY tick.
function moveCrew(dt){
 const last=orders?.s,age=last?G.elapsed-last.t:0
 if(!last||age<0||age>=1/30-1e-8||last.crash!==!!G.crashTimer||last.meet!==G.meet||
    last.dispatch!==wanted.active||last.pin!==G.pin){
  orders=planCrew(age>0?min(age,.05):dt)
 }
 for(const move of orders.moves)move(dt)
 for(const a of squad)if(a.root.visible){
  leaveRoom(a,player,dt)
  for(const b of squad)if(b.id<a.id)leaveRoom(a,b,dt)
  for(const unit of cops)leaveRoom(a,unit,dt)
  for(const unit of returning)leaveRoom(a,unit,dt)
 }
}
// Sample the final, separated positions. Collision corrections are part
// of this tick's travel, never a second move between rendered frames.
function poseCrew(dt){
 const {s}=orders,speed=abs(player.v)
 for(const a of squad)if(a.root.visible){
  const d=dist(a,player)
  a.waiting=!a.backout&&a.speedCap<3.5?a.waiting+dt:0
  if(!s.crash&&a.waiting>.2)a.state='Yielding'
  G.life.lift(a,s,dt)
  if(a.loft>.12)a.state='Wheelie'
  a.glance=damp(a.glance,d<6&&speed<16?clamp(-wrap(angle(a,player)-a.yaw),-.84,.84):0,5,dt)
  showActor(a)
 }
 sendCrew()
}
return {actor,showActor,sendCrew,resetActors,parkedUnits,clearBackout,rideWithCrew,crewBranch,
 crewSituation,scanCrew,moveCrew,poseCrew}
}
