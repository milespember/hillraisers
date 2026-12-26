import { Shape, PAINT, type Colour, type P3 } from './shape'
import { level, type Way } from './chain'

// Distances in the same frame as the suspension span. The two outgoing
// decks end at the transfer. Only draw the first, visible part of each bore.
export function island(ways: Way[], glows: number[]) {
  const west = ways.find(w => w.id === 4740)
  const east = ways.find(w => w.id === 15716)
  const lower = ways.find(w => w.id === 17252)
  if (!west || !east || !lower) return null
  const s = new Shape([0, 55, -1600])
  const { pale, concrete, old, black } = PAINT

  function mouth(u: number, v: number, deck: number, dir: number, depth: number, low = false) {
    // x goes right when facing the island, d into the tunnel.
    const at = (x: number, h: number, d: number): P3 => [v + dir*x, deck + h, -u - dir*d]
    const box = (x: number, h: number, d: number, w: number, height: number, run: number, paint: Colour, light = 1) =>
      s.tint(paint, light).box(at(x,h,d), [dir*w/2,0,0], [0,height/2,0], [0,0,dir*run/2])
    const rise = low ? 1.35 : 4.35, spring = low ? 3.75 : 3.9, width = 9.45
    const top = low ? 7.75 : 12.2, outer = low ? 12.7 : 14.6
    const arch = (k: number, d: number, rim = 0) => {
      const t = Math.PI * (1 - Math.max(0,Math.min(24,k))/24)
      return at(Math.cos(t)*(width+rim), k < 0 || k > 24 ? -.65 : spring+Math.sin(t)*(rise+rim), d)
    }
    for (let k=-1;k<=24;k++) {
      const edge = (i: number) => at(outer*Math.cos(Math.PI*(1-Math.max(0,Math.min(24,i))/24)), i<0 || i>24 ? -.65 : top, 0)
      s.tint(concrete).quad(arch(k,0),arch(k+1,0),edge(k+1),edge(k))
      // Projecting voussoirs, with a recessed joint between each pair.
      const a=k+.017, b=k+1-.017
      s.tint(k===11||k===12 ? PAINT.white : pale)
      s.quad(arch(a,-.24),arch(b,-.24),arch(b,-.24,.44),arch(a,-.24,.44))
      s.tint(old).quad(arch(k,-.24,.44),arch(k,0,.44),arch(k+1,0,.44),arch(k+1,-.24,.44))
      let start=-.24
      for(const [end,light] of [[.25,.85],[depth*.26,.53],[depth*.6,.29],[depth,.09]]) {
        s.tint(start<0 ? pale : old,light).quad(arch(k,start),arch(k,end),arch(k+1,end),arch(k+1,start))
        start=end
      }
    }
    // Solid returns and coping tie the headwall into the bank. A narrow
    // clear opening under the upper deck is left for the eastbound exit.
    const run = low ? depth : 29
    for(const side of [-1,1]) {
      box(side*(width+outer)/2,top/2-2,run/2+.04,outer-width-.08,top+4,run,old,.85)
      if(!low) {
        box(side*12.9,4.35,.16,2.55,18.45,2.1,pale)
        box(side*12.9,13.55,.16,2.98,.38,2.5,concrete)
        for(let j=-1;j<=1;j++)box(side*12.9+j*.49,7.2,-.97,.22,10,.25,concrete)
      }
      // Recessed lamp strips with small shoulder markers.
      for(let j=0;j<5;j++){
        const d=(j+.52)*depth/5, x=side*5.3, h=spring+.81*rise-.21
        box(x,h,d,.54,.22,depth/9,black)
        box(x,h-.12,d,.39,.07,depth/10,[255,233,181])
        glows.push(...at(x,h-.16,d),1)
        box(side*9.29,1.3,d,.32,.17,.21,[255,168,31])
      }
      box(side*9.36,1.92,depth/2,.22,.23,depth,[198,124,48],.68)
    }
    if(!low){
      box(0,top+.1,run/2-.3,outer*2+.65,.7,run+.7,pale)
      box(0,top+.66,run/2,outer*2,.44,run,concrete)
    }
    const labelHeight = low ? 6.39 : 10.43
    box(0,labelHeight,-.15,11.8,1.49,.32,PAINT.green)
    const letters: Record<string,string> = {
      Y:'001220 1214', E:'20000424 0222', R:'0400202202 1224',
      B:'040010212202 12232404', A:'041024 0323', U:'0003142320',
      N:'04002420'
    }
    Array.from('YERBA BUENA').forEach((ch,i)=>{
      for(const stroke of letters[ch]?.split(' ') ?? []) {
        const point=(n:number)=>at(i-5+(Number(stroke[n])-1)*.265,labelHeight+(2-Number(stroke[n+1]))*.21,-.36)
        for(let j=2;j<stroke.length;j+=2) s.tint(PAINT.white).beam(point(j-2),point(j),.107,.09,[0,0,dir],true)
      }
    })
    // The back of the recess is in permanent shadow. A short run of
    // progressively smaller lamps carries the sight line into the darkness.
    box(0,3.8,depth+.16,20,10,.34,[4,6,9],.03)
    for(let j=0;j<10;j++){
      const f=1/(1.24+j*.37)
      for(const g of [-1,1]) {
        box(g*5.3*f,1.38+(spring+.81*rise-1.7)*f,depth-.04,.37*f,.127*f,.03,[255,224,172],1-j*.085)
        box(g*9.3*f,1.38-.33*f,depth-.07,.23*f,.16*f,.03,[255,159,44],1-j*.085)
      }
    }
    // Continue the pavement in forced perspective behind the transfer.
    // Fade the markings and road together so there's no hard horizon.
    const floor = low ? -.55 : dir===1 ? -.57 : -.27
    const vanish=(x:number,f:number) => at(x*f,1.38+(floor-1.38)*f,depth-.06-.35*f)
    const corner=(x:number,f:number) => s.tint([83,88,92],f*.68).v(vanish(x,f),0,1,0)
    const a=corner(-9.5,1), b=corner(9.5,1), c=corner(9.5,0)
    s.tri(a,b,c)
    for(const g of [-1,1]){
      s.tint(old,.43).beam(vanish(8.36*g,1),vanish(8.36*g,.12),.032,.04,[0,0,dir])
      for(let j=0;j<5;j++){
        const f=1/(1.12+j*.75)
        for(const k of [1.67,5.01])s.tint(old,.48*f).beam(vanish(g*k,f),vanish(g*k,f/(1+.2*f)),.13*f,.04,[0,0,dir])
      }
    }
    if(low){
      // Continue the asphalt beyond the last sampled deck section.
      const start = 8.73
      s.tint([58,60,62],.48).quad(at(-9.5,-.24,start),at(9.5,-.24,start),at(9.5,-.51,depth),at(-9.5,-.51,depth))
      for(let i=-1.5;i<=1.5;i++)s.tint(old,.52).beam(at(i*3.34,-.29,12),at(i*3.34,-.37,15.6),.13,.014)
    }
  }
  mouth(1430.5,2.16,level(lower,lower.len-8.8),1,21,true)
  mouth(1556,-.92,level(west,15.2),1,7.4)
  mouth(1764,-1.4,level(east,east.len-22.4),-1,14.5)
  return s.done('concrete','Yerba Buena')
}
