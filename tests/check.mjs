import assert from 'node:assert/strict'
import {readFileSync, readdirSync, lstatSync} from 'node:fs'
import vm from 'node:vm'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'

const names = '404.html Sources.html access.js app.js booth.json canopy.webp church.json conditions.js corridor.js data.js detail.js early.jpg elbow.json flight.js forest.js grove.bin icon.svg index.html late.jpg outdoors.js outings.js print.jpg relief.jpg robots.txt route.js slope.png staticwebapp.config.json style.css sw.js three-global.js three.core.js three.module.js trees.bin wasatch.json water.json'.split(' ')
const read = name => readFileSync('public/' + name, 'utf8')
assert.deepEqual(readdirSync('public').sort(), names.sort())
for (const file of names) {
  assert(lstatSync('public/' + file).isFile())
  if (/^three[.-]/.test(file)) {
    const checked = spawnSync(process.execPath, ['--input-type=module','--check'], {input:read(file)})
    assert.equal(checked.status, 0, file+' '+checked.stderr)
  } else if (file.endsWith('.js')) new vm.Script(read(file), {filename:file})
  if (file.endsWith('.html')) {
    for (const [,url] of read(file).matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (!/^(https:|data:|mailto:|#)/.test(url)) {
        const [target,anchor]=url.replace(/^\//,'').split('#')
        assert(names.includes(target),url)
        if(anchor) assert(read(target).includes('id="'+anchor+'"'),url)
      }
    }
  }
}
// Unmodified r188 files from the npm package three@0.188.0.
for (const [file,hash] of [['three.module.js','39285d39d35cc2200d6f702a4ecdd72289ee905fdc47efee823b3b254221e25d'],['three.core.js','d1b39908842386771ba74ea324af1e0e9778f9c3667a95fb2e4bef07038519a7']])
  assert.equal(createHash('sha256').update(readFileSync('public/'+file)).digest('hex'),hash,file)
assert(read('three.core.js').includes("'188'")||read('three.core.js').includes('"188"'))
const headers = JSON.parse(read('staticwebapp.config.json')).globalHeaders
assert(headers['Content-Security-Policy'].includes('https://api.weather.gov'))
const connect = headers['Content-Security-Policy'].match(/connect-src ([^;]+)/)[1].split(' ')
assert.deepEqual(connect,["'self'",'https://api.weather.gov','https://wcc.sc.egov.usda.gov','https://apps.fs.usda.gov','https://your-account.blob.core.windows.net'])
for (const file of names.filter(n=>/^(app|conditions|outings|flight|forest)\.js$/.test(n)))
  for (const [,url] of read(file).matchAll(/(?:fetch|getJSON)\('(https:\/\/[^\/']+)/g)) assert(connect.includes(url),url)
assert.equal(headers['Permissions-Policy'],'geolocation=(self), camera=(), microphone=()')
assert(headers['X-Robots-Tag'].includes('noindex'))
assert(read('index.html').includes('<link rel="canonical" href="https://millcreekcanyonatlas.gis.millcreekut.gov/">'))
const {D, raw, imgs, documentsByName, sheets} = vm.runInNewContext(
  read('data.js') + '\n;({D,raw,imgs,documentsByName,sheets})', {atob})
assert.equal(raw.length,801*401*2)
for (const image of Object.values(imgs)) assert(names.includes(image))
assert.equal(Object.keys(documentsByName).length,30)
for (const url of Object.values(documentsByName)) {
  assert.equal(new URL(url).protocol,'https:')
  assert(read('Sources.html').includes(url))
}
assert.equal(sheets.length,24)
for (const [file] of sheets) assert(documentsByName[file])
assert.equal(D.history.length,23)
for (const entry of D.history) for (const key of entry.at(-1).split(' ')) assert(D.routes[key])
assert.equal(D.bstCodes.length,10)
assert.equal(D.accessCodes.length,5)
for (const key of D.bstCodes) assert.equal(D.routes[key].bst,'main')
for (const key of D.accessCodes) assert.equal(D.routes[key].bst,'access')
assert.equal(D.roads.length,21)
assert.equal(D.wasatch.length,27)
const ends = paths => paths.flatMap(p=>[p[0],p.at(-1)]).map(p=>p.join(','))
assert(ends(D.wasatch).includes(D.junction.join(',')))
assert(ends(D.roads.slice(0,3)).includes(D.junction.join(',')))
assert(ends(D.roads.slice(0,3)).includes(D.canyonStart.join(',')))
assert(ends(D.roads.slice(3)).includes(D.canyonStart.join(',')))
assert(D.junction[0]<D.canyonStart[0] && D.canyonStart[0]<D.booth[0])
assert.equal(D.boothMiles,0.7)
assert.equal(D.osmWays,849)
assert.equal(D.osmLines.length,42)
assert.equal(D.places.filter(p=>p[1]==='PARKING').length,10)
assert.equal(D.places.filter(p=>p[1]==='PICNIC SITE').length,11)
assert.equal(Object.keys(D.routes).length,54)
let parts=0, samples=0
for (const route of Object.values(D.routes)) {
  assert(route.osm>=0 && route.osm<=100)
  assert.equal(route.lines.length, route.profiles.length)
  for (const {points,length} of route.profiles) {
    assert(length>0 && points.length>1)
    assert(length/(points.length-1)<10.01)
    for (const [x,y,z] of points) assert(x>=0 && x<=20000 && y>=0 && y<=10000 && z>4000 && z<11000)
    parts++
    samples+=points.length
  }
}
assert.equal(parts,65)
const app = read('app.js')
assert(!app.includes('href="Maps/'))
const extract = name => vm.runInNewContext('('+app.match(new RegExp('function '+name+'\\([^]*?\\n}'))[0]+')')
const pick = {entrance:true,previousTilt:true,tilt:false,activeRoutes:()=>['1301'],renderPanel(){},focusMap(){}}
vm.runInNewContext(app.match(/function choose\([^]*?\n}/)[0]+';choose("1301")',pick)
assert.equal(pick.tab,'Trails')
assert(!pick.entrance && pick.tilt)
const hit = extract('trailHit')
const bend = [[0,0],[100,0],[100,2],[0,2]]
const identity = (x,y)=>[x,y]
assert.equal(hit(bend,49,2,identity).fraction,153/202)
assert.equal(hit(bend,49,0,identity).fraction,49/202)
assert.equal(hit(bend,150,1,identity).gap,50)
const {Access,accessPeriod} = vm.runInNewContext(read('access.js')+'\n;({Access,accessPeriod})',{today:()=>'2026-12-21'})
const day = vm.runInNewContext('('+app.match(/function dayRules\([^]*?\n}/)[0]+')',{Access,accessPeriod})
// Every dated rule needs a source link and its own days.
const links = vm.runInNewContext(app.match(/const county=[^\n]+\nconst links=\{[^]*?\n\}/)[0]+';links')
const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d+'T12:00Z').toISOString().startsWith(d)
assert(isDay(Access.reviewed)&&isDay(Access.reviewBy)&&Access.reviewed<Access.reviewBy)
assert(Date.parse(Access.reviewBy)-Date.parse(Access.reviewed)<=190*864e5,'Review the access rules at least twice a year')
for (const [i,p] of Access.periods.entries()) {
  assert(isDay(p.from)&&isDay(p.to)&&p.from<=p.to&&(!i||p.from>Access.periods[i-1].to),p.from)
  assert(['closed','announced','works'].includes(p.kind)&&p.road&&p.info&&links[p.source]&&(!p.posted||isDay(p.posted)),p.from)
}
for (const price of Object.values(Access.fees)) assert.match(price,/^\$\d+$/)
assert(day('2026-12-14').closed)
assert(day('2026-12-15').announced && !day('2026-12-15').closed)
assert(day('2026-12-19').dogs.startsWith('Off leash on eligible'))
assert(day('2026-12-20').dogs.startsWith('Leash required'))
assert(day('2026-12-20').bikes.startsWith('Even-day'))
assert(day('2027-04-20').works)
assert(day('2028-02-29').odd && day('2028-03-01').odd)
assert(day('2028-11-01').blocked)
assert(!day('2037-01-01').valid)
const state = {lastToday:'2026-12-19',followToday:true,bar:0}
state.changeDate = value => state.date=value
state.dateBar = () => state.bar++
vm.runInNewContext(app.match(/function syncDay\([^]*?\n}/)[0]+';syncDay("2026-12-20")',state)
assert.equal(state.date,'2026-12-20')
state.followToday=false
state.date='2027-02-01'
vm.runInNewContext('syncDay("2026-12-21")',state)
assert.equal(state.date,'2027-02-01')
assert.equal(state.bar,1)
const fresh = extract('fresh'), alerts = extract('activeAlerts')
const now = Date.parse('2026-12-19T15:30Z')
const period = {startTime:'2026-12-19T15:00Z',endTime:'2026-12-19T16:00Z',temperature:30,temperatureUnit:'F'}
const wx = {at:now, data:{generatedAt:period.startTime, updateTime:period.startTime, periods:[period]}}
assert.equal(fresh(wx,now),period)
assert.equal(fresh(wx,Date.parse(period.endTime)),null)
assert.equal(fresh({...wx,at:now-3600001},now),null)
assert.equal(fresh({},now),null)
assert.equal(alerts({alertAt:now,alerts:[{status:'Actual',expires:period.startTime}]},now).length,0)
assert.equal(alerts({alertAt:now-1200001,alerts:[]},now),null)
console.log('Public file list, map sources, dates, weather and '+parts+' profiles passed ('+samples+' samples).')

