import type {Graph,Edge} from './graph'

// Both motorway edges crossed San Jose Avenue in the terrain raster.
// Lift just the middle of each edge without changing saved route IDs.
export function foranCrossing(g:Graph){
  function span(id:number,from:number,to:number,heights:number[]){
    const e=g.edges[id]
    if(e?.name!=='John F Foran Freeway'||e.bridge||e.len<to)return
    const pts:number[]=[],at:number[]=[]
    for(const s of [from,...e.at,to]){
      if(s<from||s>to)continue
      const p=g.along(e,s)
      pts.push(p.x,p.z);at.push(s-from)
    }
    // Separate chain ends for the bridge mesh. The route graph continues
    // to use the full road with its original intersections.
    const deck:Edge={...e,a:-2*id,b:-2*id-1,bridge:true,len:to-from,underpass:40,
      pts:new Float32Array(pts),at:new Float32Array(at),ya:heights[0],yb:heights.at(-1)!,
      ys:new Float32Array(heights)}
    e.span={from,to,deck}
  }
  span(19258,300,430,[53.16,53.65,53.98,54.2,54.29,54.31,54.24,54.13,54.04])
  span(6199,240,350,[55.4,55.45,55.62,55.93,56.35,56.75,56.94,56.76,56.35])
}

// The connector crossing above the carriageways keeps its own profile.
export function foranHeight(g:Graph,x:number,z:number,y:number){
  if(x<126||x>276||z<4248||z>4336||y>59)return
  for(const id of [19258,6199]){
    const e=g.edges[id]?.span?.deck
    if(!e)continue
    const p=g.on(e,x,z)
    if(p.dist<=e.wr+1.7&&Math.abs((x-p.x)*p.dx+(z-p.z)*p.dz)<1)return g.level(e,p.s)
  }
}
