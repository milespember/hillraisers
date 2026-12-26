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
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');
const song=()=>p.evaluate(()=>[music.currentTime,music.paused,music.volume,music.src.split('/').at(-1)])
await p.waitForFunction(()=>music.currentTime>.1&&!music.paused)
const first=await song();await key('m');await shot('cityHome')
assert.equal(await p.isVisible('#pick'),false)
assert((await song())[0]>first[0])
const settle=async()=>p.waitForFunction(()=>!q.atlas.moving)
const marks=await p.evaluate(()=>q.numbered.map(m=>m.i));console.log('City markers',marks);assert.equal(new Set(marks).size,18)
const map=await p.locator('#map').boundingBox()
const at=()=>p.evaluate(()=>{const {xx,yy,k}=q.projection,{x,z}=q.atlas.view;return [x+(315-xx)/k,z+(375-yy)/k]})
const before=await at()
await p.mouse.move(map.x+210,map.y+250)
await p.mouse.wheel(0,-350)
await p.waitForFunction(()=>q.atlas.view.zoom>1.1)
await settle()
const after=await at()
assert(Math.hypot(before[0]-after[0],before[1]-after[1])<1)
await p.mouse.down();await p.mouse.move(map.x+392,map.y+330,{steps:8});await p.mouse.up()
assert(await p.evaluate(()=>pick.hidden&&q.atlas.view.zoom>1.1))
await key('0');await settle()
await click('mapKey');await key('Escape');assert(await p.isVisible('#mapPanel'))
const marker=await p.evaluate(()=>q.numbered.find(m=>m.i===2))
await p.mouse.click(map.x+marker.x/1.5,map.y+marker.y/1.5)
await settle()
assert.equal(await p.textContent('#spotName'),'Bay Bridge')
await click('dismissPick');await settle()
await key('ArrowDown');await shot('cityPick')
assert.equal(await p.textContent('#spotName'),'Embarcadero')
await key('ArrowDown');await p.waitForTimeout(400)
assert.equal(await p.textContent('#spotName'),'Nob Hill')
await click('dismissPick');await p.waitForTimeout(380)
await click('mapSky');await p.click('#quickTime [aria-label=Sunset]');assert.equal(await p.textContent('#mapSky'),'Sunset')
await click('trialTab');await key('ArrowRight');await shot('cityRace')
await click('scores');assert(await p.isVisible('#mapTimes'));await key('Escape');await click('freeTab');await p.waitForTimeout(390)
await key('/');await p.keyboard.type('powell');await shot('citySearch')
await key('Escape')
await p.click('#startList button:nth-child(5)')
await p.waitForTimeout(330)
await key('Enter');await ready()
assert.equal(await p.evaluate(()=>q.state.mode),'ride')
await key('Escape');await click('see');await shot('cityRide')
const prev=await song()
await key(']');await p.waitForFunction(()=>music.currentTime>.05&&!music.paused)
assert.notEqual((await song())[3],prev[3])
await key('v');await key('Escape');assert((await song())[1]);await key('v')
await click('see');await p.fill('#find','California & Powell');await key('Enter')
await shot('cityGPS');await key('Enter');assert(await p.evaluate(()=>q.pin&&q.state.mode==='ride'))
await key('m');await click('clear');await key('Escape')
await key('Escape');await click('leave');await key('m')
for(const [width,height] of [[1024,600],[1440,900],[1920,1080],[1152,768],[1280,576]]){
 await p.setViewportSize({width,height})
 await p.click('#startList button:nth-child(3)');await shot('city'+width)
 const fits=await p.evaluate(()=>Array.from(document.querySelectorAll('#pick,#rideActions button,#mapTools,#mapRail')).filter(x=>x.offsetWidth).every(el=>{
  const b=el.getBoundingClientRect();return b.x>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1
 }))
 console.log(width,'fits',fits);assert(fits)
}
console.log('Music',first,await song())
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