// The site ships the road route. The road files it names are listed in tools/road.json and live in City storage.
{
  const route = vm.runInNewContext('window={};'+read('route.js')+';window.canyonInfo'), road = JSON.parse(readFileSync('tools/road.json'))
  assert.equal(route.files,road.files); assert(connect.includes(new URL(route.files).origin)); assert.equal(route.stations.length,14829)
  assert.equal(Object.keys(road.road).length,566)
  for (const [x,y] of route.stations) assert(road.road[Math.floor(x/160)*160+'-'+Math.floor(y/160)*160+'.bin'])
}
// Azure allows 250 MB for each environment. Stay far below it.
const size = names.reduce((n,f)=>n+lstatSync('public/'+f).size,0)
assert(size<80000000,'public/ holds '+size+' bytes')
assert(read('index.html').includes('https://www.millcreekut.gov/125/Disclaimer'),'privacy link')
assert.equal(JSON.parse(read('staticwebapp.config.json')).responseOverrides['404'].rewrite,'/404.html')

const scenes = [
 ['wasatch',...D.junction,'3204'],['booth',...D.booth,'3304'],
 ['church',6262,4560,'3705'],['elbow',10719,3564,'4106'],['water',14314,6105,'4503']
]
for(const [name,x,y,tile] of scenes){
 const rawScene=read(name+'.json')
 assert(rawScene.length<14000000)
 const scene=JSON.parse(rawScene)
 assert.deepEqual(Object.keys(scene).sort(),['base','faces','ground','paths','points','project','tile','x','y'])
 assert.equal(scene.x,x+.5)
 assert.equal(scene.y,y+.5)
 assert.equal(scene.tile,tile)
 assert.equal(scene.project,x<3000?'UT_2023SaltLakeCo_C24':'UT_StatewideNCentral_2020_A20')
 assert(read('Sources.html').includes('12TVL'+tile+'.laz'))
 assert.equal(scene.ground.length,177**2)
 assert(scene.ground.every(z=>Number.isInteger(z)&&z>10000&&z<35000))
 const points=Buffer.from(scene.points,'base64')
 assert.equal(points.length%6,0)
 const coords=new Int16Array(points.buffer,points.byteOffset,points.length/2)
 assert(coords.length>3000)
 for(let i=0;i<coords.length;i+=3){
  const [u,v]=[coords[i]/100,coords[i+1]/100]
  assert(Math.max(Math.abs(u),Math.abs(v))<=88)
  const h=scene.base+coords[i+2]/100-scene.ground[Math.round(88-v)*177+Math.round(88+u)]/10
  assert(h>0.4&&h<50.2)
 }
 assert(scene.paths.length>0)
 for(const path of scene.paths){
  const reached=new Set([path[0][0]])
  for(const [from,to,branch] of path){
   assert(reached.has(from)&&!reached.has(to)&&[0,1].includes(branch))
   assert([from,to].every(i=>Number.isInteger(i)&&i>=0&&i<points.length/6))
   const delta=[0,1,2].map(k=>coords[to*3+k]-coords[from*3+k])
   assert(delta[2]>=25 && Math.hypot(...delta)<=140.001)
   reached.add(to)
  }
 }
 assert.equal(scene.faces.length>0,name==='wasatch')
 for(const [roof,rings] of scene.faces){
  assert([0,1].includes(roof))
  for(const ring of rings)assert(ring.length>=3&&ring.every(([x,y,z])=>Math.abs(x)<=88&&Math.abs(y)<=88&&z>1400&&z<1600))
 }
 if(name==='wasatch')assert(scene.faces.some(([roof])=>roof===1))
 if(x>3000)assert(D.places.some(p=>p[2]===x && p[3]===y-(name==='water'?30:0)))
}
console.log('Five LiDAR scenes passed geometry, location, source and size checks.')

