// Rain on the bike. Beads gather on the windshield, run together and are
// pushed up and off the top as the bike gets going. Paint and leather go dark
// and shiny, then dry again when the weather clears.
import {min,max,clamp} from './maths.js'
import {G} from './game.js'

export function rainGlass({T,sheet,parent}){
 const size=384,c=document.createElement('canvas');c.width=c.height=size
 const g=c.getContext('2d'),map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
 const glass=new T.Mesh(sheet,mat);glass.renderOrder=5;glass.visible=false;parent.add(glass)
 // One bead: dark where it bends the road into view, bright where it catches the sky.
 const bead=document.createElement('canvas');bead.width=bead.height=32
 {
  const b=bead.getContext('2d'),shade=b.createRadialGradient(16,13,2,16,16,15)
  shade.addColorStop(0,'rgba(214,230,242,.30)');shade.addColorStop(.62,'rgba(70,92,112,.42)');shade.addColorStop(.86,'rgba(12,22,34,.62)');shade.addColorStop(1,'rgba(12,22,34,0)')
  b.fillStyle=shade;b.beginPath();b.arc(16,16,15,0,7);b.fill()
  const light=b.createRadialGradient(16,23,.5,16,22,7);light.addColorStop(0,'rgba(255,255,255,.95)');light.addColorStop(1,'rgba(235,245,255,0)')
  b.fillStyle=light;b.beginPath();b.ellipse(16,22,8,5,0,0,7);b.fill()
  b.fillStyle='rgba(255,255,255,.9)';b.beginPath();b.arc(11,9,1.7,0,7);b.fill()
 }
 const drops=[];let due=0,clock=0,dry=1,soaked=false
 const skins=[];let lit=-1
 // The bike has its own daylight picture to reflect. After dark it dims with the city.
 function light(night){
  if(Math.abs(night-lit)<.02||!skins.length)return
  lit=night;for(const s of skins)s.m.envMapIntensity=s.env*(soaked?1.35:1)*(1-.86*night)
 }
 function soak(yes){
  if(yes===soaked&&skins.length)return
  soaked=yes;lit=-1
  if(!skins.length)G.bike.traverse(o=>{for(const m of [].concat(o.material||[]))if(m.isMeshStandardMaterial&&!skins.some(s=>s.m===m))skins.push({m,rough:m.roughness,env:m.envMapIntensity,color:m.color.clone()})})
  for(const s of skins){
   s.m.roughness=yes?max(.1,s.rough*.5):s.rough
   s.m.color.copy(s.color).multiplyScalar(yes?.8:1)
  }
 }
 return {
  soak,
  frame(dt,wet,speed,night,seen){
   soak(wet);light(night)
   if(!wet){if(drops.length){drops.length=0;glass.visible=false}return}
   glass.visible=seen
   if(!seen)return
   mat.color.setScalar(1-.62*night)
   clock+=dt
   if(clock<1/24)return
   const t=min(.1,clock),push=clamp((speed-6)/26,0,1);clock=0
   due+=t*(46+speed*2.4)
   while(due>1){due--;if(drops.length<190)drops.push({x:Math.random()*size,y:Math.random()*size,r:2.6+Math.random()**3*8.5,v:0,trail:0})}
   g.clearRect(0,0,size,size)
   for(let i=drops.length-1;i>=0;i--){
    const d=drops[i]
    // Small beads cling. Heavy ones let go, downhill at rest and up the glass at speed.
    const loose=max(0,d.r-(7.6-4*push)),pull=(push>.12?-(30+330*push):46)*loose*.19
    d.v+=(pull-d.v)*min(1,t*5)
    if(Math.random()<t*.6)d.r+=.5
    const y=d.y+d.v*t;d.x+=(Math.random()-.5)*Math.abs(d.v)*t*.35
    d.trail+=(Math.min(60,Math.abs(d.v)*.17)-d.trail)*min(1,t*6)
    d.y=y;if(Math.abs(d.v)>20)d.r-=t*1.7
    if(d.y<-8||d.y>size+8||d.r<1.5){drops.splice(i,1);continue}
    if(d.trail>4){
     const dir=d.v<0?1:-1,line=g.createLinearGradient(0,d.y,0,d.y+dir*d.trail)
     line.addColorStop(0,'rgba(206,224,238,.34)');line.addColorStop(1,'rgba(206,224,238,0)')
     g.fillStyle=line;g.fillRect(d.x-d.r*.34,min(d.y,d.y+dir*d.trail),d.r*.68,d.trail)
    }
    g.drawImage(bead,d.x-d.r,d.y-d.r*1.12,d.r*2,d.r*2.24)
   }
   map.needsUpdate=true
  },
  get count(){return drops.length}
 }
}
