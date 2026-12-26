// node tools/support-fit.mjs [--write] after changing the city or its grades.
// Run the bridge worker's actual layout choices against the roads below.
// Do not exclude non-ridable streets. Traffic still uses the freeways.
import { createServer } from 'vite'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const server = await createServer({configFile:false, appType:'custom',
  plugins:[{name:'graph-loader',transform(src,id){
    if (id.endsWith('/graph.ts')) return src.replace('document.baseURI','self.location.href')
  }}],
  server:{middlewareMode:true, ws:false, watch:null}, optimizeDeps:{noDiscovery:true}})
try {
  globalThis.self = {location:new URL('http://localhost/')}
  globalThis.fetch = async path => new Response(readFileSync('public'+new URL(path,self.location).pathname))
  const load = name => server.ssrLoadModule('/src/'+name+'.ts')
  const {Graph} = await load('core/graph')
  const {loadPacked} = await load('core/pack')
  const {cuts} = await load('core/cuts')
  const {TileData} = await load('core/tile')
  const {roads} = await load('features/bridges/roads')
  const {isWestLong,isEast} = await load('features/bridges/bay')
  const {KINDS} = await load('features/cars/kinds')
  const clearance = Math.max(4.2, Math.max(...KINDS.map(k=>k.high))+.55)
  const g = await Graph.load('http://localhost/world/graph.bin')
  const {a} = await loadPacked('/bridges/bridges.bin')
  const ways = g.edges.filter(e=>e.bridge && !e.tunnel && e.name!=='Golden Gate Bridge')
  for (const e of ways) e.ys ??= new Float32Array([e.ya,e.yb])
  const extra = {...a,ids:a.e_id}
  const opts = {lift:.14,pave:9,bay:new Set(ways.filter(w=>isWestLong(w)||w.id===15716).map(w=>w.id)),
    sky:new Set(ways.filter(isEast).map(w=>w.id))}
  const stations = new Map()
  roads(ways,extra,{...opts,survey(key,list){stations.set(key,list);return -1}})
  const grades = JSON.parse(readFileSync('tools/city-fit.json'))
  const tiles = new Map()
  const keyAt = (x,z)=>[Math.floor(x/256),Math.floor(z/256)].join('_')
  for (const list of stations.values()) for (const {q} of list.slice(0,1)) {
    for (const dx of [-48,48]) for (const dz of [-48,48]) {
      const id = keyAt(q.x+dx,q.z+dz), path = '/world/tiles/'+id+'.bin'
      if (tiles.has(id) || !existsSync('public'+path)) continue
      const data = await loadPacked(path)
      Object.assign(data.a,grades[id])
      tiles.set(id,new TileData(...id.split('_').map(Number),data))
    }
  }
  function clear({owner,q,under,thickness,lo,hi,piers,compact}) {
    const scale = Math.hypot(q.rx,q.rz), rx = q.rx/scale, rz = q.rz/scale
    function free(v,d,bottom,top,pad=.18) {
      const x = q.x+rx*v-rz*d, z = q.z+rz*v+rx*d
      for (const cut of cuts) {
        const s = cut.station(x,z), v = cut.side(x,z)
        if (s>cut.lo && s<cut.hi && v> -cut.left-pad && v<cut.right+pad &&
          top>cut.floor(s)-.1 && bottom<cut.floor(s)+clearance) return false
      }
      for (const id of g.around(x,z)) {
        const e = g.edges[id]
        if (id===owner || e.tunnel) continue
        const p = g.on(e,x,z)
        if (p.dist > (p.side<0?e.wl:e.wr)+pad || p.dist**2-p.side**2 > pad**2) continue
        const tile = tiles.get(keyAt(x,z))
        if (!e.bridge && !tile) continue
        const y = e.bridge ? g.level(e,p.s) : Math.max(tile.height(x,z),tile.pavement(x,z))
        if (top>y-.1 && bottom<y+clearance) return false
      }
      return true
    }
    const top = under-thickness
    for (const p of piers) {
      if (!free(p.offset,0,p.ground-1.6,top+.05,p.radius+.1)) return false
      if (owner<0 || compact) continue
      const flare = Math.min(thickness ? 1.5 : 2.8, (top-p.ground)*.4)
      for (let j=0;j<24;j++) {
        const a = Math.PI*j/12, v = p.offset+p.radius*(thickness?1.6:2.5)*Math.cos(a)
        if (!free(v,p.radius*1.08*Math.sin(a),top-flare,top+.05)) return false
      }
    }
    // Cover the whole cap including both leading edges. A diagonal
    // crossing can clip one corner and miss all the pillar centres.
    if (thickness) {
      const n = Math.ceil((hi-lo)/.24)
      for (let i=0;i<=n;i++) for (let j=-4;j<=4;j++)
        if (!free(lo+(hi-lo)*i/n,.95*j/4,top+.02,under+.02)) return false
    }
    return true
  }
  const fit = {}
  let retained = 0, adjusted = 0, omitted = 0
  for (const [key,list] of stations) {
    if (!list.length) continue
    const i = list.findIndex(clear)
    if (i!==0) fit[key] = i
    if (i<0) omitted++
    else {
      const {q,piers} = list[i], scale = Math.hypot(q.rx,q.rz)
      for (const p of piers) {
        const x = q.x + q.rx*p.offset/scale, z = q.z + q.rz*p.offset/scale
        const tile = tiles.get(keyAt(x,z))
        if (!tile) continue
        let low = tile.height(x,z)
        for (let k=0;k<12;k++) {
          const u = x+p.radius*Math.cos(k*Math.PI/6), v = z+p.radius*Math.sin(k*Math.PI/6)
          low = Math.min(low,tile.height(u,v))
        }
        if (low<p.ground-1.25) fit[['base',Math.round(x*10),Math.round(z*10)].join(',')] = Math.floor(low*100)/100
      }
      retained += list[i].piers.length
      if (i>0) adjusted++
    }
  }
  console.log({stations:stations.size,retained,adjusted,omitted,clearance})
  assert(retained>1400)
  const file = 'tools/support-fit.json'
  if (process.argv.includes('--write')) writeFileSync(file,JSON.stringify(fit,null,2)+'\n')
  else {
    assert.deepEqual(JSON.parse(readFileSync(file)),fit,'Regenerate support layout after city changes')
    const {posts,rails} = roads(ways,extra,opts)
    const stack = g.edges[8157]
    let frames = 0
    for (let i=0;i<posts.length;i+=5) {
      const [x,z,r,base,top] = posts.slice(i,i+5)
      assert(top>base,'Inverted pier')
      const p = g.on(stack,x,z)
      if (p.dist<10 && Math.abs(g.level(stack,p.s)-base)<.01) {
        assert(p.dist-r>=Math.min(stack.wl,stack.wr)-.01,'Portal leg enters I-280')
        frames++
      } else {
        const tile = tiles.get(keyAt(x,z))
        if (tile) assert(base-1.6<=tile.height(x,z),'Floating support at '+[x,z])
      }
    }
    assert.equal(posts.length/5,retained+frames,'Post collision count')
    // Recheck the reported ramp crossing against the actual collision table.
    const lane = g.edges[4795]
    for (let s=115;s<=135;s+=.25) {
      const {x,z} = g.along(lane,s), y = g.level(lane,s)
      for (let i=0;i<rails.length;i+=7) {
        const dx = rails[i+2]-rails[i], dz = rails[i+3]-rails[i+1]
        const u = x-rails[i], v = z-rails[i+1]
        const t = Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)))
        if ((u-t*dx)**2+(v-t*dz)**2>9) continue
        const h = rails[i+4]+(rails[i+5]-rails[i+4])*t
        assert(y>h+1.1 || y<h-rails[i+6],'Rail obstruction on I-280 at '+s)
      }
    }
  }
} finally {await server.close()}
