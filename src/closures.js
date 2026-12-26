// Limits of the downloaded world, in metres along its original directed edges.
// Sign +1 faces the end of the edge, -1 the beginning. No new road connections.
const {abs,cos,min,max,atan2}=Math
export function limits(graph){
 const gates=[]
 function gate(id,dir,station,pad=.55){
  const e=graph.edges[id],at=station<0?e.len+station:station
  const {x,z,dx,dz}=graph.along(e,at)
  const width=(e.wl+e.wr)*.5+pad, fx=dx*dir,fz=dz*dir
  gates.push({id,e,x,z,dir,fx,fz,yaw:atan2(fx,-fz),at,width,bridge:e.bridge,highway:e.cls.startsWith('motorway')})
 }
 // The east span has no land tiles below it. Both decks end above the water.
 gate(10339,1,-30,1.15);gate(10284,-1,30,1.15)
 // Northern edge of the Marin tiles, beyond the bridge and vista point exits.
 gate(18342,1,90,1.45);gate(18287,1,89,1.36);gate(7700,-1,167,1.7)
 gate(5273,-1,16,.87);gate(12533,-1,12,.9)
 // I-280, its ramps, and US-101 south of the city.
 gate(4581,1,360,.44);gate(12563,1,81,.32);gate(8108,1,230,1.1)
 gate(3285,-1,50,.05);gate(6386,-1,50,.05)
 gate(15994,-1,699,1.2);gate(19016,1,293,1.1)
 // Surface streets reaching the southern cut. Leave ordinary cul-de-sacs open.
 for(const [id,dir] of [[12725,-1],[13332,-1],[13500,1],[14222,1],[4837,-1],[19429,-1]]){
  const back=min(graph.edges[id].len*.39,10)
  gate(id,dir,dir>0?-back:back,.56)
 }
 return gates
}

// Clip only the routing copy, preserving original graph indices for races,
// the bridge solver, and the freeway traffic simulation.
export function trimRoads(gates,roads,node){
 const ends=new Map(gates.map(q=>[q.id,q]))
 for(const s of roads){
  const q=ends.get(s.e.id)
  if(!q&&s.z>=-7168&&s.z<7680&&s.b.z>=-7168&&s.b.z<7680)continue
  if(q){
   const stop=q.at-q.dir*2.3,d=stop-s.start
   if(q.dir>0?d>=s.l:d<=0)continue
   if(d>.01&&d<s.l-.01){
    const p=node(s.x+d*s.dx,s.z+d*s.dz),key=q.dir>0?'b':'a',prev=s[key]
    prev.links=prev.links.filter(v=>v!==s);p.links.push(s);s[key]=p
    if(q.dir<0){s.start+=d;s.x=p.x;s.z=p.z}
    s.u=s.b.x-s.x;s.v=s.b.z-s.z;s.l=Math.hypot(s.u,s.v)
    continue
   }
  }
  s.closed=true
  for(const p of [s.a,s.b])p.links=p.links.filter(v=>v!==s)
 }
}

