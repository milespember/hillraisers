import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Vehicle dimensions are metres. Bodywork, trim, fasteners and fabric are
// baked together per moving part. Wheels, steering and the rider stay live.
const {PI,cos,sin,abs,min,max,atan2,hypot}=Math, TAU=2*PI
const limit=(x,a,b)=>min(b,max(a,x))
const ink=0x111722, rubber=0x17191f, charcoal=0x303744, pipe=0x697585, steel=0xb7c6d1, gold=0xe7a444, white=0xf6f6ec
const sides=[-1,1], up=new T.Vector3(0,1,0)
const XYZ=(v)=>new T.Vector3(...v)
const part=(parent,x=0,y=0,z=0)=>{
 const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o
}
const primitive=new Map()
function cached(key,make){
 if(!primitive.has(key))primitive.set(key,make())
 return primitive.get(key)
}
let finish,halo,shine
export function prepareMotors(map,glow){
 // A small palette packs roughness and metal response into UVs for one
 // physical material shared across the crew and the interceptor fittings.
 const image=new T.DataTexture(new Uint8Array([
  255,213,5,255, 255,79,52,255, 255,87,182,255, 255,36,209,255
 ]),4,1)
 image.needsUpdate=true
 finish=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,roughnessMap:image,metalnessMap:image,envMap:map,envMapIntensity:.81,emissive:0x07080a,side:T.DoubleSide})
 shine=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})
 halo=glow
}
class Parts{
 constructor(parent){this.parent=parent;this.p=[];this.n=[];this.c=[];this.u=[];this.i=[]}
 vertex(x,y,z,nx,ny,nz,c,m){
  this.p.push(x,y,z);this.n.push(nx,ny,nz)
  const ao=.76+.24*ny-.065*nz
  this.c.push(c.r*ao,c.g*ao,c.b*ao);this.u.push((m+.5)/4,.5)
 }
 add(geo,color,at,scale,rot,m){
  const q=rot?.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot))
  const xform=new T.Matrix4().compose(XYZ(at),q,XYZ(scale))
  const normal=new T.Matrix3().getNormalMatrix(xform),v=new T.Vector3(),u=new T.Vector3()
  const {position:a,normal:n}=geo.attributes,off=this.p.length/3,c=new T.Color(color)
  for(let i=0;i<a.count;i++){
   v.fromBufferAttribute(a,i).applyMatrix4(xform)
   u.fromBufferAttribute(n,i).applyNormalMatrix(normal)
   this.vertex(v.x,v.y,v.z,u.x,u.y,u.z,c,m)
  }
  if(geo.index)for(const k of geo.index.array)this.i.push(off+k)
  else for(let i=0;i<a.count;i++)this.i.push(off+i)
 }
 box(color,at,size,m=0,rot=[0,0,0],soft=false){
  this.add(cached(soft?'soft':'box',()=>soft?new RoundedBoxGeometry(1,1,1,1,.15):new T.BoxGeometry()),color,at,size,rot,m)
 }
 oval(color,at,r,m=0,rot=[0,0,0]){
  this.add(cached('oval',()=>new T.SphereGeometry(1,16,10)),color,at,r,rot,m)
 }
 bar(color,a,b,r,t=r,m=0,n=8){
  const v=XYZ(b).sub(XYZ(a)),d=v.length()
  if(d<.00001)return
  const ratio=Math.round(t/r*100)/100
  this.add(cached('bar'+n+':'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n)),color,
   XYZ(a).lerp(XYZ(b),.5).toArray(),[r,d,r],new T.Quaternion().setFromUnitVectors(up,v.normalize()),m)
 }
 tube(c,points,r,m=0,n=12){
  const line=new T.CatmullRomCurve3(points.map(XYZ))
  const geo=new T.TubeGeometry(line,n,r,7,false)
  this.add(geo,c,[0,0,0],[1,1,1],[0,0,0],m);geo.dispose()
 }
 torus(c,at,r,w,m=0,rot=[0,PI/2,0],stretch=1){
  const f=Math.round(w/r*1000)/1000
  this.add(cached('ring'+f,()=>new T.TorusGeometry(1,f,9,32)),c,at,[r,r,r*stretch],rot,m)
 }
 // Continuous panels through shaped sections [z, y, width radius, height radius, x].
 shell(c,rows,m=1,power=.72){
  const a=[],indices=[],n=14,curve=v=>Math.sign(v)*abs(v)**power
  rows.forEach(([z,y,w,h,x=0],j)=>{
   for(let k=0;k<n;k++){
    const t=TAU*k/n
    a.push(x+w*curve(cos(t)),y+h*curve(sin(t)),z)
    if(j){const l=(j-1)*n+k,r=(j-1)*n+(k+1)%n;indices.push(l,r,l+n,r,r+n,l+n)}
   }
  })
  const b=(rows.length-1)*n
  for(let k=1;k<n-1;k++)indices.push(0,k+1,k,b,b+k,b+k+1)
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(a,3));geo.setIndex(indices);geo.computeVertexNormals()
  this.add(geo,c,[0,0,0],[1,1,1],[0,0,0],m);geo.dispose()
 }
 bake(material=finish){
  const geo=new T.BufferGeometry()
  for(const [k,a,d] of [['position',this.p,3],['normal',this.n,3],['color',this.c,3],['uv',this.u,2]])geo.setAttribute(k,new T.Float32BufferAttribute(a,d))
  geo.setIndex(this.i);geo.computeBoundingSphere()
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=mesh.castShadow=material===finish
  this.parent.add(mesh);return mesh
 }
}
function glow(parent,pos,color,size){
 const g=new T.Sprite(new T.SpriteMaterial({map:halo,color,depthWrite:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false}))
 g.position.set(...pos);g.scale.setScalar(size);parent.add(g);return g
}
function decal(group,pos,rot,w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*h/w)
 const g=canvas.getContext('2d');g.scale(2,2);draw(g,256,canvas.height/2)
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:tex,roughness:.72,emissive:0x666666,emissiveMap:tex,alphaTest:.3}))
 mesh.position.set(...pos);mesh.rotation.set(...rot);mesh.receiveShadow=true;group.add(mesh)
}
function patrol(body,id){
 // Match the axes and dimensions of the city's full-size SUV.
 const rack=part(body);rack.rotation.y=PI
 const b=new Parts(rack),flash=[]
 b.box(ink,[0,1.981,.006],[1.39,.048,.255],2,[0,0,0],true)
 b.box(pipe,[0,2.058,.006],[1.356,.017,.214],2,[0,0,0],true)
 for(const s of sides){
  b.box(ink,[s*.539,1.923,0],[.112,.103,.196])
  b.box(charcoal,[s*.34,2.022,0],[.685,.069,.219],1)
  b.bar(ink,[s*.31,1.883,-.97],[s*.31,1.964,-.97],.04,.024)
  b.bar(ink,[s*.31,1.96,-.97],[s*.31,2.35+(s>0?.09:0),-1.06],.006,.003)
  // Wraparound push bar with rubber buffers and bolted cross-members.
  b.tube(ink,[[s*.36,.342,2.49],[s*.36,.52,2.647],[s*.36,.955,2.65],[s*.36,1.084,2.568],[s*.36,1.097,2.403]],.049,2)
  b.box(rubber,[s*.36,.744,2.689],[.085,.502,.049],0,[0,0,0],true)
  b.tube(ink,[[s*.36,.53,2.62],[s*.76,.52,2.52],[s*.926,.633,2.244]],.038,2)
  b.bar(steel,[s*.36,.825,2.698],[s*.36,.825,2.72],.011,.011,2,6)
  b.bar(charcoal,[s*.894,1.365,.752],[s*1.015,1.445,.826],.023,.022,2)
  b.oval(ink,[s*1.018,1.48,.836],[.095,.095,.085],1)
  b.bar(steel,[s*1.018,1.48,.876],[s*1.018,1.48,.913],.082,.075,2,18)
  b.bar(0xb1c3cd,[s*1.018,1.48,.913],[s*1.018,1.48,.92],.067,.067,3,18)
  const color=s<0?0x2276ff:0xff122c,lights=new Parts(rack)
  for(let k=0;k<6;k++){
   const x=s*(.064+k*.11)
   for(const dir of sides)lights.box(color,[x,2.023,dir*.115],[.099,.07,.019],0)
  }
  lights.box(color,[s*.681,2.023,0],[.029,.067,.202])
  lights.box(color,[s*.22,.925,2.665],[.151,.046,.036])
  lights.box(color,[s*.532,1.398,-2.489],[.214,.043,.037])
  const mat=shine.clone();lights.bake(mat)
  const bloom=glow(rack,[s*.458,2.093,0],color,1.53)
  const grille=glow(rack,[s*.22,.932,2.703],color,.67)
  const spill=new T.Mesh(new T.PlaneGeometry(3.5,5.3).rotateX(-PI/2),new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color}))
  spill.position.set(s*1.21,.06,0);rack.add(spill)
  flash.push({s,mat,bloom,grille,spill})
 }
 for(const h of [.49,.89,1.06])b.bar(ink,[-.36,h,2.621],[.36,h,2.621],.034,.034,2)
 b.box(ink,[0,.918,2.612],[.625,.111,.096])
 b.bake()
 decal(rack,[0,1.081,-2.578],[0,PI,0],.857,.149,(g,w,h)=>{
  g.fillStyle='#101822';g.fillRect(0,0,w,h);g.fillStyle='#ffffff';g.textAlign='center'
  g.font='italic 39px Race';g.fillText('P O L I C E',w*.5,h*.82,230)
 })
 decal(rack,[0,1.925,-.603],[-PI/2,0,PI],.93,.47,(g,w,h)=>{
  g.textAlign='center';g.font='italic 120px Race';g.fillStyle='#eff1ee';g.fillText(String(821+id),w*.5,h*.88)
 })
 return {turn:new Float32Array(4),roll:0,steer:0,update(a,t,dt,dark,travel){
  this.roll=(this.roll+(a.turnBack>0?-1:1)*travel/.4198)%TAU
  this.steer=limit(-atan2(3.05*a.rate,max(a.v,4)),-.56,.56)
  this.braking=dt>0&&a.v<(this.lastSpeed??0)-dt*2||a.v<.5
  this.lastSpeed=a.v
  for(const {s,mat,bloom,grille,spill} of flash){
   const u=(t*2.1+id*.13+(s>0?.5:0))%1
   const on=a.emergency!==false&&!a.returning&&(u<.165||u>.21&&u<.5)
   mat.color.setScalar(on?3.8:.24)
   bloom.visible=grille.visible=on
   bloom.material.opacity=.73-.11*dark
   spill.visible=on;spill.material.opacity=.12+.49*dark
  }
 }}
}


