const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8793/'
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:['--mute-audio','--autoplay-policy=document-user-activation-required']})
 try{
  for(const state of ['default','blocked','paused']){
   const pause=state==='paused'
   const page=await browser.newPage({viewport:{width:1280,height:760}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   // Hold the renderer back so a fast machine cannot mask a late music start.
   let release
   const gate=new Promise(resolve=>{release=resolve})
   await page.route('**/assets/main-*.js',async route=>{await gate;await route.abort()})
   if(pause)await page.addInitScript(()=>{localStorage.bay7_musicOn='0'})
   if(state==='blocked')await page.addInitScript(()=>{
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
     if(this.id==='music'&&!navigator.userActivation.hasBeenActive)
      return Promise.reject(new DOMException('Gesture required','NotAllowedError'))
     return play.call(this)
    }
   })
   await page.goto(base,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>window.studioTour&&music.src.endsWith('.mp3'))
   assert(await page.isVisible('#trackPlay'))
   if(!pause){
    await page.waitForFunction(()=>music.readyState>=2)
    if(state==='blocked')assert.equal(await page.getAttribute('#trackPlay','aria-label'),'Play music')
    await page.screenshot({path:'bay-fm-'+state+'.jpg'})
   }
   await page.click('#startGame')
   if(pause){
    assert(await page.evaluate(()=>music.paused))
    await page.keyboard.press('v')
   }
   await page.waitForFunction(()=>!music.paused&&music.currentTime>.15&&music.volume>0)
   assert(await page.evaluate(()=>!window.scoot&&!music.error))
   await page.keyboard.press('v')
   assert(await page.evaluate(()=>music.paused))
   assert.deepEqual(errors,[])
   console.log(state,pause?'Saved pause and keyboard resume passed':'Playback before city load passed')
   await page.close()
   release()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
