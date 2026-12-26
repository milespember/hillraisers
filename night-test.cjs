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
await ready()
const ambient=enabled=>p.waitForFunction(on=>scoot.sound?.cost().silent===!on,enabled,{timeout:15000})
const cue=beat=>p.waitForFunction(beat=>q.state.mode==='tour'&&demoScore.dataset.beat===beat&&(beat!=='rally'||q.film.demo.speaking),beat,{timeout:40000})
const chosen=async(name,hour)=>{
 assert(await p.evaluate(([name,hour])=>mapSky.textContent===name&&
  document.querySelector('#sky [aria-checked=true]').getAttribute('aria-label')===name&&
  Math.abs(q.ctx.hour-hour)<1e-6&&(hour!==22||q.ctx.night>.9),[name,hour]),name)
}
await ambient(false)
assert(await p.evaluate(()=>titleRev.paused&&titleCopy.textContent.includes('Front wheel up')))
await click('startGame')
await p.waitForTimeout(710);assert(await p.evaluate(()=>titleRev.paused&&titleRev.currentTime===0))
await ambient(false)
await p.waitForFunction(()=>q.state.mode==='tour'&&titleRev.currentTime>1.7&&!titleRev.paused)
await ambient(false)
await key('Escape')
assert(await p.evaluate(()=>titleRev.paused))
await click('start');await click('mapSky')
await p.waitForFunction(()=>[...quickTime.querySelectorAll('img')].every(img=>img.naturalWidth>0))
await shot('clock')
assert.equal(await p.locator('#quickTime button').count(),5)
await key('ArrowRight')
assert.equal(await p.evaluate(()=>document.activeElement.ariaLabel),'Sunset')
await key('Escape')
await chosen('Afternoon',16.5)
await click('mapSky')
await p.click('#quickTime [aria-label=Night]')
await chosen('Night',22)
await key('Escape');await click('opts')
assert.equal(await p.locator('#settings select').count(),0)
await shot('nightTime')
await click('done')
await key('m')
await p.waitForSelector('#mapSky:visible')
await click('mapSky')
await p.click('#quickTime [aria-label=Morning]')
await chosen('Morning',7.5)
await p.click('#mapLight button:first-child')
await chosen('Night',22)
await key('Escape')
await p.reload()
await ready()
await chosen('Afternoon',16.5)
await key('Escape');await click('opts');await p.click('#sky [aria-label=Night]')
await chosen('Night',22)
console.log('Picker, session reset and night verified')
await click('replay')
await cue('rally')
await ambient(false)
await key('1');assert(await p.evaluate(()=>q.state.mode==='tour'))
await key('g');await click('crewHere');await ready();await ambient(true)
await key('1');assert(await p.evaluate(()=>q.life.ride.order==='pack'))
await chosen('Night',22)
await p.waitForTimeout(500)
await shot('nightRide')
await key('Escape');await ambient(false)
await click('rideSettings')
await p.focus('#sky [aria-checked=true]');await key('ArrowLeft')
await chosen('Sunset',18.8)
await click('done');await click('resume')
await ambient(true)
await chosen('Sunset',18.8)
await key('Escape');await click('leave')
await click('opts');await click('replay')
await cue('wheel')
await ambient(false)
await key('2')
assert(await p.evaluate(()=>q.state.mode==='tour'))
await key('g');await click('crewHere');await ready();await ambient(true)
await chosen('Sunset',18.8)
await shot('rideFromIntro')
await key('Escape');await click('reset');await ready()
assert(await p.evaluate(()=>q.life.ride.order==='flow'),'intro command leaked into restart')
await key('Escape');await click('leave');await click('opts');await click('muteAll');await click('replay')
await p.waitForFunction(()=>q.state.mode==='tour'&&q.tourTime>.4)
assert(await p.evaluate(()=>titleRev.volume===0&&scoot.sound.cost().silent))
await key('Escape')
assert.deepEqual(errors,[]);assert.equal(external.size,0)
console.log('Title rev, mute, live regroup and ride-only ambience verified')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
