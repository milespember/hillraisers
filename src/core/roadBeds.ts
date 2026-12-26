// Local survey sections for streets passing under a deck. In a 4 m raster,
// one terrain cell can contain both the lower lane and the upper abutment.
// Ease only the lower floor down, cutting at the two edges in ground/build.
// The terrain, wheel probes and freeway streams share these profiles.
const {min,max,abs,hypot}=Math
const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
function bed(x:number,z:number,ux:number,uz:number,left:number,right:number,
             span:number,y:number,grade=0,run=30,bank=0,from=0,curve=0){
  const dx=ux/hypot(ux,uz),dz=uz/hypot(ux,uz),lo=-span-run,hi=span+run
  function side(X:number,Z:number){
    const v=(Z-z)*dx-(X-x)*dz
    return curve?v+curve*station(X,Z)**2:v
  }
  function station(X:number,Z:number){return (X-x)*dx+(Z-z)*dz}
  // At side streets let the bank widen past the bridge abutments so
  // their approaches meet the lower street without a step.
  function shoulder(s:number){return bank*(from?ease(((from<0?-s:abs(s))-abs(from))/13):1)}
  function fade(s:number,v:number){
    return ease((hi-abs(s))/run)*ease((.22+shoulder(s)-max(-v-left,v-right))/(.44+shoulder(s)))
  }
  const level=(s:number)=>y+s*grade
  function height(X:number,Z:number,h:number){
    const s=station(X,Z)
    if(abs(s)>=hi)return h
    const v=side(X,Z)
    if(v< -left-.22-bank||v>right+.22+bank)return h
    const target=level(s)
    return h+min(0,target-h)*fade(s,v)
  }
  return {x,z,dx,dz,left,right,lo,hi,station,side,fade,height,shoulder,level}
}
// Centre, bearing, left and right shoulders, length either side of
// centre, pavement elevation, grade, transition. Dimensions in metres.
const beds=[
  // Beneath the Peralta connectors
  bed(2850.7,2307.05,-1,.20,3.4,3.4,11.5,4.1,.005,6),
  // Potrero Avenue beside the climbing connector.
  bed(2856.4,2285.4,-.755,-.656,5.30,5.2,10,8.32,.021,5,1.45),
  // James Lick / Bacon, Transbay / Harrison, 2nd and 1st
  bed(3070,4676,-.95,.32,7.65,5.25,34,17.18,-.024,34),
  bed(3815,-1667,-.70,.72,10.55,7.6,21,20.05,.012,31,18,-10),
  bed(3799,-1528,.71,.70,9.4,8.9,20,13.72,-.019,50,23,12),
  bed(3742,-1978,.70,.71,9.2,9.3,11,5.08,0,35,29,1),
  // I-280 through John Daly, Geneva, Paulding and 18th
  bed(-2945,7198,.316,-.949,6.35,4.60,36,62.86,.022,60,2,-4),
  bed(-917,5411,.10,-1,8.05,8.05,17,68.81,-.024),
  bed(-937,5402,-.10,1,9.1,9.1,18,69.37,.022),
  bed(-536,4628,-.81,.59,9.6,7.64,18,58.52,.042,55),
  bed(3930,800,.12,.99,2.5,2.5,12,19.25,.055),
  // Silver Avenue, Alana, San Jose, Baden and 23rd
  bed(2836,4156,.35,.94,2.7,2.7,14,16.11,.021),
  bed(3736,6792,.99,-.16,8.3,8.3,31,7.5,-.004),
  bed(-967.7,5723,-.09,1,9.1,9.1,16,75.39,.047),
  bed(-947,5715,.09,-1,8.05,8.05,23,73.28,-.039),
  bed(-176,4418,-.88,.48,2.85,2.85,11,49.31),
  bed(3051,1721,-.08,-1,7.65,7.65,11,20.75,.025),
  bed(3034,1722,.07,1,7.65,7.65,11,21.53,-.027),
  // Island ramps, San Jose Avenue, Bayshore and Alemany
  bed(6513,-4449,-.92,.39,3.35,3.35,9,52.45,.087,34,10,4),
  // San Jose Avenue below both I-280 spans. Meet the existing
  // lower lanes south of the split and the intersection to the north.
  bed(202,4291,.38,-.925,10.3,10.3,34,42.3,.093,15,13),
  bed(194,4326,.44,-.90,4.35,3.45,11,39.20,-.023,24,12,9),
  // Follow the curved I-80 ramp through the cut instead of crossing
  // its retaining wall twice. The centre is about 9 m off at 39 m.
  bed(4071,-1723,-.19,-.98,2.75,2.75,9,20.26,.032,58,8,4,.006),
  bed(-3043,7233,-.19,.98,3.5,3.5,15,63.01),
  bed(276,4179,-.83,.55,3,3,9,50.82),
  bed(-927,5219,-.25,.97,4.4,4.4,16,66.63,.022),
  bed(-870,5219,.24,-.97,2.7,2.7,16,64.65,-.002),
  bed(1107,4267,-1,-.06,8,8,18,27.63,.016),
  bed(1014,4256,-.99,-.13,8,8,14,28.92,.017),
  bed(1089,4287,.99,.16,8,8,14,28.73,-.009),
  bed(1006,4277,.99,.16,8,8,14,29.32,-.008),
  // Paul Avenue, Minnesota, Treasure Island Road and the 101 ramps
  bed(3192,5133,-.96,-.28,6,6.35,16,19.59,-.03),
  bed(4153,1070,.14,.99,9.4,7.15,11,12.30,0,30,12),
  bed(6511,-4550,.64,-.77,3.7,3.7,8,46.82,-.025,30,10,6),
  bed(180,4332,-.49,.87,3.35,2.55,9,40.93,0,23,9,-5),
  bed(3987.1,795.5,-.12,-.99,4.25,4.25,12,16.99,-.015),
  // Keep the shoulder out of the northbound James Lick abutment.
  bed(2962,2410,.64,.77,4.3,9.85,15,7.69,.009,30,7,17),
  bed(-1218,-3696,.77,-.64,16.4,7.9,24,.82,.002,44,12),
  bed(3022,2297,.87,-.49,3.6,8.15,11,6.12,.014,30,10)
]
export type Bed=typeof beds[number]
export function localBeds(x:number,z:number){
  return beds.filter(b=>abs(x+128-b.x)<150+abs(b.dx)*b.hi&&abs(z+128-b.z)<150+abs(b.dz)*b.hi)
}
