const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({hasTouch:true,viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto('http://127.0.0.1:8642/#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape')
const audible=async()=>{
 const start=await p.evaluate(()=>music.currentTime)
 await p.waitForFunction(previous=>music.currentTime>previous+.1&&music.volume>0&&!music.paused,start,{timeout:5000})
}
await audible();await click('opts');await audible();await key('Escape')
await key('m');await audible();await p.waitForTimeout(300)
const session=await p.context().newCDPSession(p)
const send=(type,xs)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((x,id)=>({x,y:390,id}))})
await send('touchStart',[620,800]);await send('touchMove',[530,890]);await send('touchMove',[440,980]);await send('touchEnd',[])
const pinched=await p.evaluate(()=>q.atlas.view.zoom)
console.log('Pinch zoom',pinched)
assert(Math.abs(pinched-3)<.02)
assert(!(await p.isVisible('#pick')))
await p.emulateMedia({reducedMotion:'reduce'})
await key('0');await key('ArrowDown')
assert(await p.evaluate(()=>!q.atlas.moving&&q.atlas.view.zoom>3))
await key('g');await ready();await audible()
assert.equal(await p.evaluate(()=>q.playMode),'hooligan')
await p.keyboard.down('w');await p.waitForTimeout(700);await p.keyboard.up('w')
await key('Escape');await audible();await click('finish');await audible()
await click('exit');await audible()
await key('v');await key('m');assert(await p.evaluate(()=>music.paused))
await key('Escape');await key('v');await audible()
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