// The planning modules share one page scope, so load them together with small stand-ins for the page.
const page = {atob,console,Intl,URLSearchParams,window:{},matchMedia:()=>({matches:false})}
vm.runInNewContext(['data','outdoors','access','forest','conditions','outings'].map(n=>read(n+'.js')).join('\n')+`
const R=D.routes,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mesh=new Uint16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
var date='2026-12-21'
${app.match(/function dayRules\([^]*?\n}/)[0]}
${app.match(/function elev\([^]*?\n}/)[0]}
Object.assign(window,{O,Trip,ideas,dangerRating,snowReading,siteReading,siteAt,sunAt,mountainTime,daylight,clock,castShade,inSun,toLatLon,fromLatLon,facingName,meshFacing,network,shortest,buildRoute,travelTimes,placeNode,idea,nodeNear,pastGate,gpxText,treeLook,snowLines,seasonName,dayOfYear,mesh,R,alongTrail,maxStops,gateClosed,setDate:d=>date=d,
 openHash:h=>{location.hash=h;Trip.points=[];Trip.route=null;readLink();return {date,start:Trip.start,pace:Trip.pace,stops:Trip.points.length,far:Trip.route?.far}}})
var location={hash:''},dateBar=()=>{},today=()=>'2026-12-21',followToday=false
openTrip=()=>{}`,page)
const p = page.window, near = (a,b,by,note) => assert(Math.abs(a-b)<=by,(note||'')+' '+a+' vs '+b)

