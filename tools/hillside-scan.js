// A four-metre grid cell can include both kerbs on a narrow road. Fit both
// triangles, using real lane widths, even at street ends and across joins.
const {abs,min,max,floor,ceil,hypot}=Math
const stride=32768, corners=[0,1,stride,stride+1]
const classes=new Set(['residential','primary','secondary','tertiary','unclassified','living_street','busway','service'])
export function fitHills({graph:{a,meta},bridges,at,key,nodes,rows,spans}){
 const cells=new Map(),decks=new Set(bridges.a.e_id),fixed=new Set()
 // Keep the existing Lincoln Boulevard approaches authoritative.
 for(const {x,z} of spans)for(let i=-19;i<=19;i++)for(let j=-19;j<=19;j++){
  fixed.add(key(floor(x/4)+i,floor(z/4)+j))
 }
 let offset=0
 for(let e=0;e<a.e_n.length;e++){
  const start=offset;offset+=a.e_n[e]*2
  if(decks.has(e)||a.e_flag[e]&2){
   for(const index of [start,offset-2]){
    const id=key(floor(a.e_pts[index]/40),floor(a.e_pts[index+1]/40))
    const x=a.e_pts[index]/10,z=a.e_pts[index+1]/10
    // Monterey Boulevard splits at a severely twisted bridge landing.
    // Seat the four supporting points on the deck's surveyed elevation.
    if(index===start&&hypot(x-255,z-4182)<1&&decks.has(e)){
     const position=bridges.a.e_id.indexOf(e)
     const first=bridges.a.e_n.subarray(0,position).reduce((sum,n)=>sum+n,0)
     const y=bridges.a.y[first]/100
     for(const d of corners){
      const X=(floor(x/4)+d%stride)*4,Z=(floor(z/4)+floor(d/stride))*4
      nodes.set(id+d,{value:y-at(X,Z).height(X,Z)})
     }
    }
    for(const d of corners)fixed.add(id+d)
   }
   continue
  }
  if(a.e_flag[e]&132||!classes.has(meta.classes[a.e_cls[e]]))continue
  const left=a.e_wl[e]/10,right=a.e_wr[e]/10
  for(let k=start+2;k<offset;k+=2){
   const x=a.e_pts[k-2]/10,z=a.e_pts[k-1]/10
   const u=a.e_pts[k]/10-x,v=a.e_pts[k+1]/10-z,len=hypot(u,v)
   if(len<.01)continue
   const dx=u/len,dz=v/len
   if(left+right<2)continue
   const steps=ceil(len/2),width=ceil((left+right)/1.8)
   for(let s=0;s<=steps;s++)for(let l=0;l<=width;l++){
    const side=(right+left-.4)*l/width-left+.2
    const X=x+u*s/steps-dz*side,Z=z+v*s/steps+dx*side
    const i=floor(X/4),j=floor(Z/4),id=key(i,j)
    const margin=min(side+left,right-side)
    if((cells.get(id)?.margin??-1)>=margin || at(X,Z)?.surface(X,Z)!==0)continue
    cells.set(id,{i,j,dx,dz,margin})
   }
  }
 }
 const level=(i,j)=>at(i*4,j*4)?.height(i*4,j*4)+(nodes.get(key(i,j))?.value??0)
 // Limit the solve to the neighbourhood of an actual flaw. A constant
 // longitudinal slope is a valid solution, including on a steep climb.
 const bad=[]
 for(const c of cells.values()){
  const {i,j,dx,dz}=c
  const y=level(i,j),r=level(i+1,j),b=level(i,j+1),q=level(i+1,j+1)
  if(!(min(y,r,b,q)>1))continue
  const x=(r+q-y-b)/2,z=(b+q-y-r)/2
  // Adjacent faces can each be planar and still meet in a sharp peak.
  // Check the two edges of the next road cell, including outside lanes.
  // Along a constant grade these second differences vanish.
  const id=key(i,j)
  const kinkX=cells.has(id+1)&&max(abs(y-2*r+level(i+2,j)),abs(b-2*q+level(i+2,j+1)))>.30
  const kinkZ=cells.has(id+stride)&&max(abs(y-2*b+level(i,j+2)),abs(r-2*q+level(i+1,j+2)))>.30
  if(kinkX||kinkZ||abs(x*dz-z*dx)>.32||abs(y+q-r-b)>.22||hypot(x,z)>1.38)bad.push(c)
 }
 for(const {i,j} of bad)for(let u=-3;u<=3;u++)for(let v=-3;v<=3;v++){
  const c=cells.get(key(i+u,j+v))
  if(c)c.active=true
 }
 const points=new Map()
 for(const [id,c] of cells)if(c.active){
  for(const d of corners)if(!points.has(id+d)){
   const i=c.i+d%stride,j=c.j+floor(d/stride),y=level(i,j)
   if(Number.isFinite(y))points.set(id+d,{id:id+d,y,index:points.size,anchor:.05})
  }
 }
 // Ease back into untouched road cells at the ends of each solve.
 for(const [id,c] of cells)if(!c.active)for(const d of corners){
  const v=points.get(id+d)
  if(v)v.anchor=25
 }
 const n=points.size,h=new Float64Array(n),target=new Float64Array(n)
 // Each row of the normal matrix couples only the four immediate
 // neighbours, the four diagonals, and the points two steps away.
 const offsets=[0,1,-1,stride,-stride,1+stride,1-stride,-1+stride,-1-stride,2,-2,2*stride,-2*stride]
 const slot=new Map(offsets.map((d,i)=>[d,i]))
 const weights=new Float64Array(n*13),indices=new Int32Array(n*13)
 function equation(terms,weight){
  for(const [p,u] of terms)for(const [q,v] of terms){
   const k=13*p.index+slot.get(q.id-p.id)
   weights[k]+=weight*u*v
   indices[k]=q.index
  }
 }
 for(const [id,c] of cells)if(c.active){
  const [p,r,b,q]=corners.map(d=>points.get(id+d))
  if(!p||!r||!b||!q)continue
  const {dx,dz,margin}=c
  const w=min(1,.24+margin*.27)
  // Project the cell gradient onto the normal of the centreline.
  equation([[p,dx-dz],[r,dx+dz],[b,-dx-dz],[q,dz-dx]],7.8*w)
  // Penalise diagonal twist and changes in slope through neighbouring cells.
  equation([[p,1],[q,1],[b,-1],[r,-1]],32*w)
  for(const [axis,side] of [[1,stride],[stride,1]])if(cells.get(id+axis)?.active){
   for(const d of [0,side]){
    const line=[0,1,2].map(s=>points.get(id+d+s*axis))
    if(line.every(Boolean))equation([[line[0],1],[line[1],-2],[line[2],1]],21*w)
   }
  }
  for(const v of [p,r,b,q]){
   const across=(v.id-id)%stride-.5,down=floor((v.id-id)/stride)-.5
   v.anchor=max(v.anchor,.05+.25*min(1,margin/3)*max(0,1-abs(across*dz-down*dx)))
  }
 }
 // Keep the existing street profile at every three-metre station in
 // the interior. Junctions have no such anchor, so two street surfaces
 // that meet on different levels can share the available run-in.
 for(const {x,z} of rows){
  const i=floor(x/4),j=floor(z/4),u=x/4-i,v=z/4-j,id=key(i,j)
  if(!cells.get(id)?.active)continue
  const [p,r,b,q]=corners.map(d=>points.get(id+d))
  if(!p||!r||!b||!q)continue
  const terms=[[p,(1-u)*(1-v)],[r,u*(1-v)],[b,(1-u)*v],[q,u*v]]
  const level=terms.reduce((sum,[v,w])=>sum+v.y*w,0)
  const strength=6
  equation(terms,strength)
  for(const [v,w] of terms)target[v.index]+=strength*level*w
 }
 for(const {index:i,id,y,anchor} of points.values()){
  h[i]=y
  const w=fixed.has(id)?1e7:anchor
  target[i]+=y*w
  weights[13*i]+=w
 }
 // Successive over-relaxation on this sparse least-squares system.
 for(let pass=0;pass<72;pass++){
  // A steep ramp can absorb too much of a split-level junction.
  // Ease its crest while leaving the rest of the climb unchanged.
  if(pass===40)for(const [id,c] of cells)if(c.active){
   const {dx,dz}=c
   const [p,r,b,q]=corners.map(d=>points.get(id+d))
   if(!p||!r||!b||!q)continue
   const terms=[[p,-dx-dz],[r,dx-dz],[b,dz-dx],[q,dx+dz]]
   const rise=terms.reduce((sum,[v,w])=>sum+h[v.index]*w,0)
   if(abs(rise)<=2.24)continue
   equation(terms,4)
   for(const [v,w] of terms)target[v.index]+=4*2.24*Math.sign(rise)*w
  }
  for(let i=0;i<n;i++){
   const start=i*13
   let y=target[i]
   for(let k=start+1;k<start+13;k++)y-=weights[k]*h[indices[k]]
   h[i]+=1.45*(y/weights[start]-h[i])
  }
 }
 const fringe=new Map()
 for(const {index:i,id,y} of points.values()){
  const diff=h[i]-y
  const value=(nodes.get(id)?.value??0)+diff
  nodes.set(id,{value:max(-7,min(7,value))})
  if(abs(diff)>.12)for(const d of [1,-1,stride,-stride])if(!points.has(id+d)){
   fringe.set(id+d,(fringe.get(id+d)??0)+.23*diff)
  }
 }
 for(const [id,delta] of fringe)if(!fixed.has(id))nodes.set(id,{value:(nodes.get(id)?.value??0)+delta})
 console.log('Hills',cells.size,bad.length,n)
 return fixed
}
