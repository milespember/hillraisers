const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.GAME_URL||'http://127.0.0.1:8642/'
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']})
 const errors=[]
 const watch=p=>{
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 }
 const blocked=async(p,mobile=false)=>{
  await p.waitForSelector('#laptopNotice:visible',{timeout:3000})
  assert(await p.evaluate(()=>document.getElementById('gameShell').inert&&!document.getElementById('view').offsetWidth))
  assert.equal(await p.isVisible('#deviceHint'),mobile)
  assert.equal(await p.isVisible('#windowHint'),!mobile)
 }
 const shot=async(p,name)=>{
  await p.waitForTimeout(400)
  await p.screenshot({path:name+'.jpg',quality:91})
 }
 try{
  for(const [name,width,height,ua] of [
   ['phone',390,844,'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148'],
   ['tablet',1400,800,'Mozilla/5.0 (Linux; Android 14; Tablet) Chrome/120'],
   ['ipad',1366,768,'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15']
  ]){
   const p=await browser.newPage({viewport:{width,height},userAgent:ua,hasTouch:true})
   watch(p)
   await p.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5}))
   const requests=[]
   p.on('request',r=>requests.push(new URL(r.url()).pathname))
   await p.goto(url+'#inspect')
   await blocked(p,true)
   await p.keyboard.press('w')
   await shot(p,name)
   await p.setViewportSize({width:1536,height:900})
   await blocked(p,true)
   assert(await p.evaluate(()=>!window.scoot&&!window.q&&!window.studioTour))
   assert.deepEqual(requests.filter(s=>/\/(world|ground|sound|yards)\/|\/(main|intro)-|\.mp3|\.wav|title.png/.test(s)),[])
   console.log(name,'blocked before game assets loaded')
   await p.close()
  }
  const p=await browser.newPage({viewport:{width:900,height:640},screen:{width:1536,height:960},hasTouch:true,userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Touch) Chrome/128.0.0.0 Safari/537.36'})
  watch(p)
  const resize=(width,height)=>p.setViewportSize({width,height})
  const key=k=>p.keyboard.press(k)
  const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
  const radio=()=>p.waitForFunction(()=>!music.paused&&music.currentTime>.1&&music.volume>0&&q.mix.audio.state==='running',null,{timeout:6000})
  await p.addInitScript(()=>{localStorage.bay7_musicOn='0'})
  await p.goto(url+'#inspect')
  await blocked(p)
  await shot(p,'resize')
  for(const [w,h] of [[1023,600],[1024,575],[1024,683]]){
   await resize(w,h);await blocked(p)
   assert(await p.evaluate(()=>!window.scoot&&!window.studioTour))
  }
  await resize(1024,576);await ready()
  assert(!await p.isVisible('#laptopNotice'))
  await shot(p,'supported')
  await key('Escape')
  assert(await p.evaluate(()=>music.paused))
  await key('w');await key('Enter');await ready();await radio()
  console.log('First ride plays with saved menu pause')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>q.player.v>1)
  await resize(1024,683);await blocked(p)
  await p.keyboard.up('w')
  await p.waitForFunction(()=>q.mix.audio.state==='suspended'&&music.paused&&q.state.mode==='pausepanel',null,{timeout:4000})
  const stopped=await p.evaluate(()=>q.state.elapsed)
  for(const k of ['w','Escape','g','v','Enter'])await key(k)
  await shot(p,'paused')
  assert(await p.evaluate(t=>q.state.elapsed===t&&!q.keys.KeyW&&music.paused,stopped))
  await resize(1024,682);await radio()
  assert(await p.evaluate(t=>q.state.mode==='pausepanel'&&q.state.elapsed===t,stopped))
  await p.click('#resume');await radio()
  assert(await p.evaluate(()=>q.state.mode==='ride'&&!q.keys.KeyW))
  await key('v');await key('m');await key('Escape')
  assert(await p.evaluate(()=>music.paused))
  await key('Escape');await p.click('#reset');await ready()
  assert(await p.evaluate(()=>music.paused))
  await key('v');await radio()
  await key('Escape');await p.click('#leave')
  assert(await p.evaluate(()=>music.paused))
  await key('t');await key('Enter');await ready();await radio()
  assert(await p.evaluate(()=>q.playMode==='trial'))
  await key('Escape');await p.click('#leave');await key('g');await key('Enter');await ready();await radio()
  assert(await p.evaluate(()=>q.playMode==='hooligan'))
  await key('f');assert(await p.evaluate(()=>music.paused))
  await key('Escape');await p.click('#reset');await ready()
  assert(await p.evaluate(()=>music.paused))
  await key('f');await radio()
  assert.deepEqual(errors,[])
  console.log('Window thresholds, resizing, held keys, all ride modes, mute and independent music preferences passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
