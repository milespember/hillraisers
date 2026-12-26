/** Run the same tile, foundation and parked-car builders as the city workers. */
import {createServer} from 'vite'
import {readFileSync} from 'node:fs'
import {unpack} from '../src/core/unpack.ts'
const server=await createServer({configFile:false,appType:'custom',
 plugins:[{name:'graph-loader',transform(source,id){
  // The freeway offsets are fitted after this survey. Don't bake them in twice.
  if(id.endsWith('/freewayGrade.ts'))return 'export const gradeTile=()=>{}, gradeDelta=()=>0'
  if(id.endsWith('/graph.ts'))return source.replace('document.baseURI','self.location.href')
 }}],server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true}})
try{
 globalThis.self={location:new URL('http://localhost/')}
 globalThis.fetch=async path=>new Response(readFileSync('public'+new URL(path,self.location).pathname))
 const {fit}=await server.ssrLoadModule('/tools/city-scan.js')
 const {Graph}=await server.ssrLoadModule('/src/core/graph.ts')
 await fit(unpack,process.argv.includes('--write'),await Graph.load('http://localhost/world/graph.bin'))
}finally{await server.close()}
