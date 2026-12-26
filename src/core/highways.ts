import {stackLift} from './stacked'
import {localBeds} from './roadBeds'
import {groundLift} from './groundClearance'
import {localCut} from './cuts'
import type {Edge, Graph} from './graph'

// The two southbound branches share their first station with the end
// of the stacked I-280 section. Blend back to survey height before the
// next junction. Keep the Bay Bridge truss within its 9.5 m envelope.
const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
export function deckLift(e:Edge,s:number) {
  if (e.id===3891 && e.name.includes('Eisenhower'))
    return 1.05*ease(Math.min(s,e.len-s)/220)
  if (e.id===5699 && e.name==='Southern Embarcadero Freeway')
    return .9*ease(s/120)+1.8*ease(s/650)
  if (e.id===4795 || e.id===5700) return 2.7*ease((e.len-s)/190)
  return groundLift(e.id,s,e.len)+stackLift(e.id,s,e.len)
}

// The export separates opposite directions for map readability even
// where a single structure carries both. Keep the old stations for the
// independent traffic and lamp data, then fit the actual road graph.
type XY = {x:number,z:number}
const mix=(a:XY,b:XY,f:number)=>({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f})
export function alignDecks(g:Graph){
  const original=new Map<number,Edge>()
  function fit(e:Edge,points:XY[]){
    original.set(e.id,{...e})
    e.pts=Float32Array.from(points.flatMap(p=>[p.x,p.z]))
    e.at=new Float32Array(points.length)
    for(let i=1;i<points.length;i++){
      const k=2*i
      e.at[i]=e.at[i-1]+Math.hypot(e.pts[k]-e.pts[k-2],e.pts[k+1]-e.pts[k-1])
    }
    e.len=e.at[points.length-1]
    g.nx[e.a]=e.pts[0];g.nz[e.a]=e.pts[1]
    g.nx[e.b]=e.pts[e.pts.length-2];g.nz[e.b]=e.pts[e.pts.length-1]
  }
  const path=(e:Edge)=>Array.from(e.at,s=>g.along(e,s))
  const upper=g.edges[5699], lower=g.edges[8157], approach=g.edges[19494]
  if(upper?.name==='Southern Embarcadero Freeway' && lower?.name===upper.name && approach?.b===upper.a){
    // Reverse the lower bends verbatim. Ease out of the stack over the
    // remaining 80 m before the fork, keeping both outgoing ramps fixed.
    const shared=path(lower).reverse(), first=shared[0], last=shared[shared.length-1]
    const lead=g.on(upper,first.x,first.z).s, end=g.on(upper,last.x,last.z)
    const start=g.along(g.edges[19335],lead)
    const tail=Array.from(upper.at).filter(s=>s>end.s+5).map(s=>{
      const p=g.along(upper,s), f=1-ease((s-end.s)/(upper.len-end.s))
      return {x:p.x+(last.x-end.x)*f,z:p.z+(last.z-end.z)*f}
    })
    fit(upper,[start,...shared,...tail])
    const joint=g.along(approach,approach.len)
    fit(approach,path(approach).map((p,i)=>{
      const f=ease(1-(approach.len-approach.at[i])/200)
      return {x:p.x+(start.x-joint.x)*f,z:p.z+(start.z-joint.z)*f}
    }))
  }
  const west=g.edges[3891], east=g.edges[17252]
  if(west?.name.includes('Eisenhower') && east?.name===west.name && west.at.length===3){
    // Keep the west span in the middle of its steel truss. Both levels
    // follow the same slight bend back to the island's fixed lower exit.
    const land=g.edges[6946], island=g.edges[4740]
    const [a,b,c]=path(west), [d,e]=path(east)
    const town=mix(b,d,.5), centre=mix(a,e,.5)
    const spine=[town]
    for(const metres of [130,100,65,30,0]){
      const f=metres/east.len
      spine.push(mix(mix(e,town,f),mix(centre,town,f),ease(metres/130)))
    }
    fit(east,spine)
    fit(west,[...spine.reverse(),c])
    const back=path(land),front=path(island)
    fit(land,[...back.slice(0,-1),town])
    fit(island,[...front.slice(0,-1),e])
  }
  return original
}

// Match the original station and level, preserving lateral lane offsets.
export function adjustFreeway(g:Graph,x:number,z:number,y:number) {
  let best=Infinity,dx=0,dz=0,rise=0,bank=1
  for(const id of g.around(x,z)){
    const old=g.originalDecks.get(id)
    if(id===5882||!old && !g.edges[id].bridge)continue
    const e=g.edges[id], p=g.on(old??e,x,z)
    if(p.dist>Math.max(e.wl,e.wr)+2)continue
    const s=old?p.s*e.len/old.len:p.s
    const dy=deckLift(e,s)
    if(!old&&!dy)continue
    const error=Math.abs(g.level(e,s)-dy-y)
    if(error>2.3 || p.dist+error>=best)continue
    const q=g.along(e,s)
    // Follow the sampled Presidio profile through its short approaches.
    const presidio=id===12383||id===12384
    if(presidio&&p.dist>Math.max(e.wl,e.wr)+.5)continue
    best=p.dist+error; rise=presidio?g.level(e,s)-y:dy; dx=q.x-p.x; dz=q.z-p.z
  }
  // Refit surface streams and lamp bases in the same cuts as the terrain.
  // Keep the crossing deck itself and its lamps on their own level.
  if(best===Infinity){
    let floor=y,retain=1
    for(const b of localBeds(Math.floor(x/256)*256,Math.floor(z/256)*256)){
      floor=b.height(x,z,floor)
      const s=b.station(x,z)
      // The original crossfall includes the hillside and retaining walls.
      // All lanes of a cut share its flat cross section, including when
      // the original centreline was already low enough.
      if(Math.abs(b.level(s)-y)<4.2)retain=Math.min(retain,1-b.fade(s,b.side(x,z)))
    }
    if((floor<y||retain<1)&&y-floor<4.2){
      const deck=g.deck(x,z,y)
      if(!deck||Math.abs(deck.y-y)>1.65){rise=floor-y;bank=retain}
    }
  }
  return {x:x+dx,z:z+dz,y:y+rise,bank}
}

export function clipsHighway(g:Graph,x:number,z:number,y:number,h:number,r:number) {
  const cut=localCut(Math.floor(x/256)*256,Math.floor(z/256)*256)
  if(cut?.channel(x,z,.75))return true
  for(const id of g.around(x,z)){
    const e=g.edges[id]
    if(e.tunnel || !(e.bridge&&e.ride || e.cls.startsWith('motorway') || e.cls.startsWith('trunk') ||
      e.name.includes('Highway') || e.name.includes('Freeway'))) continue
    const p=g.on(e,x,z)
    if(p.dist>(p.side>0?e.wr:e.wl)+r+.85+(e.bridge?Math.min(e.walk,3.9):0))continue
    if(!e.bridge)return true
    const deck=g.level(e,p.s)
    if(y+h+3.8>=deck && y<=deck+1.5)return true
  }
  return false
}