// Coordinates from pyproj 26912 to NAD83(2011), to a tenth of a meter.
for (const [x,y,lat,lon] of [[0,0,40.73805065,-111.81720594],[20000,10000,40.6494021,-111.57956743],[14314,6075,40.68440212,-111.64715875],[1360,5560,40.68808016,-111.80050012],[9658,8908,40.65856025,-111.70198677]]) {
  const at = p.toLatLon(x,y), [u,v] = p.fromLatLon(lat,lon)
  near(at.lat,lat,1e-6); near(at.lon,lon,1e-6); near(u,x,.1); near(v,y,.1)
}

// Avalanche feed. Times without an offset are UTC, and an old, future or incomplete rating is never shown.
const zone = o => ({features:[{properties:{name:'Salt Lake',center_id:'UAC',danger_level:2,off_season:false,start_date:'2026-12-21T13:34:00',end_date:'2026-12-22T13:34:00',warning:{product:null},...o}}]})
const noon = Date.parse('2026-12-21T19:00Z')
assert.equal(p.dangerRating(zone(),noon).level,2)
assert.equal(p.dangerRating(zone(),noon).from,Date.parse('2026-12-21T13:34Z'))
assert.equal(p.dangerRating(zone(),Date.parse('2026-12-22T13:34Z')),null)
assert.equal(p.dangerRating(zone(),Date.parse('2026-12-21T13:33Z')),null)
for (const bad of [{danger_level:-1},{danger_level:0},{danger_level:6},{danger_level:null},{off_season:true},{end_date:null},{end_date:'2026-12-30T13:34:00'},{name:'Ogden'},{center_id:'CAIC'}]) assert.equal(p.dangerRating(zone(bad),noon),null,JSON.stringify(bad))
for (const bad of [null,{},{features:[]}]) assert.equal(p.dangerRating(bad,noon),null)
assert(p.dangerRating(zone({warning:{product:'warning'}}),noon).warning)

