// Adapted from the Orcas TT tire wake. All geometry stays pooled between rides.
export function ridingEffects(T,scene,camera,player,ground,random){
const {sin,cos,hypot,min,max,abs,floor}=Math,tau=Math.PI*2,gravity=9.81;
const clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>x*x*(3-2*x);
let wake,dustMap,dust;
function initRoost(){
 const rng=random(17055);
 const c=document.createElement('canvas');c.width=c.height=128;
 const g=c.getContext('2d');
 for(let i=0;i<230;i++){
  const a=rng()*tau,d=rng()**.68*44,x=64+cos(a)*d,y=64+sin(a)*d,r=4+rng()**2*19;
  const grad=g.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,'rgba(255,255,255,.41)');grad.addColorStop(.44,'rgba(255,255,255,.18)');grad.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)
 }
 dustMap=new T.CanvasTexture(c);dust=[];
 for(let j=0;j<50;j++){
  let o=new T.Sprite(new T.SpriteMaterial({map:dustMap,transparent:true,depthWrite:false}));
  o.visible=false;scene.add(o);dust.push(o)
 }
 const n=344,mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),n);
 mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 mesh.count=0;scene.add(mesh);
 const count=182,geo=new T.BufferGeometry();
 const points=new T.BufferAttribute(new Float32Array(count*6*3),3);
 const cols=new T.BufferAttribute(new Float32Array(count*6*4),4);
 geo.setAttribute('position',points);geo.setAttribute('color',cols);
 const strip=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:T.DoubleSide}));
 strip.frustumCulled=false;strip.renderOrder=-1;scene.add(strip);
 wake={mesh,rng,tool:new T.Object3D(),chips:Array.from({length:n},()=>({time:0,color:new T.Color()})),
  index:0,smoke:0,debris:0,prev:null,points,cols,strip,count,next:0,tail:null,
  segments:Array.from({length:count},()=>({life:0}))};
}
function clearRoost(){
 if(!wake)return;
 const w=wake;for(const o of dust)o.visible=false;
 w.prev=w.tail=null;w.index=w.smoke=w.debris=w.next=w.mesh.count=0;
 for(const a of w.chips)a.time=0;
 for(const s of w.segments)s.life=0;
 w.cols.array.fill(0);w.cols.needsUpdate=true;w.strip.visible=w.mesh.visible=false;
}
function rut(w,x,y,z,dx,dz,amount,dt,loose){
 // Each end of a segment shares its predecessor's edges. Vary the
 // pressure and width as the rear moves sideways over soft ground.
 let old=w.tail;
 if(amount>.06&&(!old||hypot(x-old.x,z-old.z)>.24)){
  const half=(.068+.084*amount)*(.86+.3*w.rng());
  const next=w.tail={x,z,l:[x-dx*half,y+.024,z-dz*half],r:[x+dx*half,y+.024,z+dz*half]};
  if(old&&hypot(x-old.x,z-old.z)<3.9){
   let i=w.next,s=w.segments[i],j=6*i;
   w.next=(i+1)%w.count;
   for(const v of [old.l,next.l,next.r,next.r,old.r,old.l])w.points.setXYZ(j++,...v);
   s.life=loose?5.4:10;s.dirt=loose;s.amp=(.12+.4*amount)*(.63+.37*w.rng());
   w.points.needsUpdate=true
  }
 }
 if(amount<.06)w.tail=null;
 let active=false;
 for(let i=0;i<w.count;i++){
  const s=w.segments[i];if(s.life<=0)continue;
  active=true;s.life=max(0,s.life-dt);
  const opacity=s.amp*min(1,s.life*.72);
  for(let j=i*6;j<i*6+6;j++)w.cols.setXYZW(j,s.dirt?.029:.007,s.dirt?.014:.008,s.dirt?.006:.01,opacity)
 }
 w.strip.visible=active;if(active)w.cols.needsUpdate=true
}
function roost(dt,wet,braking,landing,crashTimer,night){
 const p=player,w=wake,R=p.rearTire,speed=abs(p.v),rng=w.rng;
 const dx=cos(p.yaw),dz=sin(p.yaw),x=p.x-dz*.746,z=p.z+dx*.746;
 const loose=R.loose,hit=clamp(landing*10,0,1);
 const digging=clamp(.097*p.wheelExcess+1.43*abs(p.slip)+.36*braking+.64*p.lock,0,1);
 const loaded=!p.air&&!crashTimer&&R.normal>.09;
 const activity=loaded?sm(clamp((speed+.84*p.wheelExcess)/7,0,1)):0;
 const energy=activity*(.19+.81*digging)*loose;
 const scrub=activity*max(p.donut,p.lock,clamp((abs(p.slip)-.14)*3,0,1));
 const rubber=scrub*(1-loose)*(wet?.38:1);
 const intensity=max(loose,wet?1:rubber,hit*.74);
 const y=activity>0&&intensity>.01?ground(x,z):p.y;
 rut(w,x,y,z,dx,dz,max(energy,rubber),dt,loose>.5);
 const from=w.prev||{x,y,z};
 if(activity>.02&&intensity>.04){
  w.prev={x,y,z};
  const shed=max(energy,rubber,hit,wet?.33*activity:0);
  w.smoke+=dt*intensity*activity*(13+min(27,speed*.92)+digging*21+hit*67);
  while(w.smoke>=1){
   const o=dust.find(o=>!o.visible);w.smoke--;
   if(!o)continue;
   let d=o.userData,a=rng(),side=(rng()-.5)*(.53+digging*2.4)+p.slip*5;
   const back=rng()*(.72+digging*3.2);
   o.visible=true;o.position.set(mix(x,from.x,a)+dx*side*.048,mix(y,from.y,a)+.099,mix(z,from.z,a)+dz*side*.048);
   o.material.rotation=rng()*tau;
   o.material.color.set(wet?loose>.5?0x806d5b:0xc6dde9:loose>.4?0xdebb91:0xc8c9cd).multiplyScalar((.64+.55*rng())*(1-.76*night));
   d.fresh=a;d.time=0;d.life=(.72+.66*rng()+rubber*.43)*(wet?.53:1);
   d.amp=(.108+.34*shed)*intensity*(wet?.67:1);
   d.dx=side*dx-dz*back;d.dz=side*dz+dx*back;
   d.raise=.39+.44*rng()+digging*1.25;d.width=.43+rng()*.42+digging*.36
  }
  w.debris+=dt*energy*(175+13*min(speed,21)+210*digging);
  while(w.debris>=1){
   w.debris--;
   const d=w.chips[w.index];w.index=(w.index+1)%w.chips.length;
   const a=rng(),back=1.1+rng()*(2+5*digging);
   const side=(rng()-.5)*(2.2+6.4*digging)+p.slip*(4.4+speed*.3);
   d.x=mix(x,from.x,a)+dx*side*.032;d.z=mix(z,from.z,a)+dz*side*.032;
   d.floor=mix(y,from.y,a);d.y=d.floor+.083;
   d.vx=dx*side-dz*back;d.vz=dz*side+dx*back;
   d.vy=.48+rng()**1.4*(1.95+4.9*digging);d.angle=rng()*tau;
   d.fresh=a;d.time=.58+rng()*.47;d.size=.006+(.014+.022*digging)*rng()**2;
   d.color.set([0x493323,0x795034,0xaa8762,0x9e6946,0x503723,0xcea475][floor(rng()*6)]).multiplyScalar(wet?.43:.85);
  }
 }else w.prev=null;
 let index=0;
 const tool=w.tool;
 for(const d of w.chips){
  if(d.time<=0)continue;
  const step=dt*d.fresh;d.fresh=1;
  d.time-=step;d.vy-=gravity*step;d.x+=d.vx*step;d.z+=d.vz*step;d.y+=d.vy*step;
  if(d.y<d.floor-.21||d.time<0||hypot(d.x-camera.position.x,d.z-camera.position.z)<.78){d.time=0;continue}
  const size=d.size*min(1,d.time*7);
  tool.position.set(d.x,d.y,d.z);tool.rotation.set(d.time*16,d.angle+d.time*8,d.angle);tool.scale.set(size*1.46,size*.74,size);
  tool.updateMatrix();w.mesh.setMatrixAt(index,tool.matrix);w.mesh.setColorAt(index++,d.color)
 }
 w.mesh.visible=index>0;w.mesh.count=index;
 if(index){w.mesh.instanceMatrix.needsUpdate=true;w.mesh.instanceColor.needsUpdate=true}
 for(const o of dust)if(o.visible){
  const d=o.userData,step=dt*d.fresh;d.fresh=1;d.time+=step/d.life;
  if(d.time>=1){o.visible=false;continue}
  const fade=1-d.time;
  o.position.x+=step*(d.dx*fade+.32);o.position.z+=step*d.dz*fade;o.position.y+=step*d.raise*fade;
  o.scale.setScalar(d.width+3.7*d.time);
  o.material.opacity=d.amp*fade**1.65*sm(clamp((camera.position.distanceTo(o.position)-1.08)*.66,0,1));
 }
}
// An advected volume of streaks. Wrap the head only so no drop stretches
// across the volume. Use one dynamic buffer for both WebGPU and WebGL.
const count=2700,rng=random(311),seeds=Float32Array.from({length:count*3},()=>rng());
const geom=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(count*6),3);
pos.setUsage(T.DynamicDrawUsage);geom.setAttribute('position',pos);
const rain=new T.LineSegments(geom,new T.LineBasicMaterial({color:0xc6d9ee,transparent:true,opacity:.24,depthWrite:false}));
rain.frustumCulled=false;rain.visible=false;scene.add(rain);
let time=0;
function showers(dt,wet,night){
 rain.visible=wet;
 if(!wet)return;
 time+=dt;
 const c=camera.position,wrap=(x,d)=>x-d*floor(x/d);
 rain.material.opacity=.25-.11*night;
 rain.position.copy(c);
 let j=0;
 for(let i=0;i<seeds.length;i+=3){
  const x=wrap(seeds[i]*34+time*2-c.x,34)-17;
  const z=wrap(seeds[i+2]*34+time*1.5-c.z,34)-17;
  const y=wrap(seeds[i+1]*16-time*17-c.y,16)-6;
  const r=x*x+y*y+z*z;
  if(r<1.6||r>280)continue;
  const l=(.26+.24*seeds[i])*min(1,(280-r)/90);
  pos.setXYZ(j++,x,y,z);pos.setXYZ(j++,x-.116*l,y+l,z-.088*l)
 }
 geom.setDrawRange(0,j);pos.needsUpdate=true
}
// Steel on asphalt. Short hot streaks that skip once and die.
const hot=Array.from({length:150},()=>({life:0})),hotGeo=new T.BufferGeometry(),hotAt=new T.BufferAttribute(new Float32Array(150*6),3),hotInk=new T.BufferAttribute(new Float32Array(150*6),3);
hotAt.setUsage(T.DynamicDrawUsage);hotInk.setUsage(T.DynamicDrawUsage);hotGeo.setAttribute('position',hotAt);hotGeo.setAttribute('color',hotInk);
const embers=new T.LineSegments(hotGeo,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
embers.frustumCulled=false;embers.visible=false;scene.add(embers);
let nextHot=0;
function sparks(x,y,z,vx,vz,amount=1,count=7){
 for(let i=0;i<count;i++){
  const s=hot[nextHot];nextHot=(nextHot+1)%hot.length;
  const spread=2.2+3*amount,a=wake.rng()*tau,k=.35+.55*wake.rng();
  Object.assign(s,{x:x+(wake.rng()-.5)*.3,y:y+.04,z:z+(wake.rng()-.5)*.3,vx:vx*k+cos(a)*spread*wake.rng(),vz:vz*k+sin(a)*spread*wake.rng(),vy:.8+3.4*wake.rng()*amount,floor:y-.04,life:.28+.5*wake.rng(),age:0})
 }
}
function burn(dt){
 let j=0;
 for(const s of hot){
  if(s.life<=0)continue;
  s.life-=dt;s.age+=dt;s.vy-=gravity*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;
  if(s.y<s.floor){s.y=s.floor;s.vy*=-.42;s.vx*=.7;s.vz*=.7}
  const k=clamp(s.life*4,0,1),l=.026;
  hotAt.setXYZ(j,s.x,s.y,s.z);hotInk.setXYZ(j++,3.2*k,1.7*k*k,.5*k*k);
  hotAt.setXYZ(j,s.x-s.vx*l,s.y-s.vy*l,s.z-s.vz*l);hotInk.setXYZ(j++,1.2*k,.3*k,.03*k)
 }
 embers.visible=j>0;hotGeo.setDrawRange(0,j);
 if(j)hotAt.needsUpdate=hotInk.needsUpdate=true
}
// Steam and smoke from a wrecked car.
function plume(x,y,z,night,heavy=1){
 const o=dust.find(o=>!o.visible);if(!o)return;
 const d=o.userData,rng=wake.rng;
 o.visible=true;o.position.set(x+(rng()-.5)*.8,y,z+(rng()-.5)*.8);o.material.rotation=rng()*tau;
 o.material.color.set(0xb9bec4).multiplyScalar((.35+.5*rng())*(1-.7*night));
 d.fresh=1;d.time=0;d.life=1.5+1.2*rng();d.amp=.5*heavy;d.dx=.5;d.dz=.2;d.raise=1.5+rng();d.width=.6+.5*rng()
}
initRoost();clearRoost();
return {roost,showers,sparks,burn,plume,clear(){clearRoost();for(const s of hot)s.life=0;embers.visible=false},breakTrail(){wake.tail=wake.prev=null},
 get stats(){return {rain:rain.visible,chips:wake.mesh.count,puffs:dust.filter(o=>o.visible).length,marks:wake.segments.filter(a=>a.life>0).length}}}
}
