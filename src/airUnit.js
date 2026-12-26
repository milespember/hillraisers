// The helicopter and the roadblock flares. Air support turns up at full heat,
// holds the bike in its searchlight for a while, and can't see through a
// bridge deck. It has fuel for a single twenty-second pass.
import {sin,cos,min,max,hypot,clamp,damp,wrap,atan2,pi} from './maths.js'
import {G,player} from './game.js'
import {put as beam} from './core/beams.ts'

export function createFlares({T,mesh}){
 const group=new T.Group();group.visible=false;G.scene.add(group)
 const stick=new T.CylinderGeometry(.045,.045,.34,6).rotateZ(pi/2)
 const hot=new T.MeshBasicMaterial({color:0xff5a3c,toneMapped:false}),go=new T.MeshBasicMaterial({color:0xddff30,toneMapped:false})
 const halo=new T.SpriteMaterial({map:G.flareMap,color:0xff6a48,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.85})
 const gate=halo.clone();gate.color.set(0xd8ff50)
 const items=[]
 for(let i=0;i<12;i++){
  const o=mesh(stick,i<6?go:hot,group,false),s=new T.Sprite(i<6?gate:halo);s.scale.setScalar(1.1);s.position.y=.1;o.add(s);items.push(o)
 }
 let at=null
 return {
  // Two rows of green flares lead into the gap. Red ones mark the closed side.
  show(q,height){
   at=q;group.visible=true
   const f=sin(q.yaw),g=-cos(q.yaw)
   items.forEach((o,i)=>{
    const green=i<6,row=Math.floor(i%6/2),side=i%2?1:-1
    const along=green?-4-row*7:-8-row*6,across=green?side*(q.half+.25+row*.32):-q.side*(q.half+2.4+(i%2)*2.7)
    const x=q.x+f*along-g*across,z=q.z+g*along+f*across
    o.position.set(x,height(x,z,q.deck)+.07,z);o.rotation.y=i*1.7
   })
  },
  hide(){at=null;group.visible=false},
  frame(t,dark){
   if(!at)return
   const k=.72+.28*Math.abs(sin(t*13)+sin(t*31)*.4)
   halo.opacity=gate.opacity=min(1,k)
   if(dark>.25)for(const o of items)beam(3,o.position.x,o.position.y,o.position.z,0,1,dark*.10*k,.5)
  }
 }
}
export function createAir({T,world}){
 const root=new T.Group();root.visible=false;G.scene.add(root)
 const paint=new T.MeshStandardMaterial({color:0x13233a,roughness:.38,metalness:.35}),white=new T.MeshStandardMaterial({color:0xeef1f4,roughness:.45,metalness:.1})
 const glass=new T.MeshStandardMaterial({color:0x0b1420,roughness:.12,metalness:.6})
 const add=(geo,m,x,y,z)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;root.add(o);return o}
 const hull=add(new T.SphereGeometry(1,18,12),paint,0,0,0);hull.scale.set(1.15,1.2,2.3)
 const nose=add(new T.SphereGeometry(1,16,10),glass,0,.12,-1.15);nose.scale.set(1,.92,1.45)
 add(new T.CylinderGeometry(.34,.14,5.2,10).rotateX(pi/2),white,0,.45,4.2)
 add(new T.BoxGeometry(.12,1.5,.8),paint,0,1,6.6)
 for(const s of [-1,1]){
  add(new T.CylinderGeometry(.06,.06,3.6,6).rotateX(pi/2),paint,s*1.05,-1.5,-.1)
  for(const z of [-.9,.8])add(new T.CylinderGeometry(.045,.045,.9,5),paint,s*.95,-1.1,z)
 }
 const blade=new T.MeshBasicMaterial({color:0x0c1118,transparent:true,opacity:.55,side:T.DoubleSide})
 const rotor=new T.Group();rotor.position.set(0,1.45,0);root.add(rotor)
 for(let i=0;i<4;i++){const b=new T.Mesh(new T.BoxGeometry(10.4,.03,.26),blade);b.rotation.y=i*pi/4;rotor.add(b)}
 const disc=new T.Mesh(new T.CircleGeometry(5.3,40).rotateX(-pi/2),new T.MeshBasicMaterial({color:0x0c1118,transparent:true,opacity:.13,side:T.DoubleSide,depthWrite:false}));rotor.add(disc)
 const red=new T.Mesh(new T.SphereGeometry(.11,8,6),new T.MeshBasicMaterial({color:0xff3526,toneMapped:false}));red.position.set(0,-1.2,.6);root.add(red)
 // The shaft of light, open at the bottom and soft at the rim.
 const cone=new T.Mesh(new T.CylinderGeometry(.35,5.2,1,28,1,true).translate(0,-.5,0),
  new T.MeshBasicMaterial({color:0xcfe4ff,transparent:true,opacity:.045,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false}))
 cone.visible=false;G.scene.add(cone)
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64)
 grad.addColorStop(0,'rgba(226,240,255,.95)');grad.addColorStop(.62,'rgba(205,226,255,.62)');grad.addColorStop(.8,'rgba(190,214,255,.2)');grad.addColorStop(1,'rgba(190,214,255,0)')
 g.fillStyle=grad;g.fillRect(0,0,128,128)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const pool=new T.Mesh(new T.PlaneGeometry(12,12,12,12).rotateX(-pi/2),new T.MeshBasicMaterial({map,transparent:true,opacity:.2,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}))
 pool.visible=false;pool.frustumCulled=false;G.scene.add(pool)
 let on=false,fuel=0,wait=0,x=0,y=0,z=0,vx=0,vz=0,lx=0,lz=0,lost=0,contact=false,going=false
 function covered(){
  const p=player
  if(world.ground(p.x,p.z,p.y+40).y>p.y+3.2)return true
  return false
 }
 return {
  call(){if(on||wait>G.elapsed)return false
   on=true;going=false;fuel=20;root.visible=true;contact=false;lost=0
   const a=player.yaw+pi+.7;x=player.x+sin(a)*170;z=player.z-cos(a)*170;y=player.y+74;lx=player.x;lz=player.z;vx=vz=0
   return true
  },
  leave(now=false){
   if(now){on=going=false;root.visible=cone.visible=pool.visible=false;fuel=0;wait=0;contact=false}
   else if(on){going=true;contact=false}
  },
  sees:()=>on&&!going&&contact,
  step(dt){
   if(!on)return
   fuel-=dt
   if(fuel<0&&!going){going=true;contact=false;wait=G.elapsed+28}
   // Without visual contact, fly the last reported course. The light can
   // pick the rider up again on that road, but can't follow a blind turn.
   const p=player,report=contact||!G.lastSeen?p:G.lastSeen
   const f=sin(report.yaw),g=-cos(report.yaw)
   const age=report===p?0:max(0,G.elapsed-report.time)
   const speed=age<2.5?report.v:0
   const px=report.x+f*report.v*min(age,2.5),pz=report.z+g*report.v*min(age,2.5)
   const tx=going?x+vx*4+40:px-f*24+sin(G.clock*.23)*20,tz=going?z+vz*4+40:pz-g*24+cos(G.clock*.19)*20
   const ax=clamp((tx-x)*.55-vx*1.25+f*speed*(going?0:1.2),-13,13),az=clamp((tz-z)*.55-vz*1.25+g*speed*(going?0:1.2),-13,13)
   vx+=ax*dt;vz+=az*dt;x+=vx*dt;z+=vz*dt
   const floor=Math.max(world.height(x,z),p.y)
   y=damp(y,floor+(going?90:46)+3*sin(G.clock*.6),.7,dt)
   root.position.set(x,y,z)
   if(hypot(vx,vz)>2){
    const yaw=atan2(vx,-vz);root.rotation.y+=wrap(-yaw-root.rotation.y)*min(1,dt*1.7)
   }
   root.rotation.x=damp(root.rotation.x,-clamp(hypot(vx,vz)*.011,0,.3),2,dt)
   if(going&&hypot(x-p.x,z-p.z)>230){on=false;root.visible=cone.visible=pool.visible=false;return}
   // The operator follows by hand, so a hard change of direction slips the light.
   const hidden=covered(),reach=hypot(x-p.x,z-p.z)
   const k=1-Math.exp(-dt*(hidden?.4:2.7))
   lx+=(px+f*speed*.24-lx)*k;lz+=(pz+g*speed*.24-lz)*k
   const off=hypot(lx-p.x,lz-p.z)
   if(!going&&!hidden&&off<6.5&&reach<115){lost=0;contact=true}
   else{lost+=dt;if(hidden||lost>.55)contact=false}
  },
  frame(t,dark,height){
   if(!on)return
   rotor.rotation.y=t*29
   red.visible=t%1<.16
   const lit=!going
   cone.visible=pool.visible=lit
   if(!lit)return
   const gy=height(lx,lz,player.deck)
   cone.position.set(x,y-1.1,z)
   const dx=lx-x,dy=gy-y+1.1,dz=lz-z,l=hypot(dx,dy,dz)
   cone.scale.set(1,l,1);cone.quaternion.setFromUnitVectors(DOWN,DIR.set(dx/l,dy/l,dz/l))
   cone.material.opacity=.012+.05*dark
   const a=pool.geometry.attributes.position
   for(let i=0;i<a.count;i++)a.setY(i,height(lx+a.getX(i),lz+a.getZ(i),player.deck)-gy+.06)
   a.needsUpdate=true;pool.position.set(lx,gy,lz);pool.material.opacity=.10+.3*dark
   if(dark>.2)beam(3,lx,gy+.4,lz,1,0,dark*1.1,2.2)
  },
  get on(){return on&&!going},get fuel(){return fuel},get place(){return {x,y,z}}
 }
}
let DOWN,DIR
export function airVectors(V){DOWN=new V(0,-1,0);DIR=new V()}
