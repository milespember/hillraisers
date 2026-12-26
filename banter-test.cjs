const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const bank=require('./src/airwaves.json')
const url=process.env.GAME_URL||'http://127.0.0.1:8642/'
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const ready=()=>page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
  // Delay one original bank without delaying newer recordings by Ace.
  let release
  const waiting=new Promise(done=>{release=done})
  await page.route('**/bay/crew/2.wav',async route=>{await waiting;await route.continue()})
  await page.goto(url+'#inspect')
  await ready();await page.click('#startGame')
  await page.keyboard.press('Escape');await page.keyboard.press('g');await page.keyboard.press('Enter');await ready()
  await page.waitForFunction(()=>q.radio.played>0)
  await page.evaluate(()=>{
   scoot.freeze=true
   window.r=q.radio;r.reset(true)
   window.drawCard=()=>r.draw(q.life.ride,q.state.elapsed,false)
   window.pick=(key,line)=>{
    for(let i=0;i<15;i++){
     const c=r.take(key)
     if(c.id===3&&c.line===line)return c
    }
    throw Error('Missing '+key+' '+line)
   }
   r.cue('clear','',pick('free',22));drawCard()
  })
  // Run the radio clock in real time, holding road traffic out of this test.
  const heard=await page.evaluate(async()=>{
   const audio=q.mix.audio
   const begins=audio.currentTime
   let old=begins
   const heard=[]
   while(audio.currentTime-begins<12&&r.active){
    const now=audio.currentTime
    r.tick(now-old);old=now;drawCard()
    const c=r.last
    if(c&&r.talking&&c.onAir&&now>c.onAir&&heard.at(-1)?.name!==c.name){
     heard.push({name:c.name,id:c.id,line:c.line,text:document.getElementById('words').textContent,
      speaker:document.getElementById('caller').textContent,from:c.onAir,to:c.offAir})
    }
    if(heard.length===3&&now>c.onAir+.28)break
    await new Promise(resolve=>setTimeout(resolve,25))
   }
   return heard
  })
  assert.deepEqual(heard.map(row=>row.name),['clear','free','lastYear'])
  assert.deepEqual(heard.map(row=>row.speaker),['DISPATCH','MARZ','ACE'])
  heard.forEach(({id,line,text,from,to},i)=>{
   const clip=bank[id][line]
   assert.equal(text,clip[2]);assert(Math.abs(to-from-clip[1])<.002)
   if(i)assert(from>=heard[i-1].to)
  })
  console.log('Three distinct voices',heard.map(x=>x.text))
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'comeback.jpg',quality:90})
  // A newer call may cancel an unsaid reply but the current line plays out.
  await page.evaluate(()=>{
   const audio=q.mix.audio
   let last=audio.currentTime
   window.clock=setInterval(()=>{
    const now=audio.currentTime
    r.tick(now-last);last=now;drawCard()
   },25)
   r.play(pick('quiet',38),true)
  })
  const nearEnd=key=>page.waitForFunction(key=>r.last?.name===key&&r.talking&&r.last.offAir-q.mix.audio.currentTime<.65,key)
  await nearEnd('quiet')
  await page.evaluate(()=>r.cue('cut'))
  await page.waitForFunction(()=>r.last?.name==='cut'&&r.talking)
  assert.deepEqual(await page.evaluate(()=>r.recent.slice(0,2).map(c=>c.name)),['cut','quiet'])
  await page.evaluate(()=>r.play(pick('quiet',38),true))
  await nearEnd('innocent')
  await page.evaluate(()=>r.cue('crossing'))
  await nearEnd('crossing')
  const data=await page.evaluate(()=>{
   const urgent=r.recent.slice(0,3).map(c=>c.name)
   const deck=[]
   for(let i=0;i<21;i++){
    const {id,line}=r.take('cops')
    deck.push(id+','+line)
   }
   r.cue('third');drawCard()
   return {urgent,deck}
  })
  assert.deepEqual(data.urgent,['crossing','innocent','quiet'])
  for(let n=0;n<21;n+=7){
   assert.equal(new Set(data.deck.slice(n,n+7)).size,7)
   if(n)assert.notEqual(data.deck[n-1],data.deck[n])
  }
  await page.waitForFunction(()=>r.talking&&r.last?.onAir&&r.last.name==='third')
  await page.evaluate(()=>{
   r.cue('scoutAce','Market Street · Rejoining soon','sweep')
   drawCard()
  })
  await page.waitForFunction(()=>r.last?.name==='scoutAce'&&r.last.loading)
  await page.waitForTimeout(1330)
  release()
  await page.waitForFunction(()=>r.last?.name==='scoutAce'&&r.talking,null,{timeout:5000})
  assert.equal(await page.textContent('#words'),'I’ll take the other street.')
  assert.equal(await page.textContent('#airDetail'),'Market Street · Rejoining soon')
  const firstEnd=await page.evaluate(()=>r.last.offAir)
  await page.waitForTimeout(740)
  assert(await page.evaluate(()=>r.last.name==='scoutAce'&&r.talking))
  await page.waitForTimeout(1240)
  await page.waitForFunction(()=>r.last?.name==='sweep'&&r.talking)
  assert(await page.evaluate(t=>r.last.onAir>=t,firstEnd))
  assert.equal(await page.textContent('#words'),'I’ll ride sweep.')
  const hint=key=>page.evaluate(key=>{
   // Isolate each caption sample from the playback timing test above.
   clearInterval(clock);r.stop();r.dismiss();r.cue(key);drawCard()
   return [...document.querySelectorAll('#words kbd')].map(el=>el.textContent)
  },key)
  assert.deepEqual(await hint('scoutMarz'),[])
  assert.deepEqual(await hint('oneWheel'),[])
  assert.deepEqual(await hint('startKeys'),[])
  assert.doesNotMatch(await page.textContent('#words'),/arrow|accelerate|steer/i)
  assert.deepEqual(await hint('gap'),[])
  const gap=await page.textContent('#words')
  await page.waitForFunction(()=>r.talking&&r.last.name==='gap')
  await page.waitForTimeout(320)
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'regroup.jpg',quality:91})
  await page.evaluate(()=>q.callCrew(0))
  assert((await page.textContent('#transcript p:first-child')).includes(gap))
  assert.equal(await page.textContent('#transcript p:nth-child(6) small'),'Market Street · Rejoining soon')
  console.log('Late decode, matching captions, separate directions and keycaps passed')
  assert.deepEqual(errors,[])
  console.log('Priority override, cancelled reply, full rotations and recorded backup call passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
