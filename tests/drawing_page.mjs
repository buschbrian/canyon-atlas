// Runs the script of starter/draw_area.html without a browser: which files it accepts, and that no name can add code.
// check.mjs runs this too. Alone: node tests/drawing_page.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const code = readFileSync('starter/draw_area.html','utf8').match(/<script>\n([^]*)<\/script>/)[1]
const made = {}, services = {}
const element = () => ({dataset:{},style:{},children:[],clientWidth:800,clientHeight:600,textContent:'',innerHTML:'',disabled:false,
  append(...e){this.children.push(...e)},remove(){},setAttribute(){},addEventListener(){}})
const page = vm.createContext({console,URLSearchParams,addEventListener(){},Image:function(){return element()},
  document:{getElementById:id=>made[id]??=element(),createElement:element,querySelectorAll:()=>[]},
  fetch:async url=>({json:async()=>{
    for(const [part,answer] of Object.entries(services))if(String(url).includes(part))return answer
    return url==='/size'?{km2:1,wide:2,high:2,cell:2,detail:'',note:'',window:[[-111,41],[-110,41],[-110,42],[-111,41]]}:null
  }})})
vm.runInContext(code,page)
const run = source => vm.runInContext(source,page), settle = () => new Promise(r=>setTimeout(r,20))
const open = async data => {await made.file.onchange({target:{files:[{text:async()=>typeof data==='string'?data:JSON.stringify(data)}]}});await settle()}
await settle()

const bad = '"><img src=x onerror=alert(1)>', ring = [[-111,41],[-110.9,41],[-110.9,41.1],[-111,41]]
const polygon = (...rings) => ({type:'Polygon',coordinates:rings})
// Files without a usable polygon leave the page as it was. An empty polygon once broke every later file.
for (const wrong of ['{"type"','<gpx/>','null',polygon(),polygon([]),{type:'LineString',coordinates:ring},polygon([[bad,41],...ring]),polygon([[431000,4500000],[432000,4500000],[432000,4501000],[431000,4500000]])]) {
  await open(wrong)
  assert.equal(run('shapes.length'),0,JSON.stringify(wrong))
  assert.match(made.help.textContent,/no polygon/)
}
await open({type:'FeatureCollection',features:[{type:'Feature',properties:{name:bad},geometry:polygon(ring,ring)},{type:'Feature',geometry:null},
  {type:'Feature',geometry:{type:'MultiPolygon',coordinates:[[ring],[ring.slice(0,-1)]]}}]})
assert.equal(run('JSON.stringify(shapes.map(s=>s.map(r=>r.length)))'),'[[4,4],[4],[4]]','holes and parts are kept, and an open ring is closed')
assert(!run('JSON.stringify(collection())').includes('img'),'only the shape is saved')
made.undo.onclick()
assert.equal(run('shapes.length'),0,'Remove last takes out the whole file')
// Text from the two public services is shown as text.
services.geonames = {results:[{value:bad,geometry:{x:-111,y:41},attributes:{gaz_featureclass:bad,county_name:bad,state_alpha:bad}}]}
services.PADUS = {features:[{attributes:{OBJECTID:1,Unit_Nm:bad,Loc_Ds:bad,FeatClass:bad,GIS_Acres:bad}}]}
page.document.getElementById('words').value = 'x'
await made.find.onsubmit({preventDefault(){}})
await run('pick([-111,41])')
const shown = [...made.places.children,...made.units.children].map(b=>b.innerHTML)
assert.equal(shown.length,3)
for (const html of shown) assert(!html.includes('<img')&&html.includes('&#60;img'),html)
console.log('Drawing page passed: files, holes, parts and names.')
