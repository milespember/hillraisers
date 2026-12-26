// Use a local production preview with GAME_URL and CHROME_PATH.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')

async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:['--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'#inspect',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
  await p.click('#startGame')
  await p.keyboard.press('Escape')
  await p.keyboard.press('w')
  await p.waitForSelector('#find',{state:'visible'})
  for(const [place,heading] of [['Van Ness & Grove','N'],['3rd & 18th','S']]){
   await p.fill('#find',place)
   await p.keyboard.press('Enter')
   assert((await p.textContent('#spotDesc')).endsWith('Facing '+heading),place)
  }
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>q.state.mode==='ride'&&!q.pending,null,{timeout:60000})
  const speeds=await p.evaluate(()=>{
   scoot.freeze=true
   const {player:p,police,cops,G}=q
   return [-10,0,10].map(height=>{
    const car=police.car.fresh(q.actor('cop',G.nextPatrol++))
    Object.assign(car,{x:p.x+12,z:p.z,y:q.ground(p.x+12,p.z),v:10,yaw:0,age:4,job:'tail',deck:null})
    cops.push(car)
    q.showActor(car)
    G.downed={eye:{x:car.x,y:car.y+height,z:car.z-2.9}}
    police.step(1/120)
    G.downed=null
    cops.pop()
    car.root.visible=false
    return car.v
   })
  })
  assert.deepEqual(speeds,[10,3,10])
  assert.deepEqual(errors,[])
  console.log('Street headings and police deck separation passed')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
