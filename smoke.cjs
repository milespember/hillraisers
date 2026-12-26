const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1536,height:960}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});
await p.goto('http://127.0.0.1:8642/');await p.locator('#start:enabled').waitFor({timeout:45000});await p.click('#startGame');await p.click('#skipFilm');await p.click('#hooligan');await p.click('#crewHere');await p.waitForTimeout(2400);
await p.keyboard.down('w');await p.keyboard.down('Space');
await p.waitForFunction(()=>!balanceMeter.hidden&&balanceMeter.dataset.zone==='sweet')
await p.keyboard.up('Space')
await p.screenshot({path:'live.jpg',quality:94})
const until=Date.now()+4500
while(Date.now()<until){
 const cue=await p.evaluate(()=>balanceMeter.hidden?'down':balanceMeter.dataset.zone)
 if(cue==='low')await p.keyboard.down('Space')
 else await p.keyboard.up('Space')
 if(cue==='danger')await p.keyboard.press('x',{delay:115})
 if(await p.evaluate(()=>liftStatus.textContent.includes('+200')))break
 await p.waitForTimeout(80)
}
await p.keyboard.up('Space');await p.keyboard.up('w')
if(!await p.evaluate(()=>liftStatus.textContent.includes('+200')))throw Error('Missed wheelie gate')
console.log(await p.evaluate(()=>[scoot.ready,scoot.error,scoot.ctx.quality,scoot.ctx.traffic.cars.length,document.querySelector('#rep').innerText,document.querySelector('#mph').innerText]))
await p.keyboard.press('c');await p.waitForTimeout(500);await p.screenshot({path:'liveCockpit.jpg'});await p.keyboard.press('m');await p.fill('#find','Powell & Market');await p.keyboard.press('Enter');await p.click('#railLayer');await p.click('#rideHere');await p.keyboard.press('m');await p.locator('#clear:visible').waitFor();await p.click('#clear');await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.click('#leave');console.log('menu',await p.locator('#home').isVisible(),'external',external,'errors',errors.slice(0,5));
}finally{await b.close()}
})().catch(e=>{console.log(e.message);process.exitCode=1})
