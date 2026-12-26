// A 4 m survey cell can straddle two streets at completely different levels.
// Keep the break between the lanes and split the road mesh at its two edges.
const ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
function section(x:number,z:number,slope:number,lo:number,hi:number,left:number,right:number,
  floor:(s:number)=>number,bank:(s:number,v:number)=>number,fade:(s:number,v:number)=>number){
  const dx=1/Math.hypot(1,slope),dz=slope*dx
  const side=(X:number,Z:number)=>(Z-z)*dx-(X-x)*dz
  const station=(X:number,Z:number)=>(X-x)*dx+(Z-z)*dz
  function height(X:number,Z:number,h:number){
    const s=station(X,Z),v=side(X,Z)
    if(s<=lo||s>=hi||Math.abs(v)>36)return h
    const mix=fade(s,v)
    if(!mix)return h
    const t=Math.max(0,Math.min(1,(Math.max(-v-left,v-right)+.22)/.44))
    return h+mix*((1-t)*floor(s)+t*bank(s,v)-h)
  }
  function channel(X:number,Z:number,margin=0){
    const s=station(X,Z),v=side(X,Z)
    return s>lo&&s<hi&&v> -left-margin&&v<right+margin&&fade(s,v)>.25
  }
  return {x,z,dx,dz,lo,hi,left,right,side,station,height,floor,bank,fade,channel}
}
const {abs,hypot}=Math
const broadway=(s:number)=>54.2+.026*s+.00015*s*s+6.3*ease((s-9)/66)
// The flyovers at Lincoln share a single cut. Keep the sidewalk at
// street level right up to the concrete, including between the decks.
export const lincoln=section(-3252.075,-4024,-13.1/15.75,-43,43,8.55,8.55,s=>{
  const t=Math.max(0,abs(s)-18)
  return 46.59+(s<0 ? .16 : .092)*(t-5*(1-Math.exp(-t/5)))
},s=>54.85-.32*Math.max(0,abs(s)-17),
  (s,v)=>ease((43-abs(s))/15)*ease((14-abs(v))/5))
export const cuts=[
  lincoln,
  // Geary under Fillmore. The paired tunnel records lack a road polygon
  // in the central 26 m, so keep the entire two-way channel open.
  section(410.7,-1594.9,-.159,-116,116,11.85,11.85,
    s=>32.15+.079*(hypot(s,15)-15),
    (s,v)=>38.85-v*.014+.00013*s*s,
    (s,v)=>ease((116-abs(s))/45)*ease((25-abs(v))/4)),
  // Hyde carries the upper level over Broadway, north of the span centre.
  section(1684.6,-2922.9,-.157,-92,75,6.35,7.35,
    broadway,
    (s,v)=>{
      const upper=60.55+v*.044+(s<0 ? .078 : .055)*(hypot(s,10)-10)*Math.sign(s)
      // Hold the deck height up to the end of the slab. Ease into the
      // northbound climb over a block instead of at the curb.
      if(v< -7.74)return upper+(-v-7.74)*.154*ease((-v-7.74)/17)*ease((24-abs(s))/14)
      // The south fork rejoins Broadway on the west approach.
      return v>0&&s< -12?upper+(broadway(s)-upper)*ease((-s-12)/35):upper
    },
    (s,v)=>ease((s+92)/48)*ease((75-s)/37)*(v<0?ease((23+v+12*ease((23-abs(s))/13))/12):ease((23-v)/5)))
]
export type Cut=typeof cuts[number]
export function localCut(x:number,z:number){
  return cuts.find(c=>Math.abs(c.x-x-128)<280&&Math.abs(c.z-z-128)<190)
}
