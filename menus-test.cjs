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
await key('Enter')
await key('Escape')
await p.waitForFunction(()=>q.state.mode==='home'&&!document.getElementById('home').inert)
const snap=async id=>{await p.waitForTimeout(290);await shot(id);console.log(id,await p.evaluate(()=>[q.state.mode,document.body.dataset.view]))}
const resize=async(w,h)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(180)}
const inside=async(...ids)=>{
 const bad=await p.evaluate(ids=>ids.filter(sel=>{
  const el=document.querySelector(sel),b=el.getBoundingClientRect()
  return !b.width||b.left<-.5||b.top<-.5||b.bottom>innerHeight+.5||b.right>innerWidth+.5
 }),ids)
 assert.deepEqual(bad,[])
}
const clear=async()=>assert(await p.evaluate(()=>{
 const bar=document.querySelector('#back').getBoundingClientRect(),first=document.querySelector('.commands').getBoundingClientRect()
 return bar.bottom<first.top && !!document.elementFromPoint(bar.x+bar.width/2,bar.y+bar.height/2)?.closest("#back")
}))
await snap('menu')
assert.deepEqual(await p.locator('#rideModes button').evaluateAll(buttons=>buttons.map(b=>b.id)),['hooligan','start','raceBtn'])
const active=()=>p.locator('#rideModes .active').getAttribute('id')
assert.equal(await active(),'hooligan')
await key('ArrowUp');assert.equal(await active(),'raceBtn')
await key('ArrowDown');assert.equal(await active(),'hooligan')
await key('Enter')
await p.locator('#pickerMode').waitFor({state:'visible'})
assert.equal(await p.locator('#pickerMode').textContent(),'Hooligan Mode')
await key('Escape')
for(const [w,h,id] of [[1366,768,'laptop'],[1024,576,'short'],[1152,768,'tall']]){
 await resize(w,h)
 await snap(id)
 await inside('#menuTitle','#rideModes','.duo','#guide','#opts')
}
await resize(1280,800)
await p.focus('#start')
await key('ArrowDown');await key('ArrowRight');await snap('selected')
assert(await p.evaluate(()=>document.getElementById('raceBtn').classList.contains('active')&&document.activeElement===document.body))
await click('opts');await snap('settings')
await inside('#muteAll','#done','#replay')
await click('muteAll')
assert.equal(await p.getAttribute('#muteAll','aria-pressed'),'true')
await click('muteAll')
await p.click('#fogMode [data-index="1"]')
await p.click('#fogMode [data-index="0"]')
await resize(1024,576);await snap('minSettings');await inside('#muteAll','#replay','#done');await click('done')
await resize(1280,800)
await click('guide');await snap('controls');await clear()
assert.equal(await p.locator('#ridingTips').count(),0)
const controls=await p.locator('#instructions .commands>div>div').allTextContents()
for(const line of ['Mouse drag Look around in chase or wide','[ Previous track','] Next track'])assert(controls.includes(line))
await resize(1024,640);await snap('shortControls');await clear()
await resize(1024,576);await snap('minControls');await clear()
await click('back');await resize(1280,800)
await key('t');await snap('trials')
assert.equal(await p.textContent('#spotName'),'Dune Hopper')
assert(await p.evaluate(()=>trialList.firstElementChild.matches('.active[aria-pressed=true]')))
await key('ArrowDown');assert.equal(await p.textContent('#spotName'),'Golden Gate Rush')
await key('ArrowUp');assert.equal(await p.textContent('#spotName'),'Dune Hopper')
await key('Enter');await ready()
// Freeze rendering time and step the real simulation just like the bridge pilot.
// This lets screenshots and slow frames take any amount of wall time.
const launched=await p.evaluate(()=>{
 scoot.freeze=true
 return [q.state.mode,q.tt?.course.name,q.tt?.count,document.activeElement.id]
})
console.log('Launch',launched)
assert.equal(launched[0],'ride')
assert.equal(launched[1],'Dune Hopper')
const count=async n=>{
 const shown=await p.evaluate(n=>{
  for(let i=0;i<120&&q.tt.count>n;i++)q.frame(1/30,()=>{},true)
  return [document.getElementById('startNumber').textContent,q.tt.count]
 },n)
 console.log('Start lights',shown)
 assert.equal(shown[0],n?String(Math.ceil(n)):'GO')
}
await count(2.8);await snap('count')
await count(1.8)
await key('Escape')
const before=await p.evaluate(()=>q.tt.count)
await p.evaluate(()=>q.frame(.1,()=>{},true))
assert.equal(await p.evaluate(()=>q.tt.count),before)
await key('Enter')
await count(.83);await shot('one')
await count(0);await snap('go');await p.evaluate(()=>scoot.freeze=false)
await p.waitForFunction(()=>document.getElementById('countdown').hidden)
await snap('ride')
await key('Escape');await snap('pause')
await key('ArrowDown');assert(await p.evaluate(()=>document.activeElement.id==='resume'))
await resize(1024,600);await snap('smallPause');await resize(1280,800)
await click('leave')
await key('w');await key('Enter');await ready();await snap('free')
await key('Escape');await click('leave')
await key('g');await key('Enter');await ready();await snap('crew')
await p.keyboard.down('w');await p.waitForTimeout(1000);await p.keyboard.up('w')
await key('Escape');await snap('pauseCrew')
await click('finish');await snap('recap')
await click('exit')
await key('m');await snap('atlas')
await key('Escape')
await p.emulateMedia({reducedMotion:'reduce'})
await key('ArrowDown');await click('guide')
assert.equal(await p.evaluate(()=>document.querySelector('#instructions').getAnimations({subtree:true}).filter(a=>a.animationName).length),0)
await key('Escape')
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
