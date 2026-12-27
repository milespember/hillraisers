import {rideHints} from './rideHints.js'
import {createCrewRiding} from './crewRiding.js'
import {createPhysics} from './physics.js'
import {createBikeModel} from './bikeModel.js'
import {createSound} from './engineSound.js'
import {pi,tau,sin,cos,sqrt,abs,min,max,floor,hypot,atan2,clamp,mix,sm,damp,sq,dist,angle,wrap} from './maths.js'
import {G,player,gear,gearScale,wheelbase} from './game.js'
import {feetText,miles,distanceText,elevationText,scaleInterval} from './units.js'
import {rideOptions,lighting} from './rideOptions.js'
import {Wanted} from './heat.js'
import {navigatePanel,startLights,pauseReadout,textChange} from './interface.js'
import {attribute} from 'three/tsl'
import {meetRoute} from './meetRoute.js'
import {roadGuide} from './roadGuide.js'
import {atlasSearch} from './atlas-search.js'
import {mapCamera,cityChart} from './atlas.js'
import {Arrest,chaseDisplay} from './arrest.js'
import {patrolDriving,screens,blockGrace,blockLimit} from './pursuit.js'
import {createPolice} from './police.js'
import {createCrash} from './crash.js'
import {cameraGuard,remountProgress} from './cameraGuard.js'
import carSizes from './features/cars/sizes.json'
import {planner} from './hunter.js'
import {createRingMarker} from './ringMarker.js'
import {DONUT,GATE,ringEdge,briefings,rideRing,resetRing} from './rings.js'
import {createRace,ordinal} from './race.js'
import {streetHud} from './street.js'
import {createFlares,createAir,airVectors} from './airUnit.js'
import * as Handling from './handling.js'
import * as Tricks from './tricks.js'
import './tricks.css'
import * as Roll from './wheelie.js'
import {flightMap} from './flight-map.js'
import {opening,timing,calls} from './opening.js'
import {demo} from './demo.js'
import {ridingEffects} from './riding-effects.js'
import {rush} from './features/light/film.ts'
import {own as headlight} from './core/beams.ts'
import {recoveryPlanner,trialAnchor} from './recovery.js'
import {channel,riders} from './channel.js'
import {spotter} from './spotter.js'
import {helmet as helmetDisplay} from './helmet.js'
import {resetBackout} from './crewRecovery.js'
import {crewLife} from './crew.js'
import './crew.css'
import './street.css'
import {limits,trimRoads,roadblocks} from './closures.js';
import {prepareMotors} from './motors.js';
import * as Flight from './flight.js';
import {dune} from './dunes.js'
import * as Trial from './trials.js';
import {RideLog} from './run.js';
import {recap} from './recap.js';
import {station} from './music.js';
import {read,save} from './preferences.js';
export async function motorbike(ctx,THREE){
const $=s=>document.getElementById(s),T=THREE,V=T.Vector3;
const grid=new Map(),buildMap=new Map(),size=128,idx=(a,b)=>a+b*1024,cell=(x,z)=>idx(floor(x/size),floor(z/size)),radii=[4.25,2.92,2.55,2.08,1.3],empty=[];
function add(map,key,obj){if(!map.has(key))map.set(key,[]);map.get(key).push(obj)}
function closest(x,z,list=grid.get(cell(x,z))||empty,name=''){
 let near=1e10,b=null,t=0;
 for(let s of list){
  if(s.closed||name&&s.n!==name)continue;
  let dx=x-s.x,dz=z-s.z,f=clamp((dx*s.u+dz*s.v)/(s.l*s.l),0,1),d=hypot(dx-f*s.u,dz-f*s.v)-s.r;
  if(d<near){near=d;b=s;t=f}
 }
 return b?{d:near,s:b,x:b.x+t*b.u,z:b.z+t*b.v}:{d:1e9}
}
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
let sun,sky,water,front,rear;

// Fabric branding is shared by the two temporary race arches and the rider.

// Bake immobile pieces by material. Each animated pivot keeps a local batch.

// Rise on the pegs as the front comes up. The eyes and both shoulders
// shift together relative to the handlebar pivot.

let toastT=0;

let fadeReason='';

// SI units. v is signed speed along the track, or horizontal speed in flight.

// Fixed in world space so a rut stays put on a second pass. No frame-based
// random impulses. The front and rear visit the same patch at different times.

// Broad, sparse rises in the tire path. Evaluate the height, directional
// slope and curvature of one smooth footprint in a single pass.

// Use the steering pivot and rider lean of the rendered bike. Project the
// wheels, frame, jacket, helmet, grips and elbows onto the ground plane.

const still=matchMedia('(prefers-reduced-motion: reduce)')
// The fall has one camera track from impact to remount. Use the last
// rendered pose, never the new bike position from a recovery physics step.
let fallView=null,chaseReach=null
const guard=cameraGuard(ctx.world,carSizes),headPoint=new V(),landingEye=new V()
function smoothFall(dt,fov){
 const camera=G.camera
 const track=fallView
 if(!track)return fov
 if(G.mode!=='ride'||track.view!==G.view){fallView=null;return fov}
 if(G.downed){
  const y=damp(track.pos.y,camera.position.y,8,dt)
  track.pos.lerp(camera.position,1-Math.exp(-dt*18));track.pos.y=y
  track.rot.slerp(camera.quaternion,1-Math.exp(-dt*11))
  track.fov=damp(track.fov,fov,9,dt)
  camera.position.copy(track.pos);camera.quaternion.copy(track.rot)
  return track.fov
 }
 // Traffic can push the safe remount well away from the fallen rider.
 // Measure eye to eye, including the chase offset and heading change.
 // Use short acceleration ramps and constant speed in between. Keep the
 // transition bounded even when the closest clear street is far away.
 const ramp=.14
 if(!track.duration){
  track.duration=clamp(ramp+max(track.pos.distanceTo(camera.position)/17,
    abs(track.pos.y-camera.position.y)/6,track.rot.angleTo(camera.quaternion)/3.2),.44,1.45)
 }
 const k=remountProgress(track,dt,guard.pace)
 camera.position.lerp(track.pos,1-k)
 camera.quaternion.slerp(track.rot,1-k)
 // A wall on the way can leave the eye behind. Let it catch up at its own
 // pace rather than cutting across the last few metres.
 if(k===1){
  track.late=(track.late||0)+dt
  if(guard.behind(camera.position)<.3||track.late>1.1)fallView=null
 }
 return mix(track.fov,fov,k)
}
function cameraUpdate(dt){
 let p=player,speed=abs(p.v),bed=p.surface;
 const bodyRise=.2*bed.mound,bodyY=p.y-bed.mound;
 const suspension=p.heave+bodyRise;
 bed.vision=damp(bed.vision,p.lean,15-7*bed.road,dt);

 if(G.mode!=='ride')p.camPitch=damp(p.camPitch,p.pitch,7.4,dt);
 G.bike.position.set(p.x,bodyY+.003+suspension+.072*(1-cos(p.lean)),p.z);
 G.bike.position.y+=.746*(sin(p.pitch+p.wheel)-sin(p.pitch))+.352*(1-cos(p.wheel));
 G.bike.rotation.set(p.pitch+p.dive+p.wheel,-p.yaw,p.lean,'YXZ');
 for(let w of spin){
  const tilt=p.air?0:clamp(p.pitch-p.roadPitch,-.064,.064);
  const profileTilt=(bed.bumpF.y-bed.bumpR.y)/wheelbase;
  let dy=clamp((-suspension+(p.dive+tilt+profileTilt)*w.position.z)/max(.67,cos(p.lean)),-.085,.106);
  w.position.y=.352+dy;
  for(let set of w.userData.joints)set(dy)
 }
 G.bikeShade.position.set(p.x,p.y,p.z);
 G.bikeShade.rotation.y=-p.yaw;
 G.bikeShade.material.opacity=.76/(1+max(0,p.lift)*4.2);
 const occlusion=G.bikeShade.geometry.attributes.position,dx=cos(p.yaw),dz=sin(p.yaw);
 for(let i=0;i<occlusion.count;i++){
  let u=occlusion.getX(i),v=occlusion.getZ(i);
  occlusion.setY(i,ground(p.x+u*dx-v*dz,p.z+u*dz+v*dx)-p.y+.023);
 }
 occlusion.needsUpdate=true;
 const rise=riderRise(p);
 const dirtStyle=p.looseness||0;
 if(!G.downed){
  G.torso.rotation.x=-p.dive*.65-.205*sm(min(1,speed/43))-.34*rise;
  G.torso.position.y=-G.landing*.52+.14*rise;
  G.torso.position.z=-G.torso.rotation.x*.96;G.torso.position.y+=.96*(1-cos(G.torso.rotation.x));
  G.torso.rotation.z=p.lean*(.20-.46*dirtStyle);
  G.torso.position.x=p.lean*(.098-.22*dirtStyle);
 }
 G.bars.rotation.y=barAngle(p);
 spin[0].rotation.order='YXZ';
 spin[0].rotation.y=G.bars.rotation.y;
 G.camAngle+=Math.atan2(sin(p.yaw+p.slip-G.camAngle),cos(p.yaw+p.slip-G.camAngle))*(1-Math.exp(-dt*(p.donut>.28?4.1:9)));
 if(!G.drag)G.orbit=damp(G.orbit,0,G.view===1?9:5,dt);
 let a=G.camAngle+G.orbit+.65*p.lookAhead,f=sin(a),g=-cos(a),c=G.camera.position;
 animateCockpit(p,dt);
 if(G.downed)supportBike(ground)
 G.armature.visible=G.view!==1||!!G.downed
 G.rider.visible=!G.downed||G.view!==1
 G.helmet.visible=G.torso.visible=G.view!==1
 document.body.classList.toggle('riding',G.view===1&&G.mode==='ride');
 if(G.mode==='tour')return;
 if(G.downed&&G.mode==='ride'&&fallView?.down!==G.downed){
  guard.beginFall()
  fallView={down:G.downed,view:G.view,pos:c.clone(),rot:G.camera.quaternion.clone(),fov:G.camera.fov,time:0,duration:0,delay:0}
 }
 const rear=G.mode==='ride'&&!G.downed&&!!G.keys.KeyB;
 if(rear){
  // Shoulder check from behind the helmet. Keep the controls and chosen camera.
  const x=sin(p.yaw),z=-cos(p.yaw);
  c.set(p.x-x*.94,p.y+1.68+suspension*.35,p.z-z*.94);
  G.camera.lookAt(p.x-8*x,p.y+1.03-8*sin(p.camPitch),p.z-8*z);
  G.camera.rotateZ(-p.lean*.095)
 }else if(G.mode=='home'){
  let u=p.yaw-.79+.13*sin(G.clock*.23),d=3.36;
  c.set(p.x-sin(u)*d,p.y+1.19+sin(G.clock*.26)*.12,p.z+cos(u)*d);
  G.camera.lookAt(p.x+sin(u)*.32-1.42*cos(u),p.y+.91,p.z-cos(u)*.32-1.42*sin(u))
 }else if(G.downed?.eye){
  // Keep the horizon tied to the road, independent of the spinning bike,
  // bouncing limbs and momentary corrections at the kerb.
  const d=G.downed,e=d.eye,t=d.t,fall=sm(clamp(t/.76,0,1))
  const heading=d.heading+clamp(wrap(d.dir-d.heading),-.55,.55)*.45*fall
  f=sin(heading);g=-cos(heading)
  const road=sampleHeight(e.x,e.z,d.riderDeck)
  if(G.view===1){
   const roll=still.matches?0:d.side*.64*fall
   c.set(e.x,max(road+mix(1.57,.51,fall),e.y+.08),e.z)
   G.camera.rotation.set(-.14,-heading,-roll,'YXZ')
  }else{
   const x=mix(p.x,e.x,.6),z=mix(p.z,e.z,.6),y=mix(p.y,road,.6)
   const r=(G.view===2?7.4:4.9)+dist(p,e)*.48
   const q=clipCam({x,z,y,deck:p.deck},f,g,r)
   c.set(x-f*q,max(y+1.6+q*.25,ground(x-f*q,z-g*q)+1),z-g*q)
   G.camera.lookAt(x,y+.55+max(0,e.y-road-1)*.3,z)
  }
 }else if(G.view==1){
  G.bike.updateMatrixWorld(true);
  const tuck=sm(clamp((speed-9)/30,0,1));
  const look=p.lookAhead;
  const flight=sm(clamp(p.airTime/.32,0,1));
  // Anchor the eye to the frame in metres. Keep the intersection visible
  // over the instruments during wheelies, even at the balance point.
  c.set(-p.lean*.041,1.638-.03*tuck+.155*rise+p.headDip+.022*flight,
    .093-.02*tuck-.303*rise-.021*flight).applyMatrix4(G.bike.matrixWorld);
  // The hands and fork follow the tyre. The rider can keep their gaze
  // steadier than the frame over short ripples, especially when leaned.
  const headRoll=mix(p.lean,bed.vision,.68+.19*bed.road);
  const headPitch=p.camPitch*(1-.39*flight)+.088*rise-.172+p.dive*.36+tuck*.017+.42*p.headDip;
  G.camera.rotation.set(headPitch,-p.yaw-.78*p.slip-look,headRoll*.46,'YXZ');

 }else{
  p.trailView=damp(p.trailView,dirtStyle*sm(clamp(speed/8,0,1)),4.5,dt);
  const reach=clipCam(p,f,g,G.view==2?8:4.2+speed*.018+p.trailView*1.02)
  // Pull in before a wall, ease back out after clearing the corner.
  const d=chaseReach=chaseReach==null||!dt?reach:min(reach,damp(chaseReach,reach,8,dt))
  c.set(p.x-d*f,bodyY+suspension*.59+(G.view==2?4.1:2.31+.31*p.trailView)+p.dive*2-sin(p.camPitch)*d*.76,p.z-d*g);
  c.y=max(c.y,ground(c.x,c.z)+1.22);
  G.camera.lookAt(p.x+3.7*f,bodyY+suspension*.59+(G.view==2?.73:1.04-.19*p.trailView)+sin(p.camPitch)*3.7,p.z+3.7*g);
  G.camera.rotateZ(p.lean*.07)
 }
 let fov=rear?61:G.mode=="home"?48:G.view==1?min(91,74+max(0,1.52-G.camera.aspect)*30+min(8,speed*.213)):(G.view==2?57:59)+min(11,speed*.3);
 fov+=5.5*(G.rush||0)
 // Knocks and wobble reach the eye, a little less of them through the helmet.
 const knock=(G.jolt||0)*.9+(p.wobble||0)*.10*min(1,speed/14)+(G.rush||0)*.035
 if(G.mode==='ride'&&!fallView&&!rear&&knock>.01&&!still.matches){
  const t=G.clock*61,k=knock*(G.view===1?.032:.05)
  G.camera.rotateX(k*(sin(t)+.6*sin(t*1.73)));G.camera.rotateY(k*.7*sin(t*1.31+1));G.camera.rotateZ(k*.8*sin(t*.87+2))
 }
 const transition=!!fallView
 const landing=transition&&!G.downed?landingEye.copy(c):null
 fov=smoothFall(dt,fov)
 if(abs(G.camera.fov-fov)>.05){G.camera.fov=fov;G.camera.updateProjectionMatrix()}
 if(G.mode==='ride'){
  guard.prepare(p,G.camera,[squad,...(ctx.patrolGroups||empty)])
  if(!G.downed&&G.view!==1)guard.tuck(G.bike,G.helmet,headPoint)
  guard.protect(p,G.camera,rear?'rear':G.view,transition,dt,landing)
 }

}
// Runs at the device sample rate. One crank cycle here is 720 degrees.
// Excitation follows crank angle, while the acoustic paths keep their own lengths.

let hemi,sunVec={value:new V(-.88,.71,-.43).normalize()},currentStart=0;
const vec=(x,y,z)=>new V(x,y,z);
function area(map,x,z,ex,ez,m,s){
 for(let i=floor((min(x,ex)-m)/128);i<=floor((max(x,ex)+m)/128);i++)for(let j=floor((min(z,ez)-m)/128);j<=floor((max(z,ez)+m)/128);j++)add(map,idx(i,j),s)
}
function canvas(w,h=w){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function texture(c){let m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;return m}
function mesh(g,m,group=G.scene,cast=true){let o=new T.Mesh(g,m);o.receiveShadow=true;o.castShadow=cast;group.add(o);return o}
let solid,facade;
const groups=[];
class Batch{
 constructor(){this.p=[];this.uv=[];this.c=[];this.i=[]}
 face(a,b,c,d,color,uv=[0,0,1,1],shade=1){
  let i=this.p.length/3,r=color.isColor?color:new T.Color(color);
  this.p.push(...a,...b,...c,...d);this.i.push(i,i+1,i+2,i,i+2,i+3);
  for(let k=0;k<4;k++){let f=k<2?shade:1;this.c.push(r.r*f,r.g*f,r.b*f)}
  let [x,y,u,v]=uv;this.uv.push(x,y,u,y,u,v,x,v)
 }
 box(x,y,z,w,h,d,color,yaw=0){
  let c=cos(yaw),s=sin(yaw),f=(u,v)=>[x+u*c-v*s,y-h*.5,z+u*s+v*c],l=[f(-w/2,-d/2),f(-w/2,d/2),f(w/2,d/2),f(w/2,-d/2)],r=l.map(([x,y,z])=>[x,y+h,z]);
  for(let i=0;i<4;i++)this.face(l[i],l[(i+1)%4],r[(i+1)%4],r[i],color,undefined,.74);
  this.face(...r,color);this.face(...l.reverse(),color)
 }
 beam(a,b,w,col,w2=w,N=6){
  let p=new V(...a),q=new V(...b),v=q.clone().sub(p).normalize(),u=new V().crossVectors(v,abs(v.y)<.96?new V(0,1,0):new V(1,0,0)).normalize(),t=v.clone().cross(u),l,r;
  for(let i=0;i<=N;i++){let k=i*tau/N,D=u.clone().multiplyScalar(cos(k)).addScaledVector(t,sin(k)),x=p.clone().addScaledVector(D,w).toArray(),y=q.clone().addScaledVector(D,w2).toArray();
   if(i){
    this.face(l,x,y,r,col);
    if(N>=8||abs(v.x)>.99&&N>=6){
     this.face(a,x,l,a,col);this.face(b,r,y,b,col)
    }
   }l=x;r=y}
 }
 bake(material=solid,group=G.scene,cast=true){
  if(!this.p.length)return;
  let g=new T.BufferGeometry();
  for(let [name,data,n] of [['position',this.p,3],['uv',this.uv,2],['color',this.c,3]])g.setAttribute(name,new T.Float32BufferAttribute(data,n));
  g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere();return mesh(g,material,group,cast)
 }
}
function radial(){
 let a=canvas(128),g=a.getContext('2d'),s=g.createRadialGradient(64,64,1,64,64,64);
 s.addColorStop(0,'#080610ee');s.addColorStop(.49,'#06050c96');s.addColorStop(1,'#03020900');g.fillStyle=s;g.fillRect(0,0,128,128);
 return new T.MeshBasicMaterial({map:texture(a),transparent:true,depthWrite:false,side:T.DoubleSide})
}
function nearbyRoads(x,z,d){
 let all=new Set();for(let a=floor((x-d)/128);a<=floor((x+d)/128);a++)for(let b=floor((z-d)/128);b<=floor((z+d)/128);b++)for(let s of grid.get(idx(a,b))||empty)all.add(s);return [...all]
}

const cityGraph=ctx.graph,world=ctx.world,roads=[],nodes=Array.from(cityGraph.nx,(x,i)=>({i,x,z:cityGraph.nz[i],links:[]})),surfaceGrid=new Map(),elevated=new Map();
const other=(s,n)=>s.a===n?s.b:s.a;
const geo=(lng,lat)=>({x:(lng-ctx.index.origin[0])*ctx.index.k[0],z:(ctx.index.origin[1]-lat)*ctx.index.k[1]});
const fromSmall=(x,z)=>geo(x/31680-122.4,37.79-z/40000);
function node(x,z){let n={x,z,links:[],i:nodes.length};nodes.push(n);return n}
function road(a,b,e,start=0){
 let l=dist(a,b);if(l<.01)return;
 let n=e.name||({'motorway_link':'Freeway ramp',motorway:'Freeway',service:'Service road',pedestrian:'Plaza',path:'Path'})[e.cls]||'Side street';
 let fw=e.cls.includes('motorway');
 if(n==='Dwight D. Eisenhower Highway')n='Bay Bridge';
 if([5907,12529,20292,19037,5180,12528].includes(e.id))n='I-80 East • Bryant ramp';
 let s={a,b,l,n,x:a.x,z:a.z,u:b.x-a.x,v:b.z-a.z,yaw:angle(a,b),r:clamp((e.wl+e.wr)/2,1.6,10),flow:e.oneway?1:0,fw,bridge:e.bridge,k:0,e,start};
 s.dx=s.u/l;s.dz=s.v/l;roads.push(s);a.links.push(s);b.links.push(s);
 area(grid,a.x,a.z,b.x,b.z,39,s);area(s.bridge?elevated:surfaceGrid,a.x,a.z,b.x,b.z,27,s);return s
}
const gates=limits(cityGraph);
function bends(e){
 let ax=e.pts[0],az=e.pts[1],kept=[]
 for(let i=1;i<e.at.length-1;i++){
  const x=e.pts[2*i],z=e.pts[2*i+1],u=e.pts[2*i+2],v=e.pts[2*i+3]
  if(hypot(x-ax,z-az)<1||abs((u-ax)*(z-az)-(v-az)*(x-ax))<.09*hypot(u-ax,v-az))continue
  kept.push(i);ax=x;az=z
 }
 return kept
}
function buildGraph(){
 // Trial paths and saved waypoints refer to the original bend IDs.
 // Reserve their slots before appending any new bridge geometry.
 const extra=[]
 for(let e of cityGraph.edges){
  if(!e.ride&&!e.cls.includes('motorway')&&e.cls!=='trunk'&&!e.bridge||e.cls==='cycleway'||e.cls==='path'||e.cls==='busway')continue;
  let a=nodes[e.a],d=0
  const old=cityGraph.originalDecks.get(e.id),points=new Map()
  if(old){
   let last=0
   for(const i of bends(old)){
    const s=old.at[i]*e.len/old.len
    let j=last+1
    while(j<e.at.length-2&&abs(e.at[j+1]-s)<abs(e.at[j]-s))j++
    points.set(j,node(e.pts[2*j],e.pts[2*j+1]));last=j
   }
  }
  for(const i of bends(e))if(!points.has(i)){
   const x=e.pts[2*i],z=e.pts[2*i+1]
   if(old){
    const n={i:-1,x,z,links:[]}
    points.set(i,n);extra.push(n)
   }else points.set(i,node(x,z))
  }
  points.set(e.at.length-1,nodes[e.b])
  const ids=[...points.keys()]
  if(e.span){
   // Keep existing bend IDs for trials. Only the two new abutments
   // go at the end of the node table.
   const {from,to,deck}=e.span
   const chain=ids.map(i=>[e.at[i],points.get(i)])
   for(const at of [from,to]){
    const {x,z}=cityGraph.along(e,at),n={i:-1,x,z,links:[]}
    extra.push(n);chain.push([at,n])
   }
   for(const [at,b] of chain.sort((a,b)=>a[0]-b[0])){
    if(d>=from&&d<to)road(a,b,deck,d-from)
    else road(a,b,e,d)
    a=b;d=at
   }
   continue
  }
  if(old)ids.sort((a,b)=>a-b)
  for(const i of ids){
   const b=points.get(i)
   road(a,b,e,d);a=b;d=e.at[i]
  }
 }
 trimRoads(gates,roads,node)
 for(const n of extra){n.i=nodes.length;nodes.push(n)}
 let largest=new Set(),visited=new Set();
 for(let n of nodes)if(n.links.length&&!visited.has(n)){
  let part=new Set(),q=[n];
  while(q.length){let a=q.pop();if(visited.has(a))continue;visited.add(a);part.add(a);for(let s of a.links)q.push(other(s,a))}
  if(part.size>largest.size)largest=part
 }
 for(let n of nodes)n.main=largest.has(n);
 for(let s of roads)s.main=!s.closed&&s.a.main;
}
function route(a,b,avoid=null,limit=Infinity){
 if(!a||!b||!a.main||!b.main)return [];
 let h=[],from=new Map(),cost=new Map([[a,0]]);
 function push(n,rank){let i=h.length;while(i&&h[(i-1)>>1].rank>rank){h[i]=h[(i-1)>>1];i=(i-1)>>1}h[i]={n,rank}}
 push(a,0);
 while(h.length){
  if(h[0].rank>limit)break
  let u=h[0].n,t=h.pop();
  if(h.length){
   let i=0;while(i*2+1<h.length){let j=i*2+1;if(j+1<h.length&&h[j+1].rank<h[j].rank)j++;if(h[j].rank>=t.rank)break;h[i]=h[j];i=j}h[i]=t
  }
  if(u===b){let path=[u];while(from.has(u)){u=from.get(u);path.push(u)}return path.reverse()}
  for(let s of u.links){
   if(s===avoid||s.closed)continue
   let v=other(s,u),c=cost.get(u)+s.l*(s.fw?1:s.r>5?1.09:1.2)*(s.flow&&s.b===u?3.1:1);
   if((cost.get(v)??Infinity)<=c)continue;cost.set(v,c);from.set(v,u);push(v,c+dist(v,b))
  }
 }
 return []
}
function deckY(s,d){return cityGraph.level(s.e,s.start+d)}
function deckProjection(s,x,z){
 let along=clamp((x-s.x)*s.dx+(z-s.z)*s.dz,0,s.l),u=s.x+s.dx*along,v=s.z+s.dz*along;
 return {s,x:u,z:v,along,d:hypot(x-u,z-v)-s.r,y:deckY(s,along)}
}
function nextDeck(a,x,z){
 let list=elevated.get(cell(x,z));
 if(!list)return null;
 let y=a===player?player.y:(a.root?.position.y||a.y||base(x,z)),best=null,score=100;
 for(let s of list){
  if(s.closed)continue;
  // A round end cap snaps a rider to the deck a full carriageway
  // width before the seam on wide freeway approaches.
  if(s.fw||s.e.underpass!==undefined){
   const d=(x-s.x)*s.dx+(z-s.z)*s.dz+s.start
   if(d<-.6||d>s.e.len+.6)continue
  }
  let q=deckProjection(s,x,z),gap=abs(q.y-y);
  if(q.d>1.2||gap>max(1.58,(a.lift||0)+.95)&&a.deck!==s)continue;
  let k=q.d+s.r+gap*2+(s===a.deck?-.47:0);
  if(k<score){best=s;score=k}
 }
 return best
}
function surface(x,z){return closest(x,z,surfaceGrid.get(cell(x,z))||empty)}
function nearest(p){
 if(p.deck)return deckProjection(p.deck,p.x,p.z);
 let q=p===player||p.type||p.deck===null?surface(p.x,p.z):closest(p.x,p.z);
 if(!q.s?.main){
  let l=nearbyRoads(p.x,p.z,188).filter(s=>s.main);
  q=closest(p.x,p.z,l.length?l:mainRoads)
 }
 return q
}
function closestNode(p){
 let q=nearest(p),s=q.s;
 if(!s.main)s=closest(p.x,p.z,mainRoads).s;
 return sq(s.a,p)<sq(s.b,p)?s.a:s.b
}
function base(x,z){return world.height(x,z)}
function sampleHeight(x,z,deck,probe=false){
 if(deck){
  let q=deckProjection(deck,x,z);
  // A tyre or a suspension probe can be several metres past a bend
  // while the bike centre is still on the preceding segment. Continue
  // along this deck only, never onto the nearest crossing in plan view.
  if(q.along===0||q.along===deck.l){
   const e=deck.e,p=cityGraph.on(e,x,z)
   if(p.dist<deck.r+6){
    let y=cityGraph.level(e,p.s)
    // Carry the end tangent across the last wheelbase at an abutment.
    const u=(x-p.x)*p.dx+(z-p.z)*p.dz
    if(e.len>1&&((p.s<.01&&u<0)||(p.s>e.len-.01&&u>0))){
     const step=u<0?1:-1
     y+=clamp(u,-5,5)*(cityGraph.level(e,p.s+step)-y)/step
    }
    return y+bridgeRise(x,z)
   }
  }
  if(q.d<6)return q.y+bridgeRise(x,z)
 }

 // At the entrance a forward probe is already over the underpass.
 // Keep looking for the connected deck at wheel height, even if the
 // terrain below it has dropped several metres.
 const lane=G.currentQ
 const level=world.height(x,z)+.23
 const road=world.ground(x,z,probe&&lane?.s?.fw&&lane.d<.25&&!player.air?
   max(level,player.y):level)
 const rampsHere=rampCells.get(cell(x,z))
 if(!rampsHere)return road.y
 let rise=0,fit=0
 for(const r of rampsHere){
  rise=max(rise,Flight.table(r,x,z))
  // Keep tyre and ramp vertices on the same triangles, including the
  // zero-height lip. Ease back to normal suspension sampling outside it.
  const dx=x-r.x,dz=z-r.z
  const beyond=max(abs(dx*r.dx+dz*r.dz)-Flight.halfDeck-Flight.run,
                   abs(dx*r.dz-dz*r.dx)-Flight.halfWidth-Flight.skirt)
  fit=max(fit,sm(clamp(1-beyond/2,0,1)))
 }
 if(!fit||road.deck)return road.y+rise
 const plane=world.slot(x,z)?.data?.pavement(x,z)
 return (Number.isFinite(plane)?mix(road.y,plane,fit):road.y)+rise
}
const ground=(x,z)=>sampleHeight(x,z,player.deck,true),heightOf=a=>sampleHeight(a.x,a.z,a.deck);
function on(s,d,side=0){
 let x=s.x+d*s.dx-side*s.dz,z=s.z+d*s.dz+side*s.dx;
 return {x,z,y:s.bridge?deckY(s,d):sampleHeight(x,z,null),yaw:s.yaw,deck:s.bridge?s:null}
}
function insideLot(x,z,pad=.24){

 return world.within(x,z,player.y)
}
function clipCam(p,f,g,d){
 return p.deck?d:world.cameraReach(p.x,p.z,-f,-g,d)
}
const paved=(x,z)=>!!player.deck||[0,1,8,9].includes(world.surface(x,z)),mxHeight=(x,z,wide)=>dune(x,z,wide)||rampHeight(x,z,wide),land=()=>1,canopy=()=>0;
function nearShore(p){G.coastLevel=base(p.x,p.z)<4?.38:0}
function streetName(n){return n.replace(/(\d)(St|Th|Nd|Rd) /g,(_,n,s)=>n+s.toLowerCase()+' ')}
function district(p){return p.deck?.n==='Bay Bridge'?'Bay Bridge':cityGraph.hoodAt(p.x,p.z)||'San Francisco'}
function startSpot(n,x,z,yaw,side=1.6){
 let q=closest(x,z,mainRoads,n);
 if(!q.s||dist(q,{x,z})>370)q=nearest({x,z,deck:null});
 let s=q.s,k=cos(s.yaw-yaw)>0?1:-1;
 let p=on(s,dist(s.a,q),clamp(side,-s.r+.55,s.r-.55)*k);
 p.yaw=s.yaw+(k===1?0:pi);return p
}
// The median splits two one-way decks. Center the formation on the deck
// carrying traffic in the requested direction, even if the other is nearer.
function goldenGateStart(x,z,yaw){
 const lanes=nearbyRoads(x,z,24).filter(s=>s.main&&s.bridge&&s.flow&&cos(s.yaw-yaw)>.8)
 const q=closest(x,z,lanes,'Golden Gate Bridge')
 if(q.s&&dist(q,{x,z})<24)return on(q.s,dist(q.s.a,q))
 return startSpot('Golden Gate Bridge',x,z,yaw,0)
}
// Turn a place on the map into one a driver could be in: the right-hand lane
// of a two-way street, or the carriageway that really runs this way. Null if
// the only road here is one-way against us, such as a freeway ramp.
function laneFacing(p,yaw,selected=null){
 // A search result already knows which arm of a junction the player chose.
 // Looking it up by centre point can select the wider cross street.
 const s=selected||p.startRoad||nearest({x:p.x,z:p.z,deck:p.deck||null}).s
 const lateral=(p.z-s.z)*s.dx-(p.x-s.x)*s.dz
 let road=s,dir=cos(s.yaw-yaw)>0?1:-1
 if(s.flow&&dir<0){
  const lanes=nearbyRoads(p.x,p.z,60).filter(r=>r.main&&!r.closed&&!r.e.tunnel&&r.r>=1.85&&r.n===s.n&&
   (r.flow?cos(r.yaw-yaw):abs(cos(r.yaw-yaw)))>.8)
  const b=closest(p.x,p.z,lanes)
  if(!b.s||dist(b,p)>55)return null
  road=b.s;dir=cos(road.yaw-yaw)>0?1:-1
 }
 const along=clamp((p.x-road.x)*road.dx+(p.z-road.z)*road.dz,0,road.l),room=max(0,road.r-1.05)
 const side=road===s&&road.flow?clamp(lateral,-room,room):min(room,road.flow?1.2:clamp(abs(lateral),.8,3.2))*dir
 return {...on(road,along,side),yaw:road.yaw+(dir<0?pi:0),startRoad:road}
}
function edgeSpot(id,d,side=0){
 let s=mainRoads.find(s=>s.e.id===id&&d>=s.start&&d<=s.start+s.l+.1);
 if(!s)throw Error('Missing street '+id);
 return on(s,d-s.start,side)
}
let mainRoads=[];
function routeData(){
 mainRoads=roads.filter(s=>s.main);
 const at=(name,lng,lat,yaw,side)=>{let {x,z}=geo(-122-lng,37+lat);return startSpot(name,x,z,yaw,side)};
 starts=[
 ['Embarcadero',edgeSpot(4963,44,1.41),0],['Nob Hill',at('California Street',.4158,.7914,1.4),4],
 ['Bay Bridge',edgeSpot(17252,283,1.9),1],['Treasure Island',at('Avenue of the Palms',.378,.826,2.52),2],
 ['Fisherman’s Wharf',at('Jefferson Street',.416,.808,1.6),3],['Golden Gate',goldenGateStart(-3579,-5255,pi),5],
 ['Ocean Beach',at('Great Highway',.511,.775,pi),6],['Powell Street',edgeSpot(12235,35,3.2),4],
 ['Chinatown',at('Grant Avenue',.4054,.7895,-.16),4],['Bryant on-ramp',edgeSpot(5907,12,.2),1],
 ['Crooked Street',at('Lombard Street',.4199,.802,1.42,.65),4],['Haight-Ashbury',at('Haight Street',.445,.77,-1.73),6],
 ['The Mission',at('Mission Street',.4187,.756,0),0],['Market Street',at('Market Street',.419,.774,.78),3]
 ];
 meets=[['Bryant • I-80',-9.4,488],['Treasure Island',845,-1192],['Powell & Market',-232,218],['Ferry Building',204,-176],['Pier 39',-278,-730],['Marina Green',-1250,-565],['Ocean Beach',-3510,748],['The Mission',-590,1092]].map(([name,x,z],i)=>{
  let p=i===0?nodes[cityGraph.edges[12528].a]:closestNode({...fromSmall(x,z),deck:null});
  return {...p,name}
 })
}

const squad=[],cops=[],returning=[],rng=random(1905);

// Feed the same four vehicles into the city's lane planner. Crew yaw uses -Z forward.

const {resumeSound,audioStart,tap,tone,changeGearSound,hitSound,soundUpdate}=createSound({V,random,land,canopy,nearShore,squad,hunting});
const {spin,supportBike,dashPaint,riderRise,animateCockpit,makeBike,releaseRider,braceRider,riderFloor}=createBikeModel({T,V,canvas,texture});
function trafficInit(){
 let c=canvas(96),g=c.getContext('2d'),m=g.createRadialGradient(48,48,0,48,48,48);m.addColorStop(0,'white');m.addColorStop(.16,'#ffffffa0');m.addColorStop(.5,'#ffffff26');m.addColorStop(1,'#ffffff00');g.fillStyle=m;g.fillRect(0,0,96,96);G.flareMap=texture(c);
 prepareMotors(G.motorEnvironment,G.flareMap);ctx.patrolGroups=[cops,returning];
 for(let i=0;i<4;i++)squad.push(actor(i%2===0?'crew':'atv',i))
}
function setLane(a,s,f,dir,side,vel){
 let p=on(s,s.l*f,dir*side);
 Object.assign(a,p,{s,dir,d:dir>0?f*s.l:(1-f)*s.l,side,v:vel,yaw:s.yaw+(dir<0?pi:0),rate:0,pause:0,wait:0,age:0});a.root.visible=true;showActor(a)
}
function rideLane(a,dt){
 let {s,d,dir}=a,next=dir>0?s.b:s.a;
 d+=a.v*dt;
 if(d>s.l){
  let options=next.links.filter(l=>!l.plaza&&l!==s&&(!l.flow||l.flow===(l.a===next?1:-1)));if(!options.length){if(s.flow&&a.type==='car'){a.root.visible=false;return}options=[s]}
  let score=-99,best=s;
  for(let l of options){
   let value=cos(angle(next,other(l,next))-a.yaw)*2+(s.n===l.n?.9:0)+rng()*1.97;
   if(value>score){best=l;score=value}
  }
  d-=s.l;s=a.s=best;dir=a.dir=s.a===next?1:-1;a.side=s.fw?s.r>4?1.8:0:clamp(a.side,1.38,max(1,s.r-1.55))
 }
 a.d=d;
 let p=on(s,dir>0?d:s.l-d,dir*a.side);
 a.deck=p.deck;let aim=s.yaw+(dir<0?pi:0),turn=wrap(aim-a.yaw);
 a.rate=turn*6;a.yaw+=turn*(1-Math.exp(-dt*6));
 a.x=damp(a.x,p.x,15,dt);a.z=damp(a.z,p.z,15,dt)
}
// Walk through the connected road pieces instead of projecting onto
// whichever street happens to be closest below an overpass.

// A cable car's moving colliders can load after the riding view. Reserve
// its swept path even when the nearest car hasn't reached this tile yet.

// Check both ends during a turn. A front-only test lets the rear axle
// sweep into a parked vehicle and a stopped quad pivot through its nose.

// Probe both ends of a reversing bike and leave a buffer for the rider,
// moving squad, patrol bumpers, rail traffic, kerbs and drop-offs.

// Leave a channel for a patrol, even when a crew slot lies across its path.
// Resolve in the other vehicle's axes so a turn swings its bumper clear too.

// Look ahead along a real branch of the next junction. A split is temporary,
// so the rider can find a route back even if the player turns the other way.

// A short rolling lookahead reads the same solids as the player's front wheel.
// Do not dodge into pedestrians, parked cars, walls, or the other carriageway.

// Double-ended street kickers. End slopes and the apex use the same
// coordinates in the renderer and in both contact patches.
const ramps=[],rampCells=new Map(),approaches=new Map();
// The prepared strip is smoother in both directions. A slight yaw error
// at the lip is carried along the full ballistic path, so taper the tyre
// excitation before takeoff. Never change position, steering or velocity.
function approachTexture(p){
 const lanes=approaches.get(cell(p.x,p.z))
 if(!lanes)return 1
 for(const r of lanes){
  if(!!r.deck!==!!p.deck||r.deck&&!G.tt?.course.span)continue
  const x=p.x-r.x,z=p.z-r.z
  const along=abs(x*r.dx+z*r.dz),across=abs(x*r.dz-z*r.dx)
  if(along>62||across>4.5)continue
  const length=sm(clamp((62-along)/28,0,1)),width=sm(clamp((4.5-across)/2.3,0,1))
  return 1-.83*length*width
 }
 return 1
}
function rampHeight(x,z,apron=false){
 const list=rampCells.get(cell(x,z));
 if(!list)return 0;
 let height=0;
 for(const r of list)height=max(height,Flight.table(r,x,z,apron));
 return height
}
const marks=[];
// Store local offsets only. A distant location has just the coarse
// elevation grid at boot. Never bake that estimate into a visible object.
function saveMark(mesh,anchor,kind){
 const g=mesh.geometry,a=g.attributes.position;
 const height=Float32Array.from({length:a.count},(_,i)=>a.getY(i));
 mesh.name=kind;mesh.visible=false;
 marks.push({mesh,height,x:anchor.x,z:anchor.z,deck:anchor.deck,tiles:[]})
}
// Rings and course markings can straddle a tile boundary. Only resample
// the road when one of the tiles under the paint has been replaced.
function markerTiles(x,z){
 const tiles=[]
 for(const u of [-13,13])for(const v of [-13,13])tiles.push(world.slot(x+u,z+v)?.hung)
 return tiles
}
function showMark(o){
 const {mesh,height,x,z,deck}=o;
 // Keep a marker on its current surface until the replacement detail
 // arrives. The new tile object below invalidates the projection.
 if(!deck&&!world.settled(x,z,20,false)){mesh.visible=false;o.tiles=[];return false}
 const tiles=markerTiles(x,z)
 mesh.visible=true;
 if(o.tiles.length&&tiles.every((t,i)=>o.tiles[i]===t))return true;
 o.tiles=tiles;
 const g=mesh.geometry,a=g.attributes.position;
 for(let i=0;i<a.count;i++)a.setY(i,paintHeight({x:a.getX(i),z:a.getZ(i),deck})+height[i]);
 a.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
 return true
}
function bridgeRise(x,z,apron=false){
 if(!G.tt?.course.span)return 0;
 let h=0;
 for(const j of G.tt.course.jumps)h=max(h,Flight.table(j.launch,x,z,apron))
 return h
}
function kickers(){
 for(let s of mainRoads.filter(s=>!s.bridge&&!s.fw&&s.r>=5&&s.l>=99).sort((a,b)=>(b.n==='Great Highway')-(a.n==='Great Highway')||b.l-a.l)){
  let m=s.l*.5,r={...on(s,m,0),dx:s.dx,dz:s.dz};
  if(ramps.some(p=>dist(p,r)<1330)||starts.some(e=>dist(r,e[1])<82)||meets.some(e=>dist(r,e)<70)||dist(r,player)<80||r.y<1.7)continue;
  if(abs(on(s,m-14).y-on(s,m+14).y)>1.5)continue;
  if(s.n==="Great Highway"&&!ramps.length)r.beach=true;
  r.rise=r.beach?1.94:1.63+.11*(ramps.length%3);
  s.ramp=r;ramps.push(r);area(rampCells,r.x,r.z,r.x,r.z,19,r);
  buildJump(r,s)
 }
}
// A little reflected light keeps the chevrons readable when the takeoff
// is backlit or falls in building shadow. Keep the regular sun shading.
const jumpSurface=new T.MeshLambertNodeMaterial({vertexColors:true,side:T.DoubleSide});
jumpSurface.emissiveNode=attribute('color','vec3').mul(.48);
function buildJump(r,s){
  area(approaches,r.x,r.z,r.x,r.z,64,r);
  const b=new Batch();
  const f=(u,v,h=0)=>[r.x+s.dx*u-s.dz*v,.019+h,r.z+s.dz*u+s.dx*v];
  for(let k of [-1,1]){
   // Mesh vertices sample the very same smooth profile as the tyres.
   const end=Flight.halfDeck+Flight.run;
   for(let i=0;i<end;i+=.5){
    const u=i*k,v=(i+.5)*k;
    // Several samples across the lane follow a crowned or cambered road.
    for(let j=-2;j<2;j++){
     const l=j*Flight.halfWidth/2,h=(j+1)*Flight.halfWidth/2;
     const row=[f(u,l),f(u,h),f(v,h),f(v,l)];
     b.face(...(k>0?row:row.reverse()),i<Flight.halfDeck?0x242d38:0x39424e)
    }
    for(let side of [-1,1]){
     let a=Flight.halfWidth;
     for(let j=1;j<=6;j++){
      const d=Flight.halfWidth+j*Flight.skirt/6;
      const row=[f(u,side*a),f(u,side*d),f(v,side*d),f(v,side*a)];
      b.face(...(k*side>0?row:row.reverse()),j<=2?(floor(i)%2?0xf8f6e8:0xff7021):0x272e35);
      a=d
     }
     // Close the exposed edge down into the road.
     b.face(f(u,side*a),f(v,side*a),f(v,side*a,-.11),f(u,side*a,-.11),0x202731)
    }
   }
   for(let i of [2.7,5.4,8.1])for(let j of [-1,1])b.face(f(i*k,0,.028),f((i+.66)*k,1.21*j,.028),f((i+1.16)*k,1.21*j,.028),f((i+.49)*k,0,.028),0xffbf24);
  }
  saveMark(b.bake(jumpSurface),r,r.deck?'Bridge ramp':'Street ramp')
}

// A pair of stripes defines a 20 m wheelie challenge in either direction.
const runs=[],halfRun=10;
let entrySide=0,bonusUntil=0;
function wheelieRuns(){
 let paint;
 function mark(s,d){
  paint=new Batch();const w=min(s.r-.62,6.3);
  const pos=(u,v,h=.021)=>{
   let p=on(s,d+u,v);return [p.x,h,p.z]
  };
  runs.push({...on(s,d),s,w,readyAt:0});
  for(let end of [-1,1]){
   let t=end*halfRun;
   for(let k of [-1,1]){
    const p=on(s,d+t,k*w);
    paint.box(p.x,.48,p.z,.24,1.08,.24,0x5821bf,s.yaw);
    for(let h of [.37,.7,.88])paint.box(p.x,h,p.z,.248,.095,.248,0xf5e5ff,s.yaw);
    if(end===1)for(let i=0;i<20;i+=2){
     let u=i-halfRun;
     paint.face(pos(u,k*w),pos(u+1,k*w),pos(u+1,k*(w-.16)),pos(u,k*(w-.16)),0xcca2ff)
    }
   }
   for(let j=0;j<32;j++){
    let a=w*(j/16-1),b=a+w/16;
    const stripe=(u,l,c)=>paint.face(pos(u,a),pos(u,b),pos(u+l,b),pos(u+l,a),c);
    stripe(t-.35,.7,0x8b42fa);
    stripe(t+.35,.16,j%2?0x341949:0xffffff);
    stripe(t-.51,.16,j%2?0xffffff:0x341949)
   }
  }
  saveMark(paint.bake(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),G.scene,false),runs.at(-1),'Wheelie zone')
 }
 let p=starts[0][1],s=nearest(p).s;
 mark(s,(p.x-s.x)*s.dx+(p.z-s.z)*s.dz+21*Math.sign(cos(p.yaw-s.yaw)));
 const candidates=mainRoads.filter(s=>!s.bridge&&!s.fw&&s.r>5&&s.l>65).sort((a,b)=>b.l-a.l);
 for(let s of candidates){
  let t=s.l/2,o=on(s,t);
  if(runs.some(c=>dist(c,o)<1380)||ramps.some(c=>dist(c,o)<120)||meets.some(c=>dist(c,o)<48)||starts.some(e=>dist(e[1],o)<42))continue;
  mark(s,t)
 }
}
function wheelieCross(p,x0,z0){
 if(!Tricks.lifted(p)||G.crashTimer){G.activeRun=null;return}
 for(let a of runs){
  if(a!==G.activeRun&&(a.readyAt>G.elapsed||sq(p,a)>256))continue;
  const {dx,dz}=a.s,u=(p.x-a.x)*dx+(p.z-a.z)*dz,v=(p.z-a.z)*dx-(p.x-a.x)*dz;
  const prev=(x0-a.x)*dx+(z0-a.z)*dz;
  if(abs(v)>a.w){if(a===G.activeRun)G.activeRun=null;continue}
  if(!G.activeRun&&abs(prev)>=halfRun&&abs(u)<halfRun){G.activeRun=a;entrySide=Math.sign(prev)}
  if(a===G.activeRun&&abs(u)>=halfRun){
   if(u*entrySide<0){
    G.rideLog.trick('gate',G.elapsed,p);gain(200);if(hunting())wanted.add(5);G.runCount++;a.readyAt=G.elapsed+10;bonusUntil=G.elapsed+1.55;
    tone(680,.12,.054);tone(1018,.22,.05,.096)
   }
   G.activeRun=null
  }
 }
}

const wanted=new Wanted(),arrest=new Arrest(),showChase=chaseDisplay();
const tips=rideHints(read,save)
G.instruments=helmetDisplay(clearInView);

const {grade,resetMotion,barAngle,physics}=createPhysics({grid,cell,empty,nearest,ground,paved,mxHeight,tone,changeGearSound,hitSound,spin,approachTexture,
 bridgeRise,sand:(x,z)=>world.surface(x,z)===5,wanted,score,stunts,fall,hunting,cityMove,balance:(dt,gas)=>crash?crash.balance(dt,gas):0});
const {actor,showActor,sendCrew,resetActors,parkedUnits,clearBackout,rideWithCrew,crewBranch,
 crewSituation,scanCrew,moveCrew,poseCrew}=createCrewRiding({ctx,T,empty,mesh,nearbyRoads,world,other,route,deckProjection,nextDeck,surface,nearest,
 closestNode,sampleHeight,ground,heightOf,on,insideLot,streetName,squad,cops,returning,rng,
 rampHeight,wanted,arrest,relativeSide,inCamera,hunting,warning:()=>police.warning(),race:()=>race});
let best=+read('longest',0),effects;

G.radio=channel({sound:()=>({audio:G.audio,master:G.master,streetMix:G.soundBus?.streetMix,samples:G.soundBus?.samples,muted:G.muted,squad,paused:G.paused,live:G.mode==='ride'&&hunting()}),tap,tone,read,save});
G.scanner=spotter(G.radio);
G.life=crewLife({read,save,player,squad,dist,radio:G.radio,message,branch:crewBranch,
 bonus:(label,value)=>{score(label,value);tone(687,.12,.043);tone(1030,.14,.039,.086)},
 sideshow(){
  G.pin=null
  if(G.meet.kind===DONUT)navigate()
  else pickMeet(false,DONUT,true)
  return G.meet.name
 }
});
function callCrew(n){
 if(G.mode!=='ride'||!hunting()||G.pending||![0,1,3,4].includes(n))return
 const status=crewSituation()
 if(G.radio.menu){
  if(n&&$('calls').querySelector('button[value="'+n+'"]').disabled)return
  G.radio.close()
  G.paused=ctx.paused=false
  G.radio.resume()
  soundUpdate()
 }else if(!n){
  G.drag=null;G.keys={}
  G.paused=ctx.paused=true
  G.radio.pause()
  soundUpdate()
  G.radio.open(squad,player,G.life.ride,G.life.memory,status)
  return
 }
 if(n)G.life.command(n,status)
 hud()
}
ctx.on('honk',car=>{if(G.mode==='ride'&&hunting()&&dist(player,car)<38)G.life.honk(G.elapsed)})

let starts=[],meets=[];
// Anchor the event to one real graph node. The next meet can be announced
// while the old intersection is still occupied.
let ringMarker,painted
function beginTakeover(anchor,kind){
 const {x,z,i:node}=anchor
 const posts=[]
 if(kind===0){
  // Assign one nearby crew member to each approach. Keep the centre free.
  const arms=anchor.links.filter(s=>s.main&&!s.closed&&!s.bridge&&!s.fw&&s.r>=2.8)
  for(const a of squad){
   let closest=Infinity,slot=-1,post=null
   for(const [i,s] of arms.entries()){
    const b=other(s,nodes[anchor.i]),t=min(.96,10.6/s.l)
    const q={x:mix(x,b.x,t),z:mix(z,b.z,t)}
    if(dist(q,anchor)<5||dist(a,q)>=closest||insideLot(q.x,q.z))continue
    closest=dist(a,q);post=q;slot=i
   }
   if(post){posts[a.id]=post;arms.splice(slot,1)}
  }
 }
 ctx.takeover={x,z,node,y:heightOf(anchor),radius:ringEdge,anchor,kind,posts,release:G.elapsed+1.4,waiting:0}
}
function pursuitActive(){return hunting()&&wanted.active}
function junctionStep(p){
 // An escape or navigation pin suspends the meetup and releases traffic.
 if(pursuitActive()||G.pin||race.finale){ctx.takeover=undefined;return}
 let area=ctx.takeover
 if(area){
  const d=dist(p,area)
  if(area.anchor===G.meet && area.kind!==G.meet.kind){
   beginTakeover(G.meet,G.meet.kind)
   return
  }
  const participating=area.anchor===G.meet || area.won || p.donut>.35
  if(!p.deck&&d<21&&participating&&!G.pin)area.release=G.elapsed+1.4
  if(!p.deck&&d<48&&G.elapsed<area.release)return
  ctx.takeover=undefined
 }
 if(p.deck||G.crashTimer||p.air)return
 if(G.meet.kind===DONUT&&dist(p,G.meet)<42){
  beginTakeover(G.meet,G.meet.kind)
 }else if(p.donut>.48){
  const n=closestNode(p)
  if(dist(n,p)<11&&n.links.filter(s=>s.main&&!s.fw&&!s.bridge&&!s.closed).length>=3)
   beginTakeover(n,1)
 }
}

function pavementHeight(x,z,deck){
  if(deck){
   // The ends of adjacent bridge segments overlap. Follow the exposed
   // face at the seam, keeping stacked roadways on their own levels.
   const rise=bridgeRise(x,z),y=sampleHeight(x,z,deck)-rise,face=world.ground(x,z,y)
   return (face.deck&&abs(face.y-y)<.35?face.y:y)+rise
  }
  const pavement=world.slot(x,z)?.data?.pavement(x,z)
  return pavement==null?NaN:pavement+rampHeight(x,z)
}
function paintHeight(a){
 const h=pavementHeight(a.x,a.z,a.deck)
 return Number.isFinite(h)?h:heightOf(a)
}
function setupRoutes(){
 routeData()
 G.guide=roadGuide(T,ctx,pavementHeight)
 ringMarker=createRingMarker(T,paintHeight)
 G.waypoint=new T.Group()
 G.waypoint.add(ringMarker.root)
 G.scene.add(ringMarker.success)
 G.scene.add(G.waypoint)
 effects=ridingEffects(T,G.scene,G.camera,player,ground,random);
 airVectors(V);flares=createFlares({T,mesh});air=createAir({T,world});street=streetHud()
 crash=createCrash({T,V,releaseRider,braceRider,riderFloor,world,sampleHeight,nextDeck,hitSound,message,effects,recover,events:streetEvents,
  scrape:n=>{G.scraping=n}})
 race=createRace({squad,wanted,hunted:()=>pursuitActive(),banner:(a,b)=>street.announce(a,b,'',2.4),tone,
  say:(kind,text)=>street.announce(text.split('   ')[0],text.split('   ')[1]||'','warn',1.6)})
 police=createPolice({ctx,T,V,world,cops,returning,squad,wanted,arrest,actor,showActor,parkedUnits,patrol,nearest,nearbyRoads,on,
  surface,nextDeck,sampleHeight,heightOf,inCamera,empty,score,tone,screech,put,panel,fmt,district,barrier,air,flares,events:streetEvents})
 ctx.patrolGroups=[cops,returning,police.wrecks,police.barricade]
}
function gain(n){if(hunting())race.earn(n)}
function score(text,amount=0){
 gain(amount);if(hunting()&&amount)amount=Math.round(amount*race.multiplier());G.stunt=text+(amount?'   +'+amount:'');G.tagTime=1.4
}
function message(t){G.notice=t;G.flash=1.52}
function target(){
 G.waypoint.visible=(hunting()&&!race?.finale||!!G.pin)&&G.mode!=='tour'&&G.mode!=='home';
 if(!G.meet)G.meet=meets[0];
 if(!G.waypoint.visible)return;
 const dest=G.pin||G.meet
 if(dist(dest,player)>230||!dest.deck&&!world.settled(dest.x,dest.z,14,false)){
  G.waypoint.visible=false;return
 }
 const tiles=markerTiles(dest.x,dest.z)
 if(painted?.dest===dest&&painted.pin===!!G.pin&&painted.x===dest.x&&painted.z===dest.z&&
    tiles.every((tile,i)=>tile===painted.tiles[i]))return
 painted={dest,x:dest.x,z:dest.z,pin:!!G.pin,tiles}
 ringMarker.place(dest,!!G.pin)
}
function pathTo(destination,paint=false){
 const start=nearest(player),s=start.s,projection=nearest(destination)
 const endpoint=nodes[destination.i]
 const exact=endpoint&&dist(endpoint,destination)<.05
 const end=destination.gate?{x:destination.x,z:destination.z,s:destination.incoming}:exact?{x:endpoint.x,z:endpoint.z,s:projection.s}:projection
 let path
 // Preserve the forward search result on the initial landing. Rejoining,
 // placing a pin and taking a different street use the normal router.
 const approach=destination.approach
 if(approach&&approach.start.s===s&&dist(approach.start,start)<7)path=approach.path.slice()
 else if(exact?s.a===endpoint||s.b===endpoint:end.s===s)path=[end]
 else{
  const f=route(s.a,nodes[destination.i]),g=route(s.b,nodes[destination.i])
  const forward=s.fw&&s.flow&&cos(player.yaw-s.yaw)>.6&&g.length&&g[1]!==s.a&&!G.blocks.approach(player)
  path=forward?g:!g.length||f.length&&pathLength(f)<pathLength(g)?f:g
  // A flat map can hide an immediate U-turn. Prefer a nearby exit ahead
  // if the detour is small. Never route straight back over the same edge.
  const heading=cos(player.yaw-s.yaw)
  if(abs(heading)>.66&&!G.blocks.approach(player)){
   const [ahead,behind,option]=heading>0?[s.b,s.a,g]:[s.a,s.b,f]
   if(path[0]===behind||path[1]===behind){
    const budget=pathLength(path)+min(420,180+dist(player,destination)*.16)
    const alt=option[1]===behind?route(ahead,endpoint,s,budget*1.25):option
    if(alt.length&&pathLength(alt)<=budget)path=alt
   }
  }
  // A pin can sit partway down the last edge. Stop at its projection
  // instead of going to the far junction and doubling back.
  if(!exact&&path.length>1&&end.s&&[end.s.a,end.s.b].includes(path.at(-1))&&
    [end.s.a,end.s.b].includes(path.at(-2))&&dist(end,path.at(-1))>.05)path.pop()
 }
 // The HUD may skip the next close node. Keep it in the painted line to
 // follow the actual corner and the right bridge deck.
 if(paint)G.guide.plan(start,path,end,!!G.pin)
 // Keep the HUD and rival route pointed at the gate after the final junction.
 if(destination.gate&&path.at(-1)!==end)path.push(end)
 if(!paint&&path.length>1&&dist(player,path[0])<9)path.shift()
 return path
}
function pathLength(path){
 return path.reduce((sum,q,i)=>sum+dist(q,i?path[i-1]:player),0)
}
let planned=[],routeGoal=null,passed=0;
// The last meetup stays in G.meet after the sprint, but Getaway has no destination.
function activeRing(){return hunting()&&!race.finale&&!race.over?G.meet:null}
function navigate(){
 target()
 routeGoal=G.tt?null:G.pin||activeRing()
 passed=G.missed=0
 if(!routeGoal){planned=G.routePath=[];G.guide.clear();return}
 planned=G.routePath=pathTo(routeGoal,true)
 G.guideTick=.6
 followRoute(0)
}
function followRoute(dt){
 const goal=G.tt?null:G.pin||activeRing()
 if(goal!==routeGoal){navigate();return}
 if(!goal)return
 const fix=G.guide.track(player)
 if(!fix||abs(player.v)>3&&cos(player.yaw-fix.heading)<-.65){
  // Give the rider time to round the junction or save a wobble. Only
  // search again on an actual diversion, never midway through a turn.
  G.missed+=dt
  if(dt&&G.missed>.24&&G.guideTick<=0)navigate()
  return
 }
 if(dt&&G.guideTick<=0&&fix.remaining<3&&dist(player,goal)>16){navigate();return}
 G.missed=0
 const next=min(fix.index,planned.length-1)
 if(next>passed){passed=next;G.routePath=planned.slice(next)}
}
function stunts(p,dt,dir,gas,brake,oldYaw){
 if(Tricks.frontLift(p,dt,G.keys.Space,gas,brake,G.keys.KeyX)){
  // Require a fresh lift after recovery, even if the player held Space.
  delete G.keys.Space;fall('Looped out');return
 }
 Tricks.donut(p,G,dt,dir,gas,brake,G.keys.KeyX,G.keys.ShiftLeft||G.keys.ShiftRight,oldYaw)
}
function trail(dt){
 effects.roost(dt,G.weather===2,G.braking,G.landing,G.crashTimer,ctx.night||0)
 effects.burn(dt)
 for(const a of police.wrecks){
  a.puff=(a.puff||0)-dt
  if(a.puff<0&&dist(a,player)<90){a.puff=.12;effects.plume(a.x+sin(a.yaw)*1.7,a.y+1.05,a.z-cos(a.yaw)*1.7,ctx.night||0,max(.3,1-(G.elapsed-a.wreckAt)*.08))}
 }
}
// Losing the bike without hitting anything: it goes down the way it was going.
function fall(t,hitCar=false){
 if(G.crashTimer)return;
 const a=player.yaw+(player.slip||0)
 crash.throwRider(t,{x:sin(a)*player.v,z:-cos(a)*player.v,hard:t==='Hard landing'?7:4,car:hitCar})
}
let recoveryQueue=null;
const recovery=recoveryPlanner({world,nearest,nearbyRoads,on,sampleHeight,rampHeight,gates,
 actors:()=>hunting()?[...squad.filter(a=>a.root.visible),...cops,...returning,...police.wrecks,...police.barricade]:empty,
 cars:()=>[...(ctx.traffic?.cars||empty),...(ctx.freewayCars?.()||empty)]})
// A completely obstructed block or a missed trial turn may require city
// tiles that aren't loaded yet. Check each fallback after streaming it in.
function loadRecovery(){
 place(recoveryQueue[0])
 $('loading').hidden=false
 $('loading').textContent=G.tt?'RETURNING TO COURSE':'FINDING A CLEAR ROAD'
}
function recover(){
 const contained=!!arrest.held&&wanted.engaged&&!wanted.searching&&cops.some(a=>a.seen&&dist(a,player)<10&&abs(a.y-player.y)<2)
 const heading=G.downed?.heading
 // Test the normal lane first. Search farther back, other lanes and
 // nearby streets in the same frame instead of waiting for cars to move.
 const spot=recovery.find(player,false,false,contained,G.tt,heading)||
  (!contained&&recovery.find(player,true,true,false,G.tt,heading))
 if(!spot&&contained)return false // Keep a genuine police containment intact.
 if(spot)place(spot,false)
 else{
  if(G.tt){
   const {course,index}=G.tt
   const anchor=trialAnchor(G.tt,player)
   recoveryQueue=[anchor,...course.gates.slice(0,index).reverse().map(g=>course.at(max(3,g.d-8))),course.at(3)]
  }else{
   const nearby=starts.map(([,p])=>p).sort((a,b)=>dist(a,player)-dist(b,player))
   recoveryQueue=[recovery.lastRoad,...nearby].filter(p=>p&&dist(p,player)>80)
  }
  loadRecovery()
 }
 G.rideLog.point(player,cops.length?1:0,true,true,G.elapsed)
 G.crashTimer=G.guideTick=G.blockTime=G.wheelTime=G.flash=0
 G.activeRun=null;G.collisionTime=contained?.45:1.85
 return true
}
// Only nearby forward targets need a visibility check. Project the rider
// or windscreen into the chosen camera, including its roll and orbit.
const sightPoint=new V()
function clearInView(a,marked){
 const camera=G.camera,eye=camera.position,center=a.root.position
 const y=center.y+(a.type==='cop'?1.16:1.23)
 const spot=sightPoint.set(center.x,y,center.z).project(camera)
 const margin=marked ? .87 : .96
 if(spot.z< -1||spot.z>=1||abs(spot.x)>margin||abs(spot.y)>margin)return false
 if(screens(eye,center,ctx.traffic?.cars||empty,eye.y,y))return false
 // Cast from the eye rather than the tyres so a crest or corner can
 // obscure someone even if their map bearing is straight ahead.
 const n=Math.ceil(dist(eye,center)/1.6)
 for(let i=1;i<n;i++){
  const t=i/n,x=mix(eye.x,center.x,t),z=mix(eye.z,center.z,t),h=mix(eye.y,y,t)
  if(world.height(x,z)>h||world.within(x,z,h))return false
  if(!!a.deck!==!!player.deck){
   const road=world.ground(x,z,h+.6)
   if(road.deck&&abs(road.y-h)<.6)return false
  }
 }
 return true
}
function inCamera(q){
 const dir=G.camera.getWorldDirection(new V());
 const x=q.x-G.camera.position.x,z=q.z-G.camera.position.z;
 const edge=Math.cos(Math.atan(Math.tan(G.camera.fov*pi/360)*G.camera.aspect)+.18);
 return x*dir.x+z*dir.z>hypot(x,z)*edge*hypot(dir.x,dir.z)
}
const barrier=(a,x,z)=>G.blocks.test(a,x,z,3.15)
const patrol=patrolDriving({nearest,on,world,cops,returning,player})
let flares,air,police,crash,race,street
function relativeSide(a){return police.relativeSide(a)}
function passSound(x,z,clip,level){
 if(!G.audio||G.muted||G.paused||G.crashTimer||G.mode!=='ride')return
 const right=new V(1,0,0).applyQuaternion(G.camera.quaternion)
 const side=(x-player.x)*right.x+(z-player.z)*right.z
 G.soundBus.samples.play(clip,level,clamp(side*.48,-.93,.93),.94+.17*min(1,abs(player.v)/31),'pass',.63)
}
function screech(amount,pan=0){
 if(G.audio&&!G.muted&&G.soundBus.samples.play('rear_chirp',amount*.126,pan,1,'brakes',.38))return
 tap(2150,1500,.16*amount,.42,pan,0,7);tap(1620,1240,.10*amount,.5,pan,.03,9)
}
function clearCops(){police?.clearAll()}
function resetDispatch(){police?.reset();crash?.reset()}
// Everything the street has to say about a hit, a dodge or a wreck.
const streetEvents={
 contact(speed){
  // One impact should not charge for every tick of the ensuing scrape.
  if(!hunting()||speed<2.5||G.elapsed<(G.bumpUntil||0))return
  G.bumpUntil=G.elapsed+1
  wanted.add(1)
 },
 threat(kind,side){
  if(kind==='bump')G.radio.cue('behind','',null)
  else if(kind==='block')G.radio.cue('cut')
  else G.radio.cue(side<0?'left':'right')
 },
 dodge(u,kind){
  passSound(u.x,u.z,'close_call',.23)
  score(kind==='block'?'Slipped the cutoff':kind==='bump'?'Lost his tail':'Ram dodged',180);race.charge(.24,'Evasion')
  street.announce(kind==='block'?'Threaded it':'Dodged','+'+Math.round(180*race.multiplier())+' rep','good',1.1)
  G.rideLog.trick('dodge',G.elapsed,player);wanted.add(.8)
 },
 wreck(u,near){
  hitSound(near?.95:.35,near?'vehicle':'contact')
  effects.sparks(u.x,u.y+.5,u.z,sin(u.yaw)*u.v*.6,-cos(u.yaw)*u.v*.6,1,30)
  if(!near)return
  score('Patrol wrecked',400);race.charge(.4,'Patrol wreck');wanted.add(5)
  street.announce('Unit down','+'+Math.round(400*race.multiplier())+' rep','good',1.6)
  G.rideLog.mark(player,'stunt',G.elapsed)
 },
 roadblock(range,side){
  street.announce('Roadblock ahead','Aim for the green flares','warn',2.4,true);tone(620,.16,.07);tone(620,.16,.07,.24)
  G.radio.cue('roadblock',feetText(range)+' ahead')
 },
 threaded(){
  score('Roadblock threaded',500);race.charge(.35,'Roadblock')
  street.announce('Straight through','+'+Math.round(500*race.multiplier())+' rep','good',1.7)
 },
 level(n){
  const airborne=n===5&&air.call()
  const title=['','Patrol responding','They want you off the road','Roadblocks going up','Interceptors',airborne?'Air support':'Maximum heat'][n]
  street.announce(title,'Rep now worth ×'+race.multiplier(),'heat',1.9)
  if(airborne)G.radio.cue('chopper','Air support inbound   ·   Bridges hide you')
 },
 crewKnock(hit,amount){
  if(G.collisionTime>0||G.elapsed<(player.crewTapUntil||0))return false
  player.crewTapUntil=G.elapsed+.32
  crash.knock(hit,amount,{by:'crew'})
  return true
 },
 knock(hit,closing,u,attack){
  const result=crash.knock(hit,closing,{by:'patrol',square:attack?.18:0})
  if(closing>2.5)effects.sparks(player.x-hit.nx*.4,player.y+.6,player.z-hit.nz*.4,u.v*sin(u.yaw)*.7,-u.v*cos(u.yaw)*.7,min(1,closing/12),12)
  u.v-=closing*.16;if(result==='hit'&&attack)message('Hang on   ·   Ease off ↑')
 },
 busted(){race.drop(1)},
 escape(seconds){
  const reward=300+min(700,floor(seconds*9));race.earn(reward)
  if(race.finale){finishSeries(true);return}
  const sum=race.bank('Escape')
  street.announce('Clean getaway','Banked '+sum.toLocaleString('en-US')+' rep','good',2.6,true)
  G.scanner.escape(G.elapsed,sum,wanted.heat)
 },
 crash(reason,hard,car){
  G.rideLog?.crash();G.wheelTime=0;G.activeRun=null;G.tagTime=bonusUntil=0
  if(G.tt)Trial.resetChain(G.tt)
  if(hunting()){wanted.add(1);race.drop(.25)}
 }
}
let previousSpot=-1;
function pickMeet(announce=true,kind=race.stage%2?DONUT:GATE,replace=false){
 const p=player,start=nearest(p)
 const usable=a=>a.main&&!a.closed&&!a.bridge&&!a.fw&&!a.plaza&&!a.e.tunnel&&a.e.name
 function eligible(n,edge){
  if(G.rideLog.spots.includes(n.i)||n.i===previousSpot)return
  const ways=n.links.filter(a=>usable(a)&&a.r>=3)
  if(kind===GATE){
   // A single unbroken road segment gives a straight run-up. Leave room
   // beyond the posts for landing before reaching the intersection.
   if(!edge||!usable(edge)||edge.r<4||edge.l<90)return
   return streetName(edge.n)
  }
  const wide=ways.filter(a=>a.r>=5)
  if(ways.length<3||!wide.some(a=>wide.some(b=>abs(sin(a.yaw-b.yaw))>.62)))return
  const names=[...new Set(ways.map(a=>a.n))]
  if(names.length<2)return
  return names.slice(0,2).map(s=>streetName(s).replace(/ (Street|Avenue|Boulevard|Drive|Road|Way|Place|Lane)$/,'')).join(' & ')
 }
 // Use the far end of the tunnel for the graph search when starting on
 // the bridge. The ordinary router handles the transfer to the island.
 const island=(start.s.n==='I-80 East • Bryant ramp'||start.s.n==='Bay Bridge'&&p.x<7550)&&
  cos(p.yaw-start.s.yaw)>.6
 const origin=island?nearest(meets[1]):start
 const forward=meetRoute(origin,p.yaw,eligible,Math.random,520)||meetRoute(origin,p.yaw,eligible)
 let choice=forward||meetRoute(origin,p.yaw+pi,eligible)
 if(!choice){
  // Sparse outskirts and dead ends can exhaust the bounded search.
  let best=Infinity
  for(const edge of mainRoads){
   if(!usable(edge))continue
   const n=dist(origin,edge.a)>dist(origin,edge.b)?edge.a:edge.b
   const d=dist(n,origin)
   if(d<190||d>=best)continue
   const name=eligible(n,edge)
   if(name){best=d;choice={...n,name,incoming:edge}}
  }
 }
 if(kind===GATE){
  const edge=choice.incoming,sign=edge.b.i===choice.i?1:-1
  const dx=edge.dx*sign,dz=edge.dz*sign
  choice.x-=dx*20;choice.z-=dz*20
  choice.gate={dx,dz,half:clamp(edge.r-.4,3.6,9.5)}
  // The final road-guide leg ends at the posts, short of the graph node.
  choice.approach?.path.pop()
 }
 if(island||!forward&&!G.blocks.approach(p)){
  // Keep the eastbound crossing from the Bryant ramp. In the hills a street
  // behind the bike may also be reachable by following the road ahead.
  const ahead=cos(p.yaw-start.s.yaw)>=0?start.s.b:start.s.a
  const entry=choice.gate?other(choice.incoming,nodes[choice.i]):nodes[choice.i]
  const path=route(ahead,entry,start.s,island?Infinity:5000)
  if(path.length)choice.approach={start,path}
 }
 G.meet={...choice,kind,brief:briefings[kind]};resetRing(G.meet)
 previousSpot=G.meet.i;G.rideLog.spots.push(G.meet.i);if(G.rideLog.spots.length>5)G.rideLog.spots.shift();
 G.routePath=[];navigate();
 G.life.newMeet();
 if(!race.finale)race.begin(G.meet,G.routePath.length?G.routePath:[G.meet],replace);
 if(announce&&!wanted.active)G.radio.cue('party',G.meet.brief.name+' · '+G.meet.name,null,false)
}
function eventStep(p,dt,landing,x0,z0){
 const phase=wanted.searching?2:cops.length?1:0;
 const pack=squad.filter(a=>a.root.visible&&dist(a,p)<21 && abs(a.root.position.y-p.y)<3.6 && a.v>3 && cos(a.yaw-p.yaw)>.35).length;
 G.rideLog.step(dt,G.elapsed,p,G.wheelTime,p.donut>.5?p.twist:0,pack,landing,G.crashTimer>0,phase);
 if(G.rideLog.payout){gain(G.rideLog.payout);G.rideLog.payout=0}
 slipstream(p,dt)
 race.step(dt)
 if(race.finale||race.over)return
 const meet=G.meet,d=dist(p,meet)
 const result=rideRing(meet,p,d,dt,!!G.pin||!!G.crashTimer,x0,z0)
 if(result!=='clear')return
 // The stage place, trick and bank are settled together, including stage five.
 const r=race.arrive()
 if(!r)return
 if(ctx.takeover?.anchor===meet)ctx.takeover.won=true
 G.rideLog.mark(p,'meet',G.elapsed)
 if(meet.kind===DONUT)G.life.showWon()
 ringMarker.clearStage(meet,G.elapsed)
 G.meetCount++
 wanted.add(meet.kind===DONUT?10:6)
 race.charge(r.place===1?.5:.25)
 const summary=ordinal(r.place)+'   ·   +'+r.pay.toLocaleString('en-US')+' rep'
 const bonus=r.bonus?'Wheelie bonus +'+r.bonus:''
 if(r.last){getaway(summary+(bonus?'   ·   '+bonus:''));return}
 street.announce(bonus||(meet.kind===GATE?'Checkpoint cleared':'Donut complete'),summary+(r.banked?'   ·   Banked '+r.banked.toLocaleString('en-US'):''),'good',2.2,true)
 if(!r.hot&&G.life.canChat(G.elapsed))G.radio.cue(r.place===1?'ringWon':'nextRing')
 nextStage()
}
function nextStage(){
 pickMeet(false)
 // Each stage draws more attention than the last.
 const floorHeat=[0,0,18,25,32,38][race.stage]||0
 if(!wanted.active)wanted.heat=max(wanted.heat,floorHeat)
}
// The last act. Every unit in the city, and the crown goes to whoever is
// ahead when the sirens stop.
function getaway(summary){
 race.startFinale();police.startGetaway()
 street.announce('The getaway',summary+'   ·   Lose the police','heat',3.2,true)
 G.routePath=[];navigate()
}
function finishSeries(won){
 if(race.over)return
 const sum=race.bank('Getaway')
 race.finish(won)
 const table=race.standings(),place=1+table.findIndex(r=>r.you)
 street.announce(place===1?'Crew champion':ordinal(place)+' in the crew','Banked '+sum.toLocaleString('en-US')+' rep','good',3,true)
 seriesEnd=G.elapsed+3.2
}
let seriesEnd=0
// Tuck in behind something moving and the air does some of the work.
function slipstream(p,dt){
 let best=0
 if(p.v>15&&!p.air){
  const f=sin(p.yaw),g=-cos(p.yaw)
  const check=(a,size,traffic=false)=>{
   if(abs((a.y??a.root?.position.y)-p.y)>2.4)return
   const v=(traffic?a.speed:a.v)*(sin(a.yaw)*f+(traffic?g:-g)*cos(a.yaw))
   const dx=a.x-p.x,dz=a.z-p.z,along=dx*f+dz*g,l=abs(dz*f-dx*g)
   if(v>9&&along>3&&along<20&&l<1.3)best=max(best,size*(1-(along-3)/17)*(1-l/1.3))
  }
  for(const c of ctx.traffic?.cars||empty)check(c,1,true)
  for(const a of squad)if(a.root.visible)check(a,.7)
  for(const a of cops)check(a,1)
 }
 p.draft=damp(p.draft||0,best,4,dt)
 if(best>.2)race.charge(dt*.12*best,'Drafting')
}
function eventHUD(back){
 const c=null;
 $('job').hidden=true;
 if(c){
  put('jobName',c.title);put('jobPay','OPTIONAL   +'+c.value);put('jobTime',Math.ceil(c.until-G.elapsed)+'s');
  const live=c.units==='s'&&c.id!=='air'?' · '+c.progress.toFixed(1)+' / '+c.goal+'s':
    c.id==='move'?' · '+feetText(c.progress):c.id==='air'?' · 0.35s':'';
  put('jobText',c.task+live+(c.id==='pack'?' · '+min(G.rideLog.crew,2)+'/2':''));
  $('jobTrack').firstElementChild.style.width=clamp(c.progress/c.goal*100,0,100)+'%'
 }
 const chain=G.rideLog.chain.length,bonus=G.rideLog.showUntil>G.elapsed;
 $('ribbon').hidden=!bonus&&!chain;
 if(!$('ribbon').hidden)put('ribbon',bonus?G.rideLog.ribbon:'Style ×'+chain+'   ·   '+Math.ceil(G.rideLog.chainUntil-G.elapsed)+'s');
 $('goalTask').hidden=!!G.pin||pursuitActive()||!$('ringTask').hidden;
 if(!G.pin){
  G.instruments.objective(G.meet,player,back,G.life.ride,G.started)
 }
}

// Keep one continuous voice per dispatch slot. Pan in camera space so a
// pass crosses the correct ear even while using the look-back camera.
const voices=[];
function audioFX(units=cops){
 if(!G.audio||!G.master||!units.length&&!G.sirenOut)return;
 if(!G.sirenOut){
  G.sirenOut=G.audio.createGain();G.sirenOut.gain.value=0;G.sirenOut.connect(G.soundBus.streetMix)
 }
 const now=G.audio.currentTime,tune=(param,value,lag=.08)=>param.setTargetAtTime(value,now,lag);
 tune(G.sirenOut.gain,units.length?1/sqrt(units.length):0);
 for(let i=units.length;i<voices.length;i++)tune(voices[i].amp.gain,0,.04);
 if(!units.length)return;
 const right=new V(1,0,0).applyQuaternion(G.camera.quaternion);
 for(const a of units){
  if(!voices[a.slot]){
   const pan=G.audio.createStereoPanner(),amp=G.audio.createGain(),filter=G.audio.createBiquadFilter()
   amp.gain.value=0;filter.Q.value=.45
   filter.connect(amp).connect(pan).connect(G.sirenOut)
   voices[a.slot]={pan,amp,filter}
  }
  const voice=voices[a.slot],{pan,amp,filter}=voice,d=max(1,dist(a,player));
  const x=(a.x-player.x)/d,z=(a.z-player.z)/d;
  const closing=(player.v*sin(player.yaw)-a.v*sin(a.yaw))*x-(player.v*cos(player.yaw)-a.v*cos(a.yaw))*z;
  const urgent=a.seen?clamp((40-d)/18,0,1):0
  const doppler=1+clamp(closing/343,-.115,.115)
  const samples=G.soundBus.samples
  if(samples.loaded){
   // Offset the phase per unit so the pack doesn't sound like one car.
   if(!voice.sweep){
    const phase=(a.slot*.38197)%1
    voice.sweep=samples.loop('sweep_loop',filter,phase)
    voice.yelp=samples.loop('urgent_loop',filter,phase)
    if(voice.osc){
     tune(voice.backup.gain,0,.032)
     voice.osc.stop(now+.2)
    }
   }
   const rate=doppler*(1+.014*(a.slot%4))
   tune(voice.sweep.rate,rate,.028)
   tune(voice.yelp.rate,rate,.028)
   tune(voice.sweep.level,1.52*sqrt(1-urgent),.09)
   tune(voice.yelp.level,1.17*sqrt(urgent),.09)
  }else{
   if(!voice.osc){
    voice.osc=G.audio.createOscillator();voice.osc.type='triangle'
    voice.backup=G.audio.createGain()
    voice.osc.connect(voice.backup).connect(filter);voice.osc.start()
   }
   const wail=sin(G.clock*(2.1+a.slot*.23)+a.id*2.7)
   const yelp=sin(G.clock*(14+a.slot)+a.id)
   tune(voice.osc.frequency,(1020+395*mix(wail,yelp,urgent))*doppler,.028)
  }
  tune(pan.pan,clamp((x*right.x+z*right.z)*.94,-1,1));
  tune(filter.frequency,a.seen?4700:920,.16);
  tune(amp.gain,(a.seen?.109:.052)/(1+(d/55)**1.55),.13)
 }
}

// All moving participants advance before resolving their shared contacts.
function stepActors(dt){
 // City vehicles and pedestrians move in more(), after this block.
 world.actorGrid.begin(world.moving)
 try{
  moveCrew(dt)
  police.step(dt)
  poseCrew(dt)
 }finally{
  world.actorGrid.end()
 }
}
function step(dt){
 if(G.tt&&trialStep(dt))return;
 if(hunting())G.radio.tick(dt)
 if(!G.started){
  if(!(G.keys.KeyW||G.keys.ArrowUp||G.keys.ShiftLeft||G.keys.ShiftRight||G.keys.KeyS||G.keys.ArrowDown)){
   
   return
  }
  G.started=true
  // Traffic continues during the pre-ride wait and may have reached us.
  if(bikeHit(player,player.x,player.z))recover()
 }
 G.clock+=dt;G.elapsed+=dt;if(!G.tt)race.boost(dt,(G.keys.ShiftLeft||G.keys.ShiftRight)&&(G.keys.KeyW||G.keys.ArrowUp)&&(player.v>20||!(G.keys.KeyA||G.keys.KeyD||G.keys.ArrowLeft||G.keys.ArrowRight)));
 G.jolt=damp(G.jolt||0,0,6,dt);G.collisionTime-=dt;G.guideTick-=dt;G.tagTime-=dt;G.flash-=dt;
 let p=player,landingTime=0,wasDown=G.crashTimer>0;
 const x0=p.x,z0=p.z;
 if(wasDown)crash.step(dt)
 else{
  const previousJump=p.touch;physics(dt)
  if(!G.tt){
   tips.observe(p,G.boosting)
   wheelieCross(p,x0,z0)
  }
  if(p.touch&&p.touch!==previousJump&&!G.crashTimer){
   const jump=p.touch;
   landingTime=jump.seconds;
   if(G.tt)Trial.landing(G.tt,p,jump,G.elapsed);
   if(!hunting())G.rideLog.air=max(G.rideLog.air,landingTime);
   const points=Math.round(jump.seconds*260)+(jump.clean?100:0)+(jump.styled?150:0);
   score((jump.styled?'Air lean  ':jump.clean?'Clean air  ':'Air  ')+(Math.round(jump.seconds*100)/100).toFixed(2)+' s  ·  '+feetText(jump.distance),hunting()?points:0);
   if(hunting())wanted.add(3)
   race.charge(min(.3,jump.seconds*.16),'Landing')
  }
  if(Tricks.lifted(p)&&!G.crashTimer){
   G.wheelTime+=dt;p.liftTime=G.wheelTime;race.charge(dt*.085,'Wheelie');if(hunting())wanted.add(dt*(wanted.active?1.65:2));gain(dt*55);
   G.stunt='Wheelie   '+G.wheelTime.toFixed(1)+' s'+(hunting()?'   +'+floor(G.wheelTime*55):'');G.tagTime=.8
   const m=p.balance?.move
   if(m){
    const bonus=hunting()?m.value:0
    score(m.name,bonus)
    if(hunting()){
     G.rideLog.trick(m.call==='locked'?'center':m.call==='saveLean'?'save':'slalom',G.elapsed,p)
     if(G.wheelTime>=4&&m.call==='saveLean')G.life.stunt('saveLean',G.elapsed)
    }
    tone(m.call==='saveLean'?742:960,.072,.037);tone(1330,.092,.032,.075)
   }
  }else G.wheelTime=0;
  if(p.setdown&&!G.crashTimer&&!p.air&&p.v>0){
   const {impact,seconds,clean}=p.setdown;
   p.frontTire.rate+=min(.96,impact*.44);
   p.headRate-=min(.86,impact*.31);
   hitSound(min(.48,impact*.16),'wheel');
   if(clean){
    const value=50+floor(seconds*50);
    score('Clean set-down',hunting()?value:0);tone(1040,.14,.04)
   }else if(p.setdown.lost){
    score('Off balance')
   }else if(impact>1.5)score('Hard set-down')
  }
  if(p.twist&&p.donut>.5){
   race.charge(dt*.06,'Donut');if(hunting())wanted.add(dt*(wanted.active?2.95:3.5));gain(dt*67);
   G.tagTime=0
  }else if(p.spinExit&&!G.crashTimer&&!p.air&&p.v>0){
   score('Donut',hunting()?100:0);tone(960,.12,.04)
  }
  if(!G.crashTimer&&G.currentQ?.d< -1)recovery.remember(p)
 }
 // This belongs on the fixed clock. between() restores interpolated fields
 // after drawing, so integrating camPitch in cameraUpdate loses every step.
 p.camPitch=damp(p.camPitch,p.pitch,7.4,dt)
 gain(max(0,p.v-9)*dt*.45);
 if(G.tt&&!G.crashTimer&&!wasDown&&Trial.checkGate(G.tt,p,G.elapsed,x0,z0,paintHeight)){
  if(G.tt.index===G.tt.course.gates.length){doneTrial();return}
  if(G.tt.course.gates[G.tt.index-1].skill&&G.tt.chain){
   tone(820,.1,.05);tone(1210+min(6,G.tt.chain)*55,.13,.045,.065)
  }else tone(1080,.1,.04)
 }
 if(hunting()){
 junctionStep(p);eventStep(p,dt,landingTime,x0,z0);stepActors(dt);if(G.mode!=='ride')return;
 if(seriesEnd&&G.elapsed>seriesEnd){seriesEnd=0;endRun(false);return}
 if(landingTime&&p.touch.clean)G.crewAir=landingTime;
 }else{wanted.heat=G.rep=G.pot=0}
 if(G.pin&&dist(p,G.pin)<16){G.pin=null;G.guideTick=0;navigate();message('Waypoint reached')}
}
const trialLoaded=q=>q.deck||world.settled(q.x,q.z,14,false);
function update(dt){
 if(G.tt)G.drawGate(G.tt,player,paintHeight,trialLoaded);
 if(!G.started)return;
 if(!hunting()){
  if(!G.tt)traffic(dt)
  trail(dt);if(G.pin||routeGoal)followRoute(dt);
  return
 }
 const blocked=traffic(dt);
 if(blocked>0&&!G.crashTimer){
  const prev=G.blockTime
  G.blockTime+=dt
  const charge=min(blockLimit,G.blockTime)-max(blockGrace,prev)
  if(charge>0&&player.donut<=.35&&player.wheel<=.1)wanted.add(charge*min(2,.85*blocked))
  gain(dt*48)
  if(G.blockTime>=1.5&&G.blockTime<1.5+dt)G.rideLog.trick('block',G.elapsed,player);
  // Give tricks and the takeover payout priority over the running count.
  if(G.blockTime>.45&&G.tagTime<=0){
   G.tagTime=.85
   G.stunt=blocked+(blocked===1?' driver stopped   ':' drivers stopped   ')+G.blockTime.toFixed(1)+' s'
  }

 }else G.blockTime=0;
 followRoute(dt);trail(dt);
}

let heading='',parentMode,showHUD=true,mx=630,mz=260,transform,grab,atlasReturn,ready=false,hideStart=false;
const fmt=t=>String(floor(t/60)).padStart(2,'0')+':'+String(floor(t)%60).padStart(2,'0');
const mapLabels=[['GOLDEN GATE',-3730,-5640],['BAY BRIDGE',5290,-3230],['TREASURE ISLAND',5490,-6460],['TWIN PEAKS',-850,1750],['MARINA',-50,-3820],['OCEAN BEACH',-6200,470],['MISSION',1650,1550],['RICHMOND',-3610,-1390],['SUNSET',-3950,1900],['SOMA',3450,-810],['NOB HILL',1840,-2380],['NORTH BEACH',2430,-3640],['GOLDEN GATE PARK',-3560,240],['BAYVIEW',3800,4060],['PRESIDIO',-2360,-3450]];
const {w:W,h:H,s:mapStep,x0:X0,z0:Z0}=world.hills;
let insetBase,paintCity,highlightStop=-1;
const atlas=mapCamera(view=>{
 mx=view.x;mz=view.z;G.zoom=view.zoom;
 chart(false)
},mapFrame);
function mapFrame(){
 const w=$('map').clientWidth,h=$('map').clientHeight;
 const foot=$('pick').hidden?0:$('pick').offsetHeight+12;
 const top=68,bottom=foot+($('layers').offsetHeight?58:30);
 return {w,h,foot,cy:(h+top-bottom)*.5,usable:max(50,h-top-bottom),unit:max(.001,min(w/19200,max(50,h-88-foot)/16300))}
}
function framePlaces(points,limit,duration){
 const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
 const x=(min(...xs)+max(...xs))/2,z=(min(...zs)+max(...zs))/2;
 const {w,usable,unit}=mapFrame();
 const scale=min(.8*w/(max(...xs)-min(...xs)+60),.8*usable/(max(...zs)-min(...zs)+60));
 atlas.to(x,z,min(limit,scale/unit),duration)
}
function closeMapExtras(){
 for(const [box,button] of [['legend','mapKey'],['mapTimes','scores']]){
  $(box).hidden=true;$(button).setAttribute('aria-expanded','false')
 }
}
function showPick(show){
 closeMapExtras();
 const el=$('pick');
 el.hidden=!show;
 if(!show)$('flip').hidden=true;
 if(show&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  el.animate([{opacity:.55,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:165,easing:'ease-out'})
}

const insetStep=1/60;
function drawInset(p,goal,preview){
 const el=$('cityInset');
 el.hidden=G.zoom<3||preview||railLayer||!!draft||!!G.pin;
 if(el.hidden||!el.clientWidth)return;
 const w=el.width,h=el.height,g=el.getContext('2d'),k=insetStep;
 const x=q=>w/2+(q.x-630)*k,z=q=>h/2+(q.z-260)*k;
 if(!insetBase){
  insetBase=canvas(w,h);
  const b=insetBase.getContext('2d');
  b.fillStyle='#102535';b.fillRect(0,0,w,h);
  b.drawImage(G.tex.map.image,x({x:X0}),z({z:Z0}),W*mapStep*k,H*mapStep*k);
  b.strokeStyle='#a0c2ce';b.lineWidth=1.6;b.lineCap='round';b.beginPath();
  for(const s of mainRoads)if(s.r>=6||s.fw||s.bridge){b.moveTo(x(s),z(s));b.lineTo(x(s.b),z(s.b))}
  b.stroke()
 }
 g.drawImage(insetBase,0,0);
 const dx=transform.xx*k/transform.k,dz=$('map').height*.5*k/transform.k;
 g.fillStyle='#6af1ff33';g.strokeStyle='#72ecff';g.lineWidth=3;
 const frame=[x({x:mx})-dx,z({z:mz})-transform.yy*k/transform.k,dx*2,dz*2];
 g.fillRect(...frame);g.strokeRect(...frame);
 const dot=(q,color)=>{g.fillStyle=color;g.strokeStyle='#06121f';g.beginPath();g.arc(x(q),z(q),7,0,tau);g.fill();g.stroke()};
 if(!choosingStart()&&goal)dot(goal,'#ff9f49');
 dot(p,choosingStart()?'#dffe2b':'white')
}
// The radar's N, painted once. Setting a canvas font makes the browser resolve
// every pending style on the page, which stalled the ride 30 times a second.
let north=null
function northMark(){
 if(north)return north
 if(!document.fonts.check('32px Cond'))return null
 const c=canvas(56),t=c.getContext('2d')
 t.font='32px Cond';t.textAlign='center';t.fillStyle='#e4ebef';t.strokeStyle='#0a1a29';t.lineWidth=5
 t.strokeText('N',28,40);t.fillText('N',28,40)
 return north=c
}
function chart(mini){
 const c=$(mini?'radar':'map'),g=c.getContext('2d'),p=!mini&&choosingStart()&&!trialTab?selectedStart():player;
 const preview=!mini&&trialTab, racing=mini?!!G.tt:preview;
 if(!mini){
  const w=floor(c.clientWidth*1.5),h=floor(c.clientHeight*1.5);
  if(!w||!h)return;
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  numbered=[]
 }
 let w=c.width,h=c.height,k=mini?1.17:atlas.view.unit*1.5*G.zoom,ang=mini?-p.yaw:0,origin=mini?p:{x:mx,z:mz};
 let xx=w*.5,yy=h*.55;
 if(!mini){
  const {foot}=mapFrame();
  yy=atlas.view.cy*1.5;
  $('mapStage').style.setProperty('--clearance',foot+'px');
  $('minus').disabled=G.zoom<=1;$('plus').disabled=G.zoom>=48
 }
 let xy=o=>{let x=(o.x-origin.x)*k,y=(o.z-origin.z)*k;return [xx+x*cos(ang)-y*sin(ang),yy+y*cos(ang)+x*sin(ang)]};
 if(!mini){
  transform={xx,yy,k};
  const bar=scaleInterval(k,138);
  $('scaleBar').style.width=bar.metres*k/1.5+'px';put('scaleBar',bar.label)
 }
 g.save();g.fillStyle=mini?'#102535':'#133544';g.fillRect(0,0,w,h);
 g.translate(xx,yy);g.rotate(ang);g.scale(k,k);g.translate(-origin.x,-origin.z);
 const list=mini?nearbyRoads(p.x,p.z,237):G.zoom>=4?nearbyRoads(mx,mz,max(w/2,h-yy,yy)/k+80):null;
 if(!mini){
  paintCity(g,G.zoom,k,list)
 }else{
  g.drawImage(G.tex.map.image,X0,Z0,W*mapStep,H*mapStep);g.fillStyle='#01091b59';g.fillRect(X0,Z0,W*mapStep,H*mapStep);
  g.lineCap='round';g.lineJoin='round';
  for(let i=0;i<3;i++){
   g.strokeStyle=['#81919b','#b2b9bd','#e0e9e6'][i];g.lineWidth=[8,13,15][i];
   g.beginPath();for(let s of list)if(!s.closed&&(s.bridge?2:s.r>=7?1:0)===i){g.moveTo(s.x,s.z);g.lineTo(s.b.x,s.b.z)}g.stroke()
  }
 }
 if(!mini&&!preview&&railLayer)paintRailMap(g,k);
 const proposal=!mini&&!preview&&!choosingStart()?draft:null;
 const goal=proposal?.goal||G.pin;
 const ring=activeRing(),end=goal||ring;
 if(!mini)drawInset(p,goal,preview);
 if(!racing&&end&&(mini||!choosingStart())){
  const path=proposal?.path||G.routePath;
  g.beginPath();g.moveTo(p.x,p.z);for(let q of path)g.lineTo(q.x,q.z);
  g.lineTo(end.x,end.z);
  g.strokeStyle='#081626';g.lineWidth=12/k;g.stroke();
  g.strokeStyle=goal?'#ff9f49':'#dffe2b';g.lineWidth=(mini?7:7.5)/k;g.stroke()
 }
 g.restore();
 function point(q,color,r,diamond=false){
  let [a,b]=xy(q);g.save();g.translate(a,b);g.beginPath();g.strokeStyle='#081626';g.lineWidth=mini?4:2.5;g.fillStyle=color;
  if(diamond){g.rotate(pi/4);g.rect(-r,-r,2*r,2*r)}else g.arc(0,0,r,0,tau);g.fill();g.stroke();g.restore()
 }
 function label(t,x,y,sz,col='#e4ebef'){
  g.font=sz+'px Cond';g.textAlign='center';g.fillStyle=col;g.strokeStyle='#0a1a29';g.lineWidth=5;g.strokeText(t,x,y);g.fillText(t,x,y)
 }
 if(!racing&&(mini||stuntLayer&&G.zoom>=1.5))for(let a of runs){
  let [u,v]=xy(a);
  g.save();g.translate(u,v);g.rotate(ang+a.yaw);
  g.fillStyle=a.readyAt>G.elapsed?'#776e84':'#cd9cff';g.strokeStyle='#291645';g.lineWidth=2;
  for(let end of [-1,1]){let y=end*max(4,k*halfRun)-2;g.fillRect(-8,y,16,4);g.strokeRect(-8,y,16,4)}
  g.restore()
 }
 if(!preview){
  const marked=[];
  for(const q of gates){
   const [u,v]=xy(q);
   if(u<0||v<0||u>w||v>h||marked.some(([x,y])=>hypot(u-x,v-y)<(mini?19:22)))continue;
   marked.push([u,v]);point(q,'#ed412b',mini?9:10);
   g.fillStyle='#fff';g.fillRect(u-6,v-1.8,12,3.6)
  }
 }
 if(!racing&&(mini||stuntLayer&&G.zoom>1.6))for(let r of jumpMarkers)jumpMarker(g,xy,r,!mini&&G.zoom<1.8);
 if(!mini){
  const occupied=[];
  function reserve(x,y,r,t){
   if(x<r||x>w-r||y<t||y>h-t||occupied.some(o=>abs(x-o.x)<r+o.r&&abs(y-o.y)<t+o.t))return false;
   occupied.push({x,y,r,t});return true
  }
  if(!preview){
   const [a,b]=xy(p);
   if(!choosingStart()||!$('pick').hidden)occupied.push({x:a,y:b,r:36,t:40});
   for(const i of starts.keys()){
    if(choosingStart()&&(!$('pick').hidden&&mapSpot.index===i||picker&&$('startList').children[i].hidden))continue;
    const q=starts[i][1],[u,v]=xy(q),hot=i===highlightStop;
    if(u<0||v<0||u>w||v>h||(!choosingStart()&&hypot(u-a,v-b)<34))continue;
    // Spread nearby numbers at city scale without moving their actual destinations.
    const place=[[0,0],[24,-18],[-24,18],[29,8],[-28,-16],[0,33],[0,-33],[39,-27],[-39,27]]
      .find(([dx,dy])=>reserve(u+dx,v+dy,18,18));
    if(!place)continue;
    const x=u+place[0],y=v+place[1];
    if(x!==u||y!==v){
     g.beginPath();g.moveTo(u,v);g.lineTo(x,y);g.strokeStyle='#ffb36b';g.lineWidth=2;g.stroke()
    }
    numbered.push({x,y,i,hot});
    g.beginPath();g.arc(x,y,hot?21:17,0,tau);
    g.fillStyle=hot?'#fff6da':'#ff8d46';g.fill();g.strokeStyle='#0c1b25';g.lineWidth=2.5;g.stroke();
    g.fillStyle='#101d26';g.font='21px Cond';g.textAlign='center';g.fillText(i+1,x,y+7)
   }
   if(labelLayer||picker)for(const m of numbered){
    const name=starts[m.i][0];
    g.font='21px Cond';
    const r=g.measureText(name).width*.5+6;
    for(const [u,v] of [[m.x+r+19,m.y],[m.x-r-19,m.y],[m.x,m.y-35],[m.x,m.y+35]]){
     if(!reserve(u,v,r,15))continue;
     label(name,u,v+7,21,m.hot?'#ffaf71':'#fffbeb');
     m.box={x:u,y:v,r};break
    }
   }
  }
  if(labelLayer&&G.zoom>=5)roadLabels(g,xy,list,w,h,k,occupied);
  if(labelLayer&&G.zoom<5)for(let [t,x,z] of [...mapLabels,['PACIFIC OCEAN',-7980,-850],['SAN FRANCISCO BAY',6260,965]]){
   const [a,b]=xy({x,z});
   if(!reserve(a,b,t.length*6,17))continue;
   label(t,a,b,19,'#b7d6db')
  }
  if(railLayer&&!preview){label('STREETCARS',w-202,110,17,'#ff986a');label('CABLE CARS',w-76,110,17,'#5ffff2')}
 }else{
  const x=210+sin(ang)*177,y=219-cos(ang)*177,mark=northMark()
  if(mark)g.drawImage(mark,x-28,y-40)
  else label('N',x,y,32)
 }
 if(racing)courseMap(g,k,xy,point,label,mini);
 if(preview&&(!G.tt||atlasReturn==='home'||G.library[selected]!==G.tt.course))return;

 if(!racing&&(mini||!choosingStart())){
  if(ring){
   const [u,v]=xy(ring),size=mini?14:12
   g.save();g.translate(u,v)
   g.lineCap='round';g.lineJoin='round'
   for(const [color,width] of [['#071727',9],[ring.inside?'#45ffda':'#dcfe2b',4]]){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath()
    if(ring.gate){
     for(const side of [-1,1]){
      g.moveTo(side*size,size);g.lineTo(side*size,-size);g.lineTo(side*size*.48,-size)
     }
    }else{
     const r=max(size,k*ringEdge)
     g.arc(0,0,r,-1.22,Math.PI*1.46)
     g.lineTo(-r*.55,-r-5);g.moveTo(-r*.13,-r);g.lineTo(-r*.48,-r+7)
    }
    g.stroke()
   }
   g.restore()
  }
  if(goal&&mini)point(goal,'#ff9f49',12,true);
  if(wanted.searching&&G.lastSeen){
   const [u,v]=xy(G.lastSeen);g.beginPath();g.arc(u,v,max(12,36*k),0,tau);
   g.fillStyle='#76e9ff26';g.fill();g.setLineDash([7,5]);g.strokeStyle='#77edff';g.lineWidth=mini?3:2;g.stroke();g.setLineDash([]);
   point(G.lastSeen,'#73ecff',mini?7:5)
  }
  if(hunting())for(let a of squad){
    point(a,riders[a.id].color,mini?9:8);
    if(!mini&&G.zoom>9){const [x,y]=xy(a);label(riders[a.id].name+' · '+a.state,x,y-14-a.id*14,16,riders[a.id].color)}
  }
  for(let a of cops){
   let t=mini?max(1,19/max(1,dist(a,p))):1;
   const at={x:p.x+(a.x-p.x)*t,z:p.z+(a.z-p.z)*t};
   const [u,v]=xy(at),r=mini?13:8;
   g.save();g.translate(u,v);g.rotate(a.yaw+ang);
   g.beginPath();g.moveTo(0,-r*1.6);g.lineTo(r,r);g.lineTo(0,r*.68);g.lineTo(-r,r);g.closePath();
   g.fillStyle=a.seen&&sin(G.clock*14)>0?'#ff4434':'#368fff';g.fill();
   g.strokeStyle='#fff';g.lineWidth=mini?3:2;g.stroke();g.restore();
   if(!mini&&G.zoom>9)label(a.job.toUpperCase(),u,v-18,15,'#dcefff')
  }
 }
 if(!mini)updateTarget()
 if(!mini&&!preview&&lookup.preview)return;
 if(!mini&&!preview&&choosingStart()&&$('pick').hidden)return;
 if(!mini&&!preview){
  const start=choosingStart(),mark=start?p:goal;
  if(mark){
   const [a,b]=xy(mark),color=start?(startWithCrew()?'#6af1db':picker?'#dafe2e':'#ff914a'):'#ff9f49';
   const flip=$('flip'),interactive=start&&!flip.hidden
   if(interactive){
    flip.style.left=100*a/w+'%';flip.style.top=100*b/h+'%'
    flip.style.setProperty('--pin',color)
    flip.style.setProperty('--bearing',p.yaw+'rad')
    flip.style.visibility=a<0||b<0||a>w||b>h?'hidden':'visible'
   }else{
    g.beginPath();g.arc(a,b,23,0,tau);g.fillStyle='#081624dc';g.fill();g.strokeStyle=color;g.lineWidth=3;g.stroke()
   }
   if(!start)point(mark,color,10,true);
   const text=start?mapSpot.name:mark.name;
   if(a>=0&&a<w&&b>=0&&b<h){
    g.font='22px Cond';const width=g.measureText(text).width+28;
    const lx=clamp(a,width/2+5,w-width/2-5),ly=b<95?b+(interactive?58:51):b-(interactive?56:46);
    g.fillStyle='#071727f5';g.beginPath();g.roundRect(lx-width/2,ly-18,width,36,7);g.fill();
    label(text,lx,ly+7,22,color)
   }
  }
 }
 if(!mini&&!preview&&choosingStart()&&!$('flip').hidden)return
 let [x,y]=xy(p);g.save();g.translate(x,y);g.rotate(p.yaw+ang);
 if(!mini)g.scale(.75,.75);
 g.fillStyle=!mini&&!preview&&choosingStart()?(startWithCrew()?'#6af1db':picker?'#dafe2e':'#ff914a'):'white';g.strokeStyle='#081323';g.lineWidth=4;g.beginPath();g.moveTo(0,-24);g.lineTo(17,18);g.lineTo(0,11);g.lineTo(-17,18);g.closePath();g.stroke();g.fill();g.restore()
}
const put=(id,t)=>{
 const a=$(id),old=a.textContent,value=String(t)
 if(old===value)return
 a.textContent=value
 textChange(id,a,old,value)
};
// Keep the last caption painted during its fade. A new message can replace it
// immediately, without scheduling a delayed clear against the next message.
function caption(id,text){
 const el=$(id);
 if(!text&&!el.classList.contains('faded'))delete el.dataset.event;
 else if(text&&el.classList.contains('faded')&&el.textContent===String(text))textChange(id,el,'',String(text))
 el.classList.toggle('faded',!text);
 if(text)put(id,text)
}

// Build the dial from the actual physics thresholds. The pointer sweeps
// from nine to three o'clock and follows the rear contact balance.
function setupLeanDial(){
 function arc(side,r){
  const x=r*sin(side*pi/2),y=-r*cos(side*pi/2)
  return 'M'+(-x)+' '+y+' A'+r+' '+r+' 0 0 1 '+x+' '+y
 }
 $('amberZone').setAttribute('d',arc(Roll.red,73))
 $('centerZone').setAttribute('d',arc(Roll.green,73))
 $('lockFill').setAttribute('d',arc(Roll.green,62))
}
function balanceHud(p){
 const el=$('balanceMeter'),b=p.balance;
 el.hidden=!!(!b||p.air||G.crashTimer||p.donut||p.wheel<.035);
 if(el.hidden)return;
 const danger=p.wheel>=Tricks.warning||b.lost
 const sweet=Tricks.balanced(p)
 el.dataset.zone=danger?'danger':sweet?'sweet':p.wheel>Tricks.high?'high':'low'
 el.style.setProperty('--lift',min(100,p.wheel/Tricks.limit*100)+'%')
 $('balanceArrow').setAttribute('transform','rotate('+(b.side*90).toFixed(2)+')')
 $('lockFill').setAttribute('stroke-dashoffset',1-b.time/Roll.hold)
 put('liftTimer',p.liftTime.toFixed(1)+' s')
 put('liftAngle',Math.round(p.wheel*180/pi)+'°')
 put('liftStatus',bonusUntil>G.elapsed?(hunting()?'66 ft   +200':'66 ft done'):'Wheelie')
 const pop=$('trickPop')
 const feedback=b.flash>0&&!b.lost?b.notice+(hunting()?'   +'+b.last:''):''
 pop.hidden=!feedback
 if(pop.textContent!==feedback){
  put('trickPop',feedback)
  if(feedback&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   pop.animate([{opacity:0,transform:'translateY(-5px) scale(.96)'},{opacity:1,transform:'none'}],{duration:155})
 }
}
function ridingHint(p,busy){
 const el=$('hint'),road=G.currentQ?.s
 busy=busy||!G.started||G.pending||G.mode!=='ride'||G.crashTimer||G.flash>0||
  p.air||p.wheel||p.donut||p.slide||G.boosting||G.braking>.1||G.keys.KeyX||G.keys.KeyB||
  !road||road.closed||G.terrainType>1||G.blockTime>0
 const steering=G.keys.ArrowLeft||G.keys.ArrowRight||G.keys.KeyA||G.keys.KeyD
 // A tap to centre the bike is still part of the straight.
 const straight=!busy&&abs(p.lean)<.3&&abs(p.lookAhead)<.046&&
  abs(cos(p.yaw-road.yaw))>.96
 if(!busy&&(steering||straight)){
  for(const a of ctx.traffic?.cars||empty){
   const x=a.x-p.x,z=a.z-p.z,d=x*sin(p.yaw)-z*cos(p.yaw)
   if(d>0&&d<p.v*1.5&&abs(x*cos(p.yaw)+z*sin(p.yaw))<1.9&&abs(a.y-p.y)<3){busy=true;break}
  }
 }
 const move=tips.hint(G.elapsed,p,{busy,steering,straight,road,boostReady:G.boost>.12&&!!(G.keys.ArrowUp||G.keys.KeyW)})
 el.hidden=!move
 if(move&&el.dataset.move!==move){
  el.dataset.move=move
  const key=move==='slide'?'X':move==='wheelie'?'Space':'Shift'
  el.innerHTML='<kbd>'+key+'</kbd> to '+move
 }
}
function hud(){
 G.station.duck(cops.length>0,G.radio.talking);
 $('view').style.filter=G.crashTimer>0?'saturate(.55) brightness(.77)':'none';
 let p=player,mph=Math.round(abs(p.v)*2.23694);
 if(G.view===1)dashPaint(mph,p,G.terrainType||0);
 if(!showHUD){
  tips.hide()
  if(G.tt){$('hud').hidden=G.elapsed>.75;$('hud').classList.add('countOnly');trialHud()}
  return
 }
 $('hud').classList.remove('countOnly');
 // Up to speed, whatever isn't about the next few seconds steps back.
 G.settled=G.mode==='ride'&&abs(p.v)>17?(G.settled||0)+.032:0;$('hud').classList.toggle('riding',G.settled>2.2);
 if(!G.tt)put('timer',fmt(G.elapsed));put('rep',floor(G.rep).toLocaleString('en-US')+' REP');put('mph',mph);put('gear',!mph?'N':gear()<0?'R':gear());
 $('rpm').firstElementChild.style.width=min(100,G.engineRPM/86)+'%';
 const {heat,level,engaged,searching,hiddenTime}=wanted;
 const chase=hunting()&&(cops.length>0||searching),dispatch=hunting()&&!chase&&wanted.active;
 const chased=chase||dispatch;
 $('hud').classList.toggle('chased',chased);
 if(!G.tt)street.drawBoost(G)
 if(hunting()){
  street.draw({t:G.elapsed,threat:police.threat,leg:race.leg,over:race.over,position:race.position(),stage:race.stage,finale:race.finale,order:race.order()})
  G.instruments.heat(heat,G.elapsed,wanted,cops.length)
  G.camera.updateMatrixWorld()
  // The camera's negative Z axis points forward, even during a mouse orbit.
  const view=G.camera.matrixWorld.elements
  G.instruments.bearings(p,squad,cops,G.keys.KeyB,G.elapsed,Math.atan2(-view[8],view[10]))
 }
 if(chase&&cops.length){
  const near=cops.reduce((a,b)=>dist(a,p)<dist(b,p)?a:b);
  put('tail',feetText(dist(near,p))+' '+relativeSide(near));
  $('bearing').style.transform='rotate('+(angle(p,near)-p.yaw)+'rad)'
 }
 const threat=chase&&!searching?police.warning():null
 showChase(arrest,hiddenTime,wanted.duration,chase&&searching,dispatch?'dispatch':chase?(engaged?'chase':'approach'):'',police.dispatchAt-G.elapsed,threat,wanted.loud>0,level,cops.length,wanted.cooling,air.on,!!G.downed);
 const showRing=hunting()&&!G.pin&&!race.finale&&!race.over
 let direction=0,back=false
 $('goal').hidden=chased||hunting()&&race.finale&&!G.pin||!hunting()&&!G.pin&&!G.tt;
 if(!G.tt&&(showRing||G.pin&&!chased)){
 let dest=G.pin||G.meet,at=!G.pin&&G.meet.inside,first=G.routePath[0]||dest;
 back=hunting()&&!at&&dist(p,first)>8&&cos(angle(p,first)-p.yaw)<-.78&&p.donut<.1
 put('target',dest.name)
 put('what',back?'TURN BACK':G.pin?'WAYPOINT':dest.brief.name.toUpperCase())
 let d=G.routePath.reduce((a,q,i)=>a+dist(q,i?G.routePath[i-1]:p),0)+dist(G.routePath.at(-1)||p,dest);
 put('meters',at?'HERE':distanceText(d));
 let bearing=angle(p,first)
 if(hunting()&&!back&&!at&&G.routePath.length>1&&dist(p,first)<clamp(14+abs(p.v)*1.2,22,48)){
  const exit=angle(first,G.routePath[1])
  if(abs(wrap(exit-bearing))>.6&&dist(first,G.routePath[1])>1)bearing=exit
 }
 $('goal').classList.toggle('pinned',!!G.pin)
 direction=bearing-p.yaw
 $('dir').style.transform='rotate('+(direction-pi*.5)+'rad)';
 }
 G.instruments.ring(showRing?G.meet:null,p,!!G.crashTimer,direction,!!threat||!!G.downed,race.multiplier())
 G.instruments.donut(p,showRing?G.meet:null,G.tt||G.crashTimer)
 if(hunting()&&!$('goal').hidden)eventHUD(back)
 if(!G.tt)caption('points',bonusUntil>G.elapsed?(hunting()?'Wheelie run  +200':'Wheelie run  ·  66 ft'):p.air&&p.airTime>.2?(G.view===1?'':'AIR  '+p.airTime.toFixed(2)+' s'):G.tagTime>0?G.stunt:'');const stop=G.blocks.approach(player);
 $('alarm').classList.toggle('closure',!!stop&&!G.crashTimer);
 const down=G.downed
 $('incident').hidden=!down
 if(down){
  $('incident').dataset.kind=down.kind
  $('incident').style.setProperty('--recovered',down.progress)
  put('incidentTitle',down.kind)
  put('incidentCause',down.kind==='Recovery'?'Finding a clear lane':down.cause)
  put('incidentHelp',hunting()&&arrest.held?'Arrest in progress':'Auto remount')
 }
 caption('alarm',down?'':stop?(stop.d<18&&abs(player.v)<8&&!player.air?'End of map    /    U   Turn around':'Road closed    /    '+feetText(stop.d)):G.flash>0?G.notice:'');
 if(hunting())G.radio.draw(G.life.ride,G.elapsed,chased,!!G.downed);
 balanceHud(p);
 if(!G.tt)ridingHint(p,stop||chased||back||!!down||!!threat||!$('ringTask').hidden);
 if(G.tt)trialHud();
 else if(!hunting())put('rideLabel','Free roam   /   '+miles(p.trip));
 put('zone',district(p).toUpperCase());put('streetName',p.x< -6150&&world.surface(p.x,p.z)===5?'Ocean Beach':streetName((G.currentQ?.s||nearest(p).s).n));
 chart(true)
}
let selected,trialTab=false,customStart=null;
let mapSpot,reverse=false,activeMode=0,tourTime=0;
function hunting(){return G.playMode==='hooligan'}
const startInfo=()=>customStart||starts[currentStart];
const title=()=>G.tt?G.tt.course.name:hunting()?'Hooligan Mode':'Free Roam';

const menuButtons=Array.from($('rideModes').children,button=>button.id);
function highlight(i){
 activeMode=(i+menuButtons.length)%menuButtons.length;
 $('home').dataset.slot=activeMode;
 menuButtons.forEach((id,n)=>$(id).classList.toggle('active',n===activeMode))
}
function launch(game,course){
 G.playMode=game;document.body.dataset.game=game;
 G.tt=course?Trial.race(course,read):null;
 ctx.bridgeRace=course?.span?(x,z)=>Trial.onBridgeCourse(course,x,z):undefined;
 startRun()
}
function retry(){launch(G.playMode,G.tt?.course)}
function doneTrial(){
 const {entry,list,prior}=Trial.finish(G.tt,save);
 put('resultName','Time trials   /   '+title());put('resultTime',Trial.time(entry.time));
 const medal=Trial.podium(G.tt.course,entry.time);
 $('finishMedal').dataset.medal=medal;
 put('finishMedal',medal);
 put('finalRaw',Trial.time(G.elapsed));put('finalSaved','−'+G.tt.saved.toFixed(2)+' s');
 put('finalHits',G.tt.hits+' / '+G.tt.course.skills);
 put('finalChain',String(G.tt.bestChain));
 put('delta',!prior?'First finish':entry.time<prior?'Personal best   −'+(prior-entry.time).toFixed(3)+' s':entry.time===prior?'Matched your best':'+'+(entry.time-prior).toFixed(3)+' s   from best');
 $('board').replaceChildren();
 list.forEach((r,i)=>{
  let row=document.createElement('div'),b=document.createElement('b');
  row.textContent='0'+(i+1)+'   '+Trial.podium(G.tt.course,r.time)+(r===entry?'   /   This ride':'');row.classList.toggle('hot',r===entry);
  b.textContent=Trial.time(r.time);row.append(b);$('board').append(row)
 });
 tone(910,.14,.06,0,1,0,G.soundBus?.finish);tone(1320,.28,.07,.13,1,0,G.soundBus?.finish);
 panel('results')
}
function trialStep(dt){
 if(G.tt.count>0){
  const was=Math.ceil(G.tt.count);
  G.tt.count=max(0,G.tt.count-dt);
  if(Math.ceil(G.tt.count)!==was)tone(G.tt.count?550:1150,.16,.07);
  if(!G.tt.count){G.started=true;if(bikeHit(player,player.x,player.z))recover()}
  return true
 }
 return false
}
function trialHud(){
 const gate=G.tt.course.gates[G.tt.index],pb=G.tt.records[0]
 if(!gate)return
 const cue=Trial.guidance(G.tt,player),turn=cue&&!cue.aim&&!cue.jump
 // Returning to the far side of the arch would point the rider against traffic.
 const missed=!cue&&Trial.pastGate(gate,player)
 const rejoin=missed?G.tt.course.at(Math.max(0,gate.d-12)):gate
 const skill=cue?.skill,flight=skill?.kind==='air',line=skill?.kind==='line'
 const action=cue?.jump?'Jump':turn?(cue.brake?'Brake · ':cue.sweep?'Bend · ':'')+(cue.right?'Right':'Left'):
  !cue?'Rejoin':flight?'Landing':skill?.chicane?'Weave':line?(skill.corner?'Corner exit':'Gold line'):skill?'Speed trap':''
 $('goal').dataset.cue=cue?.jump?'jump':cue?.brake?'brake':skill?'bonus':''
 put('rideLabel',G.tt.course.name+'  /  '+(pb?'PB '+Trial.time(pb.time):'Gold '+Trial.time(G.tt.course.gold).slice(0,5)))
 put('timer',Trial.time(Trial.net(G.tt,G.elapsed)))
 put('timeSaved','−'+G.tt.saved.toFixed(2)+' s')
 put('chainCount',G.tt.chain>1?'Streak  '+G.tt.chain:G.tt.hits+' / '+G.tt.course.skills+' bonuses')
 const progress=$('raceProgress')
 progress.style.width=100*G.tt.index/G.tt.course.gates.length+'%'
 put('what',(action?action+'  /  ':'')+'Gate '+(G.tt.index+1)+' / '+G.tt.course.gates.length)
 put('target',missed?'Loop back to entry':!cue?'Back to gate':cue.jump?(G.tt.course.dunes?cue.name+' · Center':'Ramp · Center'):turn?streetName(cue.name):
  flight?'Keep it straight':skill?Trial.taskName(skill):G.tt.index===G.tt.course.gates.length-1?'Finish':streetName(gate.s.n))
 put('meters',distanceText(cue?.d??dist(rejoin,player)))
 const after=cue?.after&&cue.d<Math.max(55,player.v*2.5)&&!G.tt.count?cue.after:''
 $('following').hidden=!after
 if(after)put('following','Then   /   '+after)
 const dir=turn?(cue.right?0:pi):angle(player,cue?.aim||rejoin)-player.yaw-pi*.5
 $('dir').style.transform='rotate('+dir+'rad)'
 startLights(G.tt.count,G.elapsed)
 const jump=player.touch
 const result=G.tt.rewardUntil>G.elapsed?G.tt.reward:''
 $('points').classList.toggle('slowHit',result==='Slow strip');
 $('points').classList.toggle('goldHit',!!result&&G.tt.chain>0)
 caption('points',player.air&&player.airTime>.2?(G.view===1?'':'Air  '+player.airTime.toFixed(2)+' s'):
  result|| (jump?.until>G.elapsed&&G.view!==1?'Landed  '+feetText(jump.distance)+'  ·  '+jump.seconds.toFixed(2)+' s':
  G.tt.until>G.elapsed&&(!gate.skill||pb)?'Split  '+G.tt.delta:''))
 $('hint').classList.toggle('rejoin',!cue)
 $('hint').hidden=G.elapsed>5&&!!cue||G.tt.count>0&&G.tt.count<1
 if(!cue&&!$('hint').textContent.includes('Return')) $('hint').innerHTML='<kbd>R</kbd> Return to last gate &nbsp; +2 s'
 else if(cue&&G.elapsed<5&&$('hint').textContent.includes('Return'))$('hint').innerHTML='<kbd>↑</kbd> Throttle &nbsp; <kbd>← / →</kbd> Steer &nbsp; Gold saves time'
}
function jumpMarker(g,xy,r,small=false){
 g.save();g.translate(...xy(r));if(small)g.scale(.65,.65);
 g.fillStyle='#ffab39';g.strokeStyle='#221406';g.lineWidth=2.3;
 g.beginPath();g.moveTo(0,-10);g.lineTo(-10,7);g.lineTo(10,7);g.closePath();g.fill();g.stroke();g.restore()
}
function courseMap(g,k,xy,point,label,mini){
 const c=mini?G.tt.course:G.library[selected],r=G.tt?.course===c&&atlasReturn!=='home'?G.tt:null;
 g.save();g.beginPath();
 for(const {a} of c.legs)g.lineTo(...xy(a));
 g.lineTo(...xy(c.gates.at(-1)));
 g.strokeStyle='#031828';g.lineWidth=mini?14:10;g.stroke();
 g.strokeStyle='#45f4ff';g.lineWidth=mini?8:6;g.stroke();
 // Space direction arrows in screen units, including on the rotating radar.
 for(let d=72/k;d<c.distance-25/k;d+=132/k){
  if(c.jumps.some(j=>abs(j.d-d)*k<23)||c.gates.some(q=>abs(q.d-d)*k<16))continue;
  const [x,y]=xy(c.at(d)),[u,v]=xy(c.at(d+2));
  g.save();g.translate(x,y);g.rotate(atan2(v-y,u-x));g.beginPath();
  g.moveTo(-6,-7);g.lineTo(5,0);g.lineTo(-6,7);g.strokeStyle='#031828';g.lineWidth=7;g.stroke();
  g.strokeStyle='#fff';g.lineWidth=3.5;g.stroke();g.restore()
 }
 g.restore();
 const next=mini?G.tt.index:r?.index??0;
 for(const [i,q] of c.gates.entries()){
  const active=i===next,end=i===c.gates.length-1;
  point(q,i<next?'#75959c':end?'#dcfc2b':active?'#fff':q.skill?'#ffbe3d':'#60eaff',active?10:end?8:mini?6:4,true)
 }
 for(const j of c.jumps)jumpMarker(g,xy,j);
 if(mini)return;
 const a=xy(c.start),b=xy(c.gates.at(-1));
 point(c.start,'#dcfc2b',9);if(profilePoint)point(profilePoint,'#ff965c',13);
 label('START',a[0],a[1]-19,21,'#dcfc2b');label('FINISH',b[0],b[1]+32,21,'#dcfc2b')
}
let profilePoint=null;
function selectCourse(i,duration){
 showPick(true);
 $('dismissPick').hidden=true;
 $('profile').style.removeProperty('--cursor');
 profilePoint=null;
 selected=i;const group=G.library[i].group;
 const c=G.library[i],times=Trial.times(c,read),pb=times[0];
 $('mapTimes').replaceChildren();
 put('mapBest',pb?Trial.podium(c,pb.time)+'  '+Trial.time(pb.time):'No time yet');
 if(!pb)put('mapTimes','Finish a trial to post a time.');
 times.slice(0,5).forEach((record,i)=>{
  const row=document.createElement('div'),time=document.createElement('span');
  row.textContent='#'+(i+1)+'   '+Trial.podium(c,record.time);time.textContent=Trial.time(record.time);
  row.append(time);$('mapTimes').append(row)
 });
 for(const b of document.querySelectorAll('[data-group]')){
  const current=+b.dataset.group===group
  b.classList.toggle('active',current);b.setAttribute('aria-pressed',String(current))
 }
 $('trialList').replaceChildren();
 for(const a of trialOrder.filter(c=>c.group===group)){
  const b=document.createElement('button');
  b.dataset.course=a.id;
  const style=a.dunes?'Sand · 2 hairpins · 5 jumps':a.hill||(a.span?'Bridge weave':a.turns.length+' turns')+(a.jumps.length?'  ·  '+a.jumps.length+' jump'+(a.jumps.length>1?'s':''):'');
  b.innerHTML='<i></i><span>'+a.name+'<small>'+miles(a.distance)+'   ·   '+style+'</small></span>';
  const preview=a.span?a.gates.map(t=>({x:3.2*(t.skill?.side||0),z:-t.d/58})):a.legs.map(l=>l.a);
  const xs=preview.map(p=>p.x),zs=preview.map(p=>p.z);
  const cx=(min(...xs)+max(...xs))*.5,cz=(min(...zs)+max(...zs))*.5;
  const scale=21/max(max(...xs)-min(...xs),max(...zs)-min(...zs));
  const trace=xs.map((x,j)=>[12+(x-cx)*scale,12+(zs[j]-cz)*scale].join(',')).join(' ');
  b.firstChild.innerHTML='<svg viewBox="0 0 24 24"><polyline pathLength="1" points="'+trace+'"/></svg>';
  b.classList.toggle('active',i===a.id);b.setAttribute('aria-pressed',i===a.id);
  b.onclick=()=>selectCourse(a.id);$('trialList').append(b);
  if(i===a.id)b.scrollIntoView({block:'nearest'})
 }
 const lo=min(...c.profile),hi=max(...c.profile),g=$('grade').getContext('2d');
 put('spotName',c.name);put('spotDesc',miles(c.distance)+(c.hill||c.dunes?'   ·   '+(c.turns.length+c.bends.length)+' bends':'')+'   ·   '+c.gates.length+' gates   ·   '+c.skills+' bonuses');
 put('parTime','Gold  '+Trial.time(c.gold).slice(0,5));
 put('parRule',c.brief||(c.span?'Weave through gold lanes. Avoid red strips and line up both jumps.':'Hit gold lanes and speed targets to cut time. Cyan gates are required.'));
 $('parRule').hidden=false;
 put('elev',elevationText(lo,hi));
 g.clearRect(0,0,490,104);g.beginPath();
 c.profile.forEach((h,i)=>g.lineTo(490*i/(c.profile.length-1),95-(h-lo)*84/max(3,hi-lo)));
 g.strokeStyle='#74fbff';g.lineWidth=4;g.stroke();g.lineTo(490,104);g.lineTo(0,104);g.fillStyle='#4dd8ff33';g.fill();
 for(const jump of c.jumps){
  const x=490*jump.d/c.distance;
  g.fillStyle='#ffab39';g.fillRect(x-1,17,2,87);
  g.beginPath();g.moveTo(x,1);g.lineTo(x-10,17);g.lineTo(x+10,17);g.closePath();g.fill()
 }
 const racing=G.tt&&atlasReturn!=='home'&&atlasReturn!=='results'&&G.tt.course===c;
 put('pickMode',racing?'Current trial  ·  Gate '+(G.tt.index+1):atlasReturn==='ride'||atlasReturn==='pausepanel'?'Starts a new ride':'Course preview');
 put('rideHere',racing?'Resume trial   →':'Start trial    →');
 framePlaces([...c.legs.map(l=>l.a),c.gates.at(-1)],48,duration)
}
// The map owns a draft. Closing the panel must never change live navigation.
let draft=null,numbered=[],crewPicker=false,previewStart=null,picker='',startArea='all';
// The map and save data use stable numbered starts. Filter the list in
// place so pins, labels and keyboard navigation keep those same IDs.
const locations={
 'Embarcadero':['coast','Flat waterfront cruise'], 'Nob Hill':['hills','Steep cable car climb'],
 'Bay Bridge':['coast','Fast bridge run'], 'Treasure Island':['coast','Skyline views'],
 'Fisherman’s Wharf':['coast','Piers and tight corners'], 'Golden Gate':['coast','Bridge crossing'],
 'Ocean Beach':['coast','Beachfront jump'], 'Powell Street':['hills','Downtown descent'],
 'Chinatown':['city','Narrow streets'], 'Bryant on-ramp':['city','Freeway approach'],
 'Crooked Street':['hills','Hairpin turns'], 'Haight-Ashbury':['city','Neighborhood ride'],
 'The Mission':['city','Wide city blocks'], 'Market Street':['city','Streetcar corridor'],
 'Twin Peaks':['hills','Winding summit roads'], 'Mount Sutro':['hills','Wooded descent'],
 'Mount Davidson':['hills','Steep hillside bends'], 'Glen Canyon':['hills','Sweeping curves']
}
function filterStarts(value){
 startArea=value
 for(const b of $('placeFilters').children)b.setAttribute('aria-pressed',String(b.dataset.area===startArea))
 for(const [i,b] of [...$('startList').children].entries()){
  const [group,tip]=locations[starts[i][0]]||['city',b.dataset.street]
  b.hidden=!!picker&&startArea!=='all'&&startArea!==group
  b.lastElementChild.lastElementChild.textContent=picker?tip:b.dataset.street
 }
}
function browseStart(dir){
 const list=$('startList').children
 let i=mapSpot.index
 if(i<0&&dir<0)i=0
 for(let n=0;n<list.length;n++){
  i=(i+dir+list.length)%list.length
  if(!list[i].hidden){chooseSpot(starts[i][0],starts[i][1],i);return}
 }
}
const choosingStart=()=>atlasReturn==='home'||atlasReturn==='results'||!!G.tt;
const startWithCrew=()=>choosingStart()&&crewPicker&&!trialTab;

function fitPath(duration){
 const target=draft?.goal||G.pin||activeRing();
 if(target)framePlaces([player,...(draft?.path||G.routePath),target],24,duration)
}
function selectedStart(crew=startWithCrew()){
 const {p}=mapSpot;
 // The northbound exits stop at the map boundary before a return to SF.
 if(crew&&p.deck?.n==='Golden Gate Bridge')return p.deck.dz>0?p:goldenGateStart(p.x,p.z,pi)
 if(!reverse)return p
 const yaw=p.yaw+pi
 if(p.deck?.n==='Golden Gate Bridge')return goldenGateStart(p.x,p.z,yaw)
 // Riding the other way means the other side of the street as well.
 return laneFacing(p,yaw)||p
}
function describeStart(){
 const p=selectedStart()
 const compass=['N','NE','E','SE','S','SW','W','NW'][((Math.round(p.yaw*4/pi)%8)+8)%8];
 put('spotDesc',district(p)+'   ·   '+feetText(heightOf(p))+'   ·   Facing '+compass);
 const flip=$('flip')
 flip.dataset.tip='Flip direction · Facing '+compass
 flip.setAttribute('aria-label','Flip starting direction, facing '+compass)
 flip.setAttribute('aria-pressed',String(reverse))
 if(picker)put('mapHelp',flip.hidden?'Pick a place below or click a street.':'Pick a street. Tap the arrow to flip direction.')
}
function chooseSpot(name,p,index=-1,center=true,duration,zoom){
 highlightStop=-1;
 showPick(true);
 $('dismissPick').hidden=!!picker||!choosingStart()&&p!==G.pin;
 $('locate').hidden=false;
 mapSpot={name,p,index};reverse=false;draft=null;

 const home=choosingStart(),here=p===player,live=p===G.pin;
 if(picker&&index>=0&&$('startList').children[index].hidden)filterStarts('all')
 if(!home&&!here&&!live){
  const goal={...p,i:closestNode(p).i,name};
  draft={goal,path:pathTo(goal)}
 }
 for(const [i,b] of [...$('startList').children].entries()){
  b.classList.toggle('active',i===index);b.setAttribute('aria-pressed',i===index);
  if(i===index)b.scrollIntoView({block:'nearest'})
 }
 put('spotName',name);
 $('clear').hidden=home||(!live&&!draft);
 put('clear',draft?'Cancel':'Clear waypoint');
 $('duneStart').hidden=picker!=='free'||index!==6
 $('jumpHere').hidden=home||G.playMode!=='free'||here;
 $('crewHere').hidden=!home;
 $('flip').hidden=!home||startWithCrew()&&p.deck?.n==='Golden Gate Bridge'||!laneFacing(p,p.yaw+pi);
 $('rideHere').hidden=false;
 $('fitRoute').hidden=home||!(draft||G.pin||activeRing());
 if(home){
  put('pickMode',G.tt&&atlasReturn!=='home'&&atlasReturn!=='results'?'Leaves current trial':startWithCrew()?'Hooligan start':'Starting point');
  describeStart();
  $('rideHere').innerHTML=picker?'Start free roam here <kbd>Enter</kbd>':'Free roam <kbd>W</kbd>'
  $('crewHere').hidden=!!picker&&!startWithCrew()
  $('rideHere').hidden=startWithCrew()
  put('crewAction',picker?'Ride with crew':'Hooligan')
  put('crewConfirm',picker?'Enter':'G')
 }else{
  put('pickMode',live?'Active waypoint':here?'Current position':'Route preview');
  const path=draft?.path||G.routePath;
  const meters=pathLength(path)+dist(path.at(-1)||player,p);
  put('spotDesc',here?district(p)+'   ·   Choose a destination':distanceText(meters)+'   ·   '+district(p));
  put('rideHere',draft?'Set waypoint  →':'Resume ride  →')
 }
 if(!home&&!here)fitPath(duration);
 else atlas.to(p.x,p.z,zoom??(here?10:center?max(3.7,min(G.zoom,9)):G.zoom),duration)
}
function overview(duration){
 draft=null;highlightStop=-1;reverse=false;
 const [name,p]=startInfo();
 mapSpot={name,p,index:-1};
 for(const b of $('startList').children){b.classList.remove('active');b.setAttribute('aria-pressed',false)}
 showPick(false);
 $('fitRoute').hidden=choosingStart()||!(G.pin||activeRing());
 $('locate').hidden=choosingStart();
 if(!choosingStart()&&G.pin)chooseSpot(G.pin.name,G.pin,-1,true,duration);
 else if(!choosingStart())atlas.to(player.x,player.z,9,duration);
 else atlas.reset(duration)
}
function mapTab(trials,duration){
 if(trials&&!trialTab&&choosingStart()&&!$('pick').hidden)previewStart={...mapSpot,reverse};
 trialTab=trials;draft=null;grab=null;numbered=[];
 clearSearch();$('hoverRoad').hidden=true;
 const panel=$('mapPanel'),home=choosingStart();
 panel.dataset.picker=picker
 put('pickerMode',trials?'Time Trials':crewPicker?'Hooligan Mode':'Free Roam')
 put('pickerPrompt',trials?'Choose a course':'Choose a start')
 filterStarts(startArea)
 panel.dataset.trials=trials;panel.dataset.start=home;panel.dataset.stunts=stuntLayer;
 panel.dataset.hunt=hunting()&&!home;
 panel.dataset.crewStart=startWithCrew();
 $('crewHere').classList.toggle('primary',startWithCrew());
 $('rideHere').classList.toggle('primary',!startWithCrew());
 $('rideHere').title=picker&&!trials?'Ride here (Enter)':home&&!trials?(startWithCrew()?'Free Roam (W)':'Free Roam (Enter or W)'):'Confirm (Enter)';
 $('crewHere').setAttribute('aria-keyshortcuts',startWithCrew()?'Enter G':'G')
 $('crewHere').title=startWithCrew()?'Start Hooligan Mode here (Enter or G)':'Start Hooligan Mode here (G)';
 $('scores').hidden=$('courses').hidden=$('profile').hidden=!trials;
 $('places').hidden=trials;
 if(!trials)lookup.load()
 $('freeTab').classList.toggle('active',!trials);$('trialTab').classList.toggle('active',trials);
 $('freeTab').lastElementChild.textContent=home?(crewPicker?'Hooligan':'Ride starts'):'Destinations';
 $('freeTab').setAttribute('aria-pressed',!trials);$('trialTab').setAttribute('aria-pressed',trials);
 $('locate').hidden=false;
 put('mapHelp',picker?'Pick a place below or click a street.':home?(crewPicker?'Choose a crew start or click any street.':'Pick a street for Free Roam or Hooligan.'):'Pick a destination to preview your route.');
 const origin={ride:'Resume',pausepanel:'Back',home:'Main menu',results:'Results'}[atlasReturn];
 $('closeMap').innerHTML=origin+' <kbd>Esc</kbd>';
 put('locate',trials?'Course':picker?'Zoom to pin':home?'Start':'Bike');
 $('rideHere').hidden=false;
 $('clear').hidden=$('fitRoute').hidden=$('jumpHere').hidden=$('duneStart').hidden=true;
 if(trials){
  $('flip').hidden=$('crewHere').hidden=true;
  selectCourse(selected,duration)
 }else if(home&&previewStart){
  const {name,p,index,reverse:flipped}=previewStart;
  chooseSpot(name,p,index,true,duration);
  if(flipped){reverse=true;describeStart();chart(false)}
  previewStart=null
 }else if(picker){
  const [name,p]=startInfo();
  const flipped=customStart?.[2]===currentStart
  chooseSpot(name,flipped?starts[currentStart][1]:p,customStart&&!flipped?-1:currentStart,false,0);
  if(flipped){reverse=true;describeStart()}
  atlas.reset(0)
 }else overview(duration)
}
function selectStreet(q,name,zoom){
 const s=q.s||q.links?.find(s=>s.main&&!s.bridge)||q.links?.find(s=>s.main);
 if(!s)return;
 const d=clamp((q.x-s.x)*s.dx+(q.z-s.z)*s.dz,0,s.l);
 // A pin belongs on the centre line. A bike about to start does not.
 const spot=on(s,d,0)
 chooseSpot(name||streetName(s.n),choosingStart()&&laneFacing(spot,s.yaw,s)||spot,-1,!q.manual||G.zoom<5,undefined,zoom)
}
function applySpot(crew=false,jump=false){
 const {name,index}=mapSpot;
 if(!choosingStart()&&!jump){
  if(draft){
   // Don't resume a green-line instruction after switching to an orange pin.
   G.radio.dismiss(['startKeys','nextRing'])
   G.pin=draft.goal;navigate()
  }
  panel('ride');return
 }
 if(index>=0)currentStart=index;
 const start=selectedStart(crew)
 customStart=index>=0&&start===starts[index][1]?null:[name,start,index];
 launch(crew?'hooligan':'free')
}
function clearWaypoint(){
 clearSearch();
 if(draft){overview();return}
 G.pin=null;navigate();overview()
}
function initMap(){
 for(const [box,button] of [['legend','mapKey'],['mapTimes','scores']]){
  $(button).onclick=()=>{
   const show=$(box).hidden;closeMapExtras();$(box).hidden=!show;
   $(button).setAttribute('aria-expanded',show)
  }
 }
 starts.forEach(([name,p],i)=>{
  const b=document.createElement('button');
  b.innerHTML='<i>'+String(i+1).padStart(2,'0')+'</i><span>'+name+'<small></small></span>';
  b.dataset.street=streetName(nearest(p).s.n);
  b.ondblclick=()=>{if(picker&&!trialTab&&G.mode==='mapPanel'&&mapSpot.index===i)applySpot(startWithCrew())}
  b.onclick=()=>{clearSearch();chooseSpot(name,p,i);b.blur()};
  b.onpointerenter=b.onfocus=()=>{highlightStop=i;chart(false)};
  b.onpointerleave=b.onblur=()=>{if(highlightStop===i){highlightStop=-1;chart(false)}};
  $('startList').append(b)
 });
 for(const b of $('placeFilters').children)b.onclick=()=>{
  clearSearch();filterStarts(b.dataset.area);b.blur()
  if(mapSpot.index<0||$('startList').children[mapSpot.index].hidden){
   mapSpot.index=-1;browseStart(1)
  }else{
   $('startList').children[mapSpot.index].scrollIntoView({block:'nearest'})
   chart(false)
  }
  // All restores the city view without discarding the selected pin or heading.
  if(startArea==='all')atlas.reset()
 }
 for(const b of document.querySelectorAll('[data-group]'))b.onclick=()=>selectCourse(trialOrder.find(c=>c.group===+b.dataset.group).id);
 $('freeTab').onclick=()=>{if(trialTab)mapTab(false)};
 $('trialTab').onclick=()=>{if(!trialTab)mapTab(true)};
 $('dismissPick').onclick=()=>{clearSearch();if(!choosingStart()&&G.pin&&!draft){showPick(false);atlas.reset()}else overview()};
 $('flip').onclick=()=>{reverse=!reverse;describeStart();chart(false)};
 $('rideHere').onclick=()=>{
  if(!trialTab)applySpot(startWithCrew());
  else if(G.tt&&atlasReturn!=='home'&&atlasReturn!=='results'&&G.tt.course===G.library[selected])panel('ride');
  else launch('trial',G.library[selected])
 };
 $('crewHere').onclick=()=>applySpot(true);
 $('duneStart').onclick=()=>{
  customStart=['Ocean Beach dunes',beachCourse.start]
  launch('free')
 }
 $('jumpHere').onclick=()=>applySpot(false,true);
 $('fitRoute').onclick=()=>{if(G.pin&&!draft&&$('pick').hidden)chooseSpot(G.pin.name,G.pin);else fitPath()};
 $('grade').onpointermove=e=>{
  const c=G.library[selected],rect=$('grade').getBoundingClientRect();
  const u=clamp((e.clientX-rect.x)/rect.width,0,1);
  profilePoint=c.at(c.distance*u);
  put('elev',miles(profilePoint.d)+'   /   '+feetText(c.profile[Math.round((c.profile.length-1)*u)])+' above sea level');
  $('profile').style.setProperty('--cursor',u*100+'%');
  chart(false)
 };
 $('grade').onpointerleave=()=>{
  profilePoint=null;
  const h=G.library[selected].profile;
  $('profile').style.removeProperty('--cursor');
  put('elev',elevationText(min(...h),max(...h)));chart(false)
 };
 $('locate').onclick=()=>{
  if(trialTab)return selectCourse(selected);
  const p=choosingStart()?selectedStart():player;atlas.to(p.x,p.z,16)
 }
}

let settings
function applySky(){
 const [name,hour]=lighting[settings.selected.sky]
 put('mapSky',name)
 $('mapSky').dataset.sky=name
 ctx.emit('daytime',{hour,now:true})
}
function mixLevels(){
 const m=$('master').valueAsNumber/100,b=settings.selected.balance;
 put('masterPct',Math.round(m*100)+'%');
 G.volumeLevel=m*[.54,.7,.32][b];
 G.station.master(m);
 ctx.emit('volume',G.muted?0:m*[.55,.29,.78][b]);
 if(G.audio)soundUpdate();
 put('soundLabel',G.muted?'Sound off':'Sound on')
 $('muteAll').setAttribute('aria-pressed',String(G.muted))
 $('muteAll').querySelector('use').setAttribute('href',G.muted?'#quiet':'#sound')
}
function setLayout(){
 showHUD=settings.selected.layout!==2;
 document.body.classList.toggle('compact',settings.selected.layout===1)
}
function applyWeather(){
 const i=settings.selected.fogMode;
 G.weather=i===3?2:0;
 ctx.emit('fogMode',i);
 effects.showers(0,G.weather===2,ctx.night||0)
}
// The camera selector is persistent, while C cycles for this ride only.
function startingCamera(){
 const camera=settings?.selected.cameraMode??1
 return [0,1,2].includes(camera)?camera:1
}
function initSettings(){
 settings=rideOptions(read,save,{
  sky:applySky,layout:setLayout,balance:mixLevels,fogMode:applyWeather,
  cameraMode:i=>{G.view=i;G.orbit=0},
  graphics:q=>{$('qualityNote').hidden=ctx.setTier(q||null)}
 })
 $('master').value=read('master',100);
 $('master').oninput=()=>{save('master',$('master').value);mixLevels()};
 $('radioLevel').oninput=()=>{$('musicLevel').value=$('radioLevel').value;$('musicLevel').oninput()};
 $('muteAll').onclick=toggleSound;
 $('replay').onclick=()=>{
  panel('home');
  place(starts[0][1],false);window.studioTour.play()
 };
 applySky();
 setLayout();mixLevels();applyWeather()
}
function options(){
 parentMode=G.mode;
 $('replay').hidden=G.mode!=='home';
 settings.showCamera(G.mode==='home'?startingCamera():G.view)
 panel('settings')
}
// Reuse the gameplay light bars, liveries and sirens without spawning
// pursuit AI, changing the wanted level or advancing a dispatch slot.
const filmPatrol=[];
function filmPursuit(active){
 if(active&&!filmPatrol.length)for(let id=0;id<2;id++)filmPatrol.push(actor('cop',id));
 for(const unit of filmPatrol)unit.root.visible=active;
 ctx.patrolGroups=active?[filmPatrol]:[cops,returning,police.wrecks,police.barricade];
 ctx.bridgeRace=undefined;
 G.guide.clear();G.guide.mesh.material.opacity=1;
 if(!active)audioFX([])
}
addEventListener('studioEnd',()=>{
 const played=!!G.film;
 if(played){
  G.camera.near=G.film.near;G.camera.updateProjectionMatrix();
  filmPursuit(false);G.film.demo.dispose();G.film.dispose();G.film=null;G.filmSound=0;ctx.introLane=undefined;ctx.hurry=false;
  applySky();applyWeather();
  G.drawGate(null);effects.clear();ctx.crewTraffic=[];
  for(const unit of squad){
   unit.root.visible=false;unit.loft=unit.glance=0;unit.motor.reset()
  }
  for(const w of spin)w.rotation.x=0;
  nearStamp='';G.clock=G.driveT=G.airRecord=G.impact=G.crashTimer=player.trip=0;
  for(const mark of marks){mark.mesh.visible=false;mark.tiles=[]}
 }
 if(!ready){$('loading').hidden=false;return}
 panel('home');
 if(played){
  place(starts[0][1],false);world.update(player.x,player.z);stamp();soundUpdate();
 }else cameraUpdate(.05)
});
addEventListener('studioTour',()=>{
 G.mode='tour';tourTime=0;G.view=0;G.clock=0;G.paused=ctx.paused=false;
 $('loading').hidden=true;document.body.dataset.view='tour';
 G.film=opening(ctx,Trial.introCourses(nodes,on),G.library.find(c=>c.name==='Sunset Air'),G.beginFlight());G.film.near=G.camera.near;
 ctx.introLane=G.film.lane;ctx.crewTraffic=[];
 for(const unit of squad){unit.root.visible=false;unit.motor.reset()}
 G.waypoint.visible=false;effects.clear();resetMotion();
 audioStart();G.station.update(G.muted,G.mode);$('home').hidden=true;
 G.film.demo=demo({audio:G.muted?null:G.audio,output:G.soundBus?.finish,station:G.station,read,calls,tips})
});
function loadPass(pass){
 const f=G.film;
 f.shot=pass.shot;f.ready=false;f.steps=f.wait=0;ctx.hurry=true;
 G.keys={};effects.clear();G.drawGate(null);
 for(const unit of squad)unit.root.visible=false;
 ctx.crewTraffic=[];
 for(const mark of marks){mark.mesh.visible=false;mark.tiles=[]};
 filmPursuit(false);
 const start=f.rider(pass);
 place(start,false);player.trip=0;
 f.start=start;world.update(start.x,start.z);
 G.weather=0;ctx.emit('fogMode',1);
 ctx.emit('daytime',{hour:[19.6,18.8,17.5][f.shot],now:true})
}
function openingFrame(dt,more){
 if(document.hidden){G.filmSound=0;soundUpdate();return}
 const f=G.film,p=player;
 dt=min(dt,.065);
 if(tourTime>=f.end){window.studioTour.stop(true);return}
 const pass=timing(tourTime),{shot,local}=pass;
 if(shot!==f.shot)loadPass(pass);
 // Keep the high view live while the next street streams. Do not dive
 // through incomplete roads on slower machines.
 if(!f.ready&&world.settled(f.start.x,f.start.z,145)){
  // Stage the stunt mesh before running even one frame of the launch.
  const mark=shot===1?marks.find(o=>dist(o,f.jump)<1):null;
  f.ready=shot!==1||!!mark&&showMark(mark);
  if(f.ready){
   place(f.start,false);
   if(shot===0)f.showRoute(G.guide,f.start);
   if(shot===1){
    p.v=p.rearTire.spin=p.frontTire.spin=18;
    G.gearNo=3;G.engineRPM=1180+gearScale[G.gearNo]*p.v
   }
   $('skipFilm').firstElementChild.textContent='Skip intro '
  }
 }
 ctx.hurry=!f.ready;
 if(!f.ready){
  world.update(f.start.x,f.start.z);
  if(tourTime>=pass.s.in-.12){
   f.wait+=dt;
   if(f.wait>.52)$('skipFilm').firstElementChild.textContent='Loading SF  ·  Skip ';
   if(f.wait>8){window.studioTour.stop();return}
  }else tourTime+=min(.065,dt);
  // Leave the aerial pass on screen. Nothing should move under it on
  // temporary elevations or from a mix of two different locations.
  G.filmSound=0;f.track(G.camera,p,pass);window.studioTour.caption(pass);soundUpdate();return
 }
 tourTime+=min(.065,dt);
 G.clock=tourTime;
 if(shot===1){
  // Take the real Sunset Air launch. Ease off the film clock across
  // takeoff and the apex, keeping suspension and gravity at 120 Hz.
  const sim=.32+1.36*local-.71*clamp(local-1.54,0,1.28);
  const goal=floor(clamp(sim,0,7.45)*120);
  G.keys.KeyW=true;
  while(f.steps<goal){
   // Bank in the air, then release early enough to settle both tyres.
   G.keys.KeyD=p.air&&p.airTime<.53;
   physics(1/120);f.steps++
  }
  if(G.crashTimer){window.studioTour.stop();return}
  G.drawGate(f.trialGate(p),p,paintHeight,trialLoaded)
 }else{
  const r=f.rider(pass);
  p.x=r.x;p.z=r.z;p.yaw=r.yaw;p.deck=r.deck;p.v=r.v;p.y=ground(p.x,p.z);
  p.pitch=p.camPitch=p.roadPitch=p.slope=grade(p);
  p.lean=damp(p.lean,r.lean,6,dt);p.turn=-p.lean*.55;
  p.heave=.004*sin(G.clock*14);p.dive=-.012*cos(G.clock*3);
  G.gearNo=shot===0?4:3;G.load=.73+.17*sin(local*1.6);
  G.engineRPM=1180+gearScale[G.gearNo]*p.v+155*sin(local*2);
  p.wheel=r.wheel;
  p.rearTire.spin=p.v;
  p.frontTire.spin=p.wheel>.045?p.frontTire.spin*Math.exp(-.11*dt):p.v;
  for(const w of spin)w.rotation.x-=(w===spin[0]?p.frontTire.spin:p.v)*dt/.354;
  if(shot===0){
   G.guide.draw(p,local<1.28);
   G.guide.mesh.material.opacity=1-sm(clamp((local-.54)/.74,0,1));
   for(const unit of squad){
    Object.assign(unit,f.crew(r,unit.id,local));unit.root.visible=true;showActor(unit)
   }
   sendCrew();
   if(pass.pursuit){
    if(ctx.patrolGroups[0]!==filmPatrol)filmPursuit(true)
    for(const unit of filmPatrol){
     Object.assign(unit,f.patrol(unit.id,local),{emergency:true});showActor(unit)
    }
   }
  }
 }
 sync();
 for(let left=dt;left>0;left-=1/60)more(min(left,1/60))
 cameraUpdate(dt);G.filmSound=f.track(G.camera,p,pass);trail(dt);
 // These points live solely on this screening. Never advance the ride log.
 if(shot===0&&squad[2].body.rotation.x>.38){
  f.demo.hold+=dt;
  if(squad[0].body.rotation.x>.38)f.demo.pair+=dt
 }
 f.demo.update(pass,p);
 if(f.demo.speaking)G.filmSound*=.52;
 soundUpdate();if(shot===0)audioFX(pass.pursuit?filmPatrol:[]);G.station.waveform(G.audio);
 window.studioTour.caption(pass)
}

function panel(m){
 if(G.radio.menu)G.radio.close();
 if(m!=='ride')G.guide.mesh.visible=false
 atlas.stop();grab=null;G.mode=m;G.station.update(G.muted,G.mode);ctx.paused=m!=='ride';G.keys={};G.drag=null;G.paused=m!=='ride';document.body.dataset.view=m;
 document.body.classList.toggle('riding',G.view===1&&m==='ride');
 $('hud').hidden=G.paused||!showHUD;$('home').hidden=m!=='home'&&!(parentMode==='home'&&['instructions','settings'].includes(m));
 $('home').inert=m!=='home'||!$('studio').hidden;
 $('overlay').hidden=m==='ride'||m==='home'||m==='caught';
 for(let id of ['pausepanel','over','instructions','mapPanel','settings','results'])$(id).hidden=id!==m;
 if(m==='mapPanel'){
  clearSearch();
  $('clear').hidden=atlasReturn==='home'||!G.pin;
  $('rideHere').hidden=false;mapTab(trialTab,0)
 }
 if(m==='home'){
  G.pending=false;G.tunnelWait=0;ctx.hurry=false;$('loading').hidden=true;
  ctx.takeover=undefined;ctx.crewTraffic=[];clearCops();resetDispatch();
  for(const a of squad)a.root.visible=false;
  G.started=false;G.tt=null;recoveryQueue=null;G.pin=null;G.routePath=[];G.clock=G.crashTimer=0;G.view=0;
  ctx.bridgeRace=undefined;
  for(const m of marks)if(m.deck)m.mesh.visible=false;
  $('hud').classList.remove('countOnly','chased');
  G.radio.reset(false);G.playMode='free';document.body.dataset.game='free';
  G.drawGate(null);G.waypoint.visible=false;effects.clear();
  highlight(activeMode);$('view').style.filter='none'}
 if(m==='ride'){cameraUpdate(.016);hud()}
 if(m==='pausepanel'){
  $('quitTrial').hidden=!G.tt;$('finish').hidden=!G.started||!hunting();put('pauseMode',title());
  put('pauseDistrict',district(player))
  put('pauseStreet',streetName((G.currentQ?.s||nearest(player).s).n))
  const stats=[['Distance',miles(player.trip)],['Time',G.tt?Trial.time(Trial.net(G.tt,G.elapsed)):fmt(G.elapsed)]]
  if(G.tt)stats.push(['Gates',G.tt.index+' / '+G.tt.course.gates.length])
  else if(hunting())stats.push(['Rep',floor(G.rep).toLocaleString('en-US')])
  if(G.rideLog.air)stats.push(['Best air',G.rideLog.air.toFixed(2)+' s'])
  pauseReadout(stats)
  put('reset',G.tt?'Restart trial':hunting()?'Restart run':'Restart ride')
 }
 if(m!=='ride')G.radio.pause();else G.radio.resume();
 if(m!=='ride'&&G.sirenOut)G.sirenOut.gain.setTargetAtTime(0,G.audio.currentTime,m==='caught'?.21:.08);
 if(G.audio)soundUpdate()
}
function crewGreeting(){
 G.radio.cue('startKeys')
}
function startRun(){
 if(!ready)return;
 audioStart();G.keys={};G.started=false;G.elapsed=G.rep=G.escapes=G.evaded=G.clock=G.tagTime=G.flash=G.collisionTime=G.crashTimer=G.wheelTime=G.blockTime=G.bumpUntil=G.meetCount=0;G.pin=null;setLayout();G.view=startingCamera();G.currentQ=null;
 tick=G.driveT=G.airRecord=G.impact=0;G.stunt=G.notice='';$('error').hidden=true;
 $('hud').classList.remove('countOnly');$('countdown').hidden=!G.tt;G.routePath=[];nearStamp='';accum=0;G.drawGate(null);
 $('hint').classList.remove('rejoin');delete $('hint').dataset.move;
 tips.reset(hunting())
 ringMarker.reset()
 $('hint').innerHTML=G.tt?'<kbd>↑</kbd> Throttle &nbsp; <kbd>← / →</kbd> Steer &nbsp; Gold saves time':''
 player.trip=0;effects.clear();
 G.activeRun=null;G.runCount=bonusUntil=0;for(let r of runs)r.readyAt=0;
 $('points').textContent=$('alarm').textContent='';
 ctx.takeover=undefined;resetDispatch();race.reset();street.reset();seriesEnd=0;G.banked=G.lost=null;recovery.reset();recoveryQueue=null;G.crewAir=G.busScan=0;G.radio.reset(hunting());G.life.reset();
 let [name,p]=G.tt?[G.tt.course.name,G.tt.course.start]:startInfo();
 const number=(+read('rideNumber',0)||0)+1;if(hunting())save('rideNumber',number);
 G.rideLog=new RideLog(number,name);place(p);G.rideLog.point(player,0);
 if(hunting())pickMeet(false);
 // Build the formation once, when the local collision data is ready.
 for(const a of squad)a.root.visible=false;
 clearCops();ctx.crewTraffic=[];panel('ride');navigate();

 hud();draw()
}
function endRun(busted=true){
 const finished=G.mode==='ride'&&race.over&&!busted
 if(!G.started||(!finished&&G.mode!=='caught'&&G.mode!=='pausepanel'))return;
 G.rideLog.point(player,wanted.searching?2:cops.length?1:0,true,false,G.elapsed);
 panel('over');
 recap({run:G.rideLog,elapsed:G.elapsed,rep:G.rep,escapes:G.escapes,meetCount:G.meetCount,runCount:G.runCount,busted,place:district(player),standings:hunting()?race.standings():null,champion:race.over?race.standings()[0].you:undefined,
  roads,terrain:G.tex.map.image,hills:{...world.hills,x:X0,z:Z0},read,save});
 best=max(best,G.elapsed);save('longest',best);$('over').scrollTop=0
}
function newLocation(){customStart=null;currentStart=(currentStart+1+floor(Math.random()*(starts.length-1)))%starts.length;startRun()}
// Mode cards and their keyboard equivalents go to the same setup screen.
function pickRide(id){
 highlight(menuButtons.indexOf(id))
 const mode={hooligan:'hooligan',start:'free',raceBtn:'trial'}[id]
 openMap(mode==='trial',mode)
}
function openMap(trials=false,entry=''){
 picker=G.mode==='home'?entry:''
 crewPicker=picker==='hooligan'
 startArea='all'
 previewStart=null;
 atlasReturn=G.mode;trialTab=trials||!!G.tt&&G.mode!=='home';
 selected=G.tt&&atlasReturn!=='home'?G.tt.course.id:trialOrder[0].id
 $('startList').scrollTop=0
 panel('mapPanel')
}
function switchCamera(){
 chaseReach=null
 G.view=[2,0,1][G.view];G.drag=null;G.orbit=0;cameraUpdate(0);
 if(G.view===1)dashPaint(Math.round(abs(player.v)*2.23694),player,G.terrainType||0)
}
function continueFree(){
 customStart=[district(player),{x:player.x,z:player.z,yaw:player.yaw,deck:player.deck}];launch('free')
}
function help(){parentMode=G.mode;panel('instructions')}
function back(){
 if(G.mode==='instructions'||G.mode==='settings')panel(parentMode);
 else if(G.mode==='mapPanel')panel(atlasReturn);
 else if(G.mode==='pausepanel')panel('ride');
 else if(G.mode==='ride')panel('pausepanel');
 else if(G.mode==='over'||G.mode==='results')panel('home')
}
function toggleSound(){G.muted=!G.muted;G.station.update(G.muted,G.mode);mixLevels();save('muted',+G.muted);if(!G.muted)audioStart();else G.radio.stop();soundUpdate();audioIcon()}
function audioIcon(){$('audio').firstElementChild.firstElementChild.setAttribute('href',G.muted?'#quiet':'#sound')}
function zoomMap(n){if(n)atlas.zoomBy(n);else atlas.reset()}
function ui(){
 atlasControls();
 ready=true;$('home').inert=!$('studio').hidden;G.muted=read('muted','0')==='1';ctx.emit('volume',G.muted?0:.55);audioIcon();G.station=station;G.station.update(G.muted,G.mode);$('start').disabled=false;

 setupLeanDial()
 for(const [key,value] of Object.entries({low:Tricks.low,high:Tricks.high,warn:Tricks.warning})){
  $('balanceMeter').style.setProperty('--'+key,value/Tricks.limit*100+'%')
 }
 initMap();initSettings();G.radio.setup(callCrew);highlight(0);
 for(const [i,id] of menuButtons.entries()){
  $(id).onpointerenter=$(id).onfocus=()=>highlight(i)
  $(id).onclick=e=>{e.currentTarget.blur();pickRide(id)}
 }

 for(let [id,fn] of Object.entries({
  retry,nextTrial:()=>{selected=stepTrial(G.tt.course.id,1);launch('trial',G.library[selected])},more:()=>openMap(true),pickTrial:()=>openMap(true),finishHome:()=>panel('home'),
  rideOn:continueFree,quitTrial:continueFree,camBtn:switchCamera,
  opts:options,rideSettings:options,done:back,again:retry,finish:()=>endRun(false),shuffle:newLocation,reset:retry,resume:back,back,closeMap:back,guide:help,help,see:openMap,leave:()=>panel('home'),exit:()=>panel('home'),mini:openMap,pause:back,audio:toggleSound,full:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>{}),plus:()=>zoomMap(1.45),minus:()=>zoomMap(.69),all:()=>zoomMap(0),clear:clearWaypoint}))$(id).onclick=e=>{e.currentTarget.blur();fn()};
 addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  let c=e.code;
  if(!$('studio').hidden||$('dayPicker').open)return;
  if(G.pending||G.tunnelWait){
   if(c==='Escape'){e.preventDefault();panel('home')}
   else if(G.mode==='ride'&&['KeyW','KeyS','KeyA','KeyD','KeyX','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(c)){
    e.preventDefault();G.keys[c]=true
   }
   return
  }
  if(G.radio.menu){
   if(c==='Tab'||c==='Enter'||c==='Space')return
   e.preventDefault()
   if(e.repeat)return
   if(c==='KeyQ'||c==='Escape')callCrew(0)
   else if(/^(Digit|Numpad)[134]$/.test(c))callCrew(+c.at(-1))
   return
  }
  if(e.target.matches('input')&&c.startsWith('Arrow'))return;
  const mapKeys=G.mode==='mapPanel'&&(c==='Minus'||c==='Equal');
  if(!mapKeys&&!e.repeat&&G.station.key(c==='KeyP'&&G.mode!=='ride'?'KeyV':c)){e.preventDefault();return}
  if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(c)&&!(c==='Enter'&&G.mode==='mapPanel'&&trialTab&&e.target.matches('#trialTab,[data-group]')))return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter'].includes(c))e.preventDefault();
  if(e.repeat)return;
  if(c==='Escape'){
   if(G.mode==='mapPanel'&&$('mapPanel').classList.contains('searching'))lookup.clear(true)
   else if(G.mode==='mapPanel'&&(!$('legend').hidden||!$('mapTimes').hidden))closeMapExtras();
   else back();
   return
  }
  if(c.startsWith('Arrow')&&G.mode!=='ride')navigatePanel(G.mode,c)
  if(c==='KeyF'){toggleSound();return}
  if(c==='KeyT'&&['ride','pausepanel','results','mapPanel'].includes(G.mode)){
   if(G.mode==='mapPanel'){if(trialTab)back();else if(!picker)mapTab(true)}else openMap(true);
   return
  }
  if(G.mode==='mapPanel'){
   if(!trialTab&&/^[1-9]$/.test(e.key)){
    e.preventDefault();lookup.typeDigit(e.key);return
   }
   if(!trialTab&&$('mapPanel').classList.contains('searching')){
    if(c==='Enter'){$('matches').querySelector('[aria-selected=true]')?.click();return}
    if(['KeyW','KeyG','KeyJ'].includes(c))return
   }
   if(c==='KeyJ'&&!trialTab&&!$('pick').hidden&&!$('jumpHere').hidden){$('jumpHere').click();return}
   if(c==='Digit0')atlas.reset();
   if(!trialTab&&choosingStart()&&!$('pick').hidden&&(c==='KeyG'||c==='KeyW')){
    const action=$(c==='KeyG'?'crewHere':'rideHere');if(!action.hidden)action.click();return
   }
   if(c==='Slash'&&!trialTab){e.preventDefault();$('find').focus();$('find').select();return}
   if(c==='Equal'||c==='Minus')zoomMap(c==='Equal'?1.45:.69);
   if(c==='Enter'&&!$('pick').hidden){$(startWithCrew()?'crewHere':'rideHere').click();return}
   if(c.startsWith('Arrow')){
    document.activeElement?.blur();
    const dir=c==='ArrowUp'||c==='ArrowLeft'?-1:1;
    if(trialTab)selectCourse(stepTrial(selected,dir));
    else browseStart(dir)
   }
  }
  if(G.mode==='results'&&c==='KeyN'){$('nextTrial').click();return}
  if(G.mode==='results'&&['KeyW','Enter'].includes(c)){ $(c==='KeyW'?'rideOn':'retry').click();return }
  if(c==='KeyM'&&['home','ride','pausepanel','mapPanel'].includes(G.mode)){if(G.mode==='mapPanel')back();else openMap();return}
  if(c==='Slash'&&['ride','pausepanel','home'].includes(G.mode)){help();return}
  if(G.mode==='home'){
   if(c.startsWith('Arrow'))document.activeElement?.blur()
   if(c==='ArrowUp'||c==='ArrowDown')highlight(activeMode+(c==='ArrowUp'?-1:1));
   if(c==='Enter'||c==='Space')$(menuButtons[activeMode]).click();
   startShortcut(c)
   return
  }
  if(G.mode==='over'&&c==='Enter')return startRun();
  if(G.mode==='over'&&c==='KeyN')return newLocation();
  if(G.mode==='pausepanel'&&c==='Enter')return back();
  if(G.mode!=='ride')return;
  if(c==='KeyE'&&hunting()&&G.pin){clearWaypoint();return}
  if(hunting()&&c==='KeyQ'){callCrew(0);return}
  if(hunting()&&/^(Digit|Numpad)[134]$/.test(c)){callCrew(+c.at(-1));return}
  if(c==='KeyU'&&!G.crashTimer&&!player.air&&abs(player.v)<8){
   const stop=G.blocks.approach(player);
   if(stop&&stop.d<18){
    place(laneFacing(player,stop.gate.yaw+pi)||{x:player.x,z:player.z,deck:player.deck,yaw:stop.gate.yaw+pi},false);
    G.guideTick=0;G.flash=0;hud()
   }
   return
  }
  if(c==='KeyC')switchCamera();
  if(c==='KeyR'&&G.started&&!G.pending){
   if(G.tt){
    // Recovery never awards a new gate or clears elapsed time.
    const last=G.tt.course.gates[G.tt.index-1];
    const d=last?max(3,last.d-2):3;
    Trial.resetChain(G.tt);G.tt.respawns++;
    crash.reset();G.crashTimer=0;recovery.reset();G.wheelTime=0;
    place(G.tt.course.at(d));G.elapsed+=2;G.guideTick=0;
    message('Back on course   +2 s');return
   }
   if(!G.crashTimer)fall('Recovering')
   return
  }
  if(c==='KeyH'){$('hud').hidden=!(showHUD=!showHUD);hud()}
  G.keys[c]=true
 });
 addEventListener('keyup',e=>{delete G.keys[e.code]});
 const autoPause=()=>{if(G.mode==='ride')panel('pausepanel')};
 addEventListener('playabilitychange',()=>{
  if($('gameShell').inert){
   G.keys={};G.drag=grab=null;ctx.input.keys.clear()
   autoPause()
   ctx.emit('volume',0)
   G.audio?.suspend().catch(()=>{})
  }else{
   mixLevels()
   if(!document.hidden&&!G.muted)resumeSound(G.audio)
  }
 })
 addEventListener('blur',autoPause);document.addEventListener('visibilitychange',()=>{if(document.hidden)autoPause()});
 $('view').onpointerdown=e=>{
  if(G.mode!=='ride'||G.view===1)return;
  G.drag={x:e.clientX,a:G.orbit};$('view').setPointerCapture(e.pointerId)
 };
 $('view').onlostpointercapture=()=>G.drag=null;
 const map=$('map'),tip=$('hoverRoad'),ring=$('mapRing')
 updateTarget=()=>{
  const result=lookup.preview
  if(hoverPoint?.flip&&!trialTab&&!$('flip').hidden){
   const flip=$('flip')
   tip.textContent=flip.dataset.tip;tip.hidden=false;ring.hidden=true
   tip.style.left=clamp(flip.offsetLeft-tip.offsetWidth/2,5,map.clientWidth-tip.offsetWidth-5)+'px'
   tip.style.top=(flip.offsetTop+30)+'px'
   return
  }
  const hit=hoverPoint&&!hoverPoint.flip&&!grab&&!trialTab?mapHit(hoverPoint):null
  if(!hit&&!result){tip.hidden=ring.hidden=true;return}
  const p=hit?(hit.s?hit:starts[hit.index][1]):result.p
  const {xx,yy,k}=transform
  const x=(hit?.u??(xx+(p.x-mx)*k))/1.5,y=(hit?.v??(yy+(p.z-mz)*k))/1.5
  if(x<0||y<0||x>map.clientWidth||y>map.clientHeight){tip.hidden=ring.hidden=true;return}
  const h=p.s?(p.s.bridge?deckProjection(p.s,p.x,p.z).y:base(p.x,p.z)):p.y??heightOf(p)
  const title=(hit||result).name
  const detail=hit?district(p)+'   ·   '+feetText(h):result.line
  const label=title+(detail?'   ·   '+detail:'')
  if(tip.textContent!==label)tip.textContent=label
  tip.hidden=ring.hidden=false
  ring.style.left=x+'px';ring.style.top=y+'px'
  tip.style.left=clamp(x-tip.offsetWidth/2,5,map.clientWidth-tip.offsetWidth-5)+'px'
  tip.style.top=(y>tip.offsetHeight+27?y-tip.offsetHeight-20:y+20)+'px'
 }
 $('cityInset').onclick=e=>{
  const el=e.currentTarget;
  atlas.to(630+(e.offsetX/el.clientWidth-.5)*el.width/insetStep,
   260+(e.offsetY/el.clientHeight-.5)*el.height/insetStep,G.zoom)
 };
 function mapHit(e){
  const r=map.getBoundingClientRect(),{xx,yy,k}=transform;
  const u=(e.clientX-r.left)*1.5,v=(e.clientY-r.top)*1.5;
  if(u<0||v<0||u>xx*2||v>map.height)return null;
  const start=numbered.find(m=>hypot(m.x-u,m.y-v)<23||m.box&&abs(m.box.x-u)<m.box.r&&abs(m.box.y-v)<15);
  if(start)return {index:start.i,name:starts[start.i][0],u:start.x,v:start.y};
  const x=mx+(u-xx)/k,z=mz+(v-yy)/k;
  // Never snap a click on water or a closed extension across the bay.
  const radius=min(105,17/k+11);
  const q=closest(x,z,nearbyRoads(x,z,radius).filter(s=>s.main&&(G.zoom>1.45||s.r>4||s.fw)));
  if(!q.s||q.d>min(95,17/k))return null;
  return {...q,manual:true,name:streetName(q.s.n)}
 }
 map.onpointermove=e=>{
  if(grab||trialTab||G.mode!=='mapPanel'||e.pointerType==='touch')return
  hoverPoint={clientX:e.clientX,clientY:e.clientY};updateTarget()
 }
 $('flip').onpointerenter=e=>{
  if(e.pointerType==='mouse'){hoverPoint={flip:true};updateTarget()}
 }
 $('flip').onpointerleave=map.onpointerleave=()=>{hoverPoint=null;updateTarget()}
 map.onpointercancel=()=>{grab=null};
 map.onpointerdown=e=>{
  if(e.button!==0)return;
  if(grab){
   if(e.pointerType!=='touch'||grab.touch)return;
   map.setPointerCapture(e.pointerId);
   grab.touch={id:e.pointerId,x:e.clientX,y:e.clientY};grab.moved=true;return
  }
  document.activeElement?.blur();tip.hidden=true;clearSearch();closeMapExtras();
  atlas.stop();grab={id:e.pointerId,x:e.clientX,y:e.clientY,mx,mz};map.setPointerCapture(e.pointerId)
 };
 addEventListener('pointermove',e=>{
  if(G.drag&&G.view!==1)G.orbit=G.drag.a+(G.drag.x-e.clientX)*.008;
  if(grab?.touch&&G.mode==='mapPanel'){
   const other=grab.touch;
   const point=grab.id===e.pointerId?grab:other.id===e.pointerId?other:null;
   if(!point)return;
   const rect=map.getBoundingClientRect();
   const dist=()=>max(8,hypot(other.x-grab.x,other.y-grab.y));
   const old=dist(),x=point.x,y=point.y;
   point.x=e.clientX;point.y=e.clientY;
   const next=clamp(G.zoom*dist()/old,1,48),scale=1.5/transform.k;
   const dx=(other.x+grab.x)/2-rect.x-transform.xx/1.5;
   const dz=(other.y+grab.y)/2-rect.y-transform.yy/1.5;
   atlas.to(mx+scale*((x-point.x)/2+dx*(1-G.zoom/next)),mz+scale*((y-point.y)/2+dz*(1-G.zoom/next)),next,0);
   return
  }
  if(grab?.id===e.pointerId&&G.mode==='mapPanel'){
   if(!grab.moved&&hypot(e.clientX-grab.x,e.clientY-grab.y)<5)return;
   grab.moved=true;
   atlas.to(grab.mx+(grab.x-e.clientX)*1.5/transform.k,grab.mz+(grab.y-e.clientY)*1.5/transform.k,G.zoom,0);
   Object.assign(grab,{mx,mz,x:e.clientX,y:e.clientY})
  }
 });
 addEventListener('pointerup',e=>{
  G.drag=null;
  if(grab?.touch&&(e.pointerId===grab.id||e.pointerId===grab.touch.id)){
   const remaining=e.pointerId===grab.id?grab.touch:grab;
   grab={id:remaining.id,x:remaining.x,y:remaining.y,mx,mz,moved:true};
   return
  }
  if(grab?.id!==e.pointerId)return;
  if(!grab.moved&&G.mode==='mapPanel'&&!trialTab&&hypot(e.clientX-grab.x,e.clientY-grab.y)<5){
   const hit=mapHit(e);
   if(hit)clearSearch();
   if(hit?.index!=null)chooseSpot(hit.name,starts[hit.index][1],hit.index);
   else if(hit)selectStreet(hit);
   else{
    put('hoverRoad','Zoom in or choose a marked street');tip.hidden=false;
    const r=map.getBoundingClientRect();
    tip.style.left=clamp(e.clientX-r.x,4,r.width-tip.offsetWidth-5)+'px';
    tip.style.top=max(5,e.clientY-r.y-42)+'px'
   }
  }
  grab=null
 });
 $('map').onwheel=e=>{
  e.preventDefault();let r=$('map').getBoundingClientRect(),dx=(e.clientX-r.left)*1.5-transform.xx,dz=(e.clientY-r.top)*1.5-transform.yy,k=transform.k;
  atlas.zoomBy(Math.exp(-e.deltaY*(e.deltaMode===1?.04:e.ctrlKey?.012:.002)),dx*G.zoom/k,dz*G.zoom/k)
 };
 addEventListener('resize',()=>{
  if(G.mode!=='mapPanel')return;
  if(trialTab)selectCourse(selected,0);
  else if(draft)fitPath(0);
  else atlas.to(mx,mz,G.zoom,0)
 });
 $('mapPanel').addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur()})
}

