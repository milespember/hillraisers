// The player's motorcycle, rider and cockpit, built from primitives.
import {rainGlass} from './rainGlass.js'
import {feet,miles} from './units.js'
import * as Tricks from './tricks.js'
import {pi,tau,sin,cos,sqrt,abs,min,max,clamp,sm,damp} from './maths.js'
import {G,gear,rpm} from './game.js'

export function createBikeModel({T,V,canvas,texture}){
let spin=[];
// Wrap the graphics around the shell and jacket. The center of each
// canvas faces the chase camera, with the seam under the visor or zipper.
function raceKit(helmet){
 const c=document.createElement('canvas');c.width=1024;c.height=helmet?320:384;
 const g=c.getContext('2d'),lime='#d3fa24',cream='#fff7e4',ink='#10171f',slate='#32414f';
 const rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 function panel(color,...points){
  g.fillStyle=color;g.beginPath();
  for(const [x,y] of points)g.lineTo(x,y);
  g.closePath();g.fill()
 }
 rect(0,0,c.width,c.height,helmet?cream:ink);
 for(let s of [-1,1]){
  g.save();g.translate(512,0);g.scale(s,1);
  if(helmet){
   panel(ink,[0,157],[290,53],[512,77],[512,320],[0,320]);
   panel(lime,[0,179],[300,69],[512,91],[512,140],[293,101],[0,248]);
   panel(cream,[0,258],[220,157],[174,192],[0,268]);
   panel(lime,[0,0],[146,0],[47,163],[0,191]);
   panel(ink,[0,0],[42,0],[17,146],[0,156]);
   for(let i=0;i<3;i++)rect(116+26*i,0,12,35,ink)
  }else{
   panel(slate,[0,39],[231,4],[330,148],[117,305],[0,322]);
   panel(lime,[0,24],[260,0],[235,125],[122,321],[102,313],[159,87],[0,61]);
   panel(cream,[0,53],[200,16],[189,36],[0,75]);
   panel(ink,[0,82],[140,57],[109,274],[0,302]);
   panel(slate,[117,322],[300,115],[512,124],[512,163],[322,157]);
   panel(lime,[314,63],[494,33],[494,91],[328,106],[241,149]);
   rect(504,0,8,c.height,slate);
   for(let i=0;i<3;i++)panel(lime,[46+i*20,285],[61+i*20,281],[55+i*20,298],[40+i*20,302])
  }
  g.restore()
 }
 if(!helmet){
  g.textAlign='center';g.fillStyle=cream;g.font='29px Race, sans-serif';
  g.fillText('HILL RAISERS',512,112,205);
  g.fillStyle=lime;g.font='italic 900 178px Race, sans-serif';g.fillText('07',506,261,209)
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshStandardMaterial({map,metalness:helmet?.17:.01,roughness:helmet?.25:.88})
}
let visorMat,revLamp,gloves=[],leverArm,clutchArm,gripFingers=[],armLinks=[],gearLamp,cluster;
function dashPaint(mph,p,k){
 const ctx=G.screen.image.getContext('2d'), rev=rpm(),gearNow=p.v<-.1?'R':mph===0?'N':String(gear());
 const hot=rev>7950, ink='#f6f8f0',orange='#d3fa24',cyan='#91d8ed',muted='#adbdc5';
 const text=(str,x,y,font,c=ink,align='left')=>{ctx.fillStyle=c;ctx.font=font;ctx.textAlign=align;ctx.fillText(str,x,y)};
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 const grad=ctx.createLinearGradient(0,0,78,336);
 grad.addColorStop(0,'#182c38');grad.addColorStop(.5,'#08161d');grad.addColorStop(1,'#030b12');
 rect(0,0,768,336,grad);
 // A stepped rev strip with a fixed red sector, marked in thousands.
 for(let i=0;i<45;i++){
  let n=i/45,lit=rev>n*9000,peak=n>=.84;
  rect(23+i*16.1,54-18*n,12,20+18*n,lit?(peak?'#ff3218':n>.67?'#ffad27':ink):peak?'#752420':'#3d515b')
 }
 for(let i=0;i<=9;i++)text(String(i),27+i*79.4,46-18*i/9,'26px Cond',i>7?'#ff694d':muted,'center');
 rect(25,89,717,2,'#384852');
 // Keep speed, gear and the shift lights fixed while the left display
 // switches between the road, a live jump and the last completed landing.
 const airborne=p.air&&p.airTime>.09,landed=!p.air&&p.wheel<.38&&p.touch?.until>G.elapsed;
 const trick=airborne||landed,alert=!trick&&p.wheel>=Tricks.warning;
 const sliding=!trick&&p.wheel<.08&&abs(p.slip)>.083&&mph>12;
 const accent=alert?'#ff6654':sliding?'#ffb343':airborne?'#75eaff':!trick&&p.wheel>.38&&!Tricks.balanced(p)?'#ffb343':orange;
 const label=airborne?'AIR':landed?'LAND':p.wheel>.38?'FRONT':sliding?'SLIDE':G.tt?'GATE':'SF';
 const value=airborne?p.airTime.toFixed(1)+'s':landed?p.touch.seconds.toFixed(1)+'s':
   p.wheel>.38?Math.round(p.wheel*180/pi)+'°':sliding?Math.round(abs(p.slip)*180/pi)+'°':G.tt?String(G.tt.index+1).padStart(2,'0'):k<2?'ROAD':k===2?'GRVL':'DIRT';
 rect(23,106,150,154,'#142433');
 rect(23,106,150,6,accent);
 text(label,98,165,'49px Race',accent,'center');
 text(value,98,239,'61px Cond',ink,'center');
 text(String(mph),334,257,'202px Race',ink,'center');text('MPH',477,249,'42px Cond',muted);
 rect(556,110,3,148,'#32424b');
 text('GEAR',652,143,'36px Cond',muted,'center');
 text(gearNow,652,259,'129px Race',gearNow==='N'?'#5affad':ink,'center');
 rect(25,273,717,2,'#50656d');
 if(trick){
  const gap=airborne?p.trip-p.takeoff:p.touch.distance;
  text(airborne?'FLIGHT':p.touch.styled?'AIR LEAN':p.touch.clean?'CLEAN':'LANDED',25,321,'40px Cond',accent);
  text(feet(gap)+' FT',390,321,'40px Cond',ink,'center');
  text(feet(airborne?p.peak:p.touch.peak)+' FT PEAK',737,321,'40px Cond',ink,'right')
 }else{
  text(miles(p.trip,1).toUpperCase(),25,321,'40px Cond');
  text((Math.round(rev/50)*50)+' RPM',390,321,'39px Cond',hot?orange:cyan,'center');
  text(feet(p.y)+' FT',737,321,'40px Cond',ink,'right')
 }
 G.screen.needsUpdate=true;
 gearLamp.color.set(gearNow==='N'?0x5aff8b:0x183133);
 for(let j=0;j<revLamp.length;j++)revLamp[j].color.set(rev>(4000+j*515)?j>6?0xff3310:j>4?0xffb214:0x60dbff:0x283138)
}
function batchModel(group){
 const mats=new Map();
 for(let o of group.children){
  if(!o.isMesh||o.userData.live||o.material.transparent||o.material.isShaderMaterial)continue;
  let list=mats.get(o.material);if(!list)mats.set(o.material,list=[]);list.push(o)
 }
 for(const [mat,parts] of mats){
  if(parts.length<2)continue;
  let n=0,ni=0;
  for(const {geometry:g} of parts){n+=g.attributes.position.count;ni+=g.index?.count||g.attributes.position.count}
  let pos=new Float32Array(n*3),norm=new Float32Array(n*3),uv=new Float32Array(n*2),idx=n>65535?new Uint32Array(ni):new Uint16Array(ni);
  n=ni=0;
  for(const o of parts){
   o.updateMatrix();const g=o.geometry;g.applyMatrix4(o.matrix);
   const a=g.attributes,N=a.position.count;pos.set(a.position.array,3*n);norm.set(a.normal.array,3*n);
   if(a.uv)uv.set(a.uv.array,2*n);
   for(let j=0;j<(g.index?g.index.count:N);j++)idx[ni++]=n+(g.index?g.index.array[j]:j);
   n+=N;group.remove(o);g.dispose()
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(pos,3));geom.setAttribute('normal',new T.BufferAttribute(norm,3));
  geom.setAttribute('uv',new T.BufferAttribute(uv,2));geom.setIndex(new T.BufferAttribute(idx,1));
  let o=new T.Mesh(geom,mat);o.receiveShadow=o.castShadow=true;group.add(o)
 }
}
const armPose={up:new V(0,1,0),shoulder:new V(),wrist:new V(),axis:new V(),bend:new V(),elbow:new V()};
// Geometry is authored in bike coordinates. Rotate each joint about its
// actual attachment, preserving the contact point on both sides of the joint.
const legs=[],pivot=new V(),probe=new V()
function hinge(node,x,y,z,pitch,roll=0){
 node.rotation.set(pitch,0,roll)
 node.position.set(x,y,z).sub(pivot.set(x,y,z).applyQuaternion(node.quaternion))
}
function releaseRider(){
 const saved=[]
 for(const [s,arm,upper,hand] of armLinks){
  for(const o of [arm,upper,hand]){
   saved.push({o,parent:o.parent,p:o.position.clone(),q:o.quaternion.clone(),scale:o.scale.clone(),visible:o.visible})
  }
  // The third-person jacket already includes upper arms.
  upper.visible=false
  G.torso.add(arm,hand)
 }
 return ()=>{
  for(const a of saved){
   a.parent.add(a.o);a.o.position.copy(a.p);a.o.quaternion.copy(a.q)
   a.o.scale.copy(a.scale);a.o.visible=a.visible
  }
  for(const {thigh,shin} of legs){hinge(thigh,0,0,0,0);hinge(shin,0,0,0,0)}
  hinge(G.torso,0,0,0,0)
 }
}
function braceRider(t,side,landed){
 const tuck=sm(clamp(t/.32,0,1)),relax=sm(clamp(landed/.68,0,1))
 const brace=tuck*(1-.52*relax)
 hinge(G.torso,0,1.012,.152,-.16-.31*brace,.06*side*brace)
 const {axis,up}=armPose
 for(const [s,arm,,hand] of armLinks){
  arm.position.set(s*.353,1.202,-.082)
  axis.set(-s*(.1+.46*brace),.06+.76*brace,-1+.4*brace).normalize()
  arm.quaternion.setFromUnitVectors(up,axis)
  arm.scale.set(1,1,1)
  hand.quaternion.copy(arm.quaternion)
  hand.rotateX(Math.PI/2)
  hand.position.copy(arm.position).addScaledVector(axis,.308)
 }
 for(const {s,thigh,shin} of legs){
  const reach=relax*(s===side?1:.66)
  hinge(thigh,s*.09,1.012,.152,.27*brace-.72*reach,-s*tuck*.09)
  hinge(shin,s*.208,.782,-.171,-.24*brace+1.12*reach)
 }
}
// World-space support points keep the boots, gloves, shoulder and helmet
// on the road as the rolling body changes its contact patch.
function riderFloor(group,height){
 group.updateMatrixWorld(true)
 let floor=-Infinity
 function support(o,x,y,z,r){
  probe.set(x,y,z).applyMatrix4(o.matrixWorld)
  floor=max(floor,height(probe.x,probe.z)+r-(probe.y-group.position.y))
 }
 support(G.helmet,0,1.66,-.12,.185)
 support(G.torso,0,1.03,.15,.16)
 support(G.torso,0,1.33,.105,.21)
 for(const [s,arm,,hand] of armLinks){
  support(G.torso,s*.2,1.43,0,.105)
  support(arm,0,0,0,.076);support(hand,0,0,0,.09)
 }
 for(const {s,thigh,shin} of legs){
  support(thigh,s*.21,.78,-.17,.115)
  support(shin,s*.21,.423,0,.106)
 }
 return floor
}
// Once the bike rolls, it rests on a footpeg and handguard instead of
// pivoting through the asphalt about the tyre contact line. Measure after
// steering and suspension, using the rendered (interpolated) frame.
function supportBike(height){
 const bike=G.bike
 let raise=0
 function support(x,y,z,pad,bars=false){
  probe.set(x,y,z)
  if(bars)probe.applyQuaternion(G.bars.quaternion).add(G.bars.position)
  probe.applyQuaternion(bike.quaternion).add(bike.position)
  raise=max(raise,height(probe.x,probe.z)+pad-probe.y)
 }
 for(const s of [-1,1]){
  support(s*.29,.37,.04,.023)
  support(s*.487,1.257,-.434,.004,true)
  support(s*.19,.845,.86,.077)
  for(const w of spin)support(s*.06,w.position.y-.35,w.position.z,.004)
 }
 bike.position.y+=raise
}
function riderRise(p){return clamp(p.wheel/.82,0,1.05)}
function animateCockpit(p,dt){
 // Rotate about the steering head, leaving the dash and windscreen fixed.
 const a=G.bars.rotation.y;
 G.bars.position.set(.383*sin(a),0,.383*(cos(a)-1));
 leverArm.rotation.y=damp(leverArm.rotation.y,-.16*G.braking,22,dt);
 const bite=G.shiftTime>0?sin(pi*clamp(G.shiftTime/.18,0,1)):0;
 clutchArm.rotation.y=damp(clutchArm.rotation.y,.16*bite,32,dt);
 for(const [side,finger] of gripFingers){
  const pull=side>0?G.braking:bite;
  finger.rotation.x=damp(finger.rotation.x,.12+.5*pull,22,dt)
 }
 if(G.downed)return
 gloves[1].rotation.x=damp(gloves[1].rotation.x,G.load*.255,18,dt);
 const {up,shoulder,wrist,axis,bend,elbow}=armPose,arm=.314,fore=.271;
 for(const [s,root,upper,hand] of armLinks){
  // Measure the actual glove attachment, including the throttle twist and bar pivot.
  wrist.set(-s*.005,.016,.045).applyQuaternion(hand.quaternion).add(hand.position)
    .applyQuaternion(G.bars.quaternion).add(G.bars.position);
  upper.visible=G.view===1;
  if(upper.visible){
   const tuck=sm(clamp((abs(p.v)-9)/39,0,1));
   // Keep the shoulder behind the eye, bringing it forward as the outer hand reaches.
   const rise=riderRise(p);
   shoulder.set(s*.211-p.lean*.025,1.423-.035*tuck+.167*rise+p.headDip,.164-.024*tuck-.27*rise);
   const extension=shoulder.distanceTo(wrist)-(arm+fore-.018);
   shoulder.z-=max(0,extension)*1.17;
   // Two-bone solve. Bend outward and down, without scaling the wrist cuff
   // up or down as the inside grip moves back toward the rider.
   axis.subVectors(wrist,shoulder);
   const reach=axis.length(),along=(reach*reach+arm*arm-fore*fore)/(2*reach);
   axis.normalize();
   bend.set(.65*s,-.85,.58);
   bend.addScaledVector(axis,-bend.dot(axis)).normalize();
   elbow.copy(shoulder).addScaledVector(axis,along)
        .addScaledVector(bend,sqrt(max(0,arm*arm-along*along)));
   upper.position.copy(shoulder);
   axis.subVectors(elbow,shoulder);
   upper.scale.y=axis.length()/.300;
   upper.quaternion.setFromUnitVectors(up,axis.normalize())
  }else{
   elbow.set(s*.353,1.202,-.082).applyQuaternion(G.torso.quaternion).add(G.torso.position)
  }
  axis.subVectors(wrist,elbow);
  root.position.copy(elbow);root.scale.y=axis.length()/.268;
  root.quaternion.setFromUnitVectors(up,axis.normalize())
 }
}
function makeBike(){
 G.bike=new T.Group();G.scene.add(G.bike);
 let mats={},black=0x171b21,rubber=0x101316,grey=0x434b51,silver=0x9ba5ab,orange=0xd3fa24,white=0xe9e5d7,gold=0xe29b39,red=0xc31005;
 function mesh(parent,geo,c,x,y,z){
 let m=c.isMaterial?c:(mats[c]??=new T.MeshStandardMaterial({color:c,roughness:c==silver?.31:.6,metalness:c==silver||c==grey?.52:.08,emissive:c==red?0xff1300:0}));
 let o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;o.position.set(x,y,z);parent.add(o);return o
 }
 const oval=(p,c,x,y,z,a,b,d)=>{let o=mesh(p,new T.SphereGeometry(1,24,16),c,x,y,z);o.scale.set(a,b,d);return o},
 box=(p,c,x,y,z,a,b,d)=>mesh(p,new T.BoxGeometry(a,b,d),c,x,y,z),
 rod=(p,c,a,b,r,s=r,n=12)=>{let v=new V(...a),u=new V(...b),m=v.clone().lerp(u,.5),o=mesh(p,new T.CylinderGeometry(s,r,v.distanceTo(u),n),c,...m.toArray());o.quaternion.setFromUnitVectors(new V(0,1,0),u.sub(v).normalize());return o};
 function hoop(p,c,x,y,z,r,d){let o=mesh(p,new T.TorusGeometry(r,d,12,48),c,x,y,z);o.rotation.y=pi/2;return o}
 function joint(group,color,a,b,r,s=r){
  let link=rod(G.bike,color,a,b,r,s),from=new V(...a),to=new V(...b),axis=new V(),up=new V(0,1,0);
  let len=from.distanceTo(to);
  link.userData.live=true;group.userData.joints.push(dy=>{
   from.y=a[1]+dy;axis.subVectors(to,from);
   link.position.lerpVectors(from,to,.5);link.scale.y=axis.length()/len;
   link.quaternion.setFromUnitVectors(up,axis.normalize())
  })
 }
 for(let sign of [-1,1]){
 let group=new T.Group();group.userData.joints=[];group.position.set(0,.352,sign*.746);G.bike.add(group);spin.push(group);
 hoop(group,rubber,0,0,0,.279,.071).scale.z=sign==1?1.28:.93;
 hoop(group,grey,0,0,0,.225,.017);hoop(group,silver,0,0,0,.214,.006);
 rod(group,grey,[-.077,0,0],[.077,0,0],.066);
 for(let j=0;j<36;j++){
  let a=j*tau/36;
  rod(group,silver,[j%2?.042:-.042,0,0],[0,.216*cos(a),.216*sin(a)],.003,.003,5);
  // Split the wider rear tread into two staggered rows of swept blocks.
  if(sign>0){
   for(let s of [-1,1]){
    const b=a+s*.018,t=box(group,0x222527,s*.032,.343*cos(b),.343*sin(b),.061,.022,.031);
    t.rotation.x=b;t.rotateY(s*.43);t.rotateZ(-s*.24)
   }
  }else{
   const t=box(group,0x222527,0,.345*cos(a),.345*sin(a),.092,.018,.032);
   t.rotation.x=a;t.rotateY(j%2?.22:-.22)
  }
 }
 hoop(group,silver,.059,0,0,.112,.014);
 for(let s of [-1,1])joint(group,sign>0?grey:gold,[s*.101,.35,.746*sign],[s*.094,sign>0?.48:1.16,sign>0?-.065:-.415],.034,.029);
 }
 for(let s of [-1,1]){
 rod(G.bike,orange,[s*.105,.38,.1],[s*.106,.96,-.41],.026);
 rod(G.bike,orange,[s*.1,.41,.08],[s*.114,.84,.77],.021);
 rod(G.bike,grey,[s*.11,.8,.5],[s*.11,.8,-.37],.028);

 rod(G.bike,black,[s*.195,.37,.04],[s*.29,.37,.04],.022);
 }
 rod(G.bike,grey,[-.16,.52,-.13],[.16,.52,-.13],.151);
 rod(G.bike,black,[0,.51,-.23],[0,.815,-.3],.126);
 for(let i=0;i<6;i++)box(G.bike,grey,0,.575+i*.035,-.24,.287,.016,.234);

 hoop(spin[1],grey,-.081,0,0,.104,.011);
 for(let side of [-1,1]){
  joint(spin[1],0xac9166,[-.094,.353+side*.107,.746],[-.094,.47+side*.057,-.044],.0095);
  for(let j=0;j<5;j++){
   let bellows=rod(G.bike,grey,[side*.099,.394+j*.036,-.733+j*.014],[side*.099,.414+j*.036,-.725+j*.014],.039,.04);
   bellows.userData.live=true;spin[0].userData.joints.push(dy=>bellows.position.y=.404+j*.036+dy*(1-j*.11))
  }

  rod(G.bike,grey,[side*.087,.55,.17],[side*.104,.85,.44],.022);
  rod(spin[1],silver,[side*.086,0,0],[side*.137,0,0],.027)
 }
 

 // Rally front end. Dimensions are in meters in the frame coordinate system.
 G.bars=new T.Group();G.bike.add(G.bars);
 const cockpit=new T.Group();G.bike.add(cockpit);
 const body=new T.Group();G.bike.add(body);
 const group=(p,x=0,y=0,z=0)=>{const o=new T.Group();p.add(o);o.position.set(x,y,z);return o};
 const finish=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
 const billet=finish(0xb0bac1,.84,.29),gun=finish(0x414850,.78,.34),anodized=finish(0xe89b31,.73,.28),
 lacquer=finish(0xd3fa24,.31,.24),porcelain=finish(0xf3eada,.18,.31),ebony=finish(0x0f1519,.43,.27),
 soft=finish(0x101316,.025,.83),shell=finish(0x282e33,.28,.43),titanium=finish(0x6c7377,.79,.32),stitched=finish(0xd3fa24,.09,.65);
 const textile=finish(0x272c30,.01,.91),welt=finish(0x3c4246,.02,.86),cuff=finish(0x14171a,.02,.79);
 const wire=(p,m,pts,r,steps=14)=>mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(pt=>new V(...pt))),steps,r,7,false),m,0,0,0);
 function bevel(p,m,x,y,z,w,h,d,b=.003){
  const a=w*.5-b,f=h*.5-b,r=min(b*1.1,a*.8,f*.8),s=new T.Shape();
  s.moveTo(-a+r,-f);s.lineTo(a-r,-f);s.quadraticCurveTo(a,-f,a,-f+r);s.lineTo(a,f-r);s.quadraticCurveTo(a,f,a-r,f);
  s.lineTo(-a+r,f);s.quadraticCurveTo(-a,f,-a,f-r);s.lineTo(-a,-f+r);s.quadraticCurveTo(-a,-f,-a+r,-f);
  let g=new T.ExtrudeGeometry(s,{depth:d-b*2,curveSegments:3,bevelEnabled:true,bevelSegments:3,bevelThickness:b,bevelSize:b});g.center();
  return mesh(p,g,m,x,y,z)
 }
 function fairingPlate(p,m,pts,depth,b=.002){
  const shape=new T.Shape(pts.map(v=>new T.Vector2(...v)));
  return mesh(p,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2}),m,0,0,0)
 }
 function fastener(p,x,y,z,r=.0045,mat=billet){
  rod(p,gun,[x,y,z-.001],[x,y,z+.001],r*1.28,r*1.28,16);
  rod(p,mat,[x,y,z+.001],[x,y,z+.003],r,r,16);
  rod(p,soft,[x,y,z+.003],[x,y,z+.00335],r*.55,r*.55,6)
 }
 function ring(p,m,x,y,z,r,t){
  return mesh(p,new T.TorusGeometry(r,t,7,32),m,x,y,z)
 }
 // Suspended dash in a machined surround, tilted toward the rider.
 cluster=group(cockpit,0,1.232,-.503);cluster.rotation.x=-.575;
 bevel(cluster,soft,0,0,-.018,.317,.173,.066,.014);
 bevel(cluster,gun,0,0,.012,.307,.162,.023,.009);
 bevel(cluster,ebony,0,0,.021,.30,.156,.012,.005);
 bevel(cluster,shell,0,.086,-.012,.258,.022,.071,.005);
 const panel=document.createElement('canvas');panel.width=768;panel.height=336;
 // Warm uploads even the hidden cockpit before its first speed update.
 panel.getContext('2d').fillRect(0,0,panel.width,panel.height);
 G.screen=new T.CanvasTexture(panel);G.screen.colorSpace=T.SRGBColorSpace;
 G.screen.minFilter=T.LinearFilter;G.screen.generateMipmaps=false;
 const display=new T.Mesh(new T.PlaneGeometry(.264,.1155),new T.MeshBasicMaterial({map:G.screen,toneMapped:false}));
 display.position.set(0,-.003,.0277);cluster.add(display);
 revLamp=[];gearLamp=new T.MeshBasicMaterial({color:0x71ff91});
 for(let i=0;i<10;i++){
  const m=new T.MeshBasicMaterial({color:0x2a3439});revLamp.push(m);
  bevel(cluster,m,(i-4.5)*.017,.065,.027,.013,.0048,.002,.0007)
 }
 oval(cluster,gearLamp,-.115,.065,.027,.005,.003,.0015);
 for(let side of [-1,1])for(let t of [-1,1])fastener(cluster,.14*side,.057*t,.027,.0037);
 // Thermoformed lightly smoked rally screen with a rolled edge.
 function glassPoint(v,u){
  let w=.204-.046*v;
  return [w*u,1.132+.266*v-.037*(u**4)*v,-.694+.102*v+.078*u*u]
 }
 const sheet=new T.PlaneGeometry(1,1,32,12),verts=sheet.attributes.position;
 for(let j=0;j<verts.count;j++)verts.setXYZ(j,...glassPoint(verts.getY(j)+.5,2*verts.getX(j)));
 sheet.computeVertexNormals();
 // Bake the Orcas visor falloff into one WebGPU/WebGL compatible texture.
 const tint=canvas(256),paintTint=tint.getContext('2d'),pixels=paintTint.createImageData(256,256);
 for(let j=0;j<256;j++)for(let i=0;i<256;i++){
  const u=abs(i/127.5-1),v=1-j/255;
  const glint=.21*u**7+.07*sm(clamp((v-.70)/.23,0,1))+.14*sm(clamp((v-.982)/.018,0,1));
  const opacity=.115+glint+.49*(1-sm(clamp((v-.15)/.7,0,1)));
  const k=(j*256+i)*4;
  pixels.data[k]=68+195*glint;pixels.data[k+1]=94+195*glint;pixels.data[k+2]=113+195*glint;
  pixels.data[k+3]=255*opacity
 }
 paintTint.putImageData(pixels,0,0);
 visorMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,map:texture(tint),toneMapped:false});
 const glass=new T.Mesh(sheet,visorMat);glass.renderOrder=4;cockpit.add(glass);
 G.wetGlass=rainGlass({T,sheet,parent:cockpit});
 wire(cockpit,titanium,Array.from({length:19},(_,j)=>glassPoint(1,j/9-1)),.002,24);
 for(let s of [-1,1]){
  wire(cockpit,gun,[glassPoint(0,s),glassPoint(.53,s),glassPoint(1,s)],.002);
  const base=group(cockpit,s*.155,1.212,-.57);base.rotation.z=s*.235;base.rotation.x=.28;
  bevel(base,ebony,0,0,0,.033,.222,.032,.006);
  for(let y of [-.052,.043,.097])fastener(base,0,y,.018,.005);
  wire(cockpit,gun,[[s*.087,1.153,-.422],[s*.185,1.23,-.55],[s*.15,1.294,-.59]],.009);
  rod(cockpit,anodized,[s*.102,.895,-.516],[s*.102,1.125,-.374],.033);
 }
 // Triple clamp, fork adjusters, center stem, wiring and braided hoses.
 const bridge=group(G.bars,0,1.14,-.35);bridge.rotation.x=-.85;
 bevel(bridge,gun,0,0,0,.262,.074,.035,.009);
 for(let s of [-1,1]){
  const x=s*.103;
  for(let [r,z,m] of [[.033,.018,soft],[.031,.022,anodized],[.026,.027,billet],[.018,.031,gun],[.015,.034,anodized],[.008,.037,ebony]]){
   rod(bridge,m,[x,0,z-.007],[x,0,z],r,r,r===.018?6:28)
  }
  fastener(bridge,x,0,.038,.005);
  for(let i=0;i<12;i++)box(bridge,gun,x+.021*sin(i*pi/6),.021*cos(i*pi/6),.0275,.0013,.003,.0008).rotation.z=-i*pi/6;
  wire(cockpit,soft,[[s*.165,1.04,-.39],[s*.18,1.16,-.439],[s*.141,1.174,-.463],[s*.083,1.16,-.476]],.009);
  wire(G.bars,soft,[[s*.253,1.196,-.374],[s*.212,1.218,-.439],[s*.108,1.17,-.427],[s*.079,1.085,-.38]],.006);
  wire(G.bars,titanium,[[s*.215,1.205,-.375],[s*.183,1.243,-.411],[s*.143,1.195,-.40],[s*.123,1.128,-.423]],.0034);
  wire(G.bars,ebony,[[s*.24,1.193,-.34],[s*.196,1.153,-.335],[s*.123,1.118,-.367],[s*.094,1.07,-.385]],.005);
 }
 rod(bridge,billet,[0,-.022,.018],[0,-.022,.032],.017,.017,6);ring(bridge,gun,0,-.022,.032,.013,.002);
 fastener(bridge,0,-.022,.033,.009);
 wire(G.bars,gun,[[-.31,1.207,-.356],[-.21,1.205,-.372],[-.115,1.157,-.376],[0,1.154,-.376],[.115,1.157,-.376],[.21,1.205,-.372],[.31,1.207,-.356]],.016,36);
 const riser=group(G.bars,0,1.167,-.365);riser.rotation.x=-.76;
 for(let s of [-1,1]){
  bevel(riser,titanium,s*.053,0,0,.033,.081,.052,.007);
  bevel(riser,ebony,s*.053,0,.023,.032,.078,.017,.004);
  for(let d of [-1,1])fastener(riser,.053*s,d*.024,.032,.006)
 }
 // Distinctive enamel badge at the stem.
 const plaque=document.createElement('canvas');plaque.width=384;plaque.height=96;
 let ink=plaque.getContext('2d');ink.fillStyle='#14191c';ink.fillRect(0,0,384,96);
 ink.fillStyle='#edece4';ink.font='italic 800 70px sans-serif';ink.fillText('HILL',13,73,160);ink.fillStyle='#d3fa24';ink.fillText('SF',262,73);
 for(let i=0;i<3;i++){ink.beginPath();let x=188+i*18;ink.moveTo(x,71);ink.lineTo(x+17,23);ink.lineTo(x+27,23);ink.lineTo(x+10,71);ink.fill()}
 let logoTex=new T.CanvasTexture(plaque);logoTex.colorSpace=T.SRGBColorSpace;
 const badge=new T.Mesh(new T.PlaneGeometry(.073,.01825),new T.MeshBasicMaterial({map:logoTex}));badge.position.z=.032;riser.add(badge);
 bevel(riser,gun,0,0,.018,.085,.037,.026,.005);

 for(const s of [-1,1]){
  // Replaceable deflectors with reinforcing rail and a striped insert.
  const guard=group(G.bars,s*.358,1.227,-.446);
  guard.rotation.order='YXZ';guard.rotation.set(-.52,-s*.28,s*.025);
  const handguard=[[-.112,.015],[-.069,.047],[.064,.059],[.122,.032],[.111,-.007],[.075,-.043],[-.075,-.028]];
  const shape=(points,m,z,b=.0015)=>{let o=fairingPlate(guard,m,points.map(([x,y])=>[s*x,y]),.005,b);o.position.z=z;return o};
  shape(handguard,soft,-.006,.005);
  shape(handguard.map(([x,y])=>[x*.98,y*.93]),lacquer,.003);
  shape([[-.093,.014],[-.064,.036],[.061,.047],[.103,.029],[.085,.013],[-.04,.001]],ebony,.011);
  shape([[.049,.048],[.078,.04],[.036,-.031],[.007,-.027]],porcelain,.019);
  shape([[.027,.044],[.038,.045],[-.004,-.025],[-.014,-.024]],porcelain,.019);
  for(let d of [-1,1])fastener(guard,d*.081,.018,.018,.004);
  wire(G.bars,gun,[[s*.232,1.203,-.379],[s*.31,1.19,-.457],[s*.45,1.207,-.434],[s*.455,1.207,-.349]],.009);
  rod(G.bars,soft,[s*.285,1.205,-.357],[s*.448,1.205,-.357],.021);
  for(let j=0;j<17;j++){
   let x=.292+j*.009;rod(G.bars,shell,[s*x,1.205,-.357],[s*(x+.002),1.205,-.357],.022)
  }
  rod(G.bars,gun,[s*.433,1.205,-.357],[s*.463,1.205,-.357],.024,.019);
  rod(G.bars,anodized,[s*.437,1.205,-.357],[s*.445,1.205,-.357],.024);
  // Lever, perch and switch pack.
  const lever=group(G.bars,s*.237,1.207,-.382);if(s>0)leverArm=lever;else clutchArm=lever;
  wire(lever,billet,[[0,0,0],[s*.051,.006,-.045],[s*.158,.001,-.039],[s*.181,.011,-.033]],.006);
  oval(lever,billet,s*.181,.011,-.033,.009,.009,.009);
  bevel(G.bars,ebony,s*.262,1.21,-.354,.061,.069,.064,.01);
  bevel(G.bars,shell,s*.262,1.216,-.326,.055,.054,.026,.005);
  bevel(G.bars,s>0?0xef2a0e:gun,s*.262,1.229,-.307,.033,.019,.016,.003).rotation.x=-.36;
  bevel(G.bars,soft,s*.262,1.2,-.31,.034,.015,.013,.003);
  box(G.bars,porcelain,s*.262,1.233,-.298,.012,.002,.001);
  fastener(G.bars,s*.241,1.215,-.312,.0024);
  if(s>0){
   const tank=group(G.bars,.203,1.251,-.409);tank.rotation.x=-.22;
   bevel(tank,soft,0,0,0,.077,.052,.056,.006);
   bevel(tank,gun,0,.027,0,.081,.01,.058,.003);
   for(let n=-1;n<=1;n++)box(tank,shell,0,.033,.011*n,.048,.002,.004);
   for(let j=0;j<5;j++)box(tank,titanium,0,.007-.003*j,.0283,.045-j*.002,.0008,.0005);
   for(let n of [-1,1])fastener(tank,n*.03,.005,.028,.003);
   ring(tank,billet,0,0,.029,.008,.0014);
   oval(tank,anodized,0,0,.029,.007,.007,.0015)
  }else{
   for(let j of [-1,1])bevel(G.bars,j>0?0x6091ae:titanium,-.269,1.198+j*.012,-.296,.02,.006,.005,.001)
  }
  const hand=group(G.bars,s*.36,1.205,-.357);gloves.push(hand);
  oval(hand,soft,0,.018,.014,.065,.052,.071);
  oval(hand,shell,0,.055,.013,.06,.027,.056);
  for(let j=0;j<4;j++){
   const x=s*(j-1.5)*.027,h=.059-.006*abs(j-1);
   const finger=group(hand,x,h,-.017);
   finger.rotation.x=.12;if(j<2)gripFingers.push([s,finger]);
   oval(finger,soft,0,-.012,-.018,.016,.020,.037);
   oval(finger,soft,0,-.034,-.04,.015,.03,.017);
   oval(finger,soft,0,-.06,-.025,.014,.014,.026);
   oval(finger,stitched,0,-.001,-.023,.012,.007,.019);
   oval(finger,ebony,0,.015,.009,.014,.015,.02);
   oval(finger,gun,0,.028,.012,.01,.003,.012)
  }
  oval(hand,soft,-s*.052,.004,.01,.023,.025,.052).rotation.y=-s*.19;
  oval(hand,stitched,-s*.052,.025,.02,.018,.012,.032).rotation.y=-s*.19;
  wire(hand,porcelain,[[-s*.05,.059,.063],[-s*.015,.078,.041],[s*.024,.079,.034],[s*.055,.054,.036]],.004);
  wire(hand,stitched,[[-s*.05,.053,.071],[-s*.015,.076,.055],[s*.024,.073,.047],[s*.055,.05,.049]],.005);
  // Jacket sleeve spans a moving wrist and a braced elbow.
  const arm=group(G.bike),upper=group(G.bike);
  armLinks.push([s,arm,upper,hand]);
  // The helmet camera hides the torso. Keep a separate articulated upper
  // sleeve so the inside of a bend never exposes a capped forearm cylinder.
  rod(upper,textile,[0,.065,0],[0,.30,0],.081,.069,24);
  rod(upper,textile,[0,.11,0],[0,.218,0],.084,.079,20);
  rod(upper,welt,[0,.144,0],[0,.162,0],.085,.083,20);
  oval(upper,cuff,0,.285,0,.077,.089,.078);
  oval(upper,textile,s*.038,.286,.026,.048,.059,.052);
  batchModel(upper);
  oval(arm,cuff,0,.019,0,.072,.074,.073);
  oval(arm,cuff,0,.258,0,.052,.055,.054);
  const sleeve=(a,b,r,t,m)=>rod(arm,m,[0,a,0],[0,b,0],r,t,20);
  sleeve(0,.23,.071,.051,cuff);sleeve(.033,.128,.073,.065,textile);
  sleeve(.10,.124,.071,.067,welt);sleeve(.128,.143,.066,.064,textile);
  sleeve(.151,.207,.064,.062,textile);sleeve(.169,.186,.066,.065,cuff);
  sleeve(.207,.237,.066,.057,cuff);sleeve(.219,.224,.065,.065,textile);
  sleeve(.223,.268,.056,.05,cuff);
  for(let n of [-1,1])wire(arm,welt,[[n*.032,.018,.063],[n*.031,.088,.06],[n*.03,.147,.055]],.0014);
  bevel(arm,cuff,0,.17,.063,.068,.043,.015,.005);
  for(let n of [-1,1])bevel(arm,welt,n*.012,.17,.071,.009,.027,.003,.001).rotation.z=-s*.37;
  batchModel(arm);batchModel(guard)
 }
 // Support plate, loom, rubber vibration mounts and steering column.
 const shroud=group(cockpit,0,1.131,-.43);shroud.rotation.x=-.60;
 fairingPlate(shroud,shell,[[-.142,.068],[-.145,-.018],[-.112,-.074],[.112,-.074],[.145,-.018],[.142,.068]],.017,.004);
 bevel(shroud,soft,0,-.006,.018,.183,.055,.012,.004);
 for(let i=-4;i<=4;i++)bevel(shroud,gun,i*.014,-.008,.023,.008,.039,.007,.002).rotation.z=-.32;
 const hatch=group(cockpit,0,1.057,-.329);hatch.rotation.x=-1.05;
 bevel(hatch,soft,0,0,0,.268,.175,.035,.012);
 // Recessed tank cap, contrast trim and captive hex bolts.
 bevel(hatch,gun,0,0,.017,.242,.154,.01,.006);
 for(const side of [-1,1]){
  bevel(hatch,lacquer,side*.099,0,.023,.009,.131,.003,.001);
  for(let end of [-1,1])fastener(hatch,side*.075,end*.055,.022,.004)
 }
 for(const [radius,h,m] of [[.068,.026,ebony],[.061,.029,titanium],[.049,.032,soft],[.041,.035,gun]]){
  rod(hatch,m,[0,0,h-.004],[0,0,h],radius,radius,40)
 }
 for(let i=0;i<6;i++)fastener(hatch,.055*sin(i*pi/3),.055*cos(i*pi/3),.029,.003);
 bevel(hatch,billet,0,0,.037,.052,.019,.007,.002);
 bevel(hatch,soft,0,0,.041,.025,.004,.002,.0006);
 for(let s of [-1,1]){
  fastener(shroud,s*.083,-.002,.026,.004);
  const socket=group(G.bars,s*.251,1.241,-.392);socket.rotation.x=-.65;
  rod(socket,gun,[0,0,-.005],[0,0,.009],.012,.01,6);fastener(socket,0,0,.01,.006);
  const block=group(cockpit,s*.104,1.141,-.367);block.rotation.x=-.88;
  bevel(block,gun,0,0,0,.077,.09,.019,.005);
  rod(block,ebony,[0,0,.012],[0,0,.017],.032,.032,32);
  const tube=group(G.bars,s*.23,1.211,-.404);tube.rotation.z=s*.35;
  for(let j=0;j<5;j++)rod(tube,shell,[0,j*.004,-.008],[0,j*.004+.002,-.008],.009,.009);
  const hand=gloves[s<0?0:1];
  // Small contrast stitches across the gauntlet and molded knuckle shell.
  for(let j=0;j<12;j++){
   let a=(j-5.5)*.007;
   const h=.083-.015*(a/.043)**2;
   rod(hand,porcelain,[a,h,.024],[a+.0037,h,.024],.00076,.00076,5)
  }
  
 }
 for(const h of gloves)batchModel(h);batchModel(shroud);batchModel(cluster);batchModel(bridge);batchModel(riser);batchModel(G.bars);batchModel(cockpit);


 G.rider=new T.Group();G.bike.add(G.rider);G.torso=new T.Group();G.rider.add(G.torso);
 // A stack of oval cross sections from hem to collar, or chin to crown.
 // Each row gives height, fore/aft center, half width and half depth.
 function fitted(parent,mat,rows){
  const points=[],uv=[],index=[],sides=32,bottom=rows[0][0],height=rows[rows.length-1][0]-bottom;
  for(const [i,[y,z,w,d]] of rows.entries()){
   for(let j=0;j<=sides;j++){
    const a=(j/sides-.5)*tau;
    points.push(w*sin(a),y,z+d*cos(a));uv.push(j/sides,(y-bottom)/height);
    if(i&&j){
     const k=i*(sides+1)+j;
     index.push(k-sides-2,k-sides-1,k-1,k-1,k-sides-1,k)
    }
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  // Close the hem and collar (the helmet tapers to a point at the crown).
  const end=(rows.length-1)*(sides+1);
  for(let j=1;j<sides-1;j++){
   index.push(0,j+1,j);
   if(rows[rows.length-1][2])index.push(end,end+j,end+j+1)
  }
  geo.setIndex(index);geo.computeVertexNormals();
  // The UV seam needs two vertices, but they should reflect as one.
  const normal=geo.attributes.normal,dir=new V(),other=new V();
  for(let i=0;i<=end;i+=sides+1){
   dir.fromBufferAttribute(normal,i).add(other.fromBufferAttribute(normal,i+sides)).normalize();
   for(const k of [i,i+sides])normal.setXYZ(k,dir.x,dir.y,dir.z)
  }
  if(!rows[rows.length-1][2])for(let i=0;i<=sides;i++)normal.setXYZ(end+i,0,1,0);
  return mesh(parent,geo,mat,0,0,0)
 }
 const pants=0x272e37;
 for(let s of [-1,1]){
  const thigh=group(G.rider),shin=group(thigh)
  legs.push({s,thigh,shin})
  const hip=[s*.09,1.012,.152],knee=[s*.208,.782,-.171],ankle=[s*.214,.456,.097];
  rod(thigh,pants,hip,knee,.111,.081);oval(thigh,black,...knee,.084,.102,.089);
  rod(shin,pants,knee,ankle,.077,.06);rod(shin,black,ankle,[s*.215,.675,-.073],.069,.083);
  oval(shin,black,s*.213,.428,.017,.072,.061,.141);
  for(let i=0;i<3;i++)rod(shin,grey,[s*.218,.49+i*.048,.068-i*.038],[s*.218,.5+i*.048,.059-i*.038],.071+i*.004);
  // Contrast piping at the hip and a hard cap over the heel.
  rod(thigh,grey,[s*.18,.7,-.15],[s*.234,.69,-.13],.023,.022);
  wire(thigh,stitched,[[s*.186,.988,.181],[s*.235,.929,.078],[s*.274,.843,-.063]],.008,7);
  box(shin,grey,s*.214,.443,.146,.102,.052,.025);
  box(shin,titanium,s*.214,.445,.16,.07,.013,.006);
  const shoulder=[s*.196,1.431,-.005],elbow=[s*.353,1.202,-.082];
  rod(G.torso,textile,shoulder,elbow,.091,.069,24);oval(G.torso,black,...elbow,.071,.075,.074);
  rod(G.torso,stitched,[s*.229,1.39,-.019],[s*.266,1.333,-.038],.097,.09,20);
  rod(G.torso,white,[s*.272,1.325,-.04],[s*.282,1.31,-.045],.089,.087,20);
  oval(G.torso,textile,s*.209,1.451,-.01,.093,.085,.092);
  oval(G.torso,welt,s*.235,1.461,-.004,.077,.074,.081);
  wire(G.torso,stitched,[[s*.154,1.49,.062],[s*.232,1.496,.075],[s*.298,1.476,.044],[s*.308,1.459,-.027]],.009,9)
 }
 oval(G.torso,pants,0,1.025,.152,.201,.119,.142);
 fitted(G.torso,raceKit(false),[
  [1.032,.148,.158,.116],[1.082,.14,.182,.145],[1.14,.121,.164,.147],[1.21,.096,.17,.16],
  [1.33,.049,.195,.174],[1.412,.009,.229,.16],[1.46,-.005,.219,.146],[1.499,-.018,.15,.109],[1.521,-.028,.096,.088]
 ]);
 // Articulated padding above the waist and a piped stand collar.
 for(let j=0;j<3;j++){
  const y=1.078+j*.027,z=.293-j*.009;
  for(let s of [-1,1])wire(G.torso,j===0?black:welt,[[0,y,z],[s*.083,y+.004,z-.017],[s*.149,y+.021,z-.072]],.014,6)
 }
 rod(G.torso,black,[0,1.446,-.016],[0,1.54,-.05],.13,.114,24);
 rod(G.torso,stitched,[0,1.516,-.041],[0,1.53,-.046],.122,.119,24);
 G.helmet=group(G.torso);
 rod(G.helmet,black,[0,1.455,-.024],[0,1.603,-.076],.093);
 fitted(G.helmet,raceKit(true),[
  [1.534,-.092,.119,.123],[1.56,-.099,.145,.164],[1.606,-.105,.154,.184],[1.69,-.099,.159,.184],
  [1.741,-.091,.155,.169],[1.778,-.092,.132,.149],[1.808,-.092,.091,.107],[1.825,-.092,.05,.056],[1.832,-.092,0,0]
 ]);
 // Rear air extractors beneath the lip of the spoiler.
 for(let s of [-1,1]){
  const vent=box(G.helmet,ebony,s*.059,1.697,.076,.088,.038,.021);
  vent.rotation.set(-.15,s*.45,s*.22);
  for(let i of [-1,1]){
   const fin=box(G.helmet,gun,s*.064,1.697+i*.007,.088,.069,.004,.007);
   fin.rotation.copy(vent.rotation)
  }
  rod(G.helmet,black,[s*.02,1.717,.092],[s*.114,1.743,.043],.013,.019);
  rod(G.helmet,lacquer,[s*.019,1.727,.094],[s*.11,1.755,.043],.008,.011);
  box(G.helmet,gun,s*.04,1.615,.078,.056,.013,.009).rotation.y=s*.32
 }
 oval(G.helmet,white,0,1.757,-.237,.155,.023,.136).rotation.x=.09;
 // Formed tank, seat and beak built from cross sections along the chassis.
 function loft(p,m,sections){
  const v=[],ix=[];
  const form=[[-.53,1],[.53,1],[.94,.59],[1,.15],[.87,-.52],[.52,-1],[-.52,-1],[-.87,-.52],[-1,.15],[-.94,.59]];
  const n=form.length;
  for(let i=0;i<sections.length;i++){
   let [z,y,w,h]=sections[i];
   for(let [u,f] of form)v.push(w*u,y+h*f,z);
   if(i>0)for(let j=0;j<n;j++){
    let a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
    ix.push(a,a+n,b,b,a+n,b+n)
   }
  }
  const end=(sections.length-1)*n;
  for(let j=1;j<n-1;j++)ix.push(0,j,j+1,end,end+j+1,end+j);
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
  mesh(p,g,m,0,0,0)
 }
 function sidePlate(p,s,x,mat,points,depth=.01,b=.002){
  const q=fairingPlate(p,mat,points.map(([z,y])=>[-s*z,y]),depth,b);
  q.rotation.y=s*pi/2;q.position.x=s*x;return q
 }
 function disk(p,m,x,y,z,r,depth,n=32){
  return rod(p,m,[x-depth*.5,y,z],[x+depth*.5,y,z],r,r,n)
 }
 // Mark the tank centerline and carve a slim waist at the saddle.
 loft(body,lacquer,[[-.48,.918,.081,.081],[-.36,.95,.156,.123],[-.23,.975,.177,.142],[-.159,.97,.174,.14],[-.064,.943,.13,.104],[.095,.916,.095,.034]]);
 loft(body,soft,[[-.126,.976,.091,.024],[.03,.94,.112,.048],[.196,.925,.139,.055],[.36,.942,.135,.06],[.54,.986,.121,.041],[.68,.991,.096,.032]]);
 loft(body,ebony,[[.244,.814,.126,.04],[.54,.864,.144,.083],[.771,.924,.113,.06],[.975,.938,.081,.036]]);
 loft(body,lacquer,[[.404,.904,.116,.023],[.605,.953,.144,.043],[.783,.964,.123,.042],[.93,.989,.123,.026],[1.019,.977,.081,.012]]);
 // Ribbed saddle, inset stripe and grab rails running clear of the rear wheel.
 for(let j=0;j<5;j++)box(body,gun,0,1.026,.451+.043*j,.153-j*.009,.009,.019).rotation.x=-.07;
 loft(body,ebony,[[.621,1.007,.064,.008],[.738,1.003,.085,.009],[.926,1.012,.047,.007],[1.015,.987,.024,.004]]);
 for(let s of [-1,1]){
  wire(body,gun,[[s*.131,.958,.536],[s*.155,1.006,.631],[s*.145,1.011,.798],[s*.108,.974,.905]],.014,10);
  wire(body,porcelain,[[s*.091,.996,.711],[s*.08,1.005,.817],[s*.053,1.013,.926],[s*.034,.989,1.005]],.006,9);
  rod(body,billet,[s*.093,1.003,.828],[s*.093,1.012,.828],.01,.01,6)
 }
 loft(body,lacquer,[[-1.13,.775,.068,.009],[-1.052,.807,.09,.017],[-.924,.822,.098,.025],[-.768,.824,.096,.029],[-.551,.772,.076,.019]]);
 loft(body,ebony,[[-1.119,.766,.069,.006],[-.928,.798,.097,.008],[-.751,.792,.094,.009],[-.57,.751,.07,.007]]);
 // Taper the front fender graphic to match the stripe down the tail.
 loft(body,ebony,[[-1.106,.79,.012,.005],[-1.052,.825,.034,.004],[-.924,.848,.056,.004],[-.768,.854,.034,.005],[-.65,.826,.019,.004]]);
 for(let s of [-1,1]){
  wire(body,porcelain,[[s*.023,.792,-1.104],[s*.052,.822,-1.052],[s*.07,.844,-.924],[s*.04,.851,-.77]],.005,10);
  rod(body,ebony,[s*.1,.58,-.652],[s*.096,.758,-.577],.041,.044,16);
  rod(body,billet,[s*.1,.587,-.65],[s*.099,.607,-.642],.043,.043,16)
 }
 // Fairing around the headlight and projector.
 loft(body,ebony,[[-.758,1.055,.111,.089],[-.714,1.053,.139,.141],[-.54,1.053,.152,.147],[-.434,1.036,.089,.114]]);
 const nose=group(body,0,1.053,-.752);nose.rotation.x=.17;
 bevel(nose,gun,0,0,0,.211,.145,.05,.015);
 bevel(nose,soft,0,0,-.024,.197,.136,.023,.009);
 const led=new T.MeshBasicMaterial({color:0xfff9e8}),ice=new T.MeshBasicMaterial({color:0xc7e8fa});
 for(let i of [-1,1]){
  const x=i*.04;
  ring(nose,titanium,x,0,-.041,.034,.006);
  oval(nose,ice,x,0,-.04,.03,.031,.011);
  oval(nose,led,x,.004,-.048,.021,.022,.01);
  wire(nose,led,[[i*.016,.05,-.042],[i*.078,.051,-.042],[i*.089,.025,-.041],[i*.077,-.04,-.041],[i*.033,-.05,-.041]],.004);
 }
 // Bottom guard, cooling core, crank and front header.
 bevel(body,gun,0,.392,-.174,.315,.094,.306,.019).rotation.x=.074;
 bevel(body,ebony,0,.665,-.411,.258,.238,.077,.01).rotation.x=.23;
 for(let j=0;j<13;j++)box(body,titanium,0,.561+j*.016,-.474+j*.0039,.232,.005,.014);
 wire(body,titanium,[[.065,.614,-.32],[.08,.524,-.418],[.067,.395,-.356],[.066,.332,-.12],[.115,.366,.12],[.126,.518,.236],[.158,.698,.393]],.026,32);
 wire(body,gun,[[-.046,.61,-.337],[-.05,.531,-.414],[-.033,.375,-.31],[-.018,.336,-.111],[.065,.338,.039]],.024,26);
 for(let j=0;j<17;j++){
  let a=j*.58;
  const b=a+.57;
  rod(body,anodized,[.046*cos(a),.492+j*.015,.244+.046*sin(a)+j*.006],[.046*cos(b),.507+j*.015,.25+.046*sin(b)+j*.006],.009)
 }
 for(let s of [-1,1]){
  // Faceted body panels, vent openings, TT livery and saddle stitching.
  sidePlate(body,s,.122,gun,[[-.503,.982],[-.383,1.052],[-.064,.95],[.05,.896],[-.186,.676],[-.385,.672]],.05);
  sidePlate(body,s,.157,porcelain,[[-.543,1.018],[-.34,1.071],[-.08,.974],[-.008,.912],[-.187,.762],[-.393,.717]],.031,.006);
  sidePlate(body,s,.19,lacquer,[[-.538,1.011],[-.343,1.066],[-.079,.967],[-.017,.917],[-.134,.912],[-.38,.96]],.004);
  sidePlate(body,s,.19,ebony,[[-.326,.852],[-.153,.885],[-.034,.91],[-.201,.769],[-.387,.727]],.005);
  sidePlate(body,s,.196,anodized,[[-.364,.766],[-.134,.872],[-.272,.817]],.002,.001);
  for(let j=0;j<3;j++){
   let z=-.48+j*.051;
   sidePlate(body,s,.193,ebony,[[z,.958],[z+.031,.951],[z+.086,.854],[z+.055,.862]],.005)
  }
  sidePlate(body,s,.109,porcelain,[[.226,.916],[.565,.966],[.803,.965],[.67,.872],[.384,.762],[.27,.801]],.035,.005);
  sidePlate(body,s,.147,lacquer,[[.257,.907],[.58,.955],[.779,.96],[.689,.914],[.407,.863]],.005);
  sidePlate(body,s,.149,gun,[[.381,.844],[.631,.888],[.716,.916],[.609,.856],[.395,.78]],.004);
  sidePlate(body,s,.157,porcelain,[[.434,.843],[.547,.861],[.536,.85],[.456,.802],[.437,.8],[.513,.846],[.434,.834]].map(([z,y])=>[s===1?.993-z:z,s===1?y+(.49-z)*.38:y]),.002,.0005);
  for(let [z,y] of [[-.242,.912],[-.38,.795],[.32,.874],[.64,.921]])disk(body,billet,s*(z<0?.199:.155),y,z,.008,.008,8);
  wire(body,stitched,[[s*.108,.969,.04],[s*.137,.949,.179],[s*.137,.966,.349],[s*.119,1.001,.537],[s*.097,1.005,.634]],.003);
  sidePlate(body,s,.082,lacquer,[[-.78,1.146],[-.657,1.232],[-.484,1.152],[-.507,.969],[-.731,.942]],.07,.005);
  sidePlate(body,s,.156,porcelain,[[-.768,1.137],[-.656,1.219],[-.493,1.15],[-.631,1.155]],.006);
  sidePlate(body,s,.157,soft,[[-.766,1.098],[-.552,1.117],[-.562,1.083],[-.722,1.033]],.005);
  // Engine covers, cap screws, rearsets and hoses.
  disk(body,gun,s*.156,.526,-.13,.15,.038);
  disk(body,ebony,s*.176,.526,-.13,.126,.017);
  disk(body,titanium,s*.186,.526,-.13,.097,.008);
  disk(body,gun,s*.192,.526,-.13,.082,.006);
  disk(body,anodized,s*.198,.526,-.13,.031,.013,8);
  for(let j=0;j<10;j++)disk(body,billet,s*.18,.526+.133*cos(j*pi*.2),-.13+.133*sin(j*pi*.2),.008,.019,6);
  wire(body,ebony,[[s*.158,.524,.062],[s*.181,.655,.105],[s*.165,.734,-.08],[s*.155,.699,-.235]],.012);
  sidePlate(body,s,.133,gun,[[-.053,.406],[.061,.535],[.132,.493],[.149,.371],[.029,.334]],.045);
  disk(body,billet,s*.181,.475,.057,.029,.02,8);
  // Rotor vanes, drilled holes, hub flanges, rim tape and staggered shoulder knobs.
  for(let j=0;j<2;j++){
   let w=spin[j],r=j?.116:.149;
   hoop(w,anodized,s*.031,0,0,.222,.004);
   disk(w,titanium,s*.046,0,0,.062,.015);
   if(j&&s<0)continue;
   const rotor=mesh(w,new T.RingGeometry(r-.036,r,48),billet,s*.073,0,0);rotor.rotation.y=s*pi*.5;
   for(let n=0;n<24;n++){
    const a=n*tau/24;
    disk(w,gun,s*.074,.0+(r-.013)*sin(a),(r-.013)*cos(a),.004,.004,7);
    if(n%4===0){
     rod(w,gun,[s*.07,.041*sin(a),.041*cos(a)],[s*.07,(r-.021)*sin(a+.29),(r-.021)*cos(a+.29)],.012,.015,6);
     disk(w,anodized,s*.075,(r-.026)*sin(a+.29),(r-.026)*cos(a+.29),.007,.007,8)
    }
   }
  }
  for(let j=0;j<2;j++){
   const wheel=spin[j];
   for(let n=0;n<36;n++){
    const a=(n+.54)*tau/36;
    const tread=box(wheel,soft,s*(j?.061:.045),.328*cos(a),.328*sin(a),j?.036:.03,.022,.042);
    tread.rotation.x=a;tread.rotateZ(-s*.52);tread.rotateY(s*.22)
   }
  }
  const caliper=bevel(body,gun,s*.088,.432,-.649,.048,.107,.063,.008);
  caliper.rotation.x=.51;
  spin[0].userData.joints.push(dy=>caliper.position.y=.432+dy);
  caliper.userData.live=true;
  wire(body,ebony,[[s*.09,.442,-.659],[s*.138,.612,-.695],[s*.124,.817,-.59],[s*.138,.965,-.56]],.006)
 }
 // Brushed muffler bands, carbon tip and heat shield.
 const pipe=(t)=>[.151+.04*t,.68+.163*t,.35+.515*t];
 rod(body,titanium,pipe(-.13),pipe(.15),.029,.065,28);
 rod(body,gun,pipe(.14),pipe(.96),.065,.075,24);
 for(let t of [.17,.78,.9])rod(body,billet,pipe(t),pipe(t+.04),.077,.077,24);
 rod(body,ebony,pipe(.94),pipe(1.03),.076,.066,24);
 rod(body,gun,pipe(1.026),pipe(1.052),.061,.052,24);
 rod(body,billet,pipe(1.051),pipe(1.066),.043,.043,28);
 rod(body,soft,pipe(1.065),pipe(1.083),.036,.036,28);
 sidePlate(body,1,.239,ebony,[[.495,.765],[.702,.843],[.792,.816],[.544,.715]],.011);
 for(let j=0;j<3;j++)sidePlate(body,1,.252,anodized,[[.6+j*.033,.778+j*.011],[.62+j*.033,.786+j*.011],[.644+j*.033,.766+j*.011],[.624+j*.033,.759+j*.011]],.003,.001);
 // Recessed twin LED blades share the center stop lamp's animated material.
 box(body,ebony,0,.837,.945,.177,.132,.027).rotation.x=-.4;
 box(body,plateTexture(),0,.824,.969,.162,.093,.007).rotation.x=-.4;
 loft(body,soft,[[.823,.911,.1,.043],[.955,.932,.127,.045],[.99,.932,.113,.038]]);
 G.brakeLight=box(body,red,0,.929,.993,.042,.034,.011);
 G.brakeLight.userData.live=true;
 for(let s of [-1,1]){
  const stop=G.brakeLight.material;
  rod(body,stop,[s*.013,.919,.993],[s*.097,.946,.993],.011,.009,10);
  rod(body,stop,[s*.017,.945,.993],[s*.096,.955,.993],.007,.006,10);
  box(body,gun,s*.061,.887,.981,.084,.009,.024).rotation.z=s*.24;
  rod(body,ebony,[s*.086,.91,.877],[s*.169,.927,.884],.013);
  box(body,ebony,s*.168,.926,.887,.077,.034,.047).rotation.z=s*.24;
  box(body,gold,s*.17,.928,.914,.063,.021,.015).rotation.z=s*.24;
  rod(body,billet,[s*.066,.858,.956],[s*.066,.858,.965],.006,.006,6);
 }
 // Helmet shell trim, chin bar, boot guards and outer knee sliders.
 oval(G.torso,soft,0,1.506,-.025,.136,.077,.128);
 oval(G.helmet,soft,0,1.56,-.078,.143,.064,.155);
 // Six spoke rear sprocket, roller pins and axle adjuster.
 const sprocket=mesh(spin[1],new T.RingGeometry(.071,.107,42),titanium,-.093,0,0);
 sprocket.rotation.y=-pi/2;
 for(let j=0;j<36;j++){
  const a=j*pi/18;
  if(j%6===0)rod(spin[1],gun,[-.091,.04*sin(a),.04*cos(a)],[-.091,.089*sin(a),.089*cos(a)],.009,.014,7);
  if(j%3===0)disk(spin[1],ebony,-.094,.089*sin(a),.089*cos(a),.009,.004,10);
  disk(spin[1],anodized,-.095,.106*sin(a),.106*cos(a),.0045,.01,7)
 }
 disk(spin[1],gun,-.133,0,0,.028,.02,6);
 disk(spin[1],titanium,-.145,0,0,.019,.01,6);
 const lens=finish(0x345566,.6,.115);
 oval(G.helmet,lens,0,1.671,-.204,.151,.068,.122);
 oval(G.helmet,ebony,0,1.579,-.208,.136,.046,.114);
 bevel(G.helmet,gun,0,1.586,-.314,.094,.051,.027,.006).rotation.x=.13;
 for(let j=-2;j<=2;j++)bevel(G.helmet,soft,.014*j,1.586,-.331,.007,.035,.006,.002);
 for(let s of [-1,1]){
  disk(G.helmet,gun,s*.149,1.673,-.142,.035,.022);
  disk(G.helmet,billet,s*.161,1.673,-.142,.017,.005,8);
  disk(G.helmet,ebony,s*.165,1.673,-.142,.009,.004,6);
  wire(G.helmet,lacquer,[[s*.151,1.613,-.092],[s*.153,1.612,-.152],[s*.136,1.607,-.21],[s*.109,1.604,-.268],[s*.076,1.601,-.301],[s*.039,1.598,-.316]],.008,14);
  const {thigh,shin}=legs[s<0?0:1]
  oval(thigh,gun,s*.26,.785,-.165,.045,.085,.079);
  oval(thigh,soft,s*.292,.787,-.17,.019,.061,.054);
  oval(thigh,stitched,s*.308,.784,-.173,.007,.047,.038);
  oval(shin,ebony,s*.212,.399,.018,.077,.029,.147);
  for(let j=0;j<3;j++)bevel(shin,titanium,s*.287,.504+j*.048,.052-j*.037,.015,.019,.058,.004).rotation.x=.44;
 }
 // Avoid drawing unseen engine and rotor detail in the rider camera.
 G.armature=body;
 for(const {thigh,shin} of legs){batchModel(thigh);batchModel(shin)}
 for(let root of [body,spin[0],spin[1],G.helmet,G.torso,G.rider,G.bike])batchModel(root);


 // Small prefiltered environment for painted and machined surfaces.
 const env=document.createElement('canvas');env.width=512;env.height=256;
 const paint=env.getContext('2d');paint.drawImage(G.tex.sky.image,0,0,512,256);
 const shade=paint.createLinearGradient(0,128,0,256);shade.addColorStop(0,'#353d35');shade.addColorStop(1,'#282523');
 paint.fillStyle=shade;paint.fillRect(0,128,512,128);
 const map=G.motorEnvironment=new T.CanvasTexture(env);map.colorSpace=T.SRGBColorSpace;map.mapping=T.EquirectangularReflectionMapping;
 G.bike.traverse(o=>{if(o.material?.isMeshStandardMaterial){o.material.envMap=map;o.material.envMapIntensity=.77}});

 G.bikeShade=new T.Mesh(new T.PlaneGeometry(1.4,3.18,4,8).rotateX(-pi/2),G.shadowMat.clone());
 G.bikeShade.frustumCulled=false;G.scene.add(G.bikeShade);

}
function plateTexture(){
 let c=document.createElement('canvas');c.width=256;c.height=144;
 let g=c.getContext('2d');g.fillStyle='#e6e5dc';g.fillRect(0,0,256,144);g.strokeStyle='#36434e';g.lineWidth=6;g.strokeRect(3,3,250,138);g.fillStyle='#af331d';g.font='bold 21px Arial';g.textAlign='center';g.fillText('CALIFORNIA',128,31);g.fillStyle='#152d3e';g.font='bold 71px Arial';g.fillText('HR 07',128,109,212);
 let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map:t})
}
return {spin,supportBike,dashPaint,riderRise,animateCockpit,makeBike,releaseRider,braceRider,riderFloor}
}
