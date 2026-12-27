// One meter for offences, deployment, contact, search and the quiet ride home.
// Time comes exclusively from the fixed simulation step.
export const RADAR = 25, WARNING = 32, RESPONSE = 40
// 1 patrol, 2 ramming, 3 roadblocks, 4 interceptors, 5 air support
export const thresholds = [0, RESPONSE, 62, 74, 87, 100]
export const LEVELS = thresholds.length-1
const searchSeconds = [0, 7, 8, 9, 10, 11]
const residual = [0, 14, 17, 20, 23, 26]
const quietSeconds=5, leadDistance=55
const {min,max} = Math

export class Wanted {
 constructor(){ this.reset() }
 reset(){
  this.heat=this.level=this.quiet=this.hiddenTime=this.unseen=this.samples=0
  this.engaged=this.searching=false
  this.peak=this.loud=this.layLow=this.sighted=this.lead=0
  this.range=Infinity
  this.getawayTime=null
 }
 // Two waves in the finale only. A search or a lost sightline buys time.
 get backup(){
  return this.getawayTime>=15?2:this.getawayTime>=6?1:0
 }
 get duration(){ return searchSeconds[this.level] }
 get active(){ return this.level>0 || this.heat>=RESPONSE }
 get clearLead(){return this.lead>=1.25}
 get cooling(){ return this.clearLead && this.heat>RESPONSE }
 get canReinforce(){
  return !this.searching&&!this.unseen&&(this.getawayTime===null||!this.clearLead)
 }
 // Repeating a stunt in hiding pauses the search without giving away
 // coordinates. Once dispatched, units already know about the rider.
 add(points){
  this.quiet=quietSeconds
  this.loud=.75
  this.layLow=this.lead=0
  if(!this.searching)this.heat=min(100,this.heat+points*(this.active ? .5 : 1))
 }
 // Clearing the final ring reveals the rider even during a search.
 // Keep the previous level until advance() dispatches the reinforcements.
 startGetaway(){
  const prior=this.level
  this.reset()
  this.level=prior
  this.engaged=true
  this.heat=100
  this.getawayTime=0
  this.loud=.75
 }
 advance(dt,rate){
  this.loud=max(0,this.loud-dt)
  this.layLow=max(0,this.layLow-dt)
  if(this.searching)return
  const cleanTime=max(0,dt-this.quiet)
  if(rate>0)this.quiet=quietSeconds
  else this.quiet=max(0,this.quiet-dt)
  // Speed attracts the first patrol. Waiting for dispatch or being pinned
  // doesn't keep escalating the response. A sustained lead sheds backup
  // even on open roads, but the last patrol must actually lose sight.
  if(!this.active){
   this.heat+=rate*(rate>0?dt:cleanTime)
  }else if(this.engaged){
   if(this.cooling)this.heat=max(RESPONSE,this.heat-1.5*dt)
   else if(!this.unseen&&rate>0&&this.lead===0)this.heat+=dt*(.22+.12*rate)
  }
  this.heat=max(0,min(100,this.heat))
  while(this.level<LEVELS && this.heat>=thresholds[this.level+1])this.level++
  // A small buffer avoids cycling backup on and off at a threshold.
  while(this.level>1 && this.heat<thresholds[this.level]-3)this.level--
 }
 // A close cruiser can resume a chase immediately. A glimpse down a
 // cross street only holds the countdown until contact is confirmed.
 observe(seen,range){
  this.range=range
  this.samples=seen?this.samples+1:0
  if(!seen){this.sighted=0;return false}
  if(this.searching&&range>18&&this.sighted<.4)return false
  // A patrol tracking the bike down a long straight also counts as
  // contact, even if the rider never lets it close to 75 metres.
  if(range<=30||this.samples>=6&&range<75||this.sighted>=1.2)this.engaged=true
  if(this.searching)this.heat=max(RESPONSE,this.heat)
  this.searching=false
  this.unseen=this.hiddenTime=0
  return true
 }
 // Keep one search duration until escape or confirmed contact. If spotted,
 // the next tick reassigns units at the heat the rider actually has left.
 track(dt,visible){
  this.sighted=visible?this.sighted+dt:0
  if(!this.engaged)return false
  // Passing behind a truck shouldn't cost a lead already earned.
  if(this.searching||this.loud||visible&&this.range<leadDistance)this.lead=0
  else if(visible||this.lead)this.lead+=dt
  if(visible){
   if(this.getawayTime!==null&&this.canReinforce){
    this.getawayTime=min(15,this.getawayTime+dt)
   }
   return false
  }
  this.unseen+=dt
  if(!this.searching){
   if(this.unseen<1.25+this.level*.15)return false
   this.searching=true
   this.lead=0
   this.peak=this.heat
  }
  if(this.loud>0)return false
  this.hiddenTime=min(this.duration,this.hiddenTime+dt)
  this.heat=this.peak+(residual[this.level]-this.peak)*this.hiddenTime/this.duration
  if(this.hiddenTime<this.duration)return false
  const left=residual[this.level]
  this.reset()
  this.heat=left
  this.layLow=6
  this.quiet=quietSeconds
  return true
 }
}
