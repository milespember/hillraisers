// The pursuit. One director hands out jobs and a limited number of attacks, so
// the police press from several sides without every car piling in at once.
// Each attack is shown and heard before it lands. The rider can always answer.
import {pi,sin,cos,sqrt,abs,min,max,hypot,clamp,mix,dist,angle,wrap} from './maths.js'
import {G,player} from './game.js'
import {heatRate,canDetain,screens,releaseSpeed} from './pursuit.js'
import {interceptPlanner} from './intercept.js'
import {pursuitCar} from './hunter.js'
import {patrolLine,pursuitLead,ramTarget} from './driving.js'
import {assignStations} from './containment.js'
import {crewSolver,riderImpact} from './crewContact.js'
import {depth as bodyDepth,verge} from './bodywork.js'
import {patrolContact,resolvePatrols} from './patrolContact.js'

//               off  tail  ram  blocks interceptors air
const UNITS=    [0,   2,    3,   3,     4,    4]
const ATTACKS=  [0,   1,    1,   2,     2,    3]
const REST=     [9,   4.4,  3.2, 2.5,   2,    1.5]
const TOP=      [0,   37,   39,  41,    43,   45]
const WARN=     [1,   .62,  .54, .47,   .41,  .36]
export function createPolice(env){
 const {ctx,T,V,world,cops,returning,squad,wanted,arrest,actor,showActor,parkedUnits,patrol,nearest,nearbyRoads,on,
  surface,nextDeck,sampleHeight,heightOf,inCamera,empty,score,tone,screech,put,panel,fmt,district,barrier,events}=env
 const intercept=interceptPlanner({world,nearbyRoads,nearest,patrol,on,barrier,sampleHeight})
 const car=pursuitCar({world,squad,nearest,nextDeck,sampleHeight,barrier,wet:()=>G.weather===2,
  others:u=>cops.concat(wrecks,returning,barricade).filter(o=>o!==u)})
 const wrecks=[],barricade=[],reports=[]
 let dispatchAt=0,spawnAt=0,sightAt=0,range=100,arrivalAt=0,spawnTries=0,attackAt=0,blockAt=0,held=false
 let threat=null,tally,stationAt=0,boxing=false
 const air=env.air
 let boxTarget=null
 const guards=new Set()
 const limit=lvl=>lvl?UNITS[lvl]+wanted.backup:0
 const entries=[]
 function reset(){
  entries.length=0
  guards.clear();arrest.reset();G.caughtTime=0;stationAt=0;boxing=false;trail.length=0
  G.instruments.reset();G.scanner.reset();wanted.reset()
  dispatchAt=spawnAt=sightAt=arrivalAt=spawnTries=attackAt=blockAt=0
  G.lastSeen=null;reports.length=0;threat=null;held=false
  tally={wrecks:0,dodges:0,blocks:0,hits:0}
  for(const list of [returning,wrecks,barricade]){
   for(const a of list)park(a)
   list.length=0
  }
  barricade.gate=null;env.flares.hide();air.leave(true)
 }
 function park(a){G.scene.remove(a.root);if(!parkedUnits.includes(a))parkedUnits.push(a)}
 function relativeSide(a){
  const b=wrap(angle(player,a)-player.yaw)
  return abs(b)<.69?'ahead':abs(b)>2.43?'behind':b<0?'left':'right'
 }
 function patrolSight(a,p){
  const r=dist(a,p)
  if(r>range)return false
  // Past about two car lengths the driver has to be facing the bike.
  if(a.type==='cop'&&r>30&&(p.x-a.x)*sin(a.yaw)-(p.z-a.z)*cos(a.yaw)<-.3*r)return false
  const y0=heightOf(a)+1.48,y1=p.y+1.25
  if(abs(y1-y0)>3+r*.42||screens(a,p,ctx.traffic?.cars||empty))return false
  const n=Math.ceil(r/2.35)
  for(let i=1;i<n;i++){
   const t=i/n,x=mix(a.x,p.x,t),z=mix(a.z,p.z,t),h=mix(y0,y1,t)
   if(world.height(x,z)>h||world.within(x,z,h))return false
   if(!!a.deck!==!!p.deck){
    const road=world.ground(x,z,h+.6)
    if(road.deck&&abs(road.y-h)<.6)return false
   }
  }
  return true
 }
 function spot(p){
  return {x:p.x,z:p.z,y:p.y,yaw:p.yaw+(p.v< -1?pi:0),v:abs(p.v),deck:p.deck||null,time:G.elapsed}
 }
 // Nobody is put down on top of the city's own traffic. Street cars only
 // become solid near the rider, freeway cars live in a fleet of their own.
 function roadTaken(q,pad){
  if((ctx.traffic?.cars||empty).some(a=>abs(a.x-q.x)<16&&abs(a.z-q.z)<16&&abs((a.y??q.y)-q.y)<4&&dist(q,a)<(a.len||5)*.5+pad))return true
  return !!ctx.freewayAt?.(q.x,q.z,q.y,pad+2.6)
 }
 function spawnUnit(replace=null){
  // First unit closes from behind. Backup can approach across a junction
  // from either side, out of view. Require a connected drive to the intercept.
  const p=player,finale=wanted.getawayTime!==null
  const backup=!!cops.length&&(!replace||finale),candidates=[]
  const cutOff=finale&&backup&&abs(p.v)>7
  const heading=p.yaw+(p.v< -1.5?pi:0),fx=sin(heading),fz=-cos(heading);
  const distance=cutOff?88:backup?64:44,street=nearest(p).s;
  const report=reports.at(-1)
  const aim=backup&&report?patrol.project(report,clamp(report.v*3.25,26,83)):p;
  for(const s of nearbyRoads(p.x,p.z,cutOff?172:142)){
   if(!s.main||s.closed||s.e.tunnel||s.r<2.1||s.e.cls==='service')continue;
   const u=(aim.x-s.x)*s.dx+(aim.z-s.z)*s.dz;
   const along=s.dx*fx+s.dz*fz;
   const home=(p.x-s.x)*s.dx+(p.z-s.z)*s.dz;
   const tested=new Set();
   for(const offset of [-distance,distance,0,-80,80,-36,36,-104,104]){
    const d=clamp(home+offset,0,s.l),sign=s.flow?1:u>d?1:-1;
    if(tested.has(d))continue;
    tested.add(d);
    const q=on(s,d,sign*min(s.r*.32,1.85)),r=dist(p,q);
    if(r<(backup?46:spawnTries?30:36)||r>(cutOff?157:spawnTries>4?150:112)||q.y<.7||abs(q.y-p.y)>r*.32+3)continue;
    const behind=((p.x-q.x)*fx+(p.z-q.z)*fz)/r;
    if(!backup&&!spawnTries&&behind<.18||inCamera(q)&&(r<(spawnTries>2?46:62)||patrolSight(q,p))||cops.some(a=>dist(q,a)<15)||returning.some(a=>dist(q,a)<12))continue;
    if(squad.some(a=>a.root.visible&&dist(q,a)<5))continue;
    if(!q.deck && (world.inside(q.x,q.z)||world.surface(q.x,q.z)===10))continue;
    if(roadTaken(q,3.5))continue;
    if(sign*along<-.35&&behind>.6)continue;
    q.yaw=s.yaw+(sign<0?pi:0);
    if(!patrol.fits(q,q.x,q.z,q.y,q.yaw)||wrecks.some(b=>patrolContact(q,b))||barricade.some(b=>patrolContact(q,b)))continue;
    const visible=patrolSight(q,p)&&cos(angle(q,p)-q.yaw)>-.25;
    // On a bridge backup can use a second approach from the rear.
    let value=abs(r-distance)+(backup?abs(along)*17+behind*32:(1-behind)*22+(visible?0:85))+
      (along*sign<0?10:0)+(s.n===street.n?(backup?8:-18):0)
    if(cutOff){
     // Aim to meet the rider at a junction. Prefer fresh approaches, with
     // the usual tail as a fallback for bridges and isolated roads.
     const ahead=-behind*r,side=Math.sign((q.z-p.z)*fx-(q.x-p.x)*fz)
     const eta=dist(q,aim)/20
     value+=abs(eta-dist(p,aim)/abs(p.v))*12+max(0,42-ahead)*.7
     if(entries.some(e=>dist(q,e)<45))value+=65
     if(entries.at(-1)?.side===side)value+=22
    }
    candidates.push({q,s,sign,value})
   }
  }
  if(!candidates.length)return false;
  // A nearby carriageway can be a whole block away by road. Prefer a
  // reachable approach and check the launch lane before giving it speed.
  let best=Infinity,choice=null;
  for(const candidate of candidates.sort((a,b)=>a.value-b.value)){
   if(candidate.value>=best)break;
   const {q}=candidate,path=patrol.route(q,aim);
   if(!path)continue;
   const length=path.reduce((n,t,i)=>n+dist(t,i?path[i-1]:q),0);
   const first=path.find(u=>dist(q,u)>5)||aim;
   const turn=1-cos(angle(q,first)-q.yaw);
   const cost=candidate.value+.84*max(0,length-dist(q,aim))+32*turn;
   if(cost>=best)continue;
   // A responding unit on a fast road can arrive at traffic speed.
   // Check the full run-up before committing to a rolling entry.
   const rolling=turn<.06&&cos(q.yaw-heading)>.94&&candidate.s.r>=3.6
   const desired=rolling?clamp(abs(p.v)+8,18,40):backup?20:16
   candidate.speed=desired
   for(let d=3;d<=max(16,desired*desired/14+5);d+=2){
    const x=q.x+d*sin(q.yaw),z=q.z-d*cos(q.yaw)
    const y=sampleHeight(x,z,q.deck)
    if(!world.collide(x,z,1.13,y).hit&&!G.blocks.test(q,x,z,3.15)&&
       (d<16||q.deck||surface(x,z).d< -1.14))continue
    candidate.speed=min(desired,sqrt(max(0,13*(d-4))));break
   }
   const total=cost+(desired-candidate.speed)*1.7;
   if(total<best){choice=candidate;best=total}
  }
  if(!choice)return false;
  const {q,s,sign,speed}=choice;
  if(finale){
   entries.push({x:q.x,z:q.z,side:Math.sign((q.z-p.z)*fx-(q.x-p.x)*fz)})
   if(entries.length>4)entries.shift()
  }
  const a=parkedUnits.pop()||actor('cop',G.nextPatrol++);
  car.fresh(a);
  G.scene.add(a.root);
  Object.assign(a,{...q,yaw:s.yaw+(sign<0?pi:0),v:speed,path:[],repath:0,age:0,seen:false,
    behindTime:0,interceptPoint:cutOff?aim:null,investigate:null,searchAt:0,returning:false,slot:cops.length,goal:null,job:'arrive',t:0,flank:0,rest:1.2,block:null,interceptor:wanted.level>=4});
  a.rate=0;a.lastClock=G.clock;a.root.visible=true;
  if(replace){
   // Hand off an approach outside the camera. Never move a visible car.
   a.slot=replace.slot;cops[a.slot]=a
   G.scene.remove(replace.root);parkedUnits.push(replace)
  }else cops.push(a)
  showActor(a);return true
 }
 // The bike seen from a unit: metres ahead of the rider and to his right.
 function local(u,p){
  const f=sin(p.yaw),g=-cos(p.yaw),x=u.x-p.x,z=u.z-p.z
  return {a:x*f+z*g,l:z*f-x*g,r:hypot(x,z)}
 }
 function ahead(p,forward,right){
  const f=sin(p.yaw),g=-cos(p.yaw)
  return {x:p.x+f*forward-g*right,z:p.z+g*forward+f*right,yaw:p.yaw,deck:p.deck||null,v:abs(p.v)}
 }
 function coordinate(){
  // React to braking on the current physics step. Follow the slide, not
  // the spinning handlebars, so the assigned corners stay in place.
  const d=G.downed
  const slow=!!d||abs(player.v)<(boxing?10:8.5)
  const p=boxTarget=slow?{...spot(player),yaw:d?.heading??player.yaw,
   x:player.x+(d?d.x:sin(player.yaw)*player.v)*.24,
   z:player.z+(d?d.z:-cos(player.yaw)*player.v)*.24}:ghost(.1)
  const close=cops.filter(u=>u.seen&&!u.wreck&&!u.runOut&&dist(u,player)<(slow?46:34)&&abs(u.y-player.y)<4&&
   (cos(u.yaw-player.yaw)>.3||slow)&&(!attacksFrom(u)||slow))
  if(slow===boxing&&G.elapsed<stationAt&&close.every(u=>u.station))return
  if(boxing!==slow)for(const u of close){u.plan=0;u.reverse=0}
  stationAt=G.elapsed+(slow?.075:.16);boxing=slow
  for(const u of cops)if(!close.includes(u))u.station=null
  assignStations(close,p,slow,side=>{
   for(const d of slow?[-2,0,2]:[3,12]){
    const q=ahead(p,d,side*2.85)
    if(nearest(q).d> -1.12||barrier(p,q.x,q.z)||world.collide(q.x,q.z,1.03,sampleHeight(q.x,q.z,q.deck)).hit)return false
   }
   return true
  })
 }
 // Along the streets, when the bike is out of reach of a straight line.
 function follow(u,aim,limit,dt){
  u.repath-=dt
  if(u.repath<=0){
   u.path=patrol.route(u,aim)||[aim];u.repath=.32+u.slot*.035-.025*wanted.level
  }
  drivePath(u,u.path,limit,dt)
 }
 function drivePath(u,path,limit,dt){
  while(path.length>1&&dist(u,path[0])<clamp(u.v*.42,3.5,8))path.shift()
  const {goal,speed}=patrolLine(u,path,limit)
  car.drive(u,goal,speed,dt)
 }
 function job(u,name){u.job=name;u.t=0}
 function rest(u,seconds){u.rest=seconds;job(u,'tail');if(threat?.unit===u)threat=null}
 const attacking=()=>cops.filter(u=>['tell','swipe','bump','block'].includes(u.job)).length
 function warn(u,kind,side=0){
  threat={unit:u,kind,side,at:G.elapsed}
  screech(kind==='bump'?.55:.8,clamp(side*.7,-.8,.8))
  tone(1240,.09,.055,0,.82,side*.6);tone(1240,.09,.055,.13,.82,side*.6)
  events.threat?.(kind,side,u)
 }
 function finish(u,hit){
  const {a,l,r}=local(u,player)
  if(!hit&&!G.crashTimer&&r<13){
   tally.dodges++
   events.dodge?.(u,threat?.kind)
  }
  attackAt=G.elapsed+REST[wanted.level]*(hit?1.25:.85)
  const missed=!hit&&(u.job==='swipe'||u.job==='bump')&&u.v>6
  rest(u,hit?2.4:1.4)
  if(missed){
   // Stay on the exit heading. The normal obstacle sweep can still brake.
   u.runOut=clamp(.56+u.v*.012-.046*wanted.level,.4,.9)
   u.exitHeading=u.yaw;u.station=null;u.plan=0;u.repath=0;u.reverse=0
   job(u,'recover')
  }
 }
 // Close work. All positions are read a tenth of a second late.
 function press(u,dt){
  const p=u.view||player,v=abs(p.v),lvl=wanted.level,top=TOP[lvl]
  const {a,l,r}=local(u,p)
  u.t+=dt;u.rest-=dt
  if(boxing){
   if(threat?.unit===u)threat=null
   return surround(u,dt,p,a,l,r)
  }
  const free=attacking()<ATTACKS[lvl]&&G.elapsed>=attackAt&&u.rest<=0&&!player.air&&G.collisionTime<=0&&!arrest.held
  switch(u.job){
   case 'tell':{
    // Lights flare, tyres chirp and the car holds station beside the bike.
    car.drive(u,ahead(p,2+v*.62,u.flank*2.85),v+clamp(-a*1.8,-8,9),dt)
    if(r>8||abs(l)>5.4)return rest(u,.8)
    if(u.t>=WARN[lvl]){
     u.line=ahead(p,0,0);u.line.right=-u.flank*1.7;job(u,'swipe')
    }
    return
   }
   case 'swipe':{
    // Commits to the lane the rider was in. Braking or a quick change of
    // line leaves the car crossing an empty road.
    const q=u.line,f=sin(q.yaw),g=-cos(q.yaw),on=(u.x-q.x)*f+(u.z-q.z)*g+7+u.v*.34
    car.drive(u,{x:q.x+f*on-g*q.right,z:q.z+g*on+f*q.right},v+1.4,dt,{bold:true})
    if(u.t>.95)finish(u,false)
    return
   }
   case 'bump':{
    car.drive(u,ramTarget(u),min(top+3,u.line.v+8.5),dt,{bold:true})
    if(u.t>2.5||a>1.5||abs(l)>3.6)finish(u,false)
    return
   }
   case 'block':{
    // In front: stand on the brakes and slew across the rider's lane.
    const lane=u.line,f=sin(lane.yaw),g=-cos(lane.yaw),on=(u.x-lane.x)*f+(u.z-lane.z)*g
    const reach=u.t<.35?12:6
    car.drive(u,{x:lane.x+f*(on+reach)-g*(u.t>.35?u.flank*-3.2:0),z:lane.z+g*(on+reach)+f*(u.t>.35?u.flank*-3.2:0)},
     u.t<.3?v:max(2.5,v*.3),dt,{bold:true})
    if(a<-3||u.t>2.7)finish(u,false)
    return
   }
  }
  const slot=u.station
  if(free&&u.seen){
   if(u.flank&&abs(l)>1.8&&abs(l)<4.3&&a>-1.6&&a<3.6&&(l>0)===(u.flank>0)){
    warn(u,'ram',u.flank);job(u,'tell');return
   }
   // Allow for the delayed sighting so the SUV clears the bike at speed.
   if(slot?.name==='front'&&lvl>=2&&a>10+v*.11&&a<27&&abs(l)<4.5&&v>9){
    u.flank=l<0?-1:1;u.line=ahead(p,0,0)
    warn(u,'block',0);job(u,'block');return
   }
   if(slot?.name!=='front'&&a<-4&&a>-13&&abs(l)<1.9&&(lvl>=2||!u.flank)&&u.t>1.6){
    u.line=ahead(p,0,0);warn(u,'bump',0);job(u,'bump');return
   }
  }
  // Keep one unit in each passing lane. Only the assigned lead car
  // overtakes and folds in, and only after its rear bumper is clear.
  const opening=u.age<2.5&&lvl===1
  const lead=slot?.name==='front'
  const flank=slot?.l&&!opening
  const offset=lead?(a<5?u.flank*2.9:0):flank?slot.l:0
  const station=(lead||flank||slot?.a<0)?slot.a:-7
  u.job=lead?'lead':flank?'flank':'tail'
  car.drive(u,ahead(p,a+6+v*.45,offset),min(top,v+clamp((station-a)*1.35,-9,12)),dt)
 }
 function surround(u,dt,p,a,l,r){
  u.job='box'
  const s=u.station||{a:-5,l:0},da=s.a-a,dl=s.l-l
  const d=hypot(da,dl),speed=abs(p.v)
  // A car already past the slot can back into it. Approach the front
  // around the rider, then straighten before coming to rest.
  const pass=s.name==='front'&&a<3&&u.flank
  const lateral=pass?u.flank*2.95:s.l
  const target=ahead(p,s.a,lateral)
  const forward=(target.x-u.x)*sin(u.yaw)-(target.z-u.z)*cos(u.yaw)
  const back=forward<-.65&&d<10&&speed<2.2&&!pass
  const stop=d<.54&&speed<.8
  const pace=stop?0:min(back?3.6:21+speed,sqrt(2*(G.weather===2?6.4:8.6)*max(0,d-.44))+speed)
  car.drive(u,target,back?-pace:pace,dt,{park:true})
 }
 function hunt(u,dt){
  u.age+=dt
  u.clear=false
  if(u.runOut>0){
   u.runOut=max(0,u.runOut-dt)
   if(!u.runOut)u.plan=0
   const reach=max(9,u.v*.65)
   const exit={x:u.x+sin(u.exitHeading)*reach,z:u.z-cos(u.exitHeading)*reach}
   car.drive(u,exit,max(0,u.v-2.8*dt),dt)
   return
  }
  // Breaking line of sight or changing direction can end a committed
  // charge before press() runs again. Give that dodge the same run-out.
  const committed=u.job==='swipe'||u.job==='bump'
  if(committed&&(boxing||wanted.searching||!u.seen||dist(u,player)>=34||abs(u.y-player.y)>=4||cos(u.yaw-player.yaw)<=.3)){
   finish(u,false)
   if(u.runOut)return
  }
  if(wanted.searching){u.interceptPoint=null;intercept.update(u,null,G.elapsed);return search(u,dt)}
  const report=reports.findLast(q=>G.elapsed-q.time>=(u.seen?.10:.45))||reports[0]
  const lvl=wanted.level,r=dist(u,player)
  u.view=u.seen?(boxing?boxTarget:ghost(.1)):null
  const same=cos(u.yaw-player.yaw)>.3||boxing
  const outside=intercept.update(u,G.lastSeen,G.elapsed)
  const canPress=!outside||u.cut?.length===1&&r<13
  if(canPress&&u.seen&&r<(boxing?46:34)&&same&&abs(u.y-player.y)<4)return press(u,dt)
  if(u.job!=='arrive'&&attacksFrom(u))rest(u,.6)
  u.job='arrive'
  if(u.cut){
   u.rest=max(.35,u.rest)
   return drivePath(u,u.cut,TOP[lvl],dt)
  }
  // Off camera, dispatch gives them more grip and a clear run at the lights.
  // They still have to drive round everybody else on the road.
  u.clear=!outside&&!u.offroad&&!inCamera(u)&&r>30
  const chase=u.clear&&r>40?12:0
  // Give the incoming car time to drive its assigned approach. Release
  // it as soon as it sees the rider, arrives, or the rider diverts.
  if(u.interceptPoint){
   if(!u.seen&&u.age<3.5&&dist(u,u.interceptPoint)>10&&dist(report,u.interceptPoint)<110)
    return follow(u,u.interceptPoint,TOP[lvl],dt)
   u.interceptPoint=null
  }
  const prediction=pursuitLead(report,G.elapsed,r,u.slot,cops.length,lvl,u.seen)
  const aim=patrol.project(report,prediction.metres,prediction.branch)
  u.rest=max(u.rest,.4)
  follow(u,aim,max(20,min(TOP[lvl]+chase,report.v+12+lvl+chase)),dt)
 }
 const attacksFrom=u=>['tell','swipe','bump','block'].includes(u.job)
 const trail=[]
 function ghost(delay){
  const at=G.elapsed-delay
  for(let i=trail.length-1;i>0;i--)if(trail[i].time<=at)return trail[i]
  return trail[0]||player
 }
 function search(u,dt){
  if(attacksFrom(u))rest(u,1)
  if(!u.investigate||dist(u,u.investigate)<11){
   const from=u.investigate||G.lastSeen
   u.investigate=patrol.project(from,clamp(34+G.lastSeen.v*1.6,38,90),(u.slot+u.searchAt++)%3);u.repath=0
  }
  u.job='search'
  follow(u,u.investigate,20+wanted.level*2,dt)
 }
 // Contact between a car and the bike. Runs after both have moved.
 function strike(dt){
  if(player.air&&player.lift>1.25)return
  const f=sin(player.yaw),g=-cos(player.yaw)
  for(const list of [cops,returning,wrecks,barricade])for(const u of list){
   if(abs(u.x-player.x)>5||abs(u.z-player.z)>5)continue
   let worst=null
   for(const d of [.62,0,-.62]){
    const c=car.touch(u,player.x+f*d,player.z+g*d,.37,player.y)
    if(c&&(!worst||c.depth>worst.depth))worst=c
   }
   if(!worst)continue
   const {nx,nz}=worst,shove=player.shove||0
   const px=f*player.v-g*shove,pz=g*player.v+f*shove
   const closing=-((px-worst.vx)*nx+(pz-worst.vz)*nz)
   // Whoever has room gives way. The bike never ends up inside a wall.
   const x=player.x+nx*worst.depth,z=player.z+nz*worst.depth
   if(!world.collide(x,z,.34,player.y).hit){player.x=x;player.z=z}
   else if(u.job!=='roadblock'){shiftCar(u,-nx*worst.depth,-nz*worst.depth);u.v*=.9}
   const attack=attacksFrom(u)
   if(closing>1.1&&G.elapsed>(u.struckAt||0)&&(G.collisionTime<=0||player.v>9)){
    u.struckAt=G.elapsed+.28
    if(attack)tally.hits++
    events.knock(worst,u.job==='box'?min(closing,3.2):closing,u,attack)
    if(attack&&u.job!=='block')finish(u,true)
   }
  }
 }
 // Nobody drives over a rider who is lying in the road.
 function spare(){
  const e=G.downed?.eye
  if(!e)return
  for(const list of [cops,returning,wrecks])for(const u of list){
   const c=car.touch(u,e.x,e.z,.8,e.y)
   if(!c)continue
   const k=min(c.depth,.2)
   shiftCar(u,-c.nx*k,-c.nz*k)
   if(u.v*(sin(u.yaw)*c.nx-cos(u.yaw)*c.nz)>0){u.v*=.3;u.side*=.3}
   u.plan=0
  }
 }
 function wreck(u){
  const i=cops.indexOf(u);if(i>=0)cops.splice(i,1)
  wrecks.push(u);u.wreckAt=G.elapsed
  if(threat?.unit===u)threat=null
  cops.forEach((c,k)=>c.slot=k)
  spawnAt=max(spawnAt,G.elapsed+[0,7,6,5,4,3][wanted.level])
  const near=dist(u,player)<75
  if(near)tally.wrecks++
  events.wreck?.(u,near)
 }
 // Roadblocks go up out of sight on the road the rider is already using.
 // There is always a way through, wide enough for a bike and marked by flares.
 function setBlock(){
  const p=player,here=nearest(p)
  if(p.v<11||here.s.r<3||G.blocks.approach(p))return false
  for(const metres of [230,265,200,300]){
   const q=patrol.project(spot(p),metres),lane=nearest(q),s=lane.s
   const d=(q.x-s.x)*s.dx+(q.z-s.z)*s.dz
   if(s.r<3.2||s.r>9.5||d<13||s.l-d<13||s.e.tunnel||dist(q,p)<150)continue
   if(inCamera(q)&&dist(q,p)<185&&patrolSight({...q,type:'post'},p))continue
   const dir=cos(q.yaw-s.yaw)>0?1:-1
   const side=Math.random()<.5?-1:1,gap=s.r>6?3.9:3.3
   const free=2*s.r-.6-gap,count=min(3,max(1,Math.floor(free/5.9)))
   const units=[]
   for(let i=0;i<count;i++){
    // Lay the cars across the closed part of the road, noses staggered.
    const from=side*(s.r-.3-gap),across=from-side*(i+.5)*free/count
    const m=on(s,d+(i%2?1.1:-.8),dir*across)
    m.yaw=s.yaw+(dir<0?pi:0)+side*(pi/2-(i%2?.32:-.24))
    m.y=sampleHeight(m.x,m.z,m.deck)
    if(!patrol.fits(m,m.x,m.z,m.y,m.yaw)||units.concat(cops,returning,wrecks).some(b=>patrolContact(m,b)))continue
    if(roadTaken(m,3.2)){units.length=0;break}
    units.push(m)
   }
   if(!units.length)continue
   const hole=on(s,d,dir*side*(s.r-.3-gap/2))
   if(world.collide(hole.x,hole.z,.8,hole.y??sampleHeight(hole.x,hole.z,hole.deck)).hit)continue
   for(const m of units){
    const a=parkedUnits.pop()||actor('cop',G.nextPatrol++)
    G.scene.add(a.root);car.fresh(a)
    Object.assign(a,m,{y:sampleHeight(m.x,m.z,m.deck),v:0,seen:false,job:'roadblock',slot:0,block:true,age:0,goal:null,returning:false})
    a.lastClock=G.clock;a.root.visible=true;barricade.push(a);showActor(a)
   }
   barricade.gate={x:hole.x,z:hole.z,deck:hole.deck,yaw:s.yaw+(dir<0?pi:0),half:gap/2,side,called:false,passed:false}
   env.flares.show(barricade.gate,sampleHeight)
   return true
  }
  return false
 }
 function watchBlock(){
  const b=barricade.gate
  if(!b)return
  const f=sin(b.yaw),g=-cos(b.yaw),x=player.x-b.x,z=player.z-b.z
  const along=x*f+z*g,across=z*f-x*g,r=hypot(x,z)
  if(!b.called&&along<0&&r<175){
   b.called=true;events.roadblock?.(r,b.side)
  }
  if(!b.passed&&along>1.5&&r<30){
   b.passed=true
   if(abs(across)<b.half+1.2&&!G.crashTimer&&player.v>9){tally.blocks++;events.threaded?.()}
   blockAt=G.elapsed+17-wanted.level*1.6
  }
  if(r>330||b.passed&&along>45||!wanted.engaged&&r>120){
   // The cars that were waiting pull out and join in.
   for(const a of barricade)if(!inCamera(a)||r>120)park(a);else{a.returning=true;a.job='return';a.block=null;a.goal=null;a.repath=0;returning.push(a)}
   barricade.length=0;barricade.gate=null;env.flares.hide()
   blockAt=max(blockAt,G.elapsed+9)
  }
 }
 function sendHome(a){
  if(threat?.unit===a)threat=null
  intercept.update(a,null,G.elapsed)
  a.returning=true;a.seen=a.clear=false;a.job='return';a.goal=a.station=null;a.repath=0
  returning.push(a)
 }
 function reduceResponse(lvl){
  if(lvl<5&&air.on)air.leave()
  // Keep the closest patrols on the job. The others drive away and
  // remain solid until they are out of view.
  while(cops.length>limit(lvl)){
   const far=cops.reduce((a,b)=>dist(a,player)>dist(b,player)?a:b)
   cops.splice(cops.indexOf(far),1)
   sendHome(far)
  }
  cops.forEach((a,i)=>a.slot=i)
  stationAt=0
 }
 function standDown(dt){
  for(let i=returning.length-1;i>=0;i--){
   const a=returning[i],r=dist(a,player)
   if(r>190||r>42&&!inCamera(a)&&(!cops.length||r>145)){park(a);returning.splice(i,1);continue}
   if(!a.goal||dist(a,a.goal)<10)a.goal=patrol.project(a,55)
   a.repath??=0;follow(a,a.goal,10,dt)
  }
  for(let i=wrecks.length-1;i>=0;i--){
   const a=wrecks[i]
   car.drive(a,a,0,dt)
   if(G.elapsed-a.wreckAt>9&&!inCamera(a)||dist(a,player)>170){park(a);wrecks.splice(i,1)}
  }
 }
 function shiftCar(u,dx,dz){
  const x=u.x+dx,z=u.z+dz,f=sin(u.yaw),g=-cos(u.yaw)
  const deck=nextDeck(u,x,z),y=sampleHeight(x,z,deck)
  if(y<.7||abs(y-u.y)>1.1||barrier(u,x,z))return false
  for(const d of [-1.55,0,1.55]){
   const probe=world.collide(x+d*f,z+d*g,.99,y)
   if(probe.hit&&(probe.nx*dx+probe.nz*dz)<0)return false
  }
  if(deck){
   const edge=nearest({x,z,deck}).d+verge
   if(edge>0&&edge>nearest({x:u.x,z:u.z,deck}).d+verge)return false
  }
  // The axle probes miss a corner. Never trade one overlap for another.
  const into=bodyDepth(world,x,z,u.yaw,y)
  if(into>.06&&into>bodyDepth(world,u.x,u.z,u.yaw,u.y)+.004)return false
  u.x=x;u.z=z;u.y=y;u.deck=deck
  return true
 }
 const resolveCrew=crewSolver({player,squad,world,nextDeck,sampleHeight,shiftCar,project:(deck,x,z)=>nearest({x,z,deck}),
  barrier:(a,x,z)=>G.blocks.test(a,x,z,1.6),
  hitPlayer:(nx,nz,closing,own,share)=>{
   if(!G.crashTimer)riderImpact(player,nx,nz,closing,own,share,events.crewKnock)
  }})
 // Riders and patrols have both moved. Apply lateral drift once per tick.
 function crewContacts(dt=0,units=cops.concat(returning,wrecks,barricade)){
  // A correction in a tight box can put a second car against a rider.
  // Recheck both sets, stopping as soon as the pack is clear.
  if(!resolveCrew(units,dt)||!units.length)return false
  for(let i=0;i<3;i++){
   strike()
   resolvePatrols(units,shiftCar)
   if(!resolveCrew(units))break
  }
  for(const a of units)showActor(a)
  return true
 }
 function contacts(dt){
  if(!cops.length&&!returning.length&&!wrecks.length&&!barricade.length){resolveCrew(empty,dt);return}
  const units=cops.concat(returning,wrecks,barricade)
  resolvePatrols(units,shiftCar)
  strike(dt)
  spare()
  // A pinned rider can push a car back into the next one.
  resolvePatrols(units,shiftCar)
  if(!crewContacts(dt,units))for(const a of units)showActor(a)
 }
 // A bad turn or a missed ram is a chance to escape. Only hand off a
 // sustained gap, and only while another ground unit has a close sighting.
 function straggler(dt){
  let pick=null,furthest=0,cover=false
  for(const a of cops){
   const r=dist(a,player)
   if(a.seen&&r<55)cover=true
   const behind=local(a,player).a< -70
   const stranded=!a.seen&&r>110&&!a.interceptPoint
   if(!wanted.canReinforce||a.runOut||attacksFrom(a)||!(behind||stranded)){
    a.behindTime=0
    continue
   }
   a.behindTime=(a.behindTime||0)+dt
   if(a.behindTime>=1.5&&a.age>=4&&r>furthest&&!inCamera(a)){
    pick=a;furthest=r
   }
  }
  return cover?pick:null
 }
 function step(dt){
  const p=player
  trail.push({...spot(p),v:p.v,yaw:p.yaw,air:p.air});if(trail.length>40)trail.shift()
  if(returning.length||wrecks.length)standDown(dt)
  const prior=wanted.level
  // Reuse the surface under the tyres. A parallel or elevated freeway
  // must not change the speed threshold for the street underneath it.
  const lane=G.currentQ||nearest(p)
  wanted.advance(dt,heatRate(p,G.blockTime,p.deck||(lane.d<=.5?lane.s:null)))
  const lvl=wanted.level
  if(lvl<prior)reduceResponse(lvl)
  air.step(dt)
  if(!lvl){contacts(dt);return}
  range=104+lvl*8
  if(!prior){
   dispatchAt=spawnAt=G.elapsed+1;spawnTries=0;blockAt=0
   G.evaded=0;arrest.reset()
   if(lvl===5)events.level?.(lvl)
  }else if(lvl>prior){
   spawnAt=min(spawnAt,G.elapsed+.62);attackAt=min(attackAt,G.elapsed+1.2)
   if(lvl===3)blockAt=G.elapsed+3
   tone(495,.13,.09);tone(735,.16,.09,.14)
   events.level?.(lvl)
  }
  const finale=wanted.getawayTime!==null
  // The first response uses the final ring report. Once the chase has
  // begun, even replacing a wrecked last car requires a fresh sighting.
  if(!cops.length&&!wanted.searching&&(!finale||!entries.length||wanted.canReinforce)){
   if(G.elapsed>=spawnAt){
    if(!spawnUnit()){spawnTries++;spawnAt=G.elapsed+.45}
    else{
     if(!wanted.engaged||!G.lastSeen){lastSeen(spot(p));attackAt=G.elapsed+1.4}
     sightAt=0;spawnAt=G.elapsed+.9;arrivalAt=G.elapsed+6;spawnTries=0
     tone(245,.28,.15,0,.7)
    }
   }
   if(!cops.length&&!wanted.engaged){contacts(dt);return}
  }
  const wasEngaged=wanted.engaged,wasSearching=wanted.searching
  if(G.elapsed>=sightAt){
   sightAt=G.elapsed+(G.crashTimer||abs(p.v)<10?.04:.095)
   let seen=null
   for(const a of cops){
    a.seen=patrolSight(a,p)
    if(a.seen&&(!seen||dist(a,p)<dist(seen,p)))seen=a
   }
   const watched=air.sees()
   const confirmed=wanted.observe(!!seen||watched,seen?dist(seen,p):watched?60:Infinity)
   if(confirmed||!wanted.engaged&&G.elapsed-(G.lastSeen?.time??-9)>=.7){
    lastSeen(spot(p))
    if(wasSearching)for(const a of cops){a.repath=a.searchAt=0;a.investigate=null}
   }
   held=!!seen||watched
  }
  if(!wasEngaged&&wanted.engaged)G.rideLog.mark(p,'chase',G.elapsed)
  if(wanted.engaged){G.evaded+=dt;G.rideLog.longest=max(G.rideLog.longest,G.evaded)}
  if(wanted.track(dt,held&&(cops.some(a=>a.seen)||air.sees()))){
   G.escapes++;guards.clear();arrest.reset();dispatchAt=spawnAt=0;threat=null
   for(const a of cops)sendHome(a)
   cops.length=0;air.leave()
   G.rideLog.mark(p,'escape',G.elapsed)
   if(G.rideLog.card?.id==='escape')G.rideLog.card.escaped=true
   events.escape(G.evaded)
   G.lastSeen=null;reports.length=0
   contacts(dt);return
  }
  const {searching}=wanted
  if(!wasSearching&&searching)for(const a of cops){a.repath=0;a.investigate=null}
  const located=wanted.canReinforce
  const relief=finale?straggler(dt):null
  if(located&&G.elapsed>=arrivalAt){
   const lost=finale?relief:cops.find(a=>!a.seen&&a.age>=3.5&&dist(a,p)>(wanted.engaged?78:45)&&!inCamera(a))
   if(lost&&spawnUnit(lost)){
    // The replacement occupies the same slot. Space calls apart even
    // when several cars fall behind at one intersection.
    arrivalAt=G.elapsed+(finale?5:2.6)
    if(finale)spawnAt=max(spawnAt,G.elapsed+1.5)
   }else{
    arrivalAt=G.elapsed+.5
    if(!finale&&lost&&lost.age>7&&dist(lost,p)>(cops.length>1?120:170)){
     cops.splice(cops.indexOf(lost),1);park(lost);cops.forEach((c,k)=>c.slot=k);spawnAt=min(spawnAt,G.elapsed+.4)
    }
   }
  }
  if(located&&cops.length&&cops.length<limit(lvl)&&G.elapsed>=spawnAt){
   if(spawnUnit()){spawnTries=0;spawnAt=G.elapsed+.9}else{spawnTries++;spawnAt=G.elapsed+.4}
  }
  if(lvl>=3&&located&&wanted.engaged&&!barricade.length&&!G.tt&&G.elapsed>=blockAt)
   blockAt=G.elapsed+(setBlock()?60:1.4)
  watchBlock()
  let risk=false,approaching=false
  // Impact immunity prevents another immediate knockdown. It must never
  // disable detention while a visible patrol still controls the bike.
  if(!searching)coordinate()
  for(const a of cops.slice()){
   hunt(a,dt)
   if(a.wreck)wreck(a)
  }
  contacts(dt)
  const down=G.downed,speed=down?hypot(down.x,down.z):abs(p.v)
  const open=wanted.engaged&&!searching&&!p.air
  let pause=false
  for(const a of guards)if(!cops.includes(a))guards.delete(a)
  for(const a of cops){
   const r=dist(a,p)
   if(open&&a.seen&&speed<releaseSpeed+1.5&&r<19)approaching=true
   // Only the unit already detaining us gets the wider manoeuvring
   // tolerance. A pass, an obstruction or a change of deck cannot start it.
   const holding=guards.has(a)&&arrest.held>0
   if(canDetain(a,p,down,holding)&&open&&clear(a,p)){
    risk=true;guards.add(a)
   }else if(holding&&down&&speed>=4&&open&&a.seen&&r<8.5&&abs(p.y-a.y)<1.85&&clear(a,p)){
    // The slide is involuntary. Preserve the meter while still guarded,
    // but never count a moving wreck as a stopped motorcycle.
    pause=true
   }else guards.delete(a)
  }
  // One clock for the whole pursuit, however many cars are standing there.
  const before=arrest.remaining
  arrest.step(dt,risk,approaching,pause)
  if(arrest.progress>=1){
   put('capturePlace',district(p)+'   /   '+fmt(G.elapsed))
   G.caughtTime=0;events.busted?.();panel('caught')
   tone(156,.82,.18,0,.42,0,G.soundBus?.finish)
   return
  }
  if(risk&&arrest.remaining<=3&&Math.ceil(before)>Math.ceil(arrest.remaining))tone(390,.16,.085,0,.8)
 }
 function clear(a,p){
  for(let d=1.2,r=dist(p,a);d<r-2.1;d+=.72){
   const t=d/r
   if(world.collide(mix(p.x,a.x,t),mix(p.z,a.z,t),.24,mix(p.y,a.y,t)).hit)return false
  }
  return true
 }
 function startGetaway(){
  wanted.startGetaway()
  entries.length=0;arrivalAt=G.elapsed+2
  reports.length=0;lastSeen(spot(player))
  sightAt=0
  for(const u of cops){u.behindTime=0;u.interceptPoint=u.investigate=null;u.repath=u.searchAt=0}
 }
 function lastSeen(q){G.lastSeen=q;reports.push(q);if(reports.length>9)reports.shift()}
 // What the HUD and the radio say about the most urgent car.
 function warning(){
  if(threat&&G.elapsed-threat.at<1.6)return threat.kind==='ram'?(threat.side<0?'ramLeft':'ramRight'):threat.kind==='block'?'cut':'bump'
  for(const a of cops)if(a.seen&&a.job==='flank'&&dist(a,player)<16)return a.flank<0?'passLeft':'passRight'
  for(const a of cops)if(a.seen&&a.job==='arrive'&&dist(a,player)<34&&abs(cos(a.yaw-player.yaw))<.6&&a.v>6&&
    cos(angle(a,player)-a.yaw)>.2)return 'crossing'
  return null
 }
 function clearAll(){
  for(const a of cops)park(a)
  cops.length=0;for(const a of barricade)park(a);barricade.length=0;barricade.gate=null;env.flares.hide()
 }
 return {step,reset,startGetaway,clearAll,relativeSide,patrolSight,spawnUnit,warning,wreck,setBlock,strike,intercept,crewContacts,wrecks,barricade,car,air,attacksFrom,
  get tally(){return tally},get threat(){return threat},get dispatchAt(){return dispatchAt},limit}
}
