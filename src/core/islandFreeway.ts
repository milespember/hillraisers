import type { Graph } from './graph'
import type { Packed } from './unpack'

// The survey sampled the hillside over the tunnel, including at the last
// two visible stations. Correct before the traffic and lighting buffers split.
export function islandFreeway(g: Graph, a: Packed['a']) {
  const lower=g.edges[17252], west=g.edges[4740], east=g.edges[15716]
  if(!lower?.name.includes('Eisenhower') || !east || !west) return
  const end=g.along(lower,lower.len)
  // Omit the masts and their light pools where the headwalls stand.
  const keep: number[]=[]
  for(let i=0;i<a.lx.length;i++){
    const x=a.lx[i]/10,z=a.lz[i]/10
    if(Math.hypot(x-west.pts[0],z-west.pts[1])<24 ||
       Math.hypot(x-east.pts[east.pts.length-2],z-east.pts[east.pts.length-1])<29)continue
    keep.push(i)
  }
  for(const k of ['lx','ly','lz','la','lk']) a[k]=a[k].constructor.from(keep,(i:number)=>a[k][i])
  for(let r=0,o=0;r<a.run.length;r+=2){
    const n=a.run[r]
    for(let i=o;i<o+n;i++){
      const x=a.x[i]/4,z=a.z[i]/4
      if(x<6150 || x>6430 || z> -4170 || z< -4510 || a.n[i]!==5) continue
      const along=(x-end.x)*end.dx+(z-end.z)*end.dz
      if(Math.abs((z-end.z)*end.dx-(x-end.x)*end.dz)>12)continue
      const outgoing=a.x[Math.min(i+1,o+n-1)]>a.x[Math.max(i-1,o)]
      if(outgoing) {
        // Nothing on the exported ground route under the gradual handoff
        // from the lower deck to the island. Resume at the fork approach.
        if(along>14 && along<323) a.hid[i]=1
        if(along>24) continue
        a.y[i]=Math.round(100*(g.level(lower,lower.len+along)-.022*Math.max(0,along)))
      } else {
        if(along<0)continue
        const deck=along<210 ? west : east
        const p=g.on(deck,x,z)
        // Include one hidden station on each side for the pitch tangent.
        if(p.dist>19) continue
        a.y[i]=Math.round(100*g.level(deck,p.s))
      }
      a.dl[i]=a.dr[i]=0
    }
    o+=n
  }
}
