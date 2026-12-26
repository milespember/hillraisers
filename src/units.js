// Physics, course geometry, race thresholds and saves all use metres.
// Convert only at the point of display, including the scale bar itself.
const foot=.3048, mile=5280*foot
export const feet=metres=>Math.round(metres/foot)
export const feetText=metres=>feet(metres)+' ft'
export const miles=(metres,digits=2)=>(metres/mile).toFixed(digits)+' mi'
export const distanceText=metres=>metres<mile/4?feetText(metres):miles(metres,metres<mile?2:1)
export const elevationText=(low,high)=>'Elevation    '+feet(low)+' – '+feetText(high)
const intervals=[5,10,20,50,100,200,500,1000,1320,2640,5280,10560,26400,52800]
export function scaleInterval(pixelsPerMetre,limit){
 const ft=intervals.filter(ft=>ft*foot*pixelsPerMetre<=limit).at(-1)??intervals[0]
 const metres=ft*foot
 return {metres,label:ft<1320?feetText(metres):ft/5280+' mi'}
}
