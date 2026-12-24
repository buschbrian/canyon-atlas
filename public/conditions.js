// Snow stations, avalanche rating, slope angle, sun and shade, and the map readout.
// Ratings and readings disappear when they are out of date. Nothing here says that a slope or route is safe.
const slopeNames=['Under 25°','25–29°','30–34°','35–39°','40–44°','45° and over']
const slopeColors=['','#f7de60','#f0a030','#d95325','#aa2032','#5c2a6e']
const compass=['N','NE','E','SE','S','SW','W','NW']
const bands=[['high','Above 9,500 ft',9500,99999],['mid','8,000–9,500 ft',8000,9500],['low','Below 8,000 ft',0,8000]]
const Steep={facing:new Set(compass),bands:new Set(bands.map(b=>b[0])),image:null,state:'idle'}
const Sun={minute:null,day:''}
const snowStations=[{id:'1321:UT:SNTL',name:'Mill Creek Canyon',feet:6960,note:'Beside the canyon, about halfway up'},
 {id:'628:UT:SNTL',name:'Mill-D North',feet:8940,note:'Over the ridge in Big Cottonwood'}]
const Winter={snow:[],snowAt:0,danger:null,dangerAt:0,loading:false,tried:0}
const dangerNames={1:'Low',2:'Moderate',3:'Considerable',4:'High',5:'Extreme'}
const dangerColors={1:['#50b848','#0f2a10'],2:['#fff200','#2a2700'],3:['#f7941e','#2b1700'],4:['#ed1c24','#ffffff'],5:['#231f20','#ffffff']}

