// Checks on things outside this repository: the data feeds, the county pages behind the access rules,
// the road files in City storage and a published site. No option runs the feeds, pages and review date.
//   --site URL     a published atlas matches this commit
//   --road         every road file is in storage with the right size and one in forty has the right content
//   --road --full  every road file has the right content (about 170 MB)
//   --accept       record the county pages as they read now, after reviewing public/access.js against them
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import vm from 'node:vm'

const args = process.argv.slice(2), has = a => args.includes(a), read = f => readFileSync(new URL('../'+f,import.meta.url))
const sha = b => createHash('sha256').update(b).digest('hex'), problems = []
const check = async (name,run) => {
  try {console.log('ok    '+name+' '+(await run()||''))}
  catch (e) {problems.push(name);console.log('FAIL  '+name+' · '+e.message)}
}
const get = async (url,options={}) => {
  for (let n=0;;n++) {
    try {
      const r = await fetch(url,{signal:AbortSignal.timeout(30000),...options})
      if (r.ok||r.status<500||n===2) return r
    } catch (e) {if (n===2) throw Error(e.cause?.code||e.message)}
    await new Promise(r=>setTimeout(r,3000*(n+1)))
  }
}
const json = async url => {const r = await get(url);assert(r.ok,'HTTP '+r.status);return r.json()}

if (has('--site')) {
  const site = new URL(args[args.indexOf('--site')+1])
  await check('site headers',async () => {
    const r = await get(site), want = JSON.parse(read('public/staticwebapp.config.json')).globalHeaders
    assert.equal(r.status,200)
    for (const [k,v] of Object.entries(want)) assert.equal(r.headers.get(k),v,k)
    assert.equal((await get(new URL('no-such-page',site))).status,404)
  })
  for (const f of ['index.html','app.js','access.js','route.js','data.js','sw.js']) await check('site '+f,async () => {
    const r = await get(new URL(f,site)); assert.equal(r.status,200)
    assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(read('public/'+f)),'differs from this commit')
  })
}

if (has('--road')) await check('road files',async () => {
  const {files,road} = JSON.parse(read('tools/road.json')), list = Object.entries(road)
  const one = async ([name,[size,hash]],i) => {
    const whole = has('--full')||i%40===0
    const r = await get(files+name,{method:whole?'GET':'HEAD',headers:{Origin:process.env.ORIGIN||'https://atlas.example','Accept-Encoding':'identity'}})
    assert.equal(r.status,200,name+' HTTP '+r.status)
    assert(r.headers.get('access-control-allow-origin'),name+' cannot be read by the site')
    if (whole) assert.equal(sha(Buffer.from(await r.arrayBuffer())),hash,name+' content')
    else assert.equal(Number(r.headers.get('content-length')),size,name+' size')
  }
  for (let i=0;i<list.length;i+=16) await Promise.all(list.slice(i,i+16).map((f,k)=>one(f,i+k)))
  return list.length+' files'
})

if (!has('--site')&&!has('--road')||has('--accept')) {
  // The feeds are read by the same functions the page uses. A null reading means the page would show nothing.
  const app = String(read('public/app.js')), url = f => String(read('public/conditions.js')).match(new RegExp("'(https://"+f+"[^']*)'"))[1]
  const page = {atob,Intl,URLSearchParams,window:{},today:()=>new Date().toISOString().slice(0,10)}
  vm.runInNewContext(['data','access','conditions'].map(n=>read('public/'+n+'.js')).join('\n')+'\nconst R=D.routes;var date=today(),place=null\n'+
    app.match(/function fresh\([^]*?\n}/)[0]+app.match(/const pointsWX=\[[^]*?\n\]/)[0]+
    '\nObject.assign(window,{D,Access,dangerRating,snowReading,siteReading,siteAt,snowStations,fresh,pointsWX})',page)
  const p = page.window, now = Date.now()

  for (const wx of p.pointsWX) await check('forecast '+wx.name,async () => {
    const {properties:data} = await json('https://api.weather.gov/gridpoints/SLC/'+wx.grid+'/forecast/hourly')
    assert(p.fresh({at:now,data},now),'no current hour')
    assert(Array.isArray((await json('https://api.weather.gov/alerts/active?point='+wx.lat+','+wx.lon)).features),'alerts')
  })
  await check('snow stations',async () => {
    const day = n => new Date(now+n*864e5).toISOString().slice(0,10)
    const v = await json(url('wcc')+p.snowStations.map(s=>s.id).join()+'&elements=SNWD,WTEQ,TOBS&duration=HOURLY&returnFlags=true&beginDate='+day(-10)+'&endDate='+day(1))
    const old = p.snowStations.filter(s=>!p.snowReading(v.find(r=>r.stationTriplet===s.id),now)).map(s=>s.name)
    assert(!old.length,'no current reading from '+old.join(', '))
  })
  await check('Forest Service sites',async () => {
    const v = await json(url('apps.fs')+encodeURIComponent("complex_name='MILLCREEK CANYON'")+'&outFields=seasonal_operational_status,op_status_reason,infra_last_update,fee_description&outSR=26912&f=json')
    assert(v.features?.length>=15,'only '+(v.features?.length||0)+' sites')
    const unread = v.features.filter(f=>!p.siteReading(f,now)).map(f=>f.attributes.seasonal_operational_status)
    assert(!unread.length,'unknown or old status: '+unread.join(', '))
    const matched = p.D.places.filter(q=>p.siteAt(v.features,q[2],q[3],now)).length
    assert(matched>=16,'only '+matched+' mapped places have a status')
    const priced = v.features.map(f=>/\$ ?(\d+) (?:per|\/) ?(?:vehicle|car|c)/.exec(f.attributes.fee_description||'')?.[1]).filter(Boolean)
    assert(priced.length&&priced.every(n=>'$'+n===p.Access.fees.car),'the vehicle fee now reads $'+[...new Set(priced)].join(', $'))
    return v.features.length+' sites, '+matched+' mapped places, $'+priced[0]+' a vehicle on '+priced.length
  })
  await check('access rule review',() => {
    const left = Math.ceil((Date.parse(p.Access.reviewBy)-now)/864e5)
    assert(left>30,'public/access.js needs a review by '+p.Access.reviewBy)
    return left+' days left'
  })

  const file = 'tests/county-pages.json', known = JSON.parse(read(file)), seen = {}
  for (const address of Object.keys(known)) await check('county page '+address.split('/').at(-2),async () => {
    const r = await get(address); assert(r.ok,'HTTP '+r.status)
    const main = (await r.text()).match(/<main[^]*?<\/main>/)?.[0]; assert(main,'no main content')
    const clean = main.replace(/<(script|style)[^]*?<\/\1>/g,' ')
    const text = clean.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(), hrefs = [...clean.matchAll(/href="([^"#?]+)/g)].map(m=>m[1]).sort().join(' ')
    seen[address] = sha(text+hrefs).slice(0,16)
    if (!has('--accept')) assert.equal(seen[address],known[address],'the page changed. Review '+address)
  })
  if (has('--accept')) {
    assert.equal(Object.keys(seen).length,Object.keys(known).length,'Some pages did not load. Nothing was recorded.')
    writeFileSync(new URL('../'+file,import.meta.url),JSON.stringify(seen,null,1)+'\n')
  }
  console.log('note  The Forest Service website refuses automated visits. Read its alerts page by hand: https://www.fs.usda.gov/r04/uinta-wasatch-cache/alerts')
}
if (problems.length) {console.log('\n'+problems.length+' problem'+(problems.length===1?'':'s')+': '+problems.join(', '));process.exitCode=1}