// Forest Service site status is matched by position and dropped when it is old, undated or unknown.
const site = (o,g={x:445315,y:4503924}) => ({attributes:{seasonal_operational_status:'CLOSED',op_status_reason:'CONSTRUCTION/RECONSTRUCTION/MAINTENANCE',infra_last_update:Date.parse('2026-12-02T14:16Z'),...o},geometry:g})
const bigWater = D.places.find(q=>q[0]==='Upper Big Water')
{
  const s = p.siteAt([site({},{x:1,y:1}),site()],bigWater[2],bigWater[3],noon)
  assert.deepEqual([s.text,s.open,s.works],['Closed',false,true])
  assert.equal(p.siteReading(site({seasonal_operational_status:'OPEN WITH REDUCED SERVICES'}),noon).open,true)
  assert.equal(p.siteAt([site()],bigWater[2]+20,bigWater[3],noon),null)
  for (const bad of [{seasonal_operational_status:'NEW VALUE'},{seasonal_operational_status:'constructor'},{seasonal_operational_status:null},{infra_last_update:null},{infra_last_update:noon+1},{infra_last_update:noon-181*864e5}]) assert.equal(p.siteReading(site(bad),noon),null)
  assert.equal(p.siteReading(undefined,noon),null)
}

// Snow stations report on Pacific standard time all year.
const hourly = (code,list) => ({stationElement:{elementCode:code},values:list.map(([date,value,qcFlag='V'])=>({date,value,qcFlag}))})
const station = {data:[hourly('SNWD',[['2026-12-18 12:00',16],['2026-12-20 12:00',14],['2026-12-21 11:00',19],['2026-12-21 12:00',90,'S']]),hourly('WTEQ',[['2026-12-21 11:00',4.8]]),hourly('TOBS',[['2026-12-21 02:00',12]])]}
const snow = p.snowReading(station,Date.parse('2026-12-21T20:00Z'))
assert.equal(snow.at,Date.parse('2026-12-21T19:00Z'))
assert.deepEqual([snow.depth,snow.day,snow.three,snow.water,snow.air],[19,5,3,4.8,null])
assert.equal(p.snowReading(station,Date.parse('2026-12-22T07:00:01Z')),null)
// Six inches that fell 22 to 24 hours ago still count in a full hourly record.
const every = hourly('SNWD',Array.from({length:80},(_,i)=>[new Date(Date.parse('2026-12-21T11:00Z')-(79-i)*36e5).toISOString().slice(0,16).replace('T',' '),i<56?10:i<58?16:18]))
assert.equal(p.snowReading({data:[every]},Date.parse('2026-12-21T20:00Z')).day,8)
for (const bad of [null,{},{data:[]},{data:[hourly('SNWD',[['2026-12-21 11:00',null]])]},{data:[hourly('SNWD',[['2026-12-21 11:00',-9]])]}]) assert.equal(p.snowReading(bad,Date.parse('2026-12-21T20:00Z')),null)