let labelLayer=true,stuntLayer=true,railLayer=false,lookup,hoverPoint,updateTarget;
function paintRailMap(g,k){
 for(let i=1;i<=2;i++){
  g.beginPath();for(let e of cityGraph.edges)if(e.rail===i){g.moveTo(e.pts[0],e.pts[1]);for(let j=2;j<e.pts.length;j+=2)g.lineTo(e.pts[j],e.pts[j+1])}
  g.lineWidth=max(2.8/k,1.85);g.strokeStyle=i===1?'#ff986a':'#5ffff2';g.stroke()
 }
}
function roadLabels(g,xy,list,w,h,k,occupied){
 let placed=[],seen=new Set();
 for(let s of list){
  if(seen.has(s.n)||s.l*k<57&&!s.fw||s.l*k<18||s.r<5&&G.zoom<11)continue;
  let [x,y]=xy({x:s.x+s.u*.5,z:s.z+s.v*.5});
  if(x<45||x>w-60||y<25||y>h-25||occupied.some(o=>abs(x-o.x)<o.r+47&&abs(y-o.y)<o.t+45)||placed.some(([a,b])=>hypot(x-a,y-b)<111))continue;
  placed.push([x,y]);seen.add(s.n);
  let theta=atan2(s.v,s.u);if(abs(theta)>pi/2)theta+=pi;
  g.save();g.translate(x,y);g.rotate(theta);g.font='19px Cond';g.textAlign='center';g.lineWidth=5;
  g.strokeStyle='#101d2a';g.fillStyle=s.fw?'#ffcd73':'#fffef4';
  let name=streetName(s.n);g.strokeText(name,0,5);g.fillText(name,0,5);g.restore()
 }
}
function clearSearch(){
 lookup.clear();hoverPoint=null
 $('hoverRoad').hidden=$('mapRing').hidden=true
}
function projectResult(h){
 // Address points sit inside buildings. Prefer the named street even when
 // a wider road, elevated ramp or alley runs closer to the front door.
 const streets=nearbyRoads(h.x,h.z,450).filter(s=>s.main&&!s.closed&&!s.e.tunnel)
 const match=h.on&&closest(h.x,h.z,streets.filter(s=>s.e.name===h.on))
 if(match?.s&&match.d<160)return match
 const surface=closest(h.x,h.z,streets.filter(s=>!s.fw&&!s.bridge))
 if(surface.s&&surface.d<440)return surface
 const q=closest(h.x,h.z,streets)
 return q.s&&q.d<440?q:null
}
function zoomFor(kind){
 return kind==='hood'?6:kind==='place'?9:max(13,min(32,.52/mapFrame().unit))
}
function atlasControls(){
 lookup=atlasSearch({ctx,starts,meets,atlas,project:projectResult,zoomFor,paint:()=>chart(false),
  resetPointer:()=>{hoverPoint=null},
  choose({name,p,i,kind}){
   if(i!=null)chooseSpot(name,p,i)
   else selectStreet(p,name,zoomFor(kind))
  }
 })
 $('stuntLayer').onclick=()=>{stuntLayer=!stuntLayer;$('mapPanel').dataset.stunts=stuntLayer;$('stuntLayer').setAttribute('aria-pressed',stuntLayer);chart(false)};
 $('labelLayer').onclick=()=>{labelLayer=!labelLayer;$('labelLayer').setAttribute('aria-pressed',labelLayer);chart(false)};
 $('railLayer').onclick=()=>{railLayer=!railLayer;$('railLayer').setAttribute('aria-pressed',railLayer);chart(false)}
}

