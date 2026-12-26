const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
const assert=require('node:assert/strict')
const gl=process.env.WEBGL==='1',name=gl?'webgl':'gpu'
p.on('console',m=>{
 if(m.type()==='warning'&&/CopyExternalImageToTexture|binding.*invalid|shader.*fail/i.test(m.text()))
  console.log('Graphics warning',m.text().slice(0,150))
})
// Check visible pixels during playback. A correctly advancing clock and
// camera are insufficient if only the street camera makes it to the screen.
async function checkBay(suffix){
 await p.waitForFunction(()=>window.q&&q.state.mode==='tour'&&q.tourTime>=1.6,null,{timeout:60000})
 // Sample the world beneath the title. The mark occupies the land and
 // park probes during this shot. opening-test checks the composite.
 const screen=await p.screenshot({path:'bay-'+name+suffix+'.png',style:'#titleStage{visibility:hidden!important}'})
 const stats=await p.evaluate(async data=>{
  const picture=new Image()
  picture.src='data:image/png;base64,'+data
  await picture.decode()
  const cv=document.createElement('canvas')
  cv.width=128;cv.height=80
  const g=cv.getContext('2d')
  g.drawImage(picture,0,0,128,80)
  const sample=(x,y,w,h)=>{
   const a=g.getImageData(x,y,w,h).data,mean=[0,0,0]
   for(let j=0;j<a.length;j+=4)for(let k=0;k<3;k++)mean[k]+=a[j+k]/(w*h)
   return mean.map(Math.round)
  }
  return {land:sample(43,33,31,13),bay:sample(88,26,11,11),park:sample(31,40,9,4),
   t:q.tourTime,alpha:q.film.alpha,gpu:!!q.ctx.renderer.backend.isWebGPUBackend}
 },screen.toString('base64'))
 console.log('Flight',suffix,stats)
 assert.equal(stats.alpha,1)
 assert(stats.bay[2]>stats.bay[0]+12,'Missing blue bay')
 assert(stats.land[0]>stats.bay[0]+30,'Missing city')
 assert(stats.park[1]>stats.park[2],'Missing park')
 if(gl)assert.equal(stats.gpu,false)
}
if(gl){
 // Hold up city startup to check the MP ident when loading outlasts it.
 await p.route('**/world/far.bin',async route=>{
  await new Promise(resolve=>setTimeout(resolve,5300));await route.continue()
 })
}
await p.goto(gameURL+(gl?'?q=low&webgl=1':'')+'#inspect',{waitUntil:'domcontentloaded'})
await click('startGame')
if(gl){
 await p.waitForFunction(()=>skipFilm.textContent.includes('Loading SF'),null,{timeout:12000})
 assert(await p.evaluate(()=>+mpArt.style.opacity>.95))
}
await checkBay('cold')
await p.waitForFunction(()=>q.tourTime>=6)
await shot('tilt-'+name)
await p.waitForFunction(()=>q.tourTime>10.4)
assert(await p.evaluate(()=>q.nearest(q.player).s.n==='Howard Street'&&!q.ctx.patrolGroups.flat().length))
await shot('howard-'+name)
await key('Escape')
await click('opts');await click('replay')
await checkBay('replay')
await key('m')
assert(await p.evaluate(()=>q.state.mode==='mapPanel'&&!q.film))
await key('Escape');await key('w');await key('Enter');await ready()
assert(await p.evaluate(()=>q.state.mode==='ride'&&q.ctx.renderer.getRenderTarget()===null))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

