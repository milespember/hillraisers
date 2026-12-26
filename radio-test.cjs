const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1536,height:960}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});
const assert=require('node:assert/strict');
const press=k=>p.keyboard.press(k);
const check=async(track,paused=false)=>{
 await p.waitForFunction(([t,stop])=>{
   const a=document.querySelector('#music');
   return a.paused===stop && a.src.endsWith(t+'.mp3') && (stop || (!a.error && a.currentTime>.05 && a.readyState>=2 && a.volume>0))
 },[track,paused],{timeout:22000});
 const info=await p.evaluate(()=>[document.querySelector('#hud .song').innerText.replace('\n',' '),music.paused,Math.round(music.currentTime*100)/100,music.duration,music.volume]);
 console.log(...info);return info[2];
};
const launch=async()=>{
 await p.goto(gameURL);
 await p.locator('#start:enabled').waitFor({state:'attached',timeout:50000});
 assert(await p.locator('#music').evaluate(a=>a.src.endsWith('.mp3')&&!a.error));
 await p.click('#startGame');await p.click('#skipFilm');await p.click('#hooligan');await p.click('#crewHere');
};
await launch();
await check('westbound');
await press('[');await check('sideways');
await p.click('#hud [data-tune="1"]');await check('westbound');
await press(']');await check('fog-line');
await press(']');await check('pacific-static');
await press(']');await check('lower-deck');
await press('v');await check('lower-deck',true);
await p.click('#hud [data-tune=toggle]');await check('lower-deck');
await press('f');await check('lower-deck',true);await press('f');await check('lower-deck');
await press('Escape');let time=await check('lower-deck');
await p.focus('#musicLevel');await press('ArrowLeft');
assert.equal(await p.inputValue('#musicLevel'),'40');
await p.screenshot({path:'mix.jpg',quality:92});
assert(await check('lower-deck')>time);
await p.click('#mix [data-tune="-1"]');await check('pacific-static');
await press('[');await check('fog-line');
await press('Escape');await check('fog-line');
await press('m');time=await check('fog-line');await press('Escape');
assert(await check('fog-line')>=time);
await press('=');assert.equal(await p.inputValue('#musicLevel'),'45');
await press('-');await press(']');await check('pacific-static');
for(const next of ['lower-deck','mission-heat','sunset-circuit','twin-peaks','sideways','westbound']){
 // The local launcher can report an empty seekable range even for a
 // fully buffered song. Run the decoder through its real ended event.
 await p.evaluate(()=>{music.playbackRate=16});
 await check(next);
}
await p.evaluate(()=>{music.playbackRate=1});
await press(']');await check('fog-line');
await press('v');await press('Escape');await p.click('#leave');
await launch();await check('fog-line',true);
assert.equal(await p.inputValue('#musicLevel'),'40');
await press('v');await check('fog-line');
await p.setViewportSize({width:1024,height:640});
await p.waitForTimeout(500);
await p.screenshot({path:'small.jpg',quality:90});
console.log('external',external,'errors',errors.slice(0,4));
assert.equal(errors.length+external.size,0);
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