// Two light supermotos and two wide-track sport quads.
const kits=[
 [0xf54a12,0xffbb32,0x222735,0x273249,'JAX','24'],
 [0x0bceb2,0xc5ff5b,0x162e41,0x234a5a,'NOVA','08'],
 [0x9554ec,0xff719f,0x242338,0x463368,'ACE','73'],
 [0xffb30e,0xff4722,0x2c2533,0x4c3745,'MARZ','51']
]
function wheel(frame,x,y,z,quad,col){
 const axle=part(frame,x,y,z),spin=part(axle),b=new Parts(spin)
 const front=z<0,r=y,wide=quad?.143:front?.069:.087,rim=quad?.151:.239
 const line=(c,w,h,m=2)=>b.bar(c,[-w,0,0],[w,0,0],h,h,m,28)
 b.torus(rubber,[0,0,0],quad?.219:.288,quad?.088:.058,0,undefined,wide/(quad?.088:.058))
 if(quad)line(rubber,.123,.269,0)
 const ticks=quad?24:36
 for(let i=0;i<ticks;i++){
  const t=i*TAU/ticks
  for(const s of sides){
   const a=t+s*.018
   b.box(0x202329,[s*wide*.47,(r-.015)*cos(a),(r-.015)*sin(a)],[wide*1.02,.029,quad?.061:.045],0,[a,s*(quad?.32:.21),0])
  }
 }
 if(quad)line(ink,wide*.77,rim)
 line(steel,wide+.009,.044)
 for(const s of sides){
  const u=s*wide*.79
  if(!quad)b.torus(ink,[u*.43,0,0],rim-.012,.015,2,undefined,3.1)
  b.torus(steel,[u,0,0],rim-.006,.009,2)
  b.torus(col,[u,0,0],rim-.019,.007,1)
  b.torus(0x292b30,[s*wide*.956,0,0],quad?.243:.287,.003)
  if(quad)b.bar(charcoal,[u,0,0],[u*1.09,0,0],rim-.023,rim-.023,1,24)
  if(quad||s>0)b.bar(steel,[u*1.1,0,0],[u*1.14,0,0],quad?.087:.116,quad?.087:.116,2,22)
  const n=quad?6:12
  for(let j=0;j<n;j++){
   const t=j*TAU/n
   for(const k of sides){
    const end=t+k*.14
    b.bar(quad?pipe:steel,[u*1.19,.041*cos(t),.041*sin(t)],[u*1.09,(rim-.018)*cos(end),(rim-.018)*sin(end)],quad?.016:.005,.005,2,5)
   }
   b.bar(ink,[u*1.16,.081*cos(t),.081*sin(t)],[u*1.18,.081*cos(t),.081*sin(t)],.009)
  }
  b.bar(ink,[u*1.13,0,0],[u*1.31,0,0],.054,.049,2,12)
  b.bar(gold,[u*1.31,0,0],[u*1.4,0,0],.025,.024,2,6)
 }
 b.bake();return {axle,spin,front}
}
function drive(b,col,quad){
 const y=quad?.435:.49
 for(const s of sides){
  b.tube(col,[[0,.89,-.39],[s*.127,y+.038,-.284],[s*.106,y-.14,-.146],[s*.104,y-.14,.13],[s*.135,.76,.17],[0,.89,-.39]],.023,1)
  b.bar(pipe,[s*.108,y,.13],[s*.137,.35,.74],.054,.025,2)
  b.bar(steel,[s*.123,y,.06],[s*.191,y,.06],.113,.109,2,20)
  b.bar(charcoal,[s*.191,y,.06],[s*.196,y,.06],.083,.082,1,16)
  for(let i=0;i<6;i++){
   const t=i*TAU/6
   b.bar(steel,[s*.191,y+.09*cos(t),.06+.09*sin(t)],[s*.2,y+.09*cos(t),.06+.09*sin(t)],.009,.009,2,6)
  }
  b.bar(steel,[s*.12,y-.072,.09],[s*.275,y-.072,.09],.016,.016,2)
 }
 b.box(charcoal,[0,y,.015],[.299,.236,.31],2,[0,0,0],true)
 for(let i=0;i<8;i++)b.box(i===7?pipe:charcoal,[0,y+.073+i*.027,-.114-i*.009],[.261,.024,.185],2,[.23,0,0])
 b.tube(0xaf8970,[[.07,y+.218,-.219],[.1,y+.168,-.35],[.18,y-.097,-.25],[.199,y-.12,.08],[.153,.654,.37],[.153,.79,.674]],.026,2)
 const h=quad?.722:.83
 b.bar(pipe,[.153,.65,.34],[.153,h,.787],.051,.073,2,18)
 b.bar(steel,[.153,h-.039,.685],[.153,h+.006,.81],.074,.069,3,18)
 b.bar(ink,[.153,h,.785],[.153,h+.02,.833],.056,.043,0,16)
 b.bar(rubber,[.153,h+.019,.833],[.153,h+.023,.84],.033,.033,0,16)
}
function moto(b,col,trim){
 for(const s of sides){
  b.bar(gold,[s*.104,.52,-.683],[s*.104,1.094,-.525],.032,.038,2,12)
  b.bar(steel,[s*.104,.35,-.746],[s*.104,.65,-.66],.023,.023,3)
  b.bar(col,[s*.11,.388,-.746],[s*.11,.609,-.69],.034,.042,1)
  b.bar(pipe,[s*.106,.53,.116],[s*.134,.89,.607],.022,.015,2)
  b.shell(col,[[-.522,.875,.012,.059,s*.167],[-.347,.852,.057,.138,s*.155],[-.18,.838,.036,.117,s*.15],[.039,.867,.011,.018,s*.14]])
  b.shell(white,[[.049,.858,.04,.014,s*.115],[.321,.84,.054,.099,s*.117],[.608,.913,.029,.05,s*.124],[.747,.951,.018,.025,s*.12]])
  b.tube(trim,[[s*.18,.781,.32],[s*.173,.895,.52],[s*.14,.965,.734]],.012)
  b.bar(ink,[s*.131,.529,.099],[s*.131,.429,.74],.013)
  b.bar(ink,[s*.131,.423,.099],[s*.131,.27,.74],.013)
 }
 b.shell(col,[[-1.092,.789,.045,.013],[-1.01,.821,.103,.018],[-.781,.84,.112,.042],[-.552,.817,.119,.033],[-.403,.732,.071,.02]])
 b.shell(trim,[[-1.084,.802,.015,.004],[-.852,.876,.051,.008],[-.695,.878,.018,.01]])
 b.shell(col,[[-.78,.947,.111,.094],[-.681,.966,.163,.117],[-.523,.984,.139,.099]])
 b.shell(ink,[[-.805,.945,.086,.069],[-.725,.946,.107,.072]])
 b.shell(col,[[-.459,.887,.138,.079],[-.293,.875,.19,.144],[.04,.854,.121,.067],[.42,.876,.14,.076],[.756,.953,.154,.061],[.962,.996,.09,.023]])
 b.shell(rubber,[[-.336,.989,.094,.028],[-.059,.917,.107,.04],[.194,.907,.15,.048],[.454,.944,.153,.053],[.69,.985,.101,.027]],0)
 b.box(ink,[0,.879,.862],[.162,.195,.025],0,[-.39,0,0])
}
function sportQuad(b,col,trim){
 for(const s of sides){
  const x=.478*s
  for(const k of sides){
   for(const y of [.238,.394])for(const p of sides)b.bar(pipe,[s*.106,y+.04,k*.643+p*.184],[x,y,k*.655],.022,.018,2)
   b.bar(steel,[x,.27,k*.656],[s*.159,.693,k*.551],.023,.023,3)
   const spring=Array.from({length:49},(_,i)=>{
    const a=i/48,t=a*TAU*7
    return [s*(.392-a*.193+.03*cos(t)),.389+.24*a+.024*cos(t),k*.614+.038*sin(t)]
   })
   b.tube(trim,spring,.011,1,52)
   // Leading and trailing sections of each flared mudguard.
   const rows=[[-.432,.518,.099,.021],[-.31,.635,.178,.052],[-.1,.733,.214,.066],[.14,.752,.218,.062],[.371,.681,.181,.044]]
   if(k<0)rows.reverse()
   const f=rows.map(([d,y,w,h])=>[k*(.651+d),y,w,h,s*.418])
   b.shell(ink,f.map(([z,y,w,h,x])=>[z,y-.05,w+.009,h*.71,x]))
   b.shell(col,f)
   b.shell(trim,f.slice(1,4).map(([z,y,w,h,x])=>[z,y+h,.047,.008,x+s*.092]))
  }
  b.box(ink,[s*.283,.317,0],[.311,.051,.559],0,[0,0,0],true)
  for(let i=0;i<5;i++)b.box(pipe,[s*.283,.345,.089*i-.18],[.258,.014,.029],2)
  b.tube(steel,[[s*.16,.238,-.69],[s*.266,.311,-1.013],[s*.414,.562,-1.039],[s*.282,.653,-1.024],[0,.651,-1.024]],.029,2)
  b.bar(ink,[s*.229,.709,-.87],[s*.229,.709,-.99],.093,.078,1,16)
  b.bar(steel,[s*.229,.709,-.986],[s*.229,.709,-1.003],.076,.071,2,16)
  b.tube(ink,[[s*.277,.709,.59],[s*.307,.854,.681],[s*.307,.854,.959],[s*.267,.828,1.016],[0,.828,1.016]],.02,2)
 }
 for(let i=0;i<4;i++)b.bar(ink,[-.31,.857,.684+i*.072],[.31,.857,.684+i*.072],.016,.016,2)
 b.shell(col,[[-1.01,.728,.134,.049],[-.85,.691,.359,.114],[-.45,.712,.29,.167],[-.17,.736,.183,.127],[.23,.721,.173,.106],[.61,.708,.304,.083],[.939,.724,.302,.077]])
 b.shell(rubber,[[-.392,.842,.132,.049],[-.129,.794,.157,.059],[.182,.772,.182,.061],[.42,.812,.201,.064],[.564,.826,.173,.034]],0)
 b.box(ink,[0,.541,-.942],[.28,.254,.076],1,[0,0,0],true)
 for(let i=0;i<5;i++)b.box(charcoal,[0,.433+i*.046,-.986],[.25,.013,.025],2)
 b.bar(steel,[-.32,.406,-1.031],[.32,.406,-1.031],.024,.024,2)
}