// The dataset connects both tunnel edges but the scenery stops at the portals.
// Only skip existing graph chains. No added links or mesh under the hill.

function passage(){
 const p=player,s=p.deck;
 if(!s||p.v<=.2||G.crashTimer||cos(p.yaw-s.yaw)<.64)return;
 let id=s.e.id;
 if(id!==17252&&id!==15716||dist(p,nodes[s.e.b])>14)return;
 const east=id===17252,destination=G.pin||(hunting()?G.meet:G.tt?.course.gates[G.tt.index]),toIsland=destination!=null&&destination.x<7550;
 const chain=east?[17252,9372,6982,6947,6977,toIsland?19763:20785]:[15716,4645,4740,3891];
 for(let i=1;i<chain.length;i++)if(cityGraph.edges[chain[i-1]].b!==cityGraph.edges[chain[i]].a)return;
 let exit=edgeSpot(chain.at(-1),8,.3),speed=p.v,delta=wrap(exit.yaw-p.yaw),c=cos(delta),t=sin(delta);
 for(const id of chain.slice(1,-1)){
  const e=cityGraph.edges[id];
  for(let i=0;i<e.pts.length;i+=2)G.rideLog.point({x:e.pts[i],z:e.pts[i+1]},cops.length?1:0,false,false,G.elapsed)
 }
 if(hunting())for(let a of squad){
  let x=a.x-p.x,z=a.z-p.z;
  resetBackout(a);a.x=exit.x+x*c-z*t;a.z=exit.z+x*t+z*c;a.yaw+=delta;a.deck=exit.deck;a.repath=0;a.path=[];a.lead=false;showActor(a)
 }
 recovery.reset();place(exit,false);p.v=min(east&&toIsland?17:26,speed);
 G.collisionTime=1.6;G.guideTick=0;G.tunnelWait=.72;loadingSince=performance.now();ctx.hurry=true;
 $('loading').textContent='YERBA BUENA TUNNEL';$('loading').hidden=false;sync();world.update(p.x,p.z)
}

