// First-map check from the atlas wiki. It stands in for tests/check.mjs until you have adapted that file.
// It reads public/. To check another folder, name it: node starter/check_first_map.mjs examples/snowies
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import vm from 'node:vm'

const folder = process.argv[2]||'public', files = readdirSync(folder), read = f => readFileSync(folder+'/'+f,'utf8')
for (const f of files.filter(f => f.endsWith('.js')&&!f.startsWith('three'))) new vm.Script(read(f),{filename:f})
const {Area,D,raw,O,offline} = vm.runInNewContext(read('data.js')+'\n'+read('outdoors.js')+'\n'+read('flight.js').match(/const offlineFiles=\[[^\]]+\]/)[0]+
  '\n;({Area:typeof Area==="undefined"?{width:20000,height:10000,cell:5}:Area,D,raw,O,offline:offlineFiles})',{atob})
const {width,height,cell} = Area
assert.equal(raw.length,(width/cell/5+1)*(height/cell/5+1)*2,'terrain mesh size')
for (const f of offline) assert(f==='./'||files.includes(f),'offline list names a missing file: '+f)
for (const f of ['canopy.webp','slope.png','trees.bin','grove.bin']) assert(offline.includes(f)||!files.includes(f),'add '+f+' to offlineFiles in public/flight.js, so that Save map keeps it')
assert(Object.keys(D.routes).length,'there are no trails')
let samples = 0
for (const [key,r] of Object.entries(D.routes)) {
  assert(r.name&&r.osm>=0&&r.osm<=100&&r.lines.length===r.profiles.length,key)
  for (const {points,length} of r.profiles) {
    assert(points.length>1&&length/(points.length-1)<10.01,key+' sample spacing')
    for (const [x,y,z] of points) assert(x>=0&&x<=width&&y>=0&&y<=height&&z>-400&&z<21000,key+' is off the map')
    samples += points.length
  }
}
for (const p of D.places) {
  assert(p[2]>=0&&p[2]<=width&&p[3]>=0&&p[3]<=height,p[0]+' is off the map')
  if (p[1]==='PARKING') for (const key of p[7].split(' ').filter(Boolean)) assert(D.routes[key],p[0]+' names an unknown trail '+key)
}
console.log('First map passed: '+Object.keys(D.routes).length+' trails, '+samples+' profile samples, '+D.places.length+' places, '+O.joins.length+' trail joins.')
