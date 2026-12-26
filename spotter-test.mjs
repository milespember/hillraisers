import assert from 'node:assert/strict'
import {spotter} from './src/spotter.js'

// Replay edge cases without changing the frame rate, traffic, or audio settings.
function scene(){
 const events=[],radio={active:false,cue(key,detail,reply){this.last={name:key};events.push({key,detail,reply})},dismiss(names){if(!names||names.includes(this.last?.name))this.last=null}}
 const track=spotter(radio)
 let s={heat:0,cops:[],gap:65,side:'behind',visible:true,level:1,left:6,summary:'Market Street',t:0}
 function at(t,patch={}){
  s={...s,dt:t-s.t,t,...patch}
  track.update(s)
 }
 return {events,radio,track,at,keys:()=>events.map(e=>e.key)}
}
{
 const {at,keys,radio}=scene()
 at(0);at(60)
 radio.active=true
 at(61,{heat:27});at(62,{heat:29})
 radio.active=false
 at(63);at(64,{heat:24});at(65,{heat:26})
 at(70,{heat:41});at(71,{heat:39});at(72,{heat:41});at(90,{heat:16})
 assert.deepEqual(keys(),['slow','coolKeys','cool'])
}
{
 const {at,keys,radio,track,events}=scene()
 radio.active=true
 at(0,{heat:45})
 at(1,{heat:100,dispatch:true})
 radio.active=false
 at(2,{cops:[{}],responding:true});at(3)
 assert.deepEqual(keys(),['sent'])
 at(4,{cops:[{}],responding:false})
 at(4.5,{searching:true});at(4.8,{searching:false})
 at(5.3,{level:2});at(6,{cops:[{},{}]})
 at(9.4)
 assert.deepEqual(keys(),['sent','cops','units'])
 at(10,{searching:true});at(10.6);assert.equal(radio.last.name,'lost')
 at(11.1,{searching:false});assert.equal(radio.last,null,'drop stale lost report the instant they see the bike')
 at(11.5)
 at(14,{searching:true});at(14.7)
 at(17,{searching:false});at(17.5)
 assert.deepEqual(keys().slice(-3),['lost','lost','found'])
 track.escape(20,620,48);at(21,{cops:[],heat:31,dispatch:false});at(28)
 assert.equal(keys().at(-1),'clear')
 assert.equal(events.at(-1).reply,'free')
}
for(const side of ['behind','ahead','left','right']){
 const {at,keys}=scene()
 at(0,{heat:100,dispatch:true,cops:[{}],side,gap:12})
 at(5.5,{visible:false})
 at(5.6,{visible:true,spinning:true});at(5.9,{spinning:false})
 assert.equal(keys().at(-1),side)
 at(7,{gap:15});at(9,{gap:14})
 assert.equal(keys().filter(k=>k===side).length,1)
 at(10,{gap:65})
 assert.equal(keys().at(-1),'opening')
 at(13,{gap:6,detained:true});at(13.5);at(14.4,{detained:false});at(15,{detained:true})
 assert.equal(keys().filter(k=>k==='boxed').length,1)
}
{
 const {at,keys,radio}=scene()
 at(0,{heat:100,cops:[{}],dispatch:true})
 radio.active=true
 at(2.1,{threat:'passLeft',gap:32});at(2.3)
 // streetEvents.threat sends the cut at the start of the manoeuvre.
 // The continuous spotter must not repeat that same warning.
 radio.cue('cut')
 at(3.4,{threat:'cut',gap:13,side:'ahead'});at(3.6)
 assert.deepEqual(keys(),['cops','passLeft','cut'])
 at(3.8,{searching:true,threat:null})
 assert.equal(radio.last,null)
}
console.log('Automatic reports, cooling, dispatch, contact changes, backup, four bearings, gap, detention and release passed')
{
 const {at,keys,radio}=scene()
 at(1,{heat:70,cops:[{}],wheel:2})
 at(7,{visible:false});at(8,{visible:true,crash:true})
 at(9,{crash:false,wheel:.2});at(10,{wheel:2})
 assert.deepEqual(keys(),['cops','oneWheel'])
 at(11,{searching:true,left:16})
 assert.equal(radio.last,null)
 at(12);radio.last={name:'quiet'}
 at(16,{searching:false})
 assert.equal(radio.last,null,'regaining sight cancels a pending comeback')
 at(17);at(19,{searching:true});at(20);radio.last={name:'innocent'}
 at(25,{searching:false})
 assert.equal(radio.last,null,'regaining sight retires stale replies')
 at(26);at(32)
 assert.equal(keys().filter(k=>k==='oneWheel').length,1,'one wheelie joke per chase')
}
{
 const {at,keys,radio}=scene()
 at(1,{heat:55,cops:[{}]})
 radio.active=true
 at(6,{heat:100,level:3,cops:[{},{}]})
 at(7)
 radio.active=false
 at(8)
 assert.equal(keys().at(-1),'units','level alone cannot announce a third car')
 at(10,{cops:[{},{},{}]});at(13);at(18)
 assert.equal(keys().filter(k=>k==='third').length,1)
}
console.log('Sight-dependent stunt calls, third-car arrival and interrupted replies passed')
{
 const {at,keys}=scene()
 at(0,{heat:60,cops:[{}]})
 at(6,{level:4})
 assert.deepEqual(keys(),['cops'],'heat alone does not bring another unit on scene')
 at(7,{cops:[{},{},{},{}]})
 assert.deepEqual(keys(),['cops','backup'])
}
{
 const {at,keys}=scene()
 at(0,{searching:true,cops:[{}],threat:'passLeft'})
 at(1)
 assert.deepEqual(keys(),['lost'],'a search must not announce contact')
}
