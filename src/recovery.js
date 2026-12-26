// Distances in metres. Motorcycles face (sin yaw, -cos yaw), traffic faces
// (sin yaw, cos yaw). Keep recovery queries separate from normal 120 Hz travel.
const {sin,cos,abs,min,max,hypot,PI}=Math
const clamp=(n,lo,hi)=>min(hi,max(lo,n))
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const ahead=(a,x,z)=>(x-a.x)*sin(a.yaw)-(z-a.z)*cos(a.yaw)

// A tumble spins the bike independently of the course. Project onto the
// signed legs for this checkpoint interval, even if the bike is backwards.
// Constraining the interval avoids jumping to a later leg on a switchback.
export function trialAnchor(run,p){
 const {course:c,index}=run,end=c.gates[index]?.d??c.distance,start=c.gates[index-1]?.d||0
 let best=Infinity,d=start
 for(const leg of c.legs){
  if(leg.d>end)break
  const {a,s,sign}=leg
  if(leg.d+s.l<start)continue
  const dx=p.x-a.x,dz=p.z-a.z
  const along=clamp((dx*s.dx+dz*s.dz)*sign,max(0,start-leg.d),min(s.l,end-leg.d))
  const lateral=hypot(dx-s.dx*along*sign,dz-s.dz*along*sign)
  const error=lateral+(!!s.bridge!==!!p.deck?8:0)
  if(error<best){best=error;d=leg.d+along}
 }
 // Allow a run-up to an unearned gate, including a gate missed in the slide.
 return c.at(max(3,min(d,end-10)))
}

