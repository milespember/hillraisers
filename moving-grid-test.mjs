// Match the moving part of World.collide: even a late hit changes the
// position for the next member of the Set, and possibly the next pass.
import assert from 'node:assert/strict'
import {MovingGrid} from './src/core/movingGrid.ts'

const grid=new MovingGrid(),bodies=new Set()
let seed=7
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const range=()=>400*random()-200
for(let i=0;i<260;i++)bodies.add({x:range(),z:range(),r:.25+random()*1.25,kind:'car'})
const rail={x:1e7,z:1e7,r:1.5,kind:'rail'}
bodies.add(rail)
let hits=0,skipped=0
for(let tick=0;tick<500;tick++){
 for(const o of bodies){o.x+=random()-.5;o.z+=random()-.5}
 rail.x=range();rail.z=range()
 if(tick%8===0)bodies.delete(rail)
 else bodies.add(rail)
 grid.begin(bodies)
 for(let i=0;i<25;i++){
  const x=i<2?rail.x:range(),z=i<2?rail.z:range(),r=i===0?1.5:random()*1.8
  const actual=[...bodies].some(o=>Math.hypot(x-o.x,z-o.z)<r+o.r)
  const possible=grid.mayHit(x,z,r)
  if(actual)hits++
  if(!possible)skipped++
  assert(!actual||possible,'grid lost a contact')
 }
 grid.end()
 assert(grid.mayHit(0,0,.345),'outside the snapshot always scan')
}
assert(hits>500&&skipped>5000)
console.log({hits,skipped})

// Cell edges, negative coordinates, changing radius and oversized probes.
for(const x of [-512,-2,0,2,512]){
 rail.x=x-1;rail.z=-2;rail.r=1.1
 bodies.add(rail)
 grid.begin(bodies)
 assert(grid.mayHit(x+1.5,-2,1.5))
 assert(grid.mayHit(123,45,3))
 grid.end()
}
rail.r=Infinity
grid.begin(bodies)
assert(grid.mayHit(100,100,.2))
grid.end()
