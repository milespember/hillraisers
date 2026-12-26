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
await p.waitForFunction(()=>document.querySelector('#cover img').naturalWidth&&document.querySelector('#markSF').style.opacity==='1')
await p.waitForTimeout(925)
const layout=async(name,ids)=>{
 const result=await p.evaluate(ids=>ids.map(id=>{
  const el=document.getElementById(id),r=el.getBoundingClientRect()
  return [id,r.x,r.y,r.right,r.bottom,r.width>0&&r.height>0&&r.x>=-.5&&r.right<=innerWidth+.5&&r.y>=-.5&&r.bottom<=innerHeight+.5]
 }),ids)
 console.log(name,JSON.stringify(result))
 await shot(name)
 assert(result.every(x=>x.at(-1)),name+' is cropped')
}
for(const [width,height,name] of [[1280,800,'start'],[1680,720,'wide'],[1152,768,'laptop'],[1024,576,'short'],[1024,682,'minimum']]){
 await p.setViewportSize({width,height})
 await layout(name,['gameMark','titleCopy','startGame','titleScale'])
}
await p.setViewportSize({width:1280,height:800})
await key('Enter')
await p.waitForFunction(()=>+document.getElementById('mpPresents').style.opacity>.92)
await shot('presents')
await p.waitForFunction(()=>q.state.mode==='tour'&&q.tourTime>2.9&&(scoot.freeze=true),null,{timeout:30000})
await layout('reveal',['gameMark','titleCopy','trackPlay','skipFilm'])
await p.setViewportSize({width:390,height:844})
await p.waitForSelector('#laptopNotice:visible')
const stopped=await p.evaluate(()=>{scoot.freeze=false;return q.tourTime})
await shot('narrowFlight')
assert(await p.evaluate(t=>q.tourTime===t&&music.paused,stopped))
await p.setViewportSize({width:1024,height:576})
await p.waitForFunction(()=>q.tourTime>3.55&&(scoot.freeze=true))
await layout('minimumReveal',['gameMark','titleCopy','trackPlay','skipFilm'])
await p.evaluate(()=>scoot.freeze=false)
await key('Escape')
await p.waitForFunction(()=>q.state.mode==='home'&&document.getElementById('studio').hidden)
await p.setViewportSize({width:1280,height:800})
await layout('skipToMenu',['gameMark','rideModes'])
assert(await p.evaluate(()=>document.querySelector('#menuTitle #gameMark')!==null))
await p.emulateMedia({reducedMotion:'reduce'})
await p.reload()
await ready()
assert(await p.evaluate(()=>getComputedStyle(document.getElementById('markHill')).transform==='none'&&!document.getElementById('cover').getAnimations({subtree:true}).length))
await key('Escape')
assert(await p.evaluate(()=>document.getElementById('studio').hidden&&!document.getElementById('home').inert&&document.getElementById('markSF').style.opacity==='1'))
console.log('errors',errors,'external',external)
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
