// Run with Node 24 after vite build. Decode the shipped files with the actual
// game reader and compare every original array and both per-tile tables.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import assert from 'node:assert/strict'
import { marks, yards, fitTable } from './squeeze.mjs'
import { lighting } from '../src/rideOptions.js'
import { wheelTravel } from '../src/features/cars/contact.ts'
import { unpack } from '../src/core/unpack.ts'

const source = 'public', build = process.argv[2] ?? 'dist'
const fit=fitTable()
const audit=JSON.parse(readFileSync('city-audit.json'))
assert.equal(audit.revision,JSON.parse(readFileSync('city.lock.json')).revision,'Run city:fit for this revision')
const pedestrian=audit.footbridges
const walks=JSON.parse(readFileSync('tools/footbridge-fit.json'))
assert(pedestrian&&pedestrian.pavementSamples>0&&pedestrian.kept>0,'Missing footbridge measurements. Run city:fit')
assert.equal(new Set(walks.omit).size,pedestrian.spans-pedestrian.kept)
assert.equal(walks.omit.length,pedestrian.low.length+pedestrian.linked.length)
assert.equal(Object.values(walks.posts).flat().length,pedestrian.posts.length)
assert(pedestrian.minimumKept===null||pedestrian.minimumKept>=pedestrian.clearance,'Footbridge headroom regression')
const paints = marks(join(source,'ground/marks.bin'))
const gardens = yards(join(source,'yards/yards.bin'))
const totals = { tiles:0, streetRecords:0, gardenTiles:0, fences:0, gardenTrees:0, gardens:0 }
const view = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const match = (a,b,name) => assert(a && b && view(a).equals(view(b)), 'Changed or missing data: ' + name)
const walk = d => readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)])
// Serve the decoder local files, even with no server running.
globalThis.fetch = async path => new Response(readFileSync(path))
for(const file of walk(source)){
  const rel = relative(source,file), dest = join(build,rel)
  if (rel==='ground/marks.bin' || rel==='yards/yards.bin') continue
  const tile = rel.startsWith('world/tiles/')
  const raw = readFileSync(file), baked = readFileSync(dest)
  if (!tile && raw.equals(baked)) continue
  assert(rel.endsWith('.bin'), 'Unexpected change: '+rel)
  const before = await unpack(file), out = await unpack(dest)
  const expected = {...before.a}
  if (tile) {
    const key = rel.split('/').pop().slice(0,-4)
    assert.equal(out.meta.marks, 1, 'Missing city tile pack step: ' + rel)
    before.meta.marks = 1
    const rows = {...paints.get(key),...gardens.get(key),...fit(key)}
    for(const [name,[,bytes]] of Object.entries(rows)) expected[name] = bytes
    paints.delete(key)
    if(gardens.delete(key)) totals.gardenTiles++
    totals.tiles++
    totals.streetRecords += (out.a.gm0?.length ?? 0)/2
    totals.fences += out.a.yh?.length ?? 0
    totals.gardenTrees += out.a.yk?.length ?? 0
    totals.gardens += out.a.yn?.[0] ?? 0
  }
  assert(JSON.stringify(out.meta) === JSON.stringify(before.meta), rel + " metadata")
  assert.deepEqual(Object.keys(out.a).sort(),Object.keys(expected).sort(),rel)
  for(const [k,v] of Object.entries(expected)) match(v,out.a[k],rel+' '+k)
}
assert.equal(paints.size+gardens.size,0,'City records without matching tiles')
assert.equal(totals.tiles,audit.tiles)
assert(totals.streetRecords && totals.gardens)
console.log('Verified production city',totals)

// Check packaged media as well as the compressed city. A missing neighbourhood
// recording can otherwise go unnoticed until the player reaches that street.
for (const dir of ['sound','bay/crew']) {
 for(const file of readdirSync(join(source,dir))){
  if(!/\.(wav|m4a|ogg|mp3|json)$/.test(file))continue
  const rel=join(dir,file)
  assert(readFileSync(join(source,rel)).equals(readFileSync(join(build,rel))),rel+' differs from source')
 }
}
for(const name of ['bay/dirtbike.png','bay/dirtbike.svg']){
 assert(readFileSync(join(source,name)).equals(readFileSync(join(build,name))),name)
 assert(readFileSync(join(build,'index.html'),'utf8').includes('href="'+name+'?'),name+' is not linked')
}
for(const name of ['bay/ride.wav','bay/rev.wav','bay/ident.wav',...lighting.map(([,hour])=>'bay/light/'+hour+'.jpg')]){
 assert(readFileSync(join(source,name)).equals(readFileSync(join(build,name))),name)
}
console.log('Verified city audio, opening sounds, lighting previews, crew recordings and dirt bike icons')

// Replay the diagonally opposed wheel loads recorded at Noriega Street.
const van=JSON.parse(readFileSync('src/features/cars/sizes.json')).find(k=>k.id==='van')
const spring=new Float32Array(4),road=(x,z)=>x*z>0?.138:-.162
const stance=(height,live)=>wheelTravel(spring,0,van,0,0,0,[0,0,0,1],0,height,live)
const raise=stance(road,true)
assert(raise>=0&&raise<=.035)
for(const [i,h] of [.138,-.162,-.162,.138].entries())
 assert(Math.abs(raise+spring[i]-h)<.001,'Noriega contact at wheel '+i)
assert.equal(stance(road,false),0)
assert(spring.every(h=>Math.abs(h)<.091))
assert.equal(stance(()=>0,true),0)
assert(spring.every(h=>h===0))
console.log('Verified traffic suspension and parking travel limits')
