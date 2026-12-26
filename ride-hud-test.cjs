// Run against a local production build with GAME_URL and CHROME_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
;(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const errors=[]
for(const key of ['g','w','t']){
 const page=await browser.newPage({viewport:{width:1280,height:760}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,300))})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 await page.goto(base+'#inspect',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
 for(const k of ['Enter','Escape',key,'Enter']){await page.keyboard.press(k);await page.waitForTimeout(580)}
 await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending,null,{timeout:45000})
 await page.evaluate(()=>{scoot.freeze=true;q.G.view=0;q.G.started=true;q.G.pot=980;q.player.v=18;q.draw();q.hud()})
 for(const [width,height] of [[1280,760],[1024,576]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(500)
  const result=await page.evaluate(()=>{
   let bottom=0;const boxes=[]
   for(const name of ['pot','speed','boost']){
    const node=document.getElementById(name),box=node.getBoundingClientRect()
    if(box.width<1)continue
    if(box.top<bottom)throw Error('overlap '+name)
    boxes.push(name);bottom=box.bottom
   }
   if(bottom>document.getElementById('credit').getBoundingClientRect().top)throw Error('overlaps map credits')
   return {boxes,bar:document.getElementById('boostBar').style.transform,mode:q.playMode}
  })
  console.log(width,result)
  assert.deepEqual(result.boxes,key==='t'?['speed']:key==='g'?['pot','speed','boost']:['speed','boost'])
  if(key!=='t')assert.equal(result.bar,'scaleX(0.35)')
  assert.equal(result.mode,({g:'hooligan',w:'free',t:'trial'})[key])
 }
 if(key!=='t'){
  const active=await page.evaluate(()=>{
   q.race.boost(.1,true);q.hud()
   return document.getElementById('boostBar').style.transform
  })
  assert.equal(active,'scaleX(0.32)')
  const refill=await page.evaluate(()=>{
   q.race.boost(1,false);q.hud()
   const riding=[boostPct.textContent,boostSource.textContent]
   q.race.charge(.14,'Close pass');q.hud()
   return [...riding,boostPct.textContent,boostSource.textContent]
  })
  assert.deepEqual(refill,['38%','+ Riding','59%','+ Close pass'])
 }
 await page.close()
}
assert.deepEqual(errors,[])
console.log('errors',errors.slice(0,3))
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