function pilot(frame,base,quad,kit){
 const [col,trim,jacket,pad,name,num]=kit,h=quad?.878:.999
 const upper=part(frame,0,h,.16),b=new Parts(upper)
 for(const s of sides){
  // Boots planted on pegs, padded knees straddling the tank.
  const x=s*(quad?.248:.214),hip=[s*.096,h+.024,.167],knee=[x,h-.209,-.19],ankle=[x,h-.491,.092]
  base.bar(jacket,hip,knee,.114,.081)
  base.oval(pad,knee,[.093,.104,.112])
  base.bar(charcoal,knee,ankle,.078,.06)
  base.bar(ink,ankle,[x,h-.316,-.087],.077,.089)
  base.bar(col,[x,h-.334,-.068],[x,h-.314,-.088],.091,.091)
  base.oval(ink,[x,h-.529,.032],[.077,.073,.152])
  base.box(rubber,[x,h-.57,.031],[.141,.031,.293],0,[0,0,0],true)
  base.tube(col,[[s*.2,h+.023,.154],[x*1.33,h-.126,-.091],[x*1.34,h-.211,-.204]],.015)
 }
 base.oval(jacket,[0,h+.029,.16],[.168,.122,.182])
 b.box(jacket,[0,.228,-.074],[.352,.419,.275],0,[-.351,0,0],true)
 b.oval(jacket,[0,.399,-.146],[.222,.105,.146])
 b.oval(col,[0,.42,-.138],[.222,.078,.144])
 b.oval(ink,[0,.46,-.161],[.134,.091,.121])
 b.box(pad,[0,.247,.057],[.311,.345,.041],0,[-.351,0,0],true)
 b.bar(ink,[0,.428,-.163],[0,.559,-.187],.081,.077)
 for(const s of sides){
  const shoulder=[s*.183,.39,-.147],elbow=[s*.326,.211,-.341],grip=[s*.328,.118,-.598]
  b.oval(col,shoulder,[.094,.094,.106])
  b.bar(pad,shoulder,elbow,.091,.071)
  for(let i=0;i<2;i++)b.bar(i?trim:col,[s*(.22+i*.024),.341-i*.03,-.199-i*.032],[s*(.238+i*.024),.32-i*.03,-.222-i*.032],.09-i*.004,.087-i*.004)
  b.oval(ink,elbow,[.079,.079,.078])
  b.bar(jacket,elbow,grip,.076,.044)
  b.bar(col,[s*.329,.15,-.505],[s*.329,.136,-.547],.058,.054)
  b.oval(rubber,grip,[.063,.056,.073])
  b.oval(pad,[s*.333,.149,-.611],[.061,.036,.054])
  b.tube(pipe,[[0,.094,-.688],[s*.206,.112,-.668],[s*.295,.116,-.593],[s*.397,.116,-.595]],.014,2)
  b.bar(ink,[s*.264,.119,-.595],[s*.404,.119,-.595],.026,.026)
  b.tube(col,[[s*.222,.139,-.662],[s*.347,.14,-.681],[s*.402,.143,-.658],[s*.419,.123,-.602]],.024,1)
 }
 b.bar(ink,[0,.12,-.693],[0,-.118,-.687],.041,.049,1)
 b.bake()
 decal(upper,[0,.248,.081],[-.351,0,0],.255,.289,(g,w,h)=>{
  g.fillStyle='#'+jacket.toString(16);g.fillRect(0,0,w,h)
  g.textAlign='center';g.fillStyle='#'+col.toString(16).padStart(6,'0')
  g.fillRect(0,0,w,9);g.fillRect(0,h-10,w,10)
  g.font='italic 55px Race';g.fillText(name,128,68,231)
  g.font='italic 171px Race';g.fillStyle='#ffffff';g.fillText(num,124,211,230)
  g.font='bold 23px Cond';g.fillText('B A Y   R U N N E R S',128,254,222)
 })
 const head=part(upper,0,.636,-.216),m=new Parts(head)
 m.oval(col,[0,.017,0],[.151,.17,.171],1)
 m.oval(ink,[0,-.028,-.009],[.154,.128,.18],1)
 m.oval(trim,[0,.036,.022],[.062,.157,.154],1)
 m.oval(jacket,[0,.041,.027],[.043,.156,.156],1)
 m.shell(col,[[-.218,-.076,.063,.033],[-.178,-.087,.109,.049],[-.078,-.085,.146,.067],[.069,-.069,.132,.047]])
 m.box(ink,[0,-.083,-.213],[.086,.041,.019],0,[0,0,0],true)
 m.oval(ink,[0,.003,-.098],[.154,.081,.106],0)
 m.oval(idGlass(name),[0,.003,-.105],[.148,.068,.106],3)
 m.tube(trim,[[-.129,-.039,-.118],[-.081,-.055,-.158],[0,-.061,-.181],[.081,-.055,-.158],[.129,-.039,-.118]],.005)
 for(let i=-2;i<=2;i++)m.box(0x495060,[i*.014,-.083,-.224],[.005,.029,.004],2)
 m.shell(col,[[-.248,.09,.112,.006],[-.157,.116,.146,.015],[-.036,.106,.133,.036]])
 m.tube(white,[[-.113,.039,-.173],[-.057,.048,-.195],[.04,.046,-.199]],.003)
 for(const s of sides){
  m.bar(ink,[s*.124,.002,-.046],[s*.156,.002,-.046],.043,.039,1,16)
  m.bar(steel,[s*.156,.002,-.046],[s*.16,.002,-.046],.017,.017,2)
  m.tube(white,[[s*.151,.025,-.004],[s*.127,.007,.094],[s*.049,-.036,.164]],.01)
  m.tube(jacket,[[s*.15,.064,-.026],[s*.113,.09,.081],[s*.058,.028,.151]],.016)
 }
 // Each silhouette keeps the kit number clear in the rear camera.
 if(name==='JAX'){
  m.box(ink,[0,.197,.006],[.068,.027,.076],0,[0,0,0],true)
  m.box(charcoal,[0,.237,.004],[.096,.066,.056],1,[0,0,0],true)
  m.bar(ink,[.018,.239,-.021],[.018,.239,-.037],.027,.023,1)
  m.bar(0x324d68,[.018,.239,-.037],[.018,.239,-.04],.017,.017,3)
  m.box(0xff2e1d,[.029,.254,.034],[.012,.009,.004])
 }else if(name==='NOVA'){
  m.box(ink,[-.15,-.028,.037],[.036,.085,.1],1,[0,0,0],true)
  m.tube(ink,[[-.163,-.033,.01],[-.166,-.055,-.104],[-.113,-.082,-.197],[-.058,-.083,-.229]],.007)
  m.box(trim,[-.169,-.021,.041],[.006,.011,.074])
 }else if(name==='ACE'){
  for(const side of sides){
   m.shell(trim,[[-.074,.158,.009,.008,.068*side],[.015,.169,.018,.022,.073*side],[.163,.15,.009,.006,.078*side]])
  }
  m.shell(jacket,[[.04,.131,.105,.023],[.171,.106,.127,.013],[.205,.097,.122,.005]])
 }else{
  for(const side of sides){
   m.bar(jacket,[side*.133,.003,-.041],[side*.172,.003,-.041],.07,.062,1,16)
   m.bar(trim,[side*.172,.003,-.041],[side*.177,.003,-.041],.055,.055,1,16)
   m.bar(col,[side*.177,.003,-.041],[side*.183,.003,-.041],.041,.036,1,16)
  }
 }
 m.bake();return {upper,head,h}
}
function idGlass(name){return name==='JAX'||name==='MARZ'?0x6b331a:0x133568}
// Race graphics sit on the outer skins, clear of the moving forks.
function graphics(body,b,quad,[col,trim,jacket,pad,name,num]){
 const stem=quad?.876:.996
 const stripe='#'+trim.toString(16).padStart(6,'0')
 const race=(g,w,h)=>{
  g.fillStyle='#101620';g.beginPath();g.moveTo(0,h);g.lineTo(36,0);g.lineTo(w,0);g.lineTo(w-36,h);g.fill()
  g.fillStyle=stripe;g.fillRect(36,0,w-36,h*.085)
  g.font='italic '+Math.floor(h*.97)+'px Race';g.textAlign='center';g.fillStyle='white'
  g.fillText(num,126,h*.87,170)
 }
 for(const s of sides){
  if(quad){
   b.shell(jacket,[[-.99,.718,.008,.018,s*.167],[-.81,.782,.079,.04,s*.158],[-.44,.856,.104,.034,s*.126],[-.291,.852,.034,.018,s*.113]])
   b.tube(trim,[[s*.23,.733,-.92],[s*.25,.806,-.72],[s*.211,.856,-.399]],.016)
   b.tube(jacket,[[s*.593,.712,-.964],[s*.614,.797,-.779],[s*.608,.781,-.49],[s*.512,.633,-.31]],.013)
   for(let j=0;j<3;j++)b.box(ink,[s*.406,.799-j*.009,.738+j*.051],[.187,.023,.022],1,[.18,0,s*.09])
   b.bar(gold,[s*.271,.313,-1.038],[s*.271,.313,-1.072],.019,.017,2)
   b.bar(ink,[s*.189,.26,.66],[s*.453,.26,.66],.067,.074)
   b.box(rubber,[s*.328,.61,-.363],[.152,.082,.135],0,[0,0,0],true)
  }else{
   b.shell(jacket,[[-.521,.89,.007,.017,s*.182],[-.369,.891,.011,.071,s*.211],[-.25,.859,.017,.084,s*.201],[-.113,.782,.008,.014,s*.177]])
   b.tube(trim,[[s*.191,.922,-.491],[s*.225,.909,-.353],[s*.22,.861,-.256],[s*.189,.791,-.149]],.013)
   b.tube(white,[[s*.213,.881,-.427],[s*.228,.864,-.338],[s*.219,.828,-.265]],.008)
   b.bar(ink,[s*.104,.64,-.648],[s*.104,.712,-.626],.038,.039,1)
   b.bar(steel,[s*.104,.715,-.625],[s*.104,.729,-.621],.04,.039,2)
   b.bar(steel,[s*.104,.35,-.746],[s*.147,.35,-.746],.037,.029,2,6)
   b.tube(charcoal,[[s*.122,.609,-.69],[s*.133,.84,-.636],[s*.136,1.075,-.592],[s*.299,1.117,-.48]],.007)
   b.box(ink,[s*.108,.457,-.664],[.049,.128,.068],1,[.39,0,0],true)
   decal(body,[s*.176,.866,.414],[0,s*PI/2,-s*.23],.202,.123,race)
  }
 }
 if(quad){
  decal(body,[0,.736,-1.017],[0,PI,0],.199,.087,race)
  decal(body,[0,.58,.905],[0,0,0],.211,.124,race)
  b.box(ink,[0,.615,.884],[.215,.166,.027],2)
 }else{
  decal(body,[0,.871,.882],[-.39,0,0],.15,.119,(g,w,h)=>{
   g.fillStyle='#eeeedd';g.fillRect(0,0,w,h);g.textAlign='center'
   g.font='italic 46px Race';g.fillStyle='#c13327';g.fillText('California',128,51,230)
   g.fillStyle='#142747';g.font='104px Cond';g.fillText(name+num,128,h-34,222)
  })
  b.bar(ink,[-.1,1.071,-.621],[.1,1.071,-.621],.033,.033)
  b.tube(ink,[[0,.887,-.431],[.092,1.07,-.49],[.177,1.101,-.563],[.316,1.12,-.445]],.009)
 }
 b.bar(ink,[-.127,quad?.976:1.096,-.528],[.127,quad?.976:1.096,-.528],.035,.035)
 for(const s of sides)b.bar(pipe,[s*.072,stem,-.513],[s*.072,stem+.098,-.528],.019,.018,2)
}
export function makeMotor(body,type,id){
 if(type==='cop')return patrol(body,id)
 const quad=type==='atv',kit=kits[id], [col,trim]=kit
 const b=new Parts(body),wheels=[],r=quad?.315:.352,d=quad?.655:.746
 for(const dir of sides)for(const x of quad?[-.478,.478]:[0])wheels.push(wheel(body,x,r,d*dir,quad,col))
 drive(b,col,quad)
 if(quad)sportQuad(b,col,trim)
 else moto(b,col,trim)
 if(id===1){
  // Nova's hard radio case, reflective tape and flexible whip.
  b.box(ink,[0,.977,.8],[.538,.21,.302],1,[0,0,0],true)
  b.box(col,[0,1.077,.8],[.562,.05,.316],1,[0,0,0],true)
  for(const x of [-.181,.181]){
   b.box(steel,[x,1.024,.956],[.038,.084,.016],2)
   b.box(trim,[x,.955,.957],[.105,.029,.01])
  }
  b.bar(ink,[-.245,1.094,.87],[-.28,1.66,.976],.01,.005)
  b.oval(trim,[-.28,1.66,.976],[.012,.021,.012])
 }
 if(id===3){
  // Marz brings the music to the circle.
  b.box(ink,[0,.992,.805],[.605,.236,.22],0,[0,0,0],true)
  for(const x of [-.164,.164]){
   b.bar(trim,[x,.99,.911],[x,.99,.923],.103,.102,1,24)
   b.bar(rubber,[x,.99,.923],[x,.99,.937],.091,.085,0,24)
   b.bar(charcoal,[x,.99,.937],[x,.99,.948],.071,.035,1,24)
   b.oval(ink,[x,.99,.946],[.032,.032,.012])
   b.box(col,[x,1.12,.805],[.032,.024,.228])
  }
 }
 if(id===2)for(const x of [-.186,.186]){
  b.bar(ink,[x,.335,.746],[x*1.42,.335,.746],.027,.027,1)
  b.bar(trim,[x*1.42,.335,.746],[x*1.48,.335,.746],.028,.024,1)
 }
 graphics(body,b,quad,kit)
 const {head,upper,h}=pilot(body,b,quad,kit)
 b.bake()
 const light=new Parts(body),tail=new Parts(body),flares=[]
 for(const x of quad?[-.229,.229]:[0]){
  const y=quad?.709:.948,z=quad?-1.009:-.811
  if(quad)light.bar(0xe0f4ff,[x,y,z],[x,y,z-.009],.06,.057,0,16)
  else for(let i=0;i<2;i++)light.box(0xe0f4ff,[x,y+.03-i*.048,z],[.132-i*.024,.031,.019],0,[0,0,0],true)
  flares.push(glow(body,[x,y,z-.04],0xb6e6ff,.82))
 }
 const rear=quad?[0,.732,.948]:[0,.965,.93]
 tail.box(0xff1522,rear,[quad?.303:.134,.052,.053],0,[0,0,0],true)
 const brake=shine.clone(),red=glow(body,[0,rear[1],rear[2]+.059],0xff1420,.75)
 light.bake();tail.bake(brake)
 // These local transforms move with the tyres, even on a frame that
 // falls between two physics ticks. Baked detail follows its parent.
 const parts=[body,upper,head,...wheels.flatMap(w=>w.front?[w.axle,w.spin]:[w.spin])]
 let speed=0,lean=0,pitch=0,steer=0,brakeTime=0
 return {parts,reset(){speed=lean=pitch=steer=brakeTime=0},update(a,t,dt,dark,travel){
  const blend=1-Math.exp(-dt*9),v=abs(a.v)
  // Avoid strobing on one-tick changes in speed near the brake threshold.
  brakeTime=dt>0&&v<speed-1.7*dt ? .12 : max(0,brakeTime-dt)
  const brakeOn=this.braking=brakeTime>0
  speed=v
  const turn=limit(a.v<0?-a.rate:a.rate,-2.5,2.5)
  lean+=(limit(-turn*v*.043,-.56,.56)*(quad?.11:1)-lean)*blend
  steer+=(limit(-atan2(turn*2*d,max(v,4)),-.48,.48)-steer)*blend
  const lift=!quad&&v>5&&abs(turn)<.6?limit((a.loft||0)*5,0,1)*(id===0?.719:.61):0
  pitch+=(lift-pitch)*(1-Math.exp(-dt*5))
  body.rotation.set(pitch,0,lean,'XZY')
  body.position.y=d*sin(pitch)+r*(1-cos(pitch))+.074*(1-cos(lean))
  head.rotation.set(-pitch*.72+.03*sin(t*1.4+id),steer*1.52+.11*sin(t+id*2)+(a.glance||0),-lean*.46)
  upper.rotation.z=quad?-.12*turn:lean*.22
  upper.rotation.x=-.068*min(1,v/16)-pitch*.108
  upper.position.y=h+.005*sin(t*3+id)+.008*min(1,v/10)*sin(t*17+id)
  for(const w of wheels){
   w.spin.rotation.x=(w.spin.rotation.x-(a.v<0?-travel:travel)/r)%TAU
   if(w.front)w.axle.rotation.y=steer
  }
  red.material.opacity=brakeOn?.95:.075+.19*dark
  brake.color.setScalar(brakeOn?4:.93)
  for(const f of flares)f.material.opacity=.085+dark*.37
 }}
}
