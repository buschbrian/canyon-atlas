import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import vm from 'node:vm'
const refined=process.env.CANYON_REFINED==='1'
const mobile=process.argv.includes('--mobile')
const wide=process.env.CANYON_WIDE==='1'
const web='.lidar/'+(wide?'wide-':'')+(mobile?'mobile/':refined?'refined/atlas/':'atlas/')
const load=path=>readFileSync(web+path,'utf8')
const info=JSON.parse(load(mobile?'route.js':'corridor/route.js').replace(/^window.canyonInfo=/,'').trim().slice(0,-1))
if(mobile)assert(info.mobileSample&&info.refined&&info.groupIndex)
const radius=wide?128:88
assert.equal(info.radius??88,radius)
if(wide&&mobile)assert(info.compressed&&info.files.startsWith('https://your-account.blob.core.windows.net/cogs/millcreek-canyon/'))
const context={Response,DecompressionStream,location:{hostname:'127.0.0.1'},
 fetch:async path=>{
  assert(/^corridor\/\d+-\d+\.(bin|idx)$/.test(path))
  const b=readFileSync(web+path)
  return new Response(b)
 }
}
const Tiles=vm.runInNewContext(load('corridor.js')+'\n;CanyonTiles',context)
const api=new Tiles(info)
assert.equal(info.stations.length,14829)
assert.equal(info.stops.wasatch,0)
assert.equal(info.stops.water,14828)
const blocks=new Set(readdirSync(web+'corridor'))
for(const [i,[x,y]] of info.stations.entries()){
 const [u,v]=api.position(i)
 assert(Math.hypot(u-x-.5,v-y-.5)<3)
 if(i%48===0||i===info.stops.water)assert(u===x+.5&&v===y+.5)
 for(let a=Math.floor((x-radius)/info.size)*info.size;a<=x+radius;a+=info.size)
  for(let b=Math.floor((y-radius)/info.size)*info.size;b<=y+radius;b+=info.size){
   assert(blocks.has(a+'-'+b+'.bin'))
   if(info.groupIndex)assert(blocks.has(a+'-'+b+'.idx'))
  }
}
assert.equal(readdirSync(web).sort().join(),[...readdirSync('public'),'corridor'].sort().join())
for(const name of readdirSync('public')){
 if(name==='index.html'&&!mobile)continue
 assert(readFileSync(web+name).equals(readFileSync('public/'+name)),name)
}
const samples=new Set(Object.values(info.stops))
const quick=process.argv.includes('--quick')
if(!quick)for(let i=0;i<info.stations.length;i+=80)samples.add(i)
if(!quick)for(let i=0;i<info.stations.length;i+=48)samples.add(i)
if(!quick)for(const model of info.models)samples.add(model.station)
else samples.add(4437)
const seen=new Set(),years=new Set()
let noTree=0
for(const pos of [...samples].sort((a,b)=>a-b)){
 const view=await api.load(pos)
 assert.equal(view.x,info.stations[pos][0]+.5)
 assert.equal(view.y,info.stations[pos][1]+.5)
 assert(view.points.length>0&&view.points.length%3===0)
 assert.equal(view.ground.length,(radius*2+1)**2)
 assert(!view.ground.includes(0))
 assert(api.cache.size<=12)
 years.add(view.project)
 if(!view.paths.length)noTree++
 if(info.groupIndex&&Object.values(info.stops).includes(pos)){
  const ids=new Set(await api.members(view,0))
  for(const [a,b] of view.paths[0])assert(ids.has(a)&&ids.has(b))
 }
 for(const path of view.paths){
  const connected=new Set([path[0][0]])
  for(const [a,b,kind] of path){
   if(refined)assert(connected.has(a))
   connected.add(b)
   assert(a>=0&&a<view.points.length/3&&b>=0&&b<view.points.length/3&&kind<=1)
   const d=[0,1,2].map(k=>view.points[3*b+k]-view.points[3*a+k])
   assert(d[2]>=25&&Math.hypot(...d)<=140.001)
  }
 }
 for(const model of view.models)seen.add(model)
 for(const model of info.models)if(model.station===pos)assert(view.models.includes(model))
 for(const [,rings] of view.faces)for(const ring of rings)for(const [x,y,z] of ring){
  assert(Math.abs(x)<=radius&&Math.abs(y)<=radius&&z>1000&&z<3400)
 }
}
assert.equal(noTree,0)
if(!quick)assert.equal(seen.size,info.models.length)
assert(years.has('2020')&&years.has('2023')&&years.has('2020 + 2023'))
assert(info.models.some(m=>Math.abs(m.station-info.stops.booth)<10))
console.log(samples.size,'road views verified,',noTree,'without links,',seen.size,'distinct LoD 2.2 models')
