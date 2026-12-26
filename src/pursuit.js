// Patrol navigation uses the same centre lines as the route map. Metres, seconds,
// yaw zero faces -Z. Only observation snapshots enter the navigation functions.
const {sin,cos,abs,min,max,hypot,atan2,PI}=Math
const clamp=(v,l,h)=>max(l,min(h,v))
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const bearing=(a,b)=>atan2(b.x-a.x,a.z-b.z)
const wrap=t=>atan2(sin(t),cos(t))
const end=(s,n)=>s.a===n?s.b:s.a
const drivable=s=>s.main&&!s.closed&&s.r>=1.85&&!['steps','footway','pedestrian'].includes(s.e.cls)
const along=(p,s)=>clamp((p.x-s.x)*s.dx+(p.z-s.z)*s.dz,0,s.l)

// Charge only the first few seconds of a real obstruction. Waiting in
// a queue must not freeze a search indefinitely or compound another trick.
export const blockGrace=.6, blockLimit=4
export function heatRate(p,blocked,road){
 if(p.donut>.35||blocked>blockGrace&&blocked<blockLimit||p.wheel>.1||p.air)return .35
 const highway=road?.fw||road?.e?.cls==='trunk'||road?.n==='Golden Gate Bridge'||road?.n==='Bay Bridge'
 const over=abs(p.v)-(highway?80:50)*.44704
 return over>0?min(1.8,.5+over*.1):-1.45
}

// A patrol can hold a rolling box at low speed. Compare velocity vectors
// so passing a parked car or meeting one head-on cannot start the clock.
export const arrestSpeed=18*.44704, releaseSpeed=20*.44704
export function canDetain(a,p,slide=null,holding=false){
 if(!a.seen||p.air||dist(a,p)>=8.5||abs(p.y-a.y)>=1.85)return false
 const vx=slide?slide.x:p.v*sin(p.yaw),vz=slide?slide.z:-p.v*cos(p.yaw)
 const speed=hypot(vx,vz)
 if(slide||speed<4){
  if(speed>=4)return false
  if(holding&&abs(a.v)<9)return true
  return abs(a.v)<4.8&&hypot(a.v*sin(a.yaw)-vx,-a.v*cos(a.yaw)-vz)<3.8
 }
 if(speed>=(holding?releaseSpeed:arrestSpeed))return false
 return a.v>0&&hypot(a.v*sin(a.yaw)-vx,-a.v*cos(a.yaw)-vz)<(holding?5:4)
}

// Tall traffic can hide a bike. Clip the sight segment against each vehicle
// in its local coordinates, including an oblique view down a long bus.
export function screens(a,b,cars,eye=a.y+1.48,target=b.y+1.25){
 for(const c of cars){
  if(!(c.len>6||c.kind==='bus'||c.kind==='van'||c.kind==='streetcar'||c.kind==='cablecar'))continue
  const x=a.x-c.x,z=a.z-c.z,dx=b.x-a.x,dz=b.z-a.z
  if(abs(x)>abs(dx)+16||abs(z)>abs(dz)+16)continue
  const f=sin(c.yaw),g=cos(c.yaw)
  let lo=0,hi=1
  for(const [offset,rate,r] of [[x*f+z*g,dx*f+dz*g,(c.len||8)/2],[x*g-z*f,dx*g-dz*f,(c.wide||2.4)/2]]){
   if(abs(rate)<.0001){if(abs(offset)>r)hi=-1;continue}
   const u=(-r-offset)/rate,v=(r-offset)/rate
   lo=max(lo,min(u,v));hi=min(hi,max(u,v))
  }
  if(lo>=hi)continue
  const y=eye+(target-eye)*(lo+hi)*.5-c.y
  if(y>0&&y<(c.len>6?3.25:2.15))return true
 }
 return false
}