// Sun height at solar noon follows from latitude and season. Sunrise and sunset match published Salt Lake City times.
const highest = day => Math.max(...Array.from({length:240},(_,i)=>p.sunAt(p.mountainTime(day,660+i)).altitude))*180/Math.PI
near(highest('2026-12-21'),90-40.692-23.44,.05); near(highest('2027-06-21'),90-40.692+23.44,.05)
near(p.daylight('2026-12-21').rise,7*60+48,4); near(p.daylight('2026-12-21').set,17*60+3,4)
near(p.daylight('2027-06-21').rise,5*60+56,4); near(p.daylight('2027-06-21').set,21*60+2,4)
assert.equal(p.mountainTime('2026-12-21',540),Date.parse('2026-12-21T16:00Z'))
assert.equal(p.mountainTime('2027-07-15',540),Date.parse('2027-07-15T15:00Z'))
assert.equal(p.mountainTime('2027-03-14',240),Date.parse('2027-03-14T10:00Z'))
assert.equal(p.clock(0)+p.clock(720)+p.clock(1500),'12:00 am12:00 pm1:00 am next day')
// A wall throws a shadow away from the sun, and the point test agrees with the map on real terrain.
const flat = new Float32Array(400); for (let j=0;j<20;j++) flat[10+20*j]=100
const cast = p.castShade(flat,20,20,25,{altitude:Math.PI/4,azimuth:-Math.PI/2})
assert.deepEqual(Array.from(cast.slice(200,220)),Array.from({length:20},(_,i)=>i>10&&i<15?1:0).map((v,i)=>i===14?cast[214]:v))
assert(p.castShade(flat,20,20,25,{altitude:-.1,azimuth:0}).every(Boolean))
const morning = p.sunAt(p.mountainTime('2026-12-21',600)), shade = p.castShade(p.mesh,801,401,25,morning)
let same = 0, tried = 0
for (let j=20;j<380;j+=9) for (let i=20;i<780;i+=9) {tried++; same += p.inSun(i*25,j*25,morning)===!shade[i+801*j]}
assert(same/tried>.93,'shade agreement '+same/tried)
assert.equal(p.facingName(0,1),'N'); assert.equal(p.facingName(-1,0),'E'); assert.equal(p.facingName(0,-1),'S'); assert.equal(p.facingName(1,0),'W')

// Outdoor data lines up with the profiles it describes.
const {O} = p, slope = readFileSync('public/slope.png')
assert.deepEqual([slope.readUInt32BE(16),slope.readUInt32BE(20)],[4000,2000])
assert.deepEqual(Array.from(O.steps),[25,30,35,40,45])
near(O.road.length/1609.344,9.21,.03)
const lineOf = s => {const [k,i]=O.sections[s];return k==='road'?O.road.points:D.routes[k].profiles[i].points}
O.sections.forEach(([k,i],s)=>{for (const list of [O.trees,O.steep]) {const text=list[k][k==='road'?0:i];assert.equal(text.length,lineOf(s).length);assert(/^\d+$/.test(text))}})
for (const [s,i,t2,j,gap] of O.joins) {const a=lineOf(s)[i],b=lineOf(t2)[j];const apart=Math.hypot(a[0]-b[0],a[1]-b[1]);assert(gap<=apart+.6&&apart<=31&&apart-gap<10.2,[O.sections[s],O.sections[t2],gap,apart].join(' '))}
for (const [name,,x,y,ft] of O.places) near(p.mesh[Math.round(x/25)+801*Math.round(y/25)]*3.28084,ft,260,name)

// Routes add up, follow mapped lines, and time estimates match their stated rates.
p.setDate('2027-07-15')
const route = (a,b) => p.buildRoute([p.placeNode(a).start,p.placeNode(b).end])
const knob = route('Alexander Basin','Gobblers Knob')
near(knob.far/1609.344,2.24,.05); near(knob.up-knob.down,knob.pts.at(-1)[2]-knob.pts[0][2],.01)
for (let i=1;i<knob.pts.length;i++) {const [a,b]=[knob.pts[i-1],knob.pts[i]];assert(b[3]>=a[3]&&Math.hypot(a[0]-b[0],a[1]-b[1])<31)}
assert.equal(p.shortest(0,-1),null)
const mile = [[0,0,5000,0],[0,0,6000,1609.344]]
near(p.travelTimes(mile,'hike',1)[1],60,.01); near(p.travelTimes([...mile].reverse(),'hike',1)[1],30,.01)
near(p.travelTimes(mile,'tour',1)[1],60*(1.609344+3.048)/4,.01); near(p.travelTimes([...mile].reverse(),'tour',1)[1],60*(1.609344+3.048)/10,.01)
let offered = 0
for (const day of ['2027-07-15','2026-12-21']) {
  p.setDate(day)
  for (const [kind,list] of Object.entries(p.ideas)) for (const spec of list) {
    const trip = p.idea(spec,kind==='nordic')
    assert(trip,'No route for '+spec); offered++
    assert(trip.route.far*(trip.back?2:1)/1609.344<20)
    if (kind==='nordic') assert(trip.route.legs.every(l=>l.key==='road'),spec[1])
    if (day==='2026-12-21') assert.equal(trip.gate,kind==='hike'&&p.pastGate(p.placeNode(spec[0]).start)>=0)
  }
}
const track = p.idea(p.ideas.nordic.at(-1),true)
near(track.route.far/1609.344,4.5,.1,'ski road')
const gpx = p.gpxText(knob,'A & <b>')
assert.equal((gpx.match(/<trkpt /g)||[]).length,knob.pts.length)
assert(!gpx.includes('<b>')&&gpx.includes('&#38;')&&gpx.endsWith('</gpx>\n'))

