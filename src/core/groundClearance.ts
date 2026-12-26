// Crossings where a box girder would leave less than a vehicle envelope.
// Give these short spans a shallow slab. Keep the same 0.5 m fascia.
const slabs=new Set([
  4877,5941,12564,4880,9400,9401,6087,6088,5517,16865,16859,16860,5601,
  6904,6906,19035,5701,16902,16005,12383,12384,16820,17769,9240,6233,
  5006,19767,6204,8160,8162,8164,17251,17250,5961,5509,5512,6910,6795,
  5494,5565,19764,6794,6887,18405,4001,5554,5573,12540,6504,6785,7041,
  5939,18853,6526,7027,5937,9265,4876,7023,12554,5714,5921,9683,6781
])
export function groundDepth(id:number):number|undefined {
  return slabs.has(id) ? .34 : undefined
}
// The low Presidio crossing at Girard is already close to sea level.
// Ease the lift into each approach rather than sinking the street any further.
export function groundLift(id:number,s:number,len:number){
  const d=id===12383?len-s:id===12384?s:0
  if(!d)return 0
  const t=Math.min(1,d/21,(len-d)/55,(95-d)/45)
  return t>0?1.93*t*t*(3-2*t):0
}
