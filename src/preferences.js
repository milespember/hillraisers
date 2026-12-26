// The cover and the city use the same saved audio settings.
export function read(key,fallback){
 try{return localStorage.getItem('bay7_'+key)??fallback}catch{return fallback}
}
export function save(key,value){
 try{localStorage.setItem('bay7_'+key,value)}catch{}
}