export function patrolDriving({nearest,on,world,cops,returning,player}){
 // Walk a prediction along connected roads. At the first fork, outer units
 // can cover a different exit. Never read the hidden player's current heading.
 function project(report,metres,branch=0){
  let s=nearest(report).s,d=along(report,s),dir=s.flow||cos(report.yaw-s.yaw)>=0?1:-1
  for(let count=0;count<50;count++){
   const left=dir>0?s.l-d:d
   if(left>=metres){d+=dir*metres;break}
   metres-=left
   const n=dir>0?s.b:s.a,yaw=s.yaw+(dir<0?PI:0)
   d=dir>0?s.l:0
   const turns=n.links.filter(l=>l!==s&&drivable(l)&&(!l.flow||l.a===n))
   if(!turns.length)break
   const score=l=>cos(bearing(n,end(l,n))-yaw)+(l.n===s.n?.26:0)
   turns.sort((u,v)=>score(v)-score(u))
   const choice=min(branch,turns.length-1)
   if(choice)branch=0
   s=turns[choice];dir=s.a===n?1:-1;d=dir>0?0:s.l
  }
  const q=on(s,d,dir*min(1.5,s.r*.29))
  if(dir<0)q.yaw+=PI
  return {...q,v:0}
 }

 // Local best-first search. Start and finish partway down an edge so a
 // patrol doesn't turn back for a node it already drove through.
 function route(a,goal){
  const from=nearest(a).s,to=nearest(goal).s
  const d=along(a,from),t=along(goal,to)
  const right=(goal.z-to.z)*to.dx-(goal.x-to.x)*to.dz
  const stop=on(to,t,clamp(right,1.2-to.r,to.r-1.2))
  if(from===to&&(!to.flow||t>=d-3))return [stop]
  const open=[],cost=new Map()
  let best=Infinity,finish=null
  function offer(n,g,prev,s){
   if(g>=(cost.get(n)??Infinity)||g>420)return
   cost.set(n,g)
   const state={n,g,prev,s,rank:g+dist(n,stop)}
   open.push(state)
   const tail=n===to.a?t:n===to.b&&!to.flow?to.l-t:Infinity
   if(g+tail<best){best=g+tail;finish=state}
  }
  const forward=cos(from.yaw-a.yaw)
  offer(from.b,from.l-d+(forward<-.4?22:0),null,from)
  if(!from.flow)offer(from.a,d+(forward>.4?22:0),null,from)
  for(let count=0;open.length&&count<180;count++){
   let i=0
   for(let k=1;k<open.length;k++)if(open[k].rank<open[i].rank)i=k
   const q=open[i];open[i]=open.at(-1);open.pop()
   if(q.rank>=best)break
   if(q.g!==cost.get(q.n))continue
   const yaw=bearing(end(q.s,q.n),q.n)
   for(const s of q.n.links){
    if(s===q.s||!drivable(s)||s.flow&&q.n!==s.a)continue
    const n=end(s,q.n)
    const turn=1-cos(bearing(q.n,n)-yaw)
    offer(n,q.g+s.l+turn*5+(s.e.cls==='service'?3:0),q,s)
   }
  }
  if(!finish)return null
  const path=[stop]
  for(let q=finish;q;q=q.prev){
   const s=q.s,dir=s.b===q.n?1:-1
   if(dist(q.n,path.at(-1))>1.3)path.push(on(s,dir>0?s.l:0,dir*min(1.65,s.r*.28)))
  }
  return path.reverse()
 }

 // Capsule approximation of the 5.15 x 2.03 m SUV. Test traffic and street
 // furniture in the city collider, and other units in their own local axes.
 function occupied(a,x,z,y,r){
  const hit=world.collide(x,z,r,y).hit
  if(hit)return hit
  for(const group of [cops,returning])for(const b of group){
   const dx=x-b.x,dz=z-b.z
   if(b===a||abs(dx)>5||abs(dz)>5||abs(b.y-y)>2.5)continue
   const f=sin(b.yaw),g=-cos(b.yaw)
   if(abs(dx*f+dz*g)<2.53+r&&abs(dz*f-dx*g)<1+r)return b
  }
  return null
 }
 function fits(a,x,z,y,yaw){
  for(const d of [1.55,0,-1.55]){
   const u=x+d*sin(yaw),v=z-d*cos(yaw)
   if(occupied(a,u,v,y,1.04))return false
   if(abs(player.y-y)<2&&hypot(player.x-u,player.z-v)<6)return false
  }
  return true
 }

 return {project,fits,route}
}