// The feed omits its offset. The matching product record gives the same times as UTC.
function dangerRating(feed,now=Date.now()){
 const p=feed?.features?.map(f=>f.properties).find(p=>p.center_id==='UAC'&&p.name==='Salt Lake')
 if(!p)return null
 const zone=t=>typeof t==='string'?Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t)?t:t+'Z'):NaN
 const from=zone(p.start_date),until=zone(p.end_date),level=Number(p.danger_level)
 if(p.off_season||!(from<=now&&now<until)||until-from>48*3600000||!Number.isInteger(level)||level<1||level>5)return null
 return {level,from,until,warning:Boolean(p.warning?.product)}
}
// Forest Service site status. Only the status, reason and date are used, because some descriptions in that list belong to other places.
const Sites={list:[],at:0}
const siteWords={'OPEN':'Open','OPEN WITH REDUCED SERVICES':'Open with reduced services','CLOSED':'Closed','CLOSED FOR SEASON':'Closed for the season'}
function siteReading({attributes:a}={},now=Date.now()){
 const word=a?.seasonal_operational_status,text=Object.hasOwn(siteWords,word)?siteWords[word]:null,at=Number(a?.infra_last_update)
 if(!text||!(at>0&&at<=now&&now-at<180*864e5))return null
 return {text,at,open:text.startsWith('Open'),works:/^CONSTRUCTION/.test(a.op_status_reason||'')}
}
// Sites share their coordinates with the mapped places, so distance is a safer match than a name.
function siteAt(list,x,y,now=Date.now()){
 return siteReading(list.find(({geometry:g})=>g&&Math.hypot(g.x-431000-x,4510000-g.y-y)<5),now)
}
// Station clocks stay on Pacific standard time all year, as the station record states (dataTimeZone -8).
function snowReading(record,now=Date.now()){
 const list=code=>(record?.data||[]).find(d=>d.stationElement?.elementCode===code)?.values
  ?.filter(v=>Number.isFinite(v.value)&&v.qcFlag!=='S').map(v=>({at:Date.parse(v.date.replace(' ','T')+':00-08:00'),value:v.value}))
  .filter(v=>v.at<=now+3600000)||[]
 const depth=list('SNWD'),water=list('WTEQ'),air=list('TOBS'),last=depth.at(-1)
 if(!last||now-last.at>12*3600000||last.value<0||last.value>400)return null
 const change=hours=>{
  const off=v=>Math.abs(v.at-(last.at-hours*3600000)),then=depth.reduce((a,v)=>off(v)<off(a)?v:a)
  return off(then)<=2*3600000?last.value-then.value:null
 }
 const recent=l=>l.at(-1)&&last.at-l.at(-1).at<=6*3600000?l.at(-1).value:null
 return {at:last.at,depth:last.value,water:recent(water),air:recent(air),day:change(24),three:change(72),
  series:depth.filter((v,i)=>i%6===0||i===depth.length-1)}
}
async function loadWinter(){
 if(Winter.loading)return
 Winter.loading=true;Winter.tried=Date.now();updateWinter()
 const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)
 await Promise.allSettled([
  getJSON('https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data?stationTriplets='+snowStations.map(s=>s.id).join()+
   '&elements=SNWD,WTEQ,TOBS&duration=HOURLY&returnFlags=true&beginDate='+day(-10)+'&endDate='+day(1)).then(v=>{
    if(!Array.isArray(v))throw Error()
    Winter.snow=v;Winter.snowAt=Date.now()
   }).catch(()=>{}),
  // The site list changes at most daily.
  Date.now()-Sites.at<3600000||getJSON('https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecInfraRecreationSites_02/MapServer/0/query?where='+encodeURIComponent("complex_name='MILLCREEK CANYON'")+
   '&outFields=seasonal_operational_status,op_status_reason,infra_last_update&outSR=26912&f=json').then(v=>{
    if(!v.features?.length)throw Error()
    Sites.list=v.features;Sites.at=Date.now()
   }).catch(()=>{})
 ])
 Winter.loading=false;updateWinter()
}
function updateWinter(){
 for(const [id,html] of [['winterMini',winterMini],['snowBody',snowBody],['dangerBody',dangerBody],['tripDanger',tripAvalanche],['sitesMini',sitesMini],['siteNow',siteNow]])if($(id))$(id).innerHTML=html()
}
const siteDate=at=>plainDate(new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Denver'}).format(at))
// A status can be older than the latest county announcement. Say so and leave both visible.
function siteAge(at,upper=true){
 const p=accessPeriod(today()),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Denver'}).format(at)
 return (upper&&p?.posted>day?' The county posted its road notice later, on '+plainDate(p.posted)+'.':'')+(date===today()?'':' This is the current listing, not one for your date.')
}
function siteNow(){
 if(place===null)return ''
 const here=D.places[place],s=siteAt(Sites.list,here[2],here[3])
 return s?'<p class="sitestatus'+(s.open?'':' shut')+'"><b>'+s.text+(s.works&&!s.open?' for construction or maintenance':'')+'</b><small>Forest Service listing, updated '+siteDate(s.at)+'.'+siteAge(s.at,zoneOf(here)!=='lower')+'</small></p>':''
}
function sitesMini(){
 const all=Sites.list.map(f=>siteReading(f)).filter(Boolean),shut=all.filter(s=>!s.open).length
 if(!all.length)return ''
 const oldest=siteDate(Math.min(...all.map(s=>s.at))),newest=siteDate(Math.max(...all.map(s=>s.at)))
 return '<p class="sitestatus'+(shut?' shut':'')+'"><b>'+shut+' of '+all.length+' Forest Service sites listed as closed</b><small>Updated '+(oldest===newest?newest:'between '+oldest+' and '+newest)+'.'+siteAge(Math.max(...all.map(s=>s.at)))+' <button class="textbtn" data-cat="PICNIC SITE">See places</button></small></p>'
}
const reading=s=>snowReading(Winter.snow.find(r=>r.stationTriplet===s.id))
const signed=n=>n===null?'—':(n>0?'+':n<0?'−':'')+Math.abs(n)+' in'
function rating(){return Date.now()-Winter.dangerAt<3*3600000?dangerRating(Winter.danger):null}
function dangerBody(){
 const d=rating()
 if(!d)return '<section class="danger none"><div class="caps">Avalanche danger · Salt Lake zone</div><strong>'+(Winter.loading?'Checking…':'No current rating here')+'</strong><p>Read the Utah Avalanche Center forecast before any travel on or below steep snow.</p>'+link('avy')+'</section>'
 const [bg,fg]=dangerColors[d.level]
 return '<section class="danger"><div class="line"><div><div class="caps">'+(date===today()?'Avalanche danger':'Today’s rating, not for your date')+' · Salt Lake zone</div><strong>'+dangerNames[d.level]+'</strong></div><b class="level" style="background:'+bg+';color:'+fg+'">'+d.level+'<small>of 5</small></b></div>'+
  (d.warning?'<p class="hazard">An avalanche warning is in effect. Read the forecast.</p>':'')+
  '<p>Issued '+clockMT(d.from)+' MT, valid to '+clockMT(d.until)+' MT. This is one number for the whole zone. Danger varies by elevation and the way a slope faces.</p>'+link('avy')+'</section>'
}
function sparkline(series){
 if(series.length<4)return ''
 const hi=Math.max(6,...series.map(v=>v.value)),a=series[0].at,b=series.at(-1).at
 const d=series.map((v,i)=>(i?'L':'M')+(120*(v.at-a)/(b-a)).toFixed(1)+' '+(30-26*v.value/hi).toFixed(1)).join('')
 return '<svg class="spark" viewBox="0 0 120 32" role="img" aria-label="Snow depth over ten days, now '+series.at(-1).value+' inches"><path d="'+d+'L120 32H0Z" fill="#7fa8c455"/><path d="'+d+'" fill="none" stroke="#2c678c" stroke-width="1.8"/></svg>'
}
function snowBody(){
 return snowStations.map(s=>{
  const r=reading(s)
  return '<div class="station"><div class="line"><div><b>'+s.name+'</b><small>'+s.feet.toLocaleString('en-US')+' ft · '+s.note+'</small></div>'+(r?sparkline(r.series):'')+'</div>'+
   (r?'<div class="snowvals"><div><b>'+r.depth+' in</b>Depth</div><div><b>'+signed(r.day)+'</b>24 hours</div><div><b>'+signed(r.three)+'</b>3 days</div><div><b>'+(r.air===null?'—':Math.round(r.air)+'°F')+'</b>Air</div></div><small>'+clockMT(r.at)+' MT · Provisional'+(r.water===null?'':' · '+r.water+' in water content')+'</small>'
   :'<p class="sub">'+(Winter.loading?'Checking the station…':'No reading from the last 12 hours.')+'</p>')+'</div>'
 }).join('')
}
function winterMini(){
 const d=rating(),r=reading(snowStations[0]),top=reading(snowStations[1])
 if(date!==today()||!(dayRules(date).cold||r?.depth>0||d))return ''
 if(!r&&!top&&!d)return '<button data-nav="Weather" class="mini snowmini"><b>Snow and avalanche information</b><span>›</span></button>'
 return '<button data-nav="Weather" class="mini snowmini"><span><small>Snow at 6,960 ft · 8,940 ft</small><br><b>'+(r?r.depth+' in':'—')+' · '+(top?top.depth+' in':'—')+'</b>'+(r&&r.day>0?' <em>'+signed(r.day)+' in 24 h</em>':'')+(r||top||d?'<br><small>'+[r||top?'Snow '+clockMT((r||top).at):'',d?'Rating '+clockMT(d.from):''].filter(Boolean).join(' · ')+' MT</small>':'')+'</span>'+
  (d?'<i class="chip" style="background:'+dangerColors[d.level][0]+';color:'+dangerColors[d.level][1]+'">Avalanche: '+dangerNames[d.level]+'</i>':'<i class="chip plain">Avalanche: read forecast</i>')+'</button>'
}

// Sun position from the low-precision Astronomical Almanac formula, good to a small fraction of a degree.
function sunAt(ms,lat=40.692,lon=-111.70){
 const r=Math.PI/180,d=ms/864e5-10957.5,g=(357.529+.98560028*d)*r
 const l=(280.459+.98564736*d+1.915*Math.sin(g)+.02*Math.sin(2*g))*r,e=(23.439-.00000036*d)*r
 const dec=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))
 const turn=((18.697374558+24.06570982441908*d)*15+lon)*r-ra
 return {altitude:Math.asin(Math.sin(lat*r)*Math.sin(dec)+Math.cos(lat*r)*Math.cos(dec)*Math.cos(turn)),
  azimuth:Math.atan2(-Math.sin(turn),Math.tan(dec)*Math.cos(lat*r)-Math.sin(lat*r)*Math.cos(turn))}
}
function mountainTime(day,minute){
 const guess=Date.parse(day+'T00:00:00Z')+minute*60000+7*3600000
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Denver',hour:'numeric',hourCycle:'h23'}).format(guess))
 const want=((Math.floor(minute/60)%24)+24)%24
 return guess-(((hour-want+36)%24)-12)*3600000
}
function daylight(day){
 const up=m=>sunAt(mountainTime(day,m)).altitude>-.01454
 const edge=(a,b)=>{const first=up(a);while(b-a>.5){const m=(a+b)/2;up(m)===first?a=m:b=m}return Math.round(b)}
 return {rise:edge(180,780),set:edge(780,1380)}
}
const clock=m=>{m=Math.round(m);const day=Math.floor(m/1440);m=((m%1440)+1440)%1440;return (Math.floor(m/60)%12||12)+':'+String(m%60).padStart(2,'0')+(m<720?' am':' pm')+(day>0?' next day':'')}
// Shadows sweep away from the sun one mesh row or column at a time.
function castShade(z,cols,rows,cell,sun){
 const shade=new Uint8Array(cols*rows)
 if(sun.altitude<=0)return shade.fill(1)
 const ex=Math.sin(sun.azimuth),ey=-Math.cos(sun.azimuth),wide=Math.abs(ex)>=Math.abs(ey)
 const main=wide?ex:ey,side=(wide?ey:ex)/Math.abs(main),step=Math.sign(main)
 const n=wide?cols:rows,m=wide?rows:cols,drop=cell*Math.hypot(1,side)*Math.tan(sun.altitude)
 const at=(a,b)=>wide?a+cols*b:b+cols*a
 let before=new Float32Array(m).fill(-1e9),now=new Float32Array(m)
 for(let s=0,a=step>0?n-1:0;s<n;s++,a-=step){
  for(let b=0;b<m;b++){
   const from=b+side,lo=Math.floor(from),t=from-lo
   const high=s&&lo>=0&&lo+1<m?before[lo]*(1-t)+before[lo+1]*t-drop:-1e9
   const k=at(a,b)
   if(high>z[k]+2)shade[k]=1
   now[b]=Math.max(high,z[k])
  }
  const swap=before;before=now;now=swap
 }
 return shade
}
// One point, traced toward the sun over the same terrain. Trees and buildings are left out.
function inSun(x,y,sun){
 if(sun.altitude<=0)return false
 const ex=Math.sin(sun.azimuth),ey=-Math.cos(sun.azimuth),climb=Math.tan(sun.altitude),z=elev(x,y)+2
 Sun.top??=mesh.reduce((a,b)=>Math.max(a,b),0)
 for(let d=30;d<9000;d+=d<600?25:50){
  const line=z+d*climb
  if(line>Sun.top)return true
  const u=x+ex*d,v=y+ey*d
  if(u<0||v<0||u>WIDE||v>HIGH)return true
  if(elev(u,v)>line)return false
 }
 return true
}
function sunMinute(){
 if(Sun.day!==date||Sun.minute===null){
  const now=new Date(),p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Denver',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(now).map(a=>[a.type,Number(a.value)]))
  const {rise,set}=daylight(date),m=p.hour*60+p.minute
  Sun.minute=date===today()&&m>rise&&m<set?m:Math.min(set-60,Math.max(rise+60,720));Sun.day=date
 }
 return Sun.minute
}
function paintSun(){
 const on=visible.sun&&era==='relief',u=Forest.uniforms
 if(!on){
  if(Forest.shadow){Forest.shadow=null;Forest.shadeKey=''}
  if(u){u.dim.value=0;u.light.value.set(-.55,.6,.85).normalize()}
  return
 }
 const minute=sunMinute(),key=date+minute,sun=sunAt(mountainTime(date,minute))
 if(Forest.shadeKey!==key){
  Forest.shadow=castShade(mesh,LINE,ROWS+1,STEP,sun);Forest.shadeKey=key
  const field=Forest.shadow
  Sun.mask=smallMask(LINE,ROWS+1,p=>{for(let k=0;k<field.length;k++){p[4*k]=18;p[4*k+1]=32;p[4*k+2]=66;p[4*k+3]=field[k]?255:0}})
 }
 if(u){u.dim.value=1;u.light.value.set(Math.sin(sun.azimuth)*Math.cos(sun.altitude),Math.cos(sun.azimuth)*Math.cos(sun.altitude),Math.max(.05,Math.sin(sun.altitude))).normalize()}
 ctx.globalAlpha=.54;ctx.imageSmoothingQuality='high';ctx.drawImage(Sun.mask,-2.5,-2.5,PX+5,PY+5);ctx.globalAlpha=1
}
function loadSteep(){
 if(Steep.state!=='idle')return
 Steep.state='loading'
 const picture=new Image()
 picture.src='slope.png'
 picture.decode().then(()=>{Steep.image=picture;Steep.state='ready';paint()}).catch(()=>{Steep.state='failed';updateLook()}).then(()=>{if(spot)drawSpot()})
}
function paintSteep(){
 if(!visible.slope||era!=='relief')return
 if(!Steep.image){loadSteep();return}
 let source=Steep.image
 const all=Steep.facing.size===8&&Steep.bands.size===3
 if(!all){
  const key=[...Steep.facing,...Steep.bands].join()
  if(Steep.key!==key){
   const keep=smallMask(LINE,ROWS+1,p=>{
    for(let j=0,k=0;j<=ROWS;j++)for(let i=0;i<LINE;i++,k++){
     const feet=mesh[k]*3.28084,band=bands.find(b=>feet>=b[2]&&feet<b[3])
     p[4*k+3]=Steep.bands.has(band[0])&&Steep.facing.has(facingName(...meshFacing(i,j)))?255:0
    }
   })
   const [c,g]=layerCanvas('steep')
   g.drawImage(Steep.image,0,0,c.width,c.height)
   g.globalCompositeOperation='destination-in';g.drawImage(keep,-c.width/COLS/2,-c.height/ROWS/2,c.width*LINE/COLS,c.height*(ROWS+1)/ROWS)
   Steep.key=key
  }
  source=Forest.steep
 }
 ctx.drawImage(source,0,0,PX,PY)
}
// Downhill direction. dx and dy are rise per meter east and south.
function facingName(dx,dy){return compass[Math.round((Math.atan2(-dx,dy)*180/Math.PI+360)%360/45)%8]}
function slopeClass(x,y){
 if(!Steep.image)return null
 const c=document.createElement('canvas')
 c.width=c.height=1
 const g=c.getContext('2d',{willReadFrequently:true})
 g.drawImage(Steep.image,clamp(Math.floor(x/CELL),0,PX-1),clamp(Math.floor(y/CELL),0,PY-1),1,1,0,0,1,1)
 const [r,b,l,a]=g.getImageData(0,0,1,1).data
 if(a<20)return 0
 return slopeColors.map((s,i)=>i?hexRGB(s).reduce((t,n,q)=>t+Math.abs(n-[r,b,l][q]),0):1e9).reduce((m,n,i,all)=>n<all[m]?i:m,1)
}
function groundAt(px,py){
 if(!tilt||!renderer){
  const dx=(px-w/2)/factor,dy=(py-h/2)/factor,s=Math.sin(angle),c=Math.cos(angle)
  return [x0+c*dx+s*dy,y0-s*dx+c*dy]
 }
 const ray=new THREE.Raycaster()
 ray.setFromCamera(new THREE.Vector2(px/w*2-1,1-py/h*2),cam)
 const hit=ray.intersectObject(land)[0]
 return hit?[hit.point.x+WIDE/2,HIGH/2-hit.point.y]:null
}
let spot=null
function showSpot(px,py){
 const at=groundAt(px,py)
 if(!at||at[0]<0||at[1]<0||at[0]>WIDE||at[1]>HIGH){hideSpot();return}
 spot=at
 if(Steep.state==='idle')loadSteep()
 drawSpot();redraw()
}
function hideSpot(){if(spot){spot=null;$('spot').hidden=true;redraw()}}
function drawSpot(){
 const [x,y]=spot,[dx,dy]=meshFacing(Math.round(x/STEP),Math.round(y/STEP)),steep=slopeClass(x,y),{lat,lon}=toLatLon(x,y)
 let trees=''
 if(Forest.state==='ready'){
  const c=document.createElement('canvas');c.width=c.height=1
  const g=c.getContext('2d',{willReadFrequently:true})
  g.drawImage(Forest.picture,clamp(x/CELL-3,0,PX-6),clamp(y/CELL-3,0,PY-6),6,6,0,0,1,1)
  const alpha=g.getImageData(0,0,1,1).data[3],cover=alpha>=230?80:Math.round((alpha+12)/30)*10,k=Forest.kinds[Math.min(COLS*ROWS-1,Math.floor(x/STEP)+COLS*Math.floor(y/STEP))]
  trees=cover<15?'Open ground':(k===7?'Aspen and conifer':forestKinds[k])+' · '+(cover===80?'80% cover or more':'about '+cover+'% cover')
 }
 $('spot').hidden=false
 $('spot').innerHTML='<button class="x" id="spotClose" aria-label="Close map reading">×</button><b>'+fmtFt(Math.round(elev(x,y)*3.28084/10)*10)+'</b><span>'+(steep===null?Steep.state==='failed'?'Slope not available':'Reading slope…':slopeNames[steep]+(Math.hypot(dx,dy)>.08?' · faces '+facingName(dx,dy):''))+'</span>'+(trees?'<span>'+trees+'</span>':'')+
  '<small>'+lat.toFixed(5)+', '+lon.toFixed(5)+'</small>'
}
function placeSpot(){
 const mark=$('spotMark')
 mark.hidden=!spot||era!=='relief'
 if(mark.hidden)return
 const [x,y]=project(...spot)
 mark.style.left=x+'px';mark.style.top=y+'px'
}
// EPSG 26912 back to latitude and longitude, using the Krüger series to well under a centimeter.
function toLatLon(x,y){
 const E=431000+x,N=4510000-y,a=6378137,f=1/298.257222101,n=f/(2-f),A=a/(1+n)*(1+n*n/4+n**4/64)
 const xi=N/.9996/A,eta=(E-500000)/.9996/A
 const b=[n/2-2*n*n/3+37*n**3/96,n*n/48+n**3/15,17*n**3/480]
 let u=xi,v=eta
 b.forEach((c,i)=>{const k=2*(i+1);u-=c*Math.sin(k*xi)*Math.cosh(k*eta);v-=c*Math.cos(k*xi)*Math.sinh(k*eta)})
 const chi=Math.asin(Math.sin(u)/Math.cosh(v)),d=[2*n-2*n*n/3-2*n**3,7*n*n/3-8*n**3/5,56*n**3/15]
 const lat=chi+d.reduce((s,c,i)=>s+c*Math.sin(2*(i+1)*chi),0)
 return {lat:lat*180/Math.PI,lon:-111+Math.atan2(Math.sinh(v),Math.cos(u))*180/Math.PI}
}
function fromLatLon(lat,lon){
 const r=Math.PI/180,f=1/298.257222101,n=f/(2-f),e=Math.sqrt(f*(2-f)),A=6378137/(1+n)*(1+n*n/4+n**4/64),s=Math.sin(lat*r),l=(lon+111)*r
 const t=Math.sinh(Math.atanh(s)-e*Math.atanh(e*s)),xi=Math.atan2(t,Math.cos(l)),eta=Math.atanh(Math.sin(l)/Math.hypot(1,t))
 const b=[n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240]
 let u=xi,v=eta
 b.forEach((c,i)=>{const k=2*(i+1);u+=c*Math.sin(k*xi)*Math.cosh(k*eta);v+=c*Math.cos(k*xi)*Math.sinh(k*eta)})
 return [500000+.9996*A*v-431000,4510000-.9996*A*u]
}
function slopePanel(){
 const petals=compass.map((n,i)=>{
  const a=(i*45-112.5)*Math.PI/180,b=a+Math.PI/4,p=t=>(50+44*Math.cos(t)).toFixed(1)+' '+(50+44*Math.sin(t)).toFixed(1),m=a+Math.PI/8,on=Steep.facing.has(n)
  return '<g role="checkbox" tabindex="0" aria-checked="'+on+'" aria-label="Slopes facing '+n+'" data-facing="'+n+'"><path d="M50 50L'+p(a)+'A44 44 0 0 1 '+p(b)+'Z" class="'+(on?'on':'')+'"/><text x="'+(50+31*Math.cos(m)).toFixed(1)+'" y="'+(53.5+31*Math.sin(m)).toFixed(1)+'">'+n+'</text></g>'
 }).join('')
 return '<section class="steepbox"><div class="line"><h2>Slope angle</h2><label class="switch"><input type="checkbox" data-look="slope" '+(visible.slope?'checked':'')+'> Show on map</label></div>'+
  '<div class="ramp">'+slopeColors.slice(1).map((c,i)=>'<span><i style="background:'+c+'"></i>'+['25°','30°','35°','40°','45°+'][i]+'</span>').join('')+'</div>'+
  '<div class="filter"><svg viewBox="0 0 100 100" aria-label="Filter by the direction slopes face">'+petals+'</svg><div><b>Match the forecast</b><p>Pick the directions and elevations the avalanche forecast calls out.</p>'+
  bands.map(([k,n])=>'<label><input type="checkbox" data-band="'+k+'" '+(Steep.bands.has(k)?'checked':'')+'> '+n+'</label>').join('')+'<button class="textbtn" id="allFacing">Show all</button></div></div>'+
  '<p class="sub">From one-meter LiDAR averaged to 5 m. Most slides start on 30–45° slopes, and they can run onto flat ground below or be triggered from it. Cliffs, small rolls, snow shape and runout are not shown. No color does not mean safe. Tap bare map for a reading.</p></section>'
}
function sunPanel(){
 const m=sunMinute(),{rise,set}=daylight(date)
 return '<div class="line"><b id="sunLabel">'+clock(m)+'</b><small>Sun '+clock(rise)+' – '+clock(set)+'</small></div><input type="range" id="sunTime" min="'+rise+'" max="'+set+'" step="5" value="'+m+'" aria-label="Time of day for sun and shade"><small>Shade from terrain only, not trees.</small>'
}
