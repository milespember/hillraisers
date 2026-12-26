import {Vector3} from 'three/webgpu'

const {sin,cos,atan2,max,min,abs,PI,log,exp}=Math
const clamp=(n,a,b)=>min(b,max(a,n))
const cue=(a,b,t)=>{const x=clamp((t-a)/(b-a),0,1);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+(b-a)*t

// Cues are relative to the dive (in) or the arrival at street level (near).
// Leave room at altitude for the next location to load between previews.
export const parts=[
 {color:'#ff9048',mode:'Hooligan Mode',key:'G',place:'Howard Street · SoMa',in:6.15,near:9.06,out:18.68,end:20.92},
 {color:'#93dcff',mode:'Time Trials',key:'T',place:'Sunset Air',in:21.53,near:24.34,out:28.22,end:30.44},
 {color:'#86e2ca',mode:'Free Roam',key:'W',place:'The Embarcadero',in:31.05,near:33.53,out:43.13,end:45.32}
]
// The show-off. Let the wheelies play out before the sirens interrupt.
const policeCut=4.42,crewCut=6.68
const streetTime=(t,s)=>clamp(t,-2.4,s.out-s.near+1.75)
export const calls=[
 ['challenge',parts[0].in+.13],['wager',parts[0].near-.54],
 ['lights',parts[0].near+policeCut+.08],['jail',parts[0].near+crewCut+.26]
]
const start=parts[0].in,finish=parts.at(-1).end
export function timing(time){
 const shot=parts.findIndex((s,i)=>i===2||time<(s.end+parts[i+1].in)/2)
 const s=parts[shot],local=time-s.near
 const title=time<start-.28?-1:shot
 const opacity=title<0?cue(.44,1.04,time)*(1-cue(start-.86,start-.28,time)):
  cue(s.in-.2,s.in+.31,time)*(1-cue(s.out+.05,s.out+.63,time))
 const fade=1-cue(0,1.16,time)+cue(finish-.79,finish+.09,time)
 return {time,shot,s,local,title,opacity,fade,pursuit:shot===0&&local>=policeCut}
}

export function opening(ctx,paths,course,map){
 const cam=ctx.camera.clone()
 const cv=document.getElementById('flyLines'),g=cv.getContext('2d')
 const town=paths.find(c=>c.name==='Howard Street')
 const coast=paths.find(c=>c.name==='Pier to Pier')
 const jump=course.jumps.find(j=>j.s.n==='35th Avenue')??course.jumps.at(-1)
 const approach=course.gates.findLastIndex(g=>g.d<jump.d)
 const anchors=[town.junction,jump,coast.gates[6]]
 const routes=[town,course,coast]
 // Unwrap each heading around a fixed point on its own camera path.
 // A crossing of -pi/pi must not turn a descent into a full spin.
 const bearings=anchors.map(p=>atan2(sin(p.yaw),cos(p.yaw)))
 let alpha=1,scale=1,seconds=0
 const f={shot:-1,steps:0,end:finish+.16,wait:0,sky:-1}
 function lane(x,z){
  const a=anchors[f.shot]
  if(!a)return false
  const dx=x-a.x,dz=z-a.z
  const along=abs(dx*sin(a.yaw)-dz*cos(a.yaw)),across=abs(dx*cos(a.yaw)+dz*sin(a.yaw))
  // Clear the crossing and the two approach lanes on 1st for the turn.
  if(f.shot===0)return along<190&&across<10||along<10&&across<28
  return along<210&&across<(f.shot===1?5.4:3.45)
 }
 function rider(pass){
  const {shot,local,s}=pass
  if(shot===1)return course.at(jump.d-56)
  const c=routes[shot],t=streetTime(local,s)
  // Let the pack clear 1st Street, then accelerate out of the ambush.
  const run=max(0,t-policeCut-1.7),v=shot===0?13.2+2.8*run:17.8
  const d=anchors[shot].d+(shot===0?12+13.2*(t-policeCut)+1.4*run*run:v*(t-4.8))
  const side=shot===0?0:1.1
  const a=c.at(d-6,side),b=c.at(d,side),e=c.at(d+6,side)
  const yaw=atan2(e.x-a.x,a.z-e.z)
  const bend=atan2(e.x-b.x,b.z-e.z)-atan2(b.x-a.x,a.z-b.z)
  return {x:(a.x+2*b.x+e.x)/4,z:(a.z+2*b.z+e.z)/4,yaw,v,s:b.s,deck:b.deck,
   wheel:shot===0 ? .58*cue(1.83,2.48,t)*(1-cue(3.63,4.38,t)) : 0,
   lean:clamp(-Math.atan(sin(bend)*v*v/(6*9.81)),-.54,.54),d}
 }
 function trialGate(p){
  const along=(p.x-jump.x)*sin(jump.yaw)-(p.z-jump.z)*cos(jump.yaw)
  return {course,index:along>course.gates[approach].d-jump.d+2?approach+1:approach}
 }
 function showRoute(guide,r){
  const next=town.legs.findIndex(a=>a.s===r.s)
  if(next<0)return
  guide.plan({...town.at(r.d),d:0},town.legs.slice(next).map(l=>l.b),town.at(town.distance),false)
 }
 function crew(r,id,t){
  // Jax and Ace flank Rider. Ace lifts first as he names the stakes.
  t=streetTime(t,parts[0])
  const up=cue(-1.08,.94,t)*(1-cue(4.1,6.75,t))
  const along=[-1.45+1.93*up,-4.6,-2.2+1.86*up,-5.7][id]+.55*sin(1.4*t+id)
  const right=[-1.95-.53*up,3.48,2.05,-3.32][id]+.26*sin(1.58*t+id)
  const glance=(id===0?-.53:id===2?.57:0)*cue(-.97,-.21,t)*(1-cue(.4,.95,t))
  const loft=id===2?.64*cue(.98,1.6,t)*(1-cue(3.78,4.46,t)):
   id===0?.59*cue(1.19,1.81,t)*(1-cue(3.84,4.55,t)):0
  return {...town.at(r.d+along,right),v:r.v+.77*cos(1.4*t+id),rate:0,loft,glance}
 }
 // Two cruisers turn right from 1st onto Howard. Concentric arcs give
 // each car its own lane. Match position, heading and speed at both ends.
 function patrol(id,t){
  const elapsed=streetTime(t,parts[0])-policeCut-id*.25
  const radius=id?12:8,speed=id?10.8:8.9
  const turn=clamp(elapsed*speed/radius,0,PI/2)
  const straight=max(0,elapsed-PI*radius/(2*speed))
  const accelerate=min(straight,(26-speed)/5)
  const v=speed+5*accelerate
  const along=10-radius*cos(turn)+straight*v-2.5*accelerate*accelerate
  const right=10-radius*sin(turn)-min(0,elapsed)*speed
  const q=town.at(town.junction.d+along,right)
  return {...q,yaw:q.yaw+turn-PI/2,v,rate:turn>0&&turn<PI/2?speed/radius:0,seen:true,slot:id}
 }
 const lines=routes.map(c=>Array.from({length:160},(_,j)=>c.at(c.distance*j/159)))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const projected=new Vector3()
 function drawLine({time,s,shot},p){
  const ratio=min(1.6,devicePixelRatio),w=innerWidth,h=innerHeight
  if(cv.width!==Math.round(w*ratio)||cv.height!==Math.round(h*ratio)){
   cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio);g.setTransform(ratio,0,0,ratio,0,0)
  }
  g.clearRect(0,0,w,h)
  const opacity=cue(s.in-.58,s.in+.04,time)*(1-cue(s.end-.26,s.end+.17,time))*alpha
  if(!alpha||!f.ready)return
  function project(point){
   projected.set(point.x,point.y*scale+2,point.z).project(cam)
   projected.x=(1+projected.x)*w/2;projected.y=(1-projected.y)*h/2
   return projected
  }
  g.lineJoin=g.lineCap='round'
  if(opacity<.005)return
  g.globalAlpha=opacity
  if(shot!==2){
   g.beginPath()
   let joined=false
   for(const pt of lines[shot]){
    const v=project(pt)
    if(v.z>=1||v.z<=-1){joined=false;continue}
    if(joined)g.lineTo(v.x,v.y)
    else g.moveTo(v.x,v.y)
    joined=true
   }
   g.strokeStyle='#06121aab';g.lineWidth=6;g.stroke()
   g.strokeStyle=shot===0?'#aaff25':s.color;g.lineWidth=shot===0?4:3;g.stroke()
   if(shot===0&&!reduced.matches){
    g.setLineDash([8,46]);g.lineDashOffset=-time*64
    g.strokeStyle='#f9ffdf';g.lineWidth=4;g.stroke();g.setLineDash([])
   }
  }
  const v=project(p),phase=time%1.3/1.3
  if(v.z>=1||v.z<=-1||!Number.isFinite(v.x+v.y))return
  g.strokeStyle=s.color;g.lineWidth=2
  g.beginPath();g.arc(v.x,v.y,11+22*phase,0,2*PI);g.globalAlpha=opacity*(1-phase);g.stroke()
  g.beginPath();g.arc(v.x,v.y,8,0,2*PI);g.globalAlpha=opacity;g.fillStyle='#0d1a22';g.fill();g.stroke()
  g.beginPath();g.arc(v.x,v.y,3.8,0,2*PI);g.fillStyle='#fff';g.fill()
 }

 function track(camera,p,pass){
  const {shot,s,local,time:t}=pass,trial=shot===1,roam=shot===2
  const inOut=cue(s.in,s.near,t)*(1-cue(s.out,s.end,t))
  const near=cue(s.near-.72,s.out+.68,t)
  // Show the wheelies together, cut to the police on Nova's
  // reaction, then pull both units and the crew into one frame.
  const close=shot===0&&local>=policeCut&&local<crewCut
  const air=cue(.92,2.55,local)*(1-cue(2.78,4.03,local))
  const angle=trial?-.14-1.12*air:roam?-.98+.85*near:
   PI+.27+.24*cue(.1,2.4,local)-.60*cue(2.65,7.6,local)
  const range=(trial?5.95+1.37*air+2.9*(1-cue(-.19,.97,local)):roam?5.35+1.46*near:9.8)*max(1,1.12/camera.aspect)
  const high=max(17400,22400/camera.aspect)*(1.07-.14*cue(0,start+.2,t))
  const d=exp(mix(log(high),log(range),inOut))
  const focus=1-(1-cue(0,.43,inOut))*(d/high)**1.28
  const tilt=cue(2.32,start+.2,t),globeAngle=tilt*(-.29+.024*t*36/finish)
  const flat=trial?.145-.195*air:roam?.054+.09*near:.19
  const low=cue(s.near-.94,s.near+.07,t)*(1-cue(s.out-.22,s.out+.83,t))
  const pitch=mix(.76+.50*cue(1600,160,d),flat,low)
  const ref=bearings[shot],heading=ref+atan2(sin(p.yaw-ref),cos(p.yaw-ref))
  const yaw=mix(globeAngle,heading+angle,cue(.035,.93,inOut))
  const under=cue(45,7,d),lead=trial?.12:roam?-.045:-3.55
  const aim=new Vector3(mix(520,p.x,focus),mix(45,p.y+.84,focus),mix(-1470,p.z,focus))
  aim.x+=under*sin(p.yaw)*lead;aim.z-=under*cos(p.yaw)*lead
  if(trial)aim.y-=under*clamp(p.lift*.155,0,.65)
  const elevation=mix(PI/2-.00001,pitch,tilt)
  const eye=cam.position
  eye.set(aim.x-sin(yaw)*d*cos(elevation),aim.y+d*sin(elevation),aim.z+cos(yaw)*d*cos(elevation))
  if(close){
   // Hard cut as the last quad clears the corner. Track the inside car
   // through the turn, then pull ahead to frame both flashing light bars.
   const u=(local-policeCut)/(crewCut-policeCut)
   const a=patrol(0,local),b=patrol(1,local)
   const corner=town.at(town.junction.d+10.5+17*u*u,-5.6+5.9*cue(.09,.88,u))
   eye.set(corner.x,corner.y+1.65,corner.z)
   aim.set(mix(a.x,b.x,.38),mix(a.y,b.y,.38)+1.18,mix(a.z,b.z,.38))
  }
  if(d<90){
   const street=ctx.world.height(eye.x,eye.z)
   eye.y=max(eye.y,street+(trial?ctx.rampRise(eye.x,eye.z):0)+.75)
  }
  cam.aspect=camera.aspect;cam.fov=mix(48,trial?44:roam?39:51,under);cam.near=max(.09,d*.003);cam.far=145000
  cam.lookAt(aim);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  alpha=cue(0,1,log(d/265)/log(1810/265))
  scale=1+1.05*cue(1800,14900,d);seconds=t
  // Keep the full-detail renderer near the rider while its location warms.
  // From the beginning of the blend both projections are coincident.
  camera.position.copy(eye)
  if(alpha===1){
   // Warm only the street we'll actually enter, never an unrelated block
   // underneath the center of the citywide frame.
   camera.position.sub(aim).setLength(1810).add(new Vector3(p.x,p.y+.84,p.z))
  }
  camera.quaternion.copy(cam.quaternion);camera.fov=cam.fov
  camera.near=min(5.43,cam.near);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  f.distance=d;f.alpha=alpha
  drawLine(pass,p)
  return (shot===0?.39:.26)*cue(58,5,d)
 }
 let rendered=0
 return Object.assign(f,{lane,rider,track,crew,patrol,jump,trialGate,showRoute,
  draw(streetFrame){
   // While high, give the street shaders occasional warm-up frames.
   // Draw continuously during the final approach and the whole dissolve.
   const warm=!f.ready||f.distance<3900||rendered%6===0
   if(!rendered&&!f.distance)return
   map.draw(cam,alpha,scale,seconds,streetFrame,warm)
   rendered++
  },
  dispose(){map.dispose();cv.width=1}
 })
}