export function recoveryPlanner({world,nearest,nearbyRoads,on,sampleHeight,rampHeight,gates,actors,cars}){
 const trail=[]
 function remember(p){
  if(p.air||p.donut>.1||p.v<1||(!p.deck&&rampHeight(p.x,p.z)>0))return
  if(trail.length&&distance(p,trail[0])<4)return
  trail.unshift({x:p.x,z:p.z,y:p.y,yaw:p.yaw,deck:p.deck})
  if(trail.length>20)trail.pop()
 }

 // Swept vehicle envelopes for the next second. Include the crew and pursuit
 // vehicles, which use their own steering, and traffic outside the solid radius.
 function traffic(p){
  const list=[]
  function add(a,crew){
   if(distance(p,a)>250)return
   const fx=sin(a.yaw),fz=cos(a.yaw)*(crew?-1:1)
   const half=crew?(a.type==='cop'?2.65:1.12):(a.len||4.6)/2
   const side=crew?(a.type==='cop'?1.12:a.type==='atv'?.78:.5):(a.wide||2)/2
   const speed=clamp((crew?a.v:a.speed)||0,-6,38)
   list.push({x:a.x,z:a.z,y:crew?a.root.position.y:a.y,fx,fz,lo:-half+min(0,speed)-.72,hi:half+max(0,speed)*(speed>18?1.6:1)+.72,side:side+.72})
  }
  for(const a of cars())add(a,false)
  for(const a of actors())add(a,true)
  return list
 }
 function clear(a,obstacles,runway=4.6){
  const fx=sin(a.yaw),fz=-cos(a.yaw)
  if(!Number.isFinite(a.x+a.z+a.y+a.yaw))return false
  for(const g of gates){
   const x=g.x-a.x,z=g.z-a.z,d=x*g.fx+z*g.fz
   if(d<8&&d> -40&&abs(x*g.fz-z*g.fx)<g.width+1.2)return false
  }
  // Sweep both wheels, the chassis and enough space to accelerate. On a
  // bridge the map can have no terrain tile at all below the deck.
  for(let i=-1;i<=Math.ceil(runway/.8);i++){
   const d=i*.8,x=a.x+fx*d,z=a.z+fz*d
   if(!a.deck&&(!world.slot(x,z)?.near||rampHeight(x,z)>.025))return false
   const h=sampleHeight(x,z,a.deck)
   if(!Number.isFinite(h)||abs(h-a.y)>.24+.39*abs(d))return false
   const ground=world.ground(x,z,h)
   if(a.deck){
    if(!ground.deck||abs(ground.y-h)>.75)return false
   }else if(ground.cls!==0&&ground.cls!==9&&!(a.s?.sand&&ground.cls===5))return false
   for(const b of obstacles){
    if(abs(b.y-h)>3)continue
    const u=x-b.x,v=z-b.z,t=u*b.fx+v*b.fz
    if(t>=b.lo&&t<=b.hi&&abs(u*b.fz-v*b.fx)<b.side)return false
   }
   if(world.within(x,z,h)||world.collide(x,z,.64,h).hit)return false
  }
  return true
 }

 function find(p,wide=false,relax=false,contained=false,trial=null,heading=null,checkpoint=null){
  const radius=wide?(relax?170:98):52
  const offsets=[0,3,6,10,15,22,31,44,60,82,105,130,158]
  if(trial){
   const obstacles=traffic(p),anchor=checkpoint??trialAnchor(trial,p)
   // Check each lane in its final direction, with space for both wheels
   // and a clear exit. Work back along the course if traffic blocks it.
   for(const runway of relax?[4.6,2.4]:[4.6]){
    for(const back of offsets){
     const d=max(3,anchor.d-back),line=trial.course.at(d)
     const margin=max(0,line.s.r-1.08)
     const current=(p.x-line.x)*cos(line.yaw)+(p.z-line.z)*sin(line.yaw)
     const sides=new Set([clamp(current,-margin,margin),0,min(1.75,margin),-min(1.75,margin),margin,-margin])
     for(const side of sides){
      const a=trial.course.at(d,side)
      if(distance(a,p)<radius&&clear(a,obstacles,runway))return a
     }
     if(d===3)break
    }
   }
   return null
  }
  // A tumble leaves the bike pointing anywhere. Set him down facing the way
  // he was going. Mid-donut the last straight metres say more than the bars.
  if(heading!=null){
   const last=trail[0]
   p={...p,yaw:last&&distance(last,p)<30&&cos(last.yaw-heading)<.3?last.yaw:heading}
  }
  const road=nearest(p).s,obstacles=traffic(p)
  // On the proper side of the road and never against a one-way street.
  const legal=a=>{
   const s=nearest(a).s,along=cos(a.yaw-s.yaw)
   if(abs(along)<.5)return true
   const side=((a.z-s.z)*s.dx-(a.x-s.x)*s.dz)*Math.sign(along)
   return s.flow?along>0:side>-.3
  }
  const level=sampleHeight(p.x,p.z,p.deck)
  // A beach landing can be farther from a road than the recovery radius.
  // Keep a free rider on the sand if the tyres and exit are clear.
  if(!contained&&!p.deck&&p.x< -6150&&world.ground(p.x,p.z,level).cls===5){
   const spot={x:p.x,z:p.z,y:level,yaw:p.yaw,deck:null,s:{sand:true}}
   if(clear(spot,obstacles))return spot
  }
  const options=[]
  // A rider can pick up the bike in a box without a launch runway.
  // Validate the wheelbase against the same swept traffic and city geometry.
  if(contained){
   const yaw=road.yaw+(cos(p.yaw-road.yaw)<0?PI:0)
   for(const heading of [yaw,p.yaw]){
    const a={x:p.x,z:p.z,y:level,yaw:heading,deck:p.deck}
    if(clear(a,obstacles,.8))return a
   }
  }
  // Prefer the original road, then a recent approach. Never trust a
  // remembered position until checked against the current traffic.
  for(const a of trail){
   const gap=distance(p,a)
   if(gap<radius&&!!a.deck===!!p.deck&&cos(a.yaw-p.yaw)>.35)options.push({a,cost:gap+2+(legal(a)?0:18)})
  }
  // On long uninterrupted spans the closest point can sit in a queue.
  // Include the stretch beyond it, while preferring a spot behind impact.
  const steps=relax?[...offsets,...offsets.slice(1).map(d=>-d)]:offsets
  const roads=new Set([road,...nearbyRoads(p.x,p.z,radius)])
  for(const s of roads){
   if(!s.main||s.closed||!!s.bridge!==!!p.deck||s.l<.8)continue
   const same=s.e===road.e, alignment=cos(p.yaw-s.yaw)
   const dir=s.flow?1:alignment<0?-1:1
   const along=(p.x-s.x)*s.dx+(p.z-s.z)*s.dz
   const center=clamp(along,.35,s.l-.35)
   const dist=hypot(p.x-s.x-s.dx*center,p.z-s.z-s.dz*center)
   if(dist>radius||(!same&&s.fw!==road.fw))continue
   const margin=max(0,s.r-1.05)
   const current=((p.z-s.z)*s.dx-(p.x-s.x)*s.dz)*dir
   const lanes=[clamp(current,-margin,margin),min(1.85,margin),0,margin]
   if(!s.flow)lanes.push(min(.85,margin))
   else lanes.push(-margin*.55,-margin)
   const sides=[...new Set(lanes)]
   for(const back of steps){
    if(abs(back)>radius)continue
    const d=center-dir*back
    if(d<.3||d>s.l-.3)continue
    for(const side of sides){
     const a=on(s,d,side*dir),gap=distance(p,a)
     if(gap>radius||abs(a.y-level)>1.5+.39*gap)continue
     a.yaw=s.yaw+(dir<0?PI:0)
     const progress=ahead(p,a.x,a.z)
     // Off-road crashes can leave every legal street in front of the
     // rider. Only the extended search considers those options.
     if(progress>2.2&&!relax)continue
     const cost=gap+(same?0:s.n===road.n?3:13)+12*(1-abs(alignment))+max(0,progress)*3
     options.push({a,cost:cost+(s.flow||side>=-.3?0:18)+(s.flow&&alignment<0?4:0)})
    }
   }
  }
  options.sort((x,y)=>x.cost-y.cost)
  if(contained){
   for(const {a} of options)if(distance(a,p)<2.6&&clear(a,obstacles,.8))return a
   // No legal space at the kerb. Don't teleport through a police line.
   if(!relax)return null
  }
  for(const {a} of options)if(clear(a,obstacles))return a
  if(relax)for(const {a} of options)if(clear(a,obstacles,2.4))return a
  return null
 }
 return {find,remember,get lastRoad(){return trail[0]},reset(){trail.length=0}}
}
