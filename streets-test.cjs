const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1512,height:960}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto('http://127.0.0.1:8642/?q=high#inspect');
const assert=require('node:assert/strict'), label=process.argv[2]||'after'
await ready()
await click('startGame');await key('Escape');await key('w');await key('Enter');await ready()
console.log('initial',await p.evaluate(()=>[q.player.x,q.player.z,q.player.yaw,q.ctx.quality,q.ctx.canvas.width,scoot.features.find(f=>f.name==='ground').stats]))
await p.waitForTimeout(750);await shot(label+'Ferry')

const result=[]
for(const [name,idx] of [['Broadway',-1],['Market',13],['Haight',11],['Powell',7]]){
 await p.evaluate(idx=>{
   if(idx<0){
    const n=q.nodes.find(a=>a.x>3520&&a.links?.some(s=>s.n==='The Embarcadero')&&a.links.some(s=>s.n.includes('Broadway')))
    const a=q.nearest({x:n.x+20,z:n.z+28,deck:null}),s=a.s
    const d=(a.x-s.x)*s.dx+(a.z-s.z)*s.dz
    q.place(q.on(s,d,1.45))
   }else q.place(q.starts[idx][1])
 },idx)
 await ready()
 await p.waitForTimeout(1150)
 await shot(label+name)
 const row=await p.evaluate(()=>{
  const {x,z,yaw}=q.player, a=q.ctx.world.slot(x,z)?.data?.a||{}
  return [q.nearest(q.player).s.n, +x.toFixed(1),+z.toFixed(1),+yaw.toFixed(2), a.gm0?.length||0,a.yf?.length||0,scoot.features.find(f=>f.name==='ground').stats.full]
 })
 result.push(row);console.log(name,row)
}
if(label!=='before'){
 assert(result.every(row=>row[4]>0), 'Street markings missing from active tiles')
 assert(result[2][5]>0, 'Haight fences missing')
 assert(await p.evaluate(()=>q.ctx.unseen.on&&scoot.error===0))
}
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
