import type {Graph} from './graph'

// Heights and base radii in metres. A signal arm may hang *over* traffic,
// but neither its post nor the foot of a shelter belongs in a travel lane.
// Indexed by world/index.json props and furniture/city.bin q_k respectively.
const propHeight = [7, 2.7, 10, 1, 1, 1.3, 1.2, 3.3, 1.5, 1.3, 1, 1.5, 3.2, 1, 1.5]
const propRadius = [.16, .09, .18, .21, .65, .32, .32, .55, .1, .3, .36, .39, .1, .23, .6]
const extraHeight = [10, 12, 3.4, 1.6, 1.7, 4.4]
const extraRadius = [.19, .2, .09, .12, .75, .16]

export function misplaced(g:Graph,x:number,z:number,y:number,kind:number,extra=false) {
  return blocksTraffic(g,x,z,y,(extra?extraHeight:propHeight)[kind]??2,
    (extra?extraRadius:propRadius)[kind]??.2)
}

export function blocksTraffic(g:Graph,x:number,z:number,y:number,h:number,r:number,raised=false) {
  for(const id of g.around(x,z)){
    let e=g.edges[id]
    if(e.span){
      const s=g.on(e,x,z).s
      if(s>=e.span.from&&s<=e.span.to)e=e.span.deck
    }
    if(e.tunnel || (raised&&!e.bridge))continue
    const freeway=e.cls.startsWith('motorway')||e.cls.startsWith('trunk')
    if(!freeway&&(!e.ride||e.cls==='path'||e.cls==='cycleway'||e.cls==='pedestrian'))continue
    const p=g.on(e,x,z)
    // Ordinary street widths can include parking and the gutter. Preserve
    // curb fixtures. On freeways reserve the full width including merges.
    const width=(p.side>0?e.wr:e.wl)+r-(freeway?0:.65)
    if(Math.abs(p.side)>width)continue
    // The projected point clamps to the ends. Don't extend a wide road
    // across a whole intersection or the sidewalk at a T junction.
    if(freeway&&p.dist>width)continue
    if(!freeway&&(p.s<.01||p.s>e.len-.01)&&p.dist*p.dist-p.side*p.side>(r+.45)**2)continue
    if(!e.bridge)return true
    const deck=g.level(e,p.s)
    if(y<=deck+1.2&&y+h>=deck-1.1)return true
  }
  return false
}