// At 120 Hz the fastest step is 28 cm. Overlap the probes so a post
// or a bumper cannot enter the gap between the two wheel contacts.
const probes=[.75,.25,-.25,-.75],bikeRadius=.345,trunks=[]
function bikeHit(p,x,z){
 const fx=sin(p.yaw),fz=-cos(p.yaw)
 for(const d of probes){
  const u=x+d*fx,v=z+d*fz,o=world.collide(u,v,bikeRadius,p.y)
  if(!o.hit)continue
  const kind=o.hit.kind
  if(p.air&&p.lift>1.45){
   const tall=kind==='streetcar'||kind==='cablecar'||o.hit.ref?.len>6
   if(kind!=='wall'&&kind!=='tree'&&kind!=='pole'&&(!tall||p.lift>3.2))continue
  }
  return {kind,ref:o.hit.ref,nx:o.nx,nz:o.nz,dx:o.x-u,dz:o.z-v}
 }
 // The wheel probes cannot see a helmet or hand guard inside a bend.
 // Leave the existing vehicle/bumper response alone on crowded streets.
 if(!p.deck&&world.nearbyTrunks(x,z,trunks).length){
  return Handling.trunkHit(trunks,p,x,z,barAngle(p))
 }
 return null
}
function cityMove(p,x,z,speed,dt,oldYaw=p.yaw){
 if(G.blocks.test(p,x,z,1.66)){
  p.yaw=oldYaw;p.v=p.wheel=p.donut=p.twist=G.trappedFor=0;G.revTime=.24
  return false
 }
 const deck=nextDeck(p,x,z),y=sampleHeight(x,z,deck)
 const surface=world.ground(x,z,p.y)
 let reason=null
 if(!deck&&(surface.cls===10&&!surface.deck||p.deck&&abs(p.y-y)>1.8&&!p.air))reason='Road edge'
 if(p.lift>1.45&&world.within(x,z,p.y))reason='Wall impact'
 const contact=reason?null:bikeHit(p,x,z)
 if(contact){
  const {nx,nz,kind}=contact,dx=x-p.x,dz=z-p.z
  const pedestrian=kind==='person'||kind==='walker'
  const approach=-(dx*nx+dz*nz)/dt
  // Resolve glancing blows along the obstacle. Never accept a correction
  // that clips the opposite wheel, crosses a barrier or switches floors.
  const other=contact.ref,flow=other?.speed||0
  const closing=approach+(flow?flow*(sin(other.yaw)*nx+cos(other.yaw)*nz):0)
  // A square contact at walking speed should stop the wheel. Sliding
  // even a few millimetres here lets a held throttle walk through a queue.
  const square=speed<=5&&!flow&&approach*dt>.76*hypot(dx,dz)
  if(!square&&!pedestrian&&!p.air&&closing<5.6&&hypot(contact.dx,contact.dz)<.3){
   const u=x+contact.dx+nx*.008,v=z+contact.dz+nz*.008
   if(!bikeHit(p,u,v)&&!G.blocks.test(p,u,v,1.66)&&nextDeck(p,u,v)===deck&&
      (deck||world.surface(u,v)!==10)&&!world.within(u,v,y)){
    p.x=u;p.z=v;p.deck=deck
    // Scrape along it. The bars get a shove and the paint pays for it.
    if(closing>.9&&G.elapsed>(p.scrapeAt||0)){
     p.scrapeAt=G.elapsed+.3;crash.knock({nx,nz},closing,{by:kind});screech(min(1,closing*.16))
    }else p.v*=1-min(.15,max(0,approach)*dt)
    G.trappedFor=0
    return true
   }
  }
  // Moving vehicles can pin an already stopped rider from either end.
  // A stationary contact ahead alone must never let you skip a queue.
  // Reject rotation with the failed translation. Otherwise a stationary
  // steering input can pivot the rear tire inside the very thing we hit.
  p.yaw=oldYaw;p.twist=0
  // A moving bumper can strike a stationary motorcycle. Use its normal
  // velocity, not the speedometer, and leave gentle nudges to the scrape
  // and pin handling. Keep the impact impulse bounded for opposing traffic.
  if(!pedestrian&&flow&&closing>6&&G.collisionTime<=0){
   const heading=p.yaw+(p.slip||0),vx=sin(heading)*p.v,vz=-cos(heading)*p.v
   const impulse=closing+min(4,closing*.18)
   crash.throwRider('Traffic collision',{x:(vx+nx*impulse)*.86,z:(vz+nz*impulse)*.86,hard:min(24,closing),car:true})
   return false
  }
  const pinned=!p.air&&speed<1&&bikeHit(p,p.x,p.z)
  if(pinned){
   G.trappedFor+=dt
   if(G.trappedFor>.62){recover();return false}
  }else G.trappedFor=0
  if(pedestrian||speed<=5)streetEvents.contact(speed)
  if(pedestrian){p.v=p.donut=p.wheel=0;return false}
  reason=['car','streetcar','cablecar'].includes(kind)?'Traffic collision':
   kind==='tree'?'Tree impact':kind==='wall'?'Wall impact':kind==='rail'?'Barrier impact':'Obstacle impact'
 }
 if(reason){
  if(!contact){G.trappedFor=0;p.yaw=oldYaw;p.twist=0}
  if(speed>5&&G.collisionTime<=0){
   if(contact){
    const a=p.yaw+(p.slip||0),vx=sin(a)*p.v,vz=-cos(a)*p.v,into=max(0,-(vx*contact.nx+vz*contact.nz))
    crash.throwRider(reason,{x:(vx+contact.nx*into*1.24)*.86,z:(vz+contact.nz*into*1.24)*.86,hard:max(into,5),car:contact.kind==='car'})
   }else fall(reason)
  }
  else{p.v=p.donut=p.wheel=0;G.revTime=.3}
  return false
 }
 G.trappedFor=0;p.deck=deck;p.x=x;p.z=z
 return true
}
function traffic(dt){
 const p=player,area=ctx.takeover;
 let count=0;
 if(area)area.waiting=0;
 for(let a of ctx.traffic?.cars||empty){
  // The front of each queue can be a bus length beyond the painted ring.
  // Count a vehicle once and only credit an actual stop while we occupy it.
  if(area&&a.blockedByCrew&&a.takeoverStop-a.nose<22&&a.speed<1.1&&dist(a,area)<38){
   area.waiting++;
   if(dist(area,p)<16&&abs(p.v)<3.5)count++;
   continue
  }
  if(sq(a,p)>225||abs(a.y-p.y)>3)continue;
  let dx=p.x-a.x,dz=p.z-a.z,u=sin(a.yaw),v=cos(a.yaw),long=dx*u+dz*v,side=abs(dx*v-dz*u);
  if(abs(p.v)<3.5&&(a.who===2||a.crossingBlocked)&&long>1&&long<14&&side<1.75&&a.speed<4)count++;
  if(abs(long)<.75&&side<2.22&&p.v>13&&G.elapsed>(a.bayNear||0)){
   a.bayNear=G.elapsed+3;
   const relative=hypot(p.v*sin(p.yaw)-a.speed*u,p.v*cos(p.yaw)+a.speed*v)
   if(relative>9&&!p.air)passSound(a.x,a.z,a.nose>3.2?'heavy_pass':'fast_car',min(.21,.006*relative))
   // Credit the pass without obscuring the landing or slide verdict.
   race.charge(.14,'Close pass');if(G.tagTime>0)gain(80);else score('Close pass',80);
   G.rideLog.close++;G.rideLog.trick('close',G.elapsed,p);if(hunting())wanted.add(1.2)
   if(hunting()&&!p.air&&!G.wheelTime&&p.v>22&&side<1.7)G.life.stunt('close',G.elapsed,'Close pass   +80 rep')
  }
 }
 return count
}
function sync(){
 const p=player;
 ctx.reserveStart=!!p.deck&&G.mode==='ride'&&(G.pending||!G.started)&&abs(p.v)<.1;
 Object.assign(ctx.ride,{x:p.x,z:p.z,y:p.y,yaw:p.yaw,speed:p.v,lean:p.lean,pitch:p.pitch,deck:!!p.deck,steer:p.turn,gas:G.keys.KeyW||G.keys.ArrowUp?1:0,brake:G.braking,odo:p.trip,cls:world.surface(p.x,p.z)})
}
// A rider in the road is something to stop for, even when his bike has slid
// on without him.
const fallen={id:-90,kind:'crew',len:1.8,wide:1.3,x:0,y:0,z:0,yaw:0,speed:0,px:0,pz:0}
function layDown(){
 const eye=G.downed?.eye
 if(!eye||G.mode!=='ride'){ctx.fallen=null;return}
 const moved=ctx.fallen?hypot(eye.x-fallen.px,eye.z-fallen.pz)*120:0
 fallen.px=eye.x;fallen.pz=eye.z
 fallen.x=eye.x;fallen.z=eye.z;fallen.y=sampleHeight(eye.x,eye.z,G.downed.riderDeck)
 fallen.yaw=pi-G.downed.dir;fallen.speed=moved<40?moved:0
 ctx.fallen=fallen
}
let setupDone=false,tick=0,accum=0,loadingSince=0;
function startShortcut(code){
 const id={KeyG:'hooligan',KeyW:'start',KeyT:'raceBtn'}[code]
 if(id)pickRide(id)
 else if(code==='KeyM')openMap()
}
function place(p,full=true){
 chaseReach=null
 effects.breakTrail();
 let a=player;G.currentQ=null;a.deck=p.deck||null;
 Object.assign(a,{x:p.x,z:p.z,yaw:p.yaw,y:ground(p.x,p.z),turn:0,lean:0,pitch:0,v:0});
 resetMotion();a.pitch=a.camPitch=a.roadPitch=a.slope=grade(a);G.camAngle=a.yaw;G.orbit=0;
 sync()
 if(!G.downed){fallView=null;cameraUpdate(.05)}
 if(full){
  $('loading').textContent='LOADING STREETS';G.tunnelWait=0;G.pending=true;world.update(a.x,a.z);ctx.hurry=true;
  $('loading').hidden=setupDone?world.settled(a.x,a.z,92):!$('studio').hidden;
  loadingSince=performance.now()
 }
}
function draw(dt=.02){
 sync();cameraUpdate(dt);rideLight(dt)
 const guide=G.mode==='ride'&&showHUD&&!G.pending&&!G.tunnelWait&&!!routeGoal
 const d=guide?dist(player,routeGoal):Infinity
 const ring=guide&&!G.pin&&hunting()&&!race.finale&&!race.over
 const stopAt=ring&&G.meet.kind===DONUT?ringEdge:0
 G.guide.draw(player,guide&&d>(ring?stopAt:12),stopAt)
 ringMarker.draw(guide&&G.waypoint.visible,ring?G.meet:null,d,G.elapsed)
 ringMarker.flash(G.mode==='ride'&&showHUD&&!G.pending,G.elapsed)
}
// The bike's own light, the smear of speed, rain on the glass, and whatever
// the police have in the air or burning on the road.
function rideLight(dt){
 const p=player,dark=ctx.night||0,on=G.mode==='ride'&&!G.crashTimer
 const a=p.yaw+barAngle(p)*-.5,f=sin(p.yaw),g=-cos(p.yaw)
 if(dark>.02&&on){
  const y=p.surface?.y??p.y,ahead=heightAhead(p,f,g)
  headlight(p.x+f*.7,p.y,p.z+g*.7,sin(a),-cos(a),dark*clamp(1-2.2*p.wheel,.12,1)*(p.air?.55:1),ahead)
 }else headlight(0,0,0,0,1,0)
 const v=abs(p.v),fast=sm(clamp((v-20)/22,0,1))*.72+.5*(G.rush||0)
 const goal=on&&!still.matches&&!G.keys.KeyB?min(1,fast):0
 rush.amount.value=damp(rush.amount.value,goal,7,dt);rush.near.value=G.view===1?2.3:G.view===2?10.5:7.2
 rush.at.value.set(.5+clamp(p.lookAhead||0,-.4,.4)*.35,.46)
 G.wetGlass?.frame(dt,G.weather===2,v,dark,G.view===1&&G.mode==='ride')
 flares?.frame(G.clock,dark);air?.frame(G.clock,dark,(x,z,deck)=>sampleHeight(x,z,deck))
}
// Metres of climb per metre over the stretch the lamp covers.
let climb=0
function heightAhead(p,f,g){
 const y=sampleHeight(p.x+f*22,p.z+g*22,p.deck)
 const rise=Number.isFinite(y)?clamp((y-p.y)/22,-.32,.32):0
 return climb+=(rise-climb)*.2
}
function landHere(){
 let p=player;
 // Resolve a blocked start before the first visible riding frame. A
 // cable car, bus or parked vehicle can occupy even a saved start.
 const origin={x:p.x,z:p.z,yaw:p.yaw,deck:p.deck};
 place(origin,false);
 if(G.mode==='ride'&&recoveryQueue){
  const anchor=recoveryQueue.shift()
  const gap=recovery.find(p,true,true,false,G.tt,null,anchor)||
   (!recoveryQueue.length&&recovery.find(p,true,true))
  if(!gap){
   if(!recoveryQueue.length)recoveryQueue=G.tt?[G.tt.course.at(3)]:starts.map(([,spot])=>spot)
   loadRecovery();return
  }
  recoveryQueue=null;place(gap,false)
 }else if(G.mode==='ride'&&(!G.started||G.tt)&&bikeHit(p,p.x,p.z)){
  const gap=recovery.find(p,false,false,false,G.tt);
  if(gap&&dist(p,gap)<24&&cos(gap.yaw-p.yaw)>.75)place(gap,false)
 }
 G.pending=false;ctx.hurry=false;$('loading').hidden=true;
 resetActors();remember();navigate();G.collisionTime=1.4;
 if(G.mode==='ride'&&hunting()&&!G.started){
  crewGreeting()
  hud()
 }
 if(!setupDone){setupDone=true;ui();$('start').disabled=false}
 stamp();draw();
 const shortcut=window.studioTour.takeShortcut();
 if(shortcut&&G.mode==='home'&&!document.hidden)startShortcut(shortcut.code)
}
let nearStamp='';
function stamp(){
 G.blocks.frame(player,performance.now()*.001);
 const k=floor(player.x/60)+'/'+floor(player.z/60)+'/'+world.stats.built+'/'+pursuitActive();
 if(nearStamp===k)return;
 nearStamp=k;target();
 for(const o of marks){
  if((!o.deck||G.tt?.course.span)&&dist(o,player)<(o.deck?360:230))showMark(o);
  else if(o.mesh.visible){o.mesh.visible=false;o.tiles=[]}
 }
}
// Fetch retries can outlast the logo. Leave the ride choice intact while
// they run, and provide a way back if the street is unavailable.
let failedStart=false;
ctx.on('tile-failed',s=>{
 if(!G.pending&&!G.tunnelWait)return;
 const dx=max(0,abs(player.x-s.i*256-128)-128),dz=max(0,abs(player.z-s.j*256-128)-128);
 if(Math.hypot(dx,dz)>=(G.tunnelWait?40:setupDone?92:120))return;
 if(setupDone){$('loading').textContent='RETRYING STREET  ·  ESC FOR MENU';return}
 failedStart=true;
 const box=$('error'),reload=document.createElement('button');
 box.textContent='Retrying city data… ';reload.textContent='Reload';reload.onclick=()=>location.reload();
 box.append(reload);box.hidden=false
});
// Physics runs in even steps and the screen doesn't. Keep the last two states
// and draw the moment in between, so nothing jumps by a whole step.
const blend=['x','y','z','lean','pitch','roadPitch','slope','wheel','dive','heave','slip','camPitch','headDip','lift','turn','rollRate'],was={yaw:0}
// Reuse pose records. Each rider's lean, wheel spin and steering need
// the same fraction of the same tick as the frame and the rider's head.
const pack=[]
let poseCount=0,drawn=false
function rememberNode(o,root){
 const pose=pack[poseCount++]??={from:new V(),to:new V(),before:new T.Euler(),after:new T.Euler()}
 pose.node=o;pose.root=root
 pose.from.copy(o.position);pose.before.copy(o.rotation)
}
function remember(){
 for(const k of blend)was[k]=player[k]
 was.yaw=player.yaw;was.deck=player.deck;was.down=G.downed
 poseCount=0
 for(const list of [squad,cops,returning,police.wrecks])for(const a of list)if(a.root.visible){
  rememberNode(a.root,true)
  if(a.motor.parts)for(const part of a.motor.parts)rememberNode(part,false)
 }
}
function between(t,paint){
 // The city's own traffic steps with us. Show it the same fraction behind.
 ctx.lag=(1-t)/120
 const jump=(player.x-was.x)**2+(player.z-was.z)**2>9
 if(jump||was.x===undefined||was.down!==G.downed)return paint()
 const now={yaw:player.yaw}
 for(const k of blend){now[k]=player[k];if(typeof was[k]==='number'&&typeof now[k]==='number')player[k]=mix(was[k],now[k],t)}
 player.yaw=was.yaw+wrap(now.yaw-was.yaw)*t
 let skip=false
 for(let i=0;i<poseCount;i++){
  const pose=pack[i],{node,from,to,before,after}=pose
  // A recovered rider has a new location. Skip the whole model, including
  // local wheel rotations, instead of drawing it halfway across the street.
  if(pose.root)skip=!node.visible||node.position.distanceToSquared(from)>4
  pose.drawn=!skip
  if(skip)continue
  to.copy(node.position);after.copy(node.rotation)
  node.position.lerpVectors(from,to,t)
  node.rotation.set(before.x+wrap(after.x-before.x)*t,before.y+wrap(after.y-before.y)*t,
   before.z+wrap(after.z-before.z)*t)
 }
 drawn=true
 paint()
 for(const k of blend)player[k]=now[k]
 player.yaw=now.yaw
}
// Drawn positions stay up until the frame is on screen.
function settle(){
 if(!drawn)return
 for(let i=0;i<poseCount;i++){
  const pose=pack[i]
  if(!pose.drawn)continue
  pose.node.position.copy(pose.to);pose.node.rotation.copy(pose.after)
 }
 drawn=false
}
function frame(dt,more,landed){
 settle()
 if(G.mode!=='ride')ctx.fallen=null
 if((G.pending||G.tunnelWait)&&!failedStart&&performance.now()-loadingSince>6500){
  const label=setupDone?'LOADING STREETS  ·  ESC FOR MENU':'STILL LOADING STREETS';
  if($('loading').textContent!==label)$('loading').textContent=label
 }
 if(!landed||G.radio.menu)return;
 if(failedStart){failedStart=false;$('error').hidden=true}
 // Let the street and sirens settle before revealing the recap. The ride
 // clock, input, traffic and pursuit are already stopped at capture.
 if(G.mode==='caught'){
  G.caughtTime+=dt;
  if(G.caughtTime>=2.1)endRun(true);
  return
 }
 if(G.tunnelWait>0){
  // Loading continues if the window loses focus. Stay paused on return.
  G.tunnelWait=max(0,G.tunnelWait-dt);
  if(G.tunnelWait>0)return;
  if(!world.settled(player.x,player.z,40)){
   G.tunnelWait=.1;world.update(player.x,player.z);return
  }
  ctx.hurry=false;$('loading').hidden=true;
  navigate();
  if(hunting())for(const a of squad)if(a.root.visible)showActor(a);
  sendCrew();remember();stamp();draw()
 }
 if(G.pending){
  if(world.settled(player.x,player.z,92)){
   landHere();
   if(G.pending)return
  }else return
 }
 if(!setupDone)return;
 if(G.mode==='ride'){
  // A hidden tab can finish loading a queued ride. Resume explicitly.
  if(document.hidden){panel('pausepanel');return}
  accum+=dt;

  while(accum>=1/120&&G.mode==='ride'){
   if(accum<2/120)remember()
   step(1/120);passage();sync();layDown();more(1/120);accum-=1/120
   if(G.pending||G.tunnelWait){accum=0;return}
  }
  if(G.mode==='ride'){
   update(dt);tick+=dt;
   if(tick>.032){hud();soundUpdate();audioFX();tick=0}
   stamp();between(clamp(accum*120,0,1),()=>draw(dt))
  }
 }else if(G.mode==='tour')openingFrame(dt,more);else if(G.mode==='home'){cameraUpdate(dt)}
 if(!G.paused||G.mode==='home'||G.mode==='tour')effects.showers(dt,G.weather===2,ctx.night||0)
}
G.scene=ctx.scene;G.camera=ctx.camera;
solid=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});G.shadowMat=radial();
const hills=world.hills,chartCanvas=canvas(hills.w,hills.h),mapCtx=chartCanvas.getContext('2d'),pixels=mapCtx.createImageData(hills.w,hills.h);
for(let i=0;i<hills.a.length;i++){
 const h=hills.a[i];
 // Sun from the north-west reveals the ridges even between close streets.
 const slope=i>=W&&i%W?(2*h-hills.a[i-1]-hills.a[i-W])/(10*mapStep):0;
 const k=clamp(h/42,0,49)+clamp(slope*69,-19,19);
 pixels.data.set(h<5?[19,55,78,255]:[58+k,73+k,75+k*.7,255],4*i)
}
mapCtx.putImageData(pixels,0,0);G.tex.map={image:chartCanvas};G.tex.sky={image:await loadImage('bay/sky.webp')};
function loadImage(name){let i=new Image();i.src=name;return i.decode().then(()=>i)}
buildGraph();makeBike();trafficInit();
// Capture the atlas before the renderer frees uploaded image bitmaps.
paintCity=cityChart(roads,world.hills,ctx.flightLand);
G.beginFlight=flightMap(ctx,roads,on);
G.blocks=roadblocks(T,G.scene,world,cityGraph,gates,Batch,solid,G.flareMap);
ctx.closures=gates.filter(q=>q.highway);
setupRoutes();kickers();wheelieRuns();
// Reserve the stunt surface for riding. Parked vehicles and their solid
// collision shapes are cleared together by the city's kerb manager.
ctx.workZones=[...gates.filter(q=>!q.highway),...ramps.map(r=>({
 x:r.x,z:r.z,fx:r.dx,fz:r.dz,width:Flight.halfWidth+Flight.skirt,run:Flight.halfDeck+Flight.run+2.8
}))];
ctx.rampRise=(x,z)=>rampHeight(x,z);
G.library=Trial.courses(nodes,on,base,cityGraph);
// Course IDs are stable save keys. The map, arrow keys and next race
// share a separate display order, beginning with the featured sprint.
const trialOrder=[...G.library].sort((a,b)=>a.group-b.group||Number(!!b.dunes)-Number(!!a.dunes))
function stepTrial(id,dir){
 const i=trialOrder.findIndex(c=>c.id===id)
 return trialOrder[(i+dir+trialOrder.length)%trialOrder.length].id
}
selected=trialOrder[0].id
const beachCourse=G.library.find(c=>c.dunes)
const jumpMarkers=[...ramps,...beachCourse.jumps]
for(const crest of beachCourse.jumps){
 // Flexible pennants frame the crown without adding hard obstacles.
 const b=new Batch()
 for(const side of [-1,1]){
  const {x,z}=beachCourse.at(crest.d,side*8)
  b.beam([x,-.15,z],[x,3.35,z],.065,0x233348,.043)
  const pt=(offset,y)=>[x+side*offset,y,z]
  b.face(pt(0,3.36),pt(1.55,3.17),pt(1.24,2.24),pt(0,2.34),0xff6119)
  b.face(pt(0,2.94),pt(1.45,2.79),pt(1.37,2.57),pt(0,2.72),0xffedba)
 }
 saveMark(b.bake(jumpSurface),crest,'Dune pennants')
}
// Soft trail stakes outline both sides of the sand course. The wider
// chevrons face incoming riders on the outside of the two hairpins.
for(let d=12;d<beachCourse.distance;d+=18){
 const b=new Batch(),anchor=beachCourse.at(d)
 if(beachCourse.jumps.some(j=>abs(j.d-d)<10))continue
 const hairpin=beachCourse.turns.find(t=>abs(t.angle)>3&&d>t.d-8&&d<t.d+58)
 for(const side of [-1,1]){
  const {x,z}=beachCourse.at(d,side*8)
  b.beam([x,-.23,z],[x,1.23,z],.08,0x80542e,.08)
  b.beam([x,.88,z],[x,1.32,z],.095,0xff5512,.095)
  b.beam([x,1.04,z],[x,1.15,z],.1,0xfff8cd,.1)
  if(hairpin&&side*hairpin.angle<0){
   const dir=side<0?1:-1,yaw=anchor.yaw-dir*.36
   const pt=(u,y,face=.12)=>[x+cos(yaw)*u*dir-sin(yaw)*face,y,z+sin(yaw)*u*dir+cos(yaw)*face]
   b.face(pt(-1.42,.6,0),pt(1.42,.6,0),pt(1.42,2,0),pt(-1.42,2,0),0x172535)
   for(const a of [-.77,.24])for(const f of [-1,1])
    b.face(pt(a,1.3+f*.56),pt(a+.44,1.3+f*.56),pt(a+.88,1.3),pt(a+.44,1.3),0xffb519)
  }
 }
 saveMark(b.bake(jumpSurface),anchor,'Beach trail')
}
// Append these after the city ramp layout is fixed so existing routes
// keep the same takeoffs and saved start numbers.
for(const c of G.library.filter(c=>c.hill)){
 const [label,d,back]={
  'Twin Peaks':['Twin Peaks',c.distance-218,true],
  'Sutro Drop':['Mount Sutro',64,false],
  'Mount Davidson':['Mount Davidson',1013,false],
  'Glen Canyon':['Glen Canyon',2082,false]
 }[c.name];
 const p=c.at(d,back?-.8:.8);
 if(back)p.yaw+=pi;
 starts.push([label,p])
 // The survey line on the one-way Panorama fork runs through parked
 // cars. Use the city kerb exclusions for the mesh and collision together.
 if(c.name==='Twin Peaks'){
  const bend=c.legs.find(l=>l.a.i===33521)
  if(bend)ctx.workZones.push({...c.at(bend.d+7),fx:sin(bend.yaw),fz:-cos(bend.yaw),width:1.35,run:12})
 }
}
for(const c of G.library)if(c.span)for(const jump of c.jumps)buildJump(jump.launch,jump.launch);
G.drawGate=Trial.gateModel(T,G.scene,()=>world.stats.built);
let lip=ramps.find(p=>p.beach);if(lip)starts[6][1]={x:lip.x-43*lip.dx,z:lip.z-43*lip.dz,yaw:lip.yaw};
place(starts[0][1]);$('loading').hidden=!$('studio').hidden;
if(location.hash==='#inspect')window.q={sync,hud,riderPlan:planner({world,nearest,barrier,others:()=>[...cops,...police.wrecks,...police.barricade],size:.75,edge:.5,lockout:.25}),guide:G.guide,Trial,paintHeight,clearBackout,rideWithCrew,scanCrew,pickMeet,get crewMix(){return G.soundBus?.crew},get mix(){return {audio:G.audio,master:G.master,sirenOut:G.sirenOut}},atlas,get numbered(){return numbered},get projection(){return transform},patrol,returning,effects,recovery,life:G.life,radio:G.radio,callCrew,blocks:G.blocks,gates,cityMove,actor,showActor,bike:G.bike,bikeShade:G.bikeShade,library:G.library,get film(){return G.film},get tourTime(){return tourTime},get tt(){return G.tt},get playMode(){return G.playMode},get pin(){return G.pin},get log(){return G.rideLog},get meet(){return G.meet},get lastSeen(){return G.lastSeen},get patrolSight(){return police.patrolSight},get police(){return police},get race(){return race},get crash(){return crash},get air(){return air},wanted,G,streetEvents,inCamera,player,passage,place,roads,nodes,mainRoads,step,update,draw,frame,starts,meets,navigate,on,nearest,closestNode,route,dist,cops,squad,stepActors,laneFacing,get spawnUnit(){return police.spawnUnit},ground,nextDeck,ctx,ramps,runs,marks,resetActors,startRun,clearCops,get pending(){return G.pending},get keys(){return G.keys},get path(){return G.routePath},get state(){const {heat,level,searching,hiddenTime,engaged,duration}=wanted;return {engaged,duration,mode:G.mode,wheelTime:G.wheelTime,stunt:G.stunt,elapsed:G.elapsed,started:G.started,rep:G.rep,heat,bust:arrest.progress,arrestPhase:arrest.phase,escapes:G.escapes,level,searching,hiddenTime,evaded:G.evaded,runCount:G.runCount,engineRPM:G.engineRPM,gearNo:G.gearNo,crashTimer:G.crashTimer,meetCount:G.meetCount}}};
return {frame,render(streetFrame){if(G.film)G.film.draw(streetFrame);else streetFrame()}}
}