export function roadblocks(T,scene,world,graph,gates,Batch,solid,flare){
 const concrete=0xb1afa7,black=0x151c20,steel=0x666c71,orange=0xff5404,white=0xfff9e7
 const board=document.createElement('canvas');board.width=1024;board.height=512
 const g=board.getContext('2d')
 g.fillStyle='#faf9ef';g.fillRect(0,0,1024,512)
 g.strokeStyle='#161b1d';g.lineWidth=17;g.beginPath();g.roundRect(22,22,980,468,32);g.stroke()
 g.fillStyle='#111719';g.textAlign='center';g.font='900 210px Helvetica Neue,Arial,sans-serif'
 g.fillText('ROAD',512,226,862);g.fillText('CLOSED',512,444,894)
 const map=new T.CanvasTexture(board);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const panel=new T.MeshBasicMaterial({map,toneMapped:false})
 const stripe=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const amber=[0,1].map(()=>new T.MeshBasicMaterial({color:0xffae10,side:T.DoubleSide,toneMapped:false}))
 const bloom=amber.map(()=>new T.SpriteMaterial({map:flare,color:0xff9b09,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
 const near=[]
 // Build on arrival, after the terrain tile loads, and share the light phases.
 function build(q){
  const {x,z,fx,fz,width:w}=q
  const root=new T.Group();root.name='Road closed · '+q.id
  root.position.set(x,q.y,z);root.rotation.y=-q.yaw;scene.add(root)
  const b=new Batch(),tape=new Batch(),lenses=[new Batch(),new Batch()]
  function height(u,d=0){
   if(q.bridge)return graph.level(q.e,q.at-d*q.dir)-q.y
   const y=world.height(x-fz*u-fx*d,z+fx*u-fz*d)-q.y
   return min(2,max(-2,y))
  }
  function beacon(u,y,phase){
   b.box(u,y-.115,0,.2,.22,.16,black)
   b.beam([u,y,-.098],[u,y,.105],.144,black,.144,16)
   lenses[phase].beam([u,y,.106],[u,y,.143],.117,orange,.105,16)
   const glow=new T.Sprite(bloom[phase]);glow.position.set(u,y,.19);glow.scale.setScalar(1.26);root.add(glow)
  }
  // Concrete Jersey profile with tapered sides, seams and lifting sockets.
  const count=Math.max(2,Math.ceil(2*w/2.92)),step=2*w/count
  for(let i=0;i<count;i++){
   const l=-w+i*step+.012,r=l+step-.024,u=(l+r)/2
   const yl=height(l),yr=height(r),h=(yl+yr)*.5
   const section=[[-.4,-.17],[.4,-.17],[.4,.16],[.205,.45],[.145,.89],[-.145,.89],[-.205,.45],[-.4,.16]]
   const a=section.map(([v,y])=>[l,y+yl,v]),c=section.map(([v,y])=>[r,y+yr,v])
   for(let j=0;j<8;j++){
    const k=(j+1)%8;b.face(a[j],c[j],c[k],a[k],j===0?black:concrete,undefined,.79)
   }
   for(const row of [a,c])for(let j=1;j<7;j++)b.face(row[0],row[j],row[j+1],row[0],0x858680)
   for(const s of [-1,1]){
    const v=u+s*step*.235,base=height(v)
    b.box(v,base+.059,.404,.26,.107,.017,black)
    b.box(v,base+.67,.18,.062,.097,.045,steel)
    tape.box(v,base+.665,.21,.049,.067,.015,white)
   }
   // Retroreflective orange and white diagonal panels.
   b.box(u,h+1.15,0,.089,.62,.103,steel)
   b.box(u,h+1.127,.073,step-.043,.407,.064,black)
   const n=max(4,Math.round(step/.35)),pitch=(step-.073)/n
   for(let j=0;j<n;j++){
    const start=l+.025+j*pitch,end=start+pitch,s=u<0?.218:-.218
    const edge=v=>min(r-.024,max(l+.024,v))
    const low=v=>edge(v-s/2),high=v=>edge(v+s/2)
    const a=j===0?start:low(start),c=j===n-1?end:low(end),d=j===n-1?end:high(end),e=j===0?start:high(start)
    tape.face([a,h+.947,.11],[c,h+.947,.11],[d,h+1.306,.11],[e,h+1.306,.11],j%2?white:orange)
   }
   if(w>3.5&&(i===0||i===count-1))beacon(u,h+1.51,i?1:0)
  }
  const sw=min(2.44,w*.91),sh=sw/2,mid=1.37+sh*.5
  for(const s of [-1,1]){
   b.box(s*sw*.34,mid-.35,-.1,.087,sh+.94,.095,steel)
   beacon(s*sw*.39,mid+sh*.5+.184,s>0?0:1)
  }
  b.box(0,mid,0,sw+.04,sh+.04,.083,black)
  const face=new T.Mesh(new T.PlaneGeometry(sw,sh),panel)
  face.position.set(0,mid,.064);root.add(face)
  for(const side of [-1,1])for(let j=0;j<(q.highway?5:2);j++){
   const u=side*w*(.49+.1*j),v=1.72+j*(q.highway?3.45:1.72),h=height(u,v)
   b.box(u,h+.032,v,.435,.066,.435,black,.17)
   const ring=[.06,.346,.448,.552,.642,.767]
   for(let k=1;k<ring.length;k++){
    const y=ring[k-1],y1=ring[k]
    const target=k%2?b:tape
    target.beam([u,h+y,v],[u,h+y1,v],.182-.173*y,k%2?orange:white,.182-.173*y1,12)
   }
  }
  b.bake(solid,root);tape.bake(stripe,root,false)
  lenses.forEach((l,i)=>l.bake(amber[i],root,false))
  return root
 }
 function frame(p,time){
  near.length=0
  for(const q of gates){
   const d=(p.x-q.x)**2+(p.z-q.z)**2
   if(d<290**2){
    if(!q.root&&(q.bridge||world.slot(q.x,q.z)?.data)){
     q.y=q.bridge?graph.level(q.e,q.at):world.height(q.x,q.z)
     q.root=build(q)
    }
    near.push(q)
   }
   if(q.root)q.root.visible=d<290**2
  }
  for(let i=0;i<2;i++){
   const on=(time*1.42+.5*i)%1<.48
   amber[i].color.setHex(on?0xffc327:0x995622).multiplyScalar(on?2.1:1)
   bloom[i].opacity=on?.68:0
  }
 }
 // Positive d is the playable side. Test the swept approach, not the render mesh.
 function test(p,x,z,margin=.1){
  for(const q of near){
   const a=q.x-x,b=q.z-z,d=a*q.fx+b*q.fz
   if(d>margin||d< -2||abs(a*q.fz-b*q.fx)>q.width+.42)continue
   if((x-p.x)*q.fx+(z-p.z)*q.fz>0)return true
  }
  return false
 }
 function approach(p){
  let best=null,closest=130
  for(const q of near){
   const a=q.x-p.x,b=q.z-p.z,d=a*q.fx+b*q.fz
   if(d<0||d>closest||abs(a*q.fz-b*q.fx)>q.width+1.15)continue
   if(cos(p.yaw-q.yaw)<(d<14?-.08:.63))continue
   closest=d;best=q
  }
  return best?{gate:best,d:closest}:null
 }
 return {frame,test,approach}
}
