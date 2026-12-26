/** Decode the pedestrian strips once, the same way for the bridge worker
 * and the offline street-clearance scan. World coordinates in metres. */
import type { Extra, Sect } from './roads'

type WalkData = Pick<Extra, 'f_n' | 'f_p' | 'f_y' | 'f_g' | 'f_k' | 'f_w'>

// James Lick's short exported crossings end at the freeway shoulder.
// Carry the approaches along the verge to usable landings. The fourth
// coordinate is the surveyed ground height under a new station.
type Station = [number,number,number,number]
const approaches: Record<string, {before?:Station[], heights:number[], after?:Station[]}> = {
  '2790.9,2882.2,2819.2,2947.8,10':{
    before:[[2803.9,2862.2,23.58,23.44],[2797.4,2872.2,25.23,23.65],[2792.2,2880.2,26.58,24.5]],
    heights:[26.8,27.25,27.65,27.7,26.8,25.25,23.65,21.7,19.7,17.72]
  },
  '3035.5,1959.4,3082.9,1962.2,13':{
    before:[[3031,1927.4,18.97,18.83],[3031,1937.4,20.48,18.56],[3031,1947.4,21.99,18.28],
      [3031,1956.4,23.35,18.04],[3032.1,1958.8,23.54,18.02]],
    heights:[23.65,23.85,24,24.2,24.4,24.6,24.8,25,25.2,25.4,25.65,25.9,26.1],
    after:[[3092.9,1962.8,26.17,26.03]]
  },
  '2986,1466.3,3021.9,1450.1,11':{
    before:[[2997.1,1500.3,30.58,30.44],[2994.4,1490.3,32.92,31.12],[2991.6,1480.3,35.26,33.16],
      [2987.6,1469.3,37.91,33.4],[2987,1467.4,38.36,33.4]],
    heights:[38.63,38.72,38.79,38.86,38.92,38.98,39.04,39.11,39.2,39.31,39.4],
    after:[[3027.25,1447.7,39.43,39.29]]
  },
  // Leave existing shared landings fixed while raising the low lips at
  // the 18th Street, Peralta Heights and I-280 crossings.
  '2783.7,858.3,2830.8,883.9,9':{heights:[33.35,34.66,35.99,37.34,38.65,39.18,39.25,39.12,37.84]},
  '2949.3,2278.7,2884.6,2294.5,7':{
    before:[[2956.9,2276.33,6.04,5.90]],
    heights:[6.92,8.37,9.91,9.24,8.15,6.92,5.49]
  },
  '-756.5,4811.4,-675.6,4853.1,9':{heights:[70.52,71.58,72.76,73.35,72.75,71.69,69.82,67.89,65.95]}
}

export function* walkways(data: WalkData) {
  let off = 0
  for (let k = 0; k < data.f_n.length; k++) {
    const n = data.f_n[k], S: Sect[] = []
    for (let j = 0; j < n; j++) {
      const i = off + j, x = data.f_p[i*2]/10, z = data.f_p[i*2+1]/10, g = data.f_g[i]/100
      S.push({ x, z, y:data.f_y[i]/100, rx:1, rz:0, s:0, gl:g, gr:g })
    }
    off += n
    if (n < 2) continue
    // Identify by the original endpoints before extending an approach.
    const id = [S[0].x,S[0].z,S[n-1].x,S[n-1].z,n].join(',')
    const patch=approaches[id]
    if(patch){
      const point=([x,z,y,g]:Station):Sect=>({x,z,y,rx:1,rz:0,s:0,gl:g,gr:g})
      S.forEach((q,j)=>q.y=patch.heights[j])
      S.unshift(...(patch.before??[]).map(point))
      S.push(...(patch.after??[]).map(point))
    }
    S.forEach((q,j) => {
      if(j)q.s=S[j-1].s+Math.hypot(q.x-S[j-1].x,q.z-S[j-1].z)
      const a = S[Math.max(0,j-1)], b = S[Math.min(S.length-1,j+1)]
      const length = Math.hypot(b.x-a.x,b.z-a.z) || 1
      q.rx = -(b.z-a.z)/length
      q.rz = (b.x-a.x)/length
    })
    const stair = !!(data.f_k[k]&1), wood = !!(data.f_k[k]&2)
    yield { id, k, S, n:S.length, stair, wood, w:data.f_w[k]/20, th:stair ? .35 : .55 }
  }
}

// The girder bears on a central post every 18 m where there is dry land.
export function* postStations(length:number) {
  for (let s = Math.min(9,length/2); s < length-2; s += 18) yield s
}
