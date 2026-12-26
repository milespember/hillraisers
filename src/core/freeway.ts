import {foranHeight} from './foran'
import {gradeDelta} from './freewayGrade'
import {blocksTraffic} from './fixtures'
/** The freeways as pipeline/x_freeway.py has strung them together (public/freeway/freeway.bin): read once, for the traffic (features/freeway), the masts (features/bridges) and their light (features/light). No three.js in here. */
import {fitStackTraffic} from './stacked'
import {islandFreeway} from './islandFreeway'
import type {Graph} from './graph'
import {adjustFreeway} from './highways'
import { loadPacked } from './pack'; import type { Packed } from './unpack';
let file: Promise<Packed> | undefined; export const freeway = (graph:Graph) => file ??= loadPacked(new URL('freeway/freeway.bin', document.baseURI).href).then(data=>{
  const {a}=data
  for(const [xs,ys,zs,scale] of [[a.x,a.y,a.z,4],[a.lx,a.ly,a.lz,10]] as const){
    for(let i=0;i<ys.length;i++){
      const p=adjustFreeway(graph,xs[i]/scale,zs[i]/scale,ys[i]/100)
      if(scale===4&&p.bank<1){
        // Cut away the high bank. A downhill lane already below the cut
        // keeps its original absolute height relative to the new centre.
        const drop=ys[i]-100*p.y
        for(const side of [a.dl,a.dr])
          side[i]=Math.round(Math.min(side[i]*p.bank,side[i]+drop))
      }
      xs[i]=Math.round(scale*p.x);zs[i]=Math.round(scale*p.z);ys[i]=Math.round(100*p.y)
    }
  }
  islandFreeway(graph,a)
  fitStackTraffic(graph,a)
  return data
});
/** Metres from the foot of a mast to its lamp: along the arm, up. */ export const ARM = 3.1, MAST = 10.1;
/** The masts, five numbers each: x, y, z of the foot, the way the arm points (x, z). lit: also places that are lit but have no mast of ours. */
export async function masts(graph:Graph, lit = false): Promise<Float32Array> {
  const {a}=await freeway(graph), o:number[]=[]
  for(let k=0;k<a.lx.length;k++){
    const virtual=a.lk[k]&1
    if(!lit&&virtual)continue
    const x=a.lx[k]/10,y=a.ly[k]/100,z=a.lz[k]/10,t=a.la[k]/128*Math.PI
    // Do this after all realignments and for both the mesh and night pass.
    // A mast supported on a deck doesn't obstruct streets underneath.
    const deck=graph.deck(x,z,y)
    const raised=!!deck&&Math.abs(deck.y-y)<1.3
    const base=foranHeight(graph,x,z,y)??(raised?y:y+gradeDelta(x,z))
    if(!virtual&&blocksTraffic(graph,x,z,base,MAST,.16,raised))continue
    o.push(x,base,z,Math.cos(t),Math.sin(t))
  }
  return new Float32Array(o)
}
/** The decks from above, for the light: strips of road that lie more than a metre and a half above the ground, lowest first. Three numbers a corner: x, z, height; four corners a strip. */
export async function decks(graph:Graph, ground: (x: number, z: number) => number): Promise<Float32Array> {
  const { a } = await freeway(graph), s: number[][] = []; let o = 0; for (let r = 0; r < a.run.length; r += 2) { const n = a.run[r]; let was: number[] | null = null; for (let k = o; k < o + n; k++) { const i = Math.max(o, k - 1), j = Math.min(o + n - 1, k + 1), dx = a.x[j] - a.x[i], dz = a.z[j] - a.z[i], l = Math.hypot(dx, dz) || 1, w = a.w[k] / 20 + .9, x = a.x[k] / 4, z = a.z[k] / 4, y = a.y[k] / 100, now = [x + dz / l * w, z - dx / l * w, y, x - dz / l * w, z + dx / l * w, y]; if (was && !a.hid[k] && !a.hid[k - 1] && y - ground(x, z) > 1.5) s.push([...was, ...now]); was = now; } o += n; }
  return new Float32Array(s.sort((p, q) => p[2] - q[2]).flat());
}