// Season looks are smooth across the new year and stay in range.
for (let kind=0;kind<7;kind++) for (let day=1;day<=366;day++) {const {rgb,leaf}=p.treeLook(kind,day);assert(rgb.every(n=>n>=0&&n<=255)&&leaf>0&&leaf<=1)}
near(p.snowLines(366)[0],p.snowLines(1)[0],1); assert(p.snowLines(200)[0]>3400&&p.snowLines(20)[0]<1600)
assert.deepEqual(['2027-01-20','2027-05-15','2027-07-15','2027-10-03'].map(p.seasonName),['Winter','Spring','Summer','Fall'])

// Forest files hold one tree list in two parts.
const forest = gunzipSync(readFileSync('public/trees.bin')), grove = gunzipSync(readFileSync('public/grove.bin'))
const [trees,measured,cols,rows2,baseShare] = [0,4,8,12,16].map(i=>forest.readUInt32LE(i))
assert.deepEqual([cols,rows2],[40,20]); assert(measured>500000&&measured<=trees&&trees<4000000)
const counts = Array.from({length:800},(_,i)=>forest.readUInt32LE(20+4*i)), first = counts.map(n=>Math.floor((n*baseShare+99)/100)), sum = a=>a.reduce((x,y)=>x+y,0)
assert.equal(sum(counts),trees); assert.equal(forest.length,20+3200+320000+4*sum(first)); assert.equal(grove.length,4*(trees-sum(first)))
assert(forest.subarray(3220,323220).every(k=>k<=7))
assert(readFileSync('public/trees.bin').length<2500000&&readFileSync('public/grove.bin').length<7000000&&readFileSync('public/canopy.webp').length<4500000)

// "Plan with this" follows the whole trail section, and a link carries every stop.
for (const [key,part] of p.O.sections) {
  if (key==='road') continue
  const stops = p.alongTrail(key,part,false), route = p.buildRoute(stops), length = p.R[key].profiles[part].length
  near(route.far,length,Math.max(10,length*.005),key+' '+part); assert(stops.length<=p.maxStops,key+' needs '+stops.length+' stops')
  assert.equal(p.alongTrail(key,part,true)[0],stops.at(-1))
}
{
  const n = p.network(), stops = p.alongTrail('1301',0,false), go = '#go=hike,1,0,0.8;'+stops.map(v=>Math.round(n.x[v])+','+Math.round(n.y[v])).join(';')
  const read = p.openHash(go+'&d=2027-02-10')
  assert.equal(read.date,'2027-02-10'); assert.equal(read.start,0); assert.equal(read.pace,.8); assert.equal(read.stops,stops.length)
  near(read.far,p.buildRoute(stops).far,30)
  assert.equal(p.openHash(go+'&d=2026-13-45').date,'2027-02-10'); assert.equal(p.openHash('#go=hike,1,,9;1,1;2,2').stops,0)
  p.setDate('2027-04-15'); assert(p.gateClosed()); p.setDate('2028-07-15'); assert(!p.gateClosed()); p.setDate('2026-12-21')
}

// The winter gate notice follows the way in, including trails that start away from the pavement.
for (const [key,part,past] of [['1312',0,true],['1311',0,true],['1308',0,true],['1319',0,true],['1315',0,true],['1310',0,true],['1307',0,false],['1300',0,false],['1301',0,false],['1302',0,false],['1305',0,false],['1456',0,false],['BST-84',0,false]])
  assert.equal(p.pastGate(p.alongTrail(key,part,false)[0])>=0,past,key+' and the winter gate')

// The service worker prefers the network, then one complete saved set.
{
  const store = new Map(), handlers = {}, key = r => (typeof r==='string'?r:r.url).replace('https://a.test/','').replace(/\?.*/,'')||'./'
  const cache = name => ({match:async r=>store.get(name).get(key(r)),put:async(r,v)=>store.get(name).set(key(r),v)})
  let network
  vm.runInNewContext(read('sw.js'),{URL,Error,Promise,Set,clearTimeout,setTimeout:f=>setTimeout(f,20),fetch:r=>network(r),
    caches:{keys:async()=>[...store.keys()],open:async n=>cache(n)},
    self:{location:{origin:'https://a.test'},addEventListener:(n,f)=>handlers[n]=f,skipWaiting(){},clients:{claim(){}}}})
  const ask = async (path,mode='no-cors',clientId='c') => {
    let got; handlers.fetch({request:{url:'https://a.test/'+path,mode,method:'GET',headers:new Headers()},clientId,resultingClientId:'new',respondWith:r=>got=r})
    return (await got).text()
  }
  const answers = names => new Map(names.map(n=>[n,{text:async()=>'saved '+n}])), online = async r => new Response('live '+key(r)), offline = async () => {throw Error('offline')}
  network = online; assert.equal(await ask('data.js'),'live data.js')
  store.set('canyon-atlas-1',answers(['complete','./','Sources.html','data.js'])); store.set('canyon-atlas-2',answers(['./']))
  assert.equal(await ask('data.js'),'live data.js')
  network = offline
  assert.equal(await ask('','navigate'),'saved ./'); assert.equal(await ask('index.html','navigate'),'saved ./'); assert.equal(await ask('Sources.html','navigate'),'saved Sources.html')
  await assert.rejects(ask('late.jpg'))
  network = async () => new Response(new ReadableStream({start(){}})); assert.equal(await ask('data.js'),'saved data.js')
  network = async () => new Response('gone',{status:503}); assert.equal(await ask('data.js'),'saved data.js')
  network = online; assert.equal(await ask('data.js','no-cors','new'),'saved data.js'); assert.equal(await ask('data.js'),'live data.js')
}

// The saved copy lists real files, and only the page and its scripts.
const flight = read('flight.js'), offline = eval(flight.match(/const offlineFiles=(\[[^\]]+\])/)[1])
// The flight scrubber follows the sampled elevation, including between stops.
{
  const fields = {}, context = {document:{addEventListener(){}}, clamp:(v,a,b)=>Math.min(b,Math.max(a,v)), fmtFt:v=>v+' ft',
    $:id=>fields[id]??={setAttribute(k,v){this[k]=v},style:{setProperty(k,v){this[k]=v}}}}
  context.window=context
  vm.runInNewContext(flight,context)
  const pts=[[0,0,6200,0],[10,0,6300,10],[20,0,6400,20]]
  Object.assign(context.Flight,{pts,far:20,at:.5})
  context.flightProfile(pts)
  context.flightReading()
  assert.equal(fields.flightMarker.style.left,'25%')
  assert.equal(fields.flightMarker.style['--height'],'29.5px')
  assert.equal(fields.flightAt['aria-valuetext'],fields.flightWhere.textContent)
  assert.match(fields.flightWhere.textContent,/6250 ft$/)
  context.Flight.at=2
  context.flightReading()
  assert.equal(fields.flightMarker.style.left,'100%')
  assert.equal(fields.flightMarker.style['--height'],'7px')
  context.flightProfile(pts.toReversed())
  assert.equal(context.Flight.profileY(6200),37)
  context.flightProfile([pts[0],pts[0]])
  assert.equal(context.Flight.profileY(6200),22)
}
for (const file of offline) assert(file==='./'||names.includes(file),file)
for (const [,file] of read('index.html').matchAll(/<script[^>]+src="([^"]+)"/g)) assert(offline.includes(file),file+' missing offline')
assert(!/watchPosition[^]*?(fetch|localStorage)[^]*?function placeHere/.test(flight))
await import('./drawing_page.mjs')
console.log('Planning tools passed: '+trees.toLocaleString('en-US')+' trees ('+measured.toLocaleString('en-US')+' measured), '+O.joins.length+' trail joins, '+offered+' suggested routes, sun, snow, avalanche and coordinates.')
