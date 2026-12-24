const $=id=>document.getElementById(id),view=$('view'),panel=$('panel'),R=D.routes
const county='https://www.saltlakecounty.gov/',parks=county+'parks-recreation/parks-trails/millcreek-canyon/',alerts='https://www.fs.usda.gov/r04/uinta-wasatch-cache/alerts'
const links={
 fees:['https://www.fs.usda.gov/r04/uinta-wasatch-cache/recreation/mill-creek-canyon','Forest Service fees'],
 directions:['https://www.fs.usda.gov/r04/uinta-wasatch-cache/recreation/trails/big-water-trail-312','Directions & collection'],
 booth:[parks,'County booth hours'],
 rules:[parks,'County rules'],reservations:[parks+'millcreek-canyon-reservations/','County picnic reservations'],
 leash:[alerts+'/mill-creek-canyon-leash-restrictions','Forest leash order'],developed:[county+'globalassets/2-parks--rec/parks--trails/trails/millcreek-canyon-yurt-forest-service-v0923-2.pdf#page=2','Developed-site rules'],
 waters:[ 'https://www.slc.gov/utilities/watershed/rules/','Watershed rules'],alerts:[alerts,'Forest alerts'],
 project:[county+'regional-development/planning-transportation/plans-projects/upper-mill-creek-canyon-road-improvements-project/','Road project'],
 winter:[county+'regional-development/upper-mill-creek-canyon-road-updates/end-of-year-construction-update-2026/','Winter update'],
 order:[alerts+'/mill-creek-canyon-upper-area-road-picnic-site-and-trailhead-closure','Closure order']
}
function link(k){return '<a target="_blank" rel="noopener" href="'+links[k][0]+'">'+links[k][1]+' ↗</a>'}
const iconPaths={
 dog:'M8 14Q5 15 5 18C5 22 9 20 12 20S19 22 19 18Q19 15 16 14Q12 8 8 14ZM4 7a2 2.5 0 1 0 .1 0M9 2a2 2.5 0 1 0 .1 0M15 2a2 2.5 0 1 0 .1 0M20 7a2 2.5 0 1 0 .1 0',
 bike:'M5.5 12a4.5 4.5 0 1 0 .01 0M18.5 12a4.5 4.5 0 1 0 .01 0M5.5 16.5 10 8h5.5L11 16.5H5.5M11 16.5 8 5H6M18.5 16.5 15 4H12M8 5h2',
 road:'M9 3 3 21M15 3l6 18M12 4v3m0 4v3m0 4v3',
 park:'M4 3h16v18H4zM10 17V7h3a3 3 0 0 1 0 6h-3',
 table:'M4 8h16M1 14h22M9 8 4 21M15 8l5 13M12 14v4',
 peak:'M2 19 10 5l4 8 3-4 5 10H2ZM7 11l3 2 2-3',
 date:'M3 5H21V21H3ZM3 10H21M8 3v4M16 3v4'
}
function icon(k){return '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+iconPaths[k]+'"/></svg>'}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
let date=today(),part=0,reverse=false,sample=0,category='PARKING',groupOnly=false,placeQuery='',activeProfile=null
let lastToday=date,followToday=true
const gateIndex=D.places.findIndex(p=>p[0]==='Winter Gate')
const picnic={
 'Church Fork':[['John Neff',50],['Fred Foyer',50]],
 'South Box Elder':[['Edmund Elsworth',25]],
 'Upper Box Elder':[['Alva Alexander',25],['Amy Smith',25],['Sara Skidmore',25]],
 'Terraces':[['Archibald Gardner',50],['Chauncey Porter',50],['Charles Stillman',50],['Bowman Fork',100]]
}
const picnicText={
 'Church Fork':'North side, 2.3 miles beyond the fee station. Walk-up tables are also listed.',
 'South Box Elder':'South side, 2.6 miles beyond the fee station. Walk-up tables are also listed.',
 'Upper Box Elder':'About half a mile beyond South Box Elder, on the left.',
 'Terraces':'South side, 3.8 miles beyond the fee station. Check the side road before driving up.',
 'Maple Grove':'Shares the Winter Gate parking area. A footbridge leads to the tables.'
}
function dayRules(d){
 const md=d.slice(5),odd=Number(d.slice(8))%2===1
 const cold=md>='11-01'||md<='03-31',spring=md>='04-01'&&md<'07-01'
 const period=accessPeriod(d),is=kind=>period?.kind===kind
 const closed=is('closed'),announced=is('announced'),works=is('works')
 const valid=d>=Access.usual[0]&&d<=Access.usual[1]
 let road,info
 if(period){
  road=works&&cold?'Winter vehicle closure':period.road;info=period.info
 }else if(cold){
  road='Winter vehicle closure';info='The upper road normally closes to cars Nov 1. Check access for nonmotorized use and any temporary orders.'
 }else if(spring){
  road='Spring reopening varies';info='Vehicle access above Maple Grove resumes when conditions permit in late spring or later. Check the gate before planning to drive up.'
 }else{
  road='Check upper road access';info='The usual vehicle closure begins Nov 1. Check for construction, weather and temporary closures before visiting.'
 }
 return {cold,spring,works,source:period?.source||'rules',closed,announced,valid,odd,road,info,blocked:cold||closed,
 dogs:!valid?'Check current dog rules':odd?'Off leash on eligible trails only':'Leash required throughout',
 bikes:closed?'Closure order takes priority':!valid?'Check bike restrictions':odd?'No bikes on three upper trails':'Even-day bike access on three upper trails'}
}
function dateBar(){
 $('when').value=date
 $('parity').textContent=(dayRules(date).odd?'Odd':'Even')+' day'
 $('today').disabled=date===today()
 $('dateLabel').textContent=new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'})
}
function changeDate(value,follow=false){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2025-01-01'||value>'2036-12-31'){dateBar();return}
 followToday=follow;date=value;dateBar();renderPanel();paint()
}
function syncDay(now=today()){
 if(now===lastToday)return
 lastToday=now
 if(followToday)changeDate(now,true)
 else dateBar()
}
$('when').onchange=e=>changeDate(e.target.value)
function ruleCard(iconID,title,headline,text,sources){
 return '<section class="rule"><div class="symbol">'+icon(iconID)+'</div><div><div class="caps">'+title+'</div><strong>'+headline+'</strong><p>'+text+'</p><small>'+sources+'</small></div></section>'
}
function linkRow(key,label){return '<button data-cat="'+key+'" class="quick">'+icon(key==='PARKING'?'park':'table')+label+' <span>›</span></button>'}
function shortcuts(){return '<div class="quicklinks">'+linkRow('PARKING','Parking')+linkRow('PICNIC SITE','Picnics')+'</div>'}
let entrance=false,previousTilt=true
function entrancePanel(){
 return '<button class="textbtn" data-nav="Plan">← Back to visit plan</button>'+
 '<h2>Entrance & fee booth</h2><p>From <b>Wasatch Boulevard</b>, take <b>3800 South</b> east. Continue straight onto Mill Creek Canyon Road. The booth is about '+D.boothMiles+' mi from the intersection.</p>'+
 '<button class="textbtn" data-detail="booth">Explore the fee booth area in 3D →</button>'+
 overdueNote()+'<section class="feeInfo"><div class="caps">Pay on your way out</div><div class="line"><strong>'+Access.fees.car+' per vehicle</strong><b>'+Access.fees.senior+' senior</b></div><p>Buy passes at the booth. Bring a card. No cash accepted.</p><div class="line"><span>Annual pass</span><b>'+Access.fees.annual+' · '+Access.fees.annualSenior+' senior</b></div></section>'+
 '<h2>Posted booth hours</h2>'+Access.booth.map(([season,hours])=>'<div class="line"><span>'+season+'</span><b>'+hours+'</b></div>').join('')+
 '<p class="sub">Staffing can vary. Follow posted payment instructions if the booth is unattended. These hours apply to the booth only.</p>'+
 '<p>'+link('booth')+'　'+link('fees')+'</p><p>'+link('directions')+'</p>'+
 '<button class="action" data-entrance="1">Recenter entrance</button>'+roadNote(true)
}
function showEntrance(){
 if(!entrance)previousTilt=tilt
 entrance=true;tab='Plan';selected='';place=null;era='relief';visible.roads=true
 tilt=false;angle=0;zoom=10.5;x0=(D.junction[0]+D.booth[0])/2;y0=D.junction[1]
 document.body.classList.remove('full');renderPanel();paint()
}
function overdueNote(){
 return rulesOverdue()?'<div class="notice">'+icon('date')+'<div><b>Confirm access rules before you go</b><br>These rules were last checked '+plainDate(Access.reviewed)+'. '+link('rules')+'　'+link('alerts')+'</div></div>':''
}
function plan(){
 if(entrance)return entrancePanel()
 const q=dayRules(date)
 return '<div class="line"><h2>Plan your visit</h2><button class="textbtn" data-nav="Trails">Find a trail →</button></div><div id="wxMini">'+weatherMini()+'</div><div id="winterMini">'+winterMini()+'</div><button class="entrance routeLink" id="openTrip"><span><b>Build a route</b><small>Distance, time, sun and turnaround</small></span><span>Start →</span></button><button class="entrance" data-entrance="1"><span><b>Entrance & fee booth</b><small>Wasatch Blvd · 3800 South</small></span><span>Show entrance →</span></button><button class="entrance detailLink" data-detail="wasatch"><span>'+(window.canyonInfo?'<b>Continuous road LiDAR</b><small>Ride all 9.21 miles · about 15 MB a mile</small>':'<b>LiDAR close-ups</b><small>Wasatch to Upper Big Water</small>')+'</span><span>Explore 3D →</span></button>'+shortcuts()+'<div class="modes">'+activities.slice(1).map(k=>'<button data-mode="'+k+'">'+k+'</button>').join('')+'</div>'+overdueNote()+
 ruleCard('road','Upper canyon road',q.road,q.info+' <button data-p="'+gateIndex+'" class="textbtn">Show gate</button>',link(q.source==='project'?'rules':q.source)+'　'+link('project'))+'<div id="sitesMini">'+sitesMini()+'</div>'+
 ruleCard('dog','Dogs',q.dogs,'Keep dogs leashed every day on roads and at parking lots, trailheads, picnic sites and cabin areas. Keep pets out of protected watersheds. Pack out waste.',link('leash')+'　'+link('waters'))+
 ruleCard('bike','Bicycles',q.bikes,'Ride Big Water, Little Water and Great Western in upper Mill Creek only on even dates when open. Pipeline has no odd/even limit. No bikes in Mount Olympus Wilderness. E-bikes are limited to roads open to them.',link('rules'))+
 '<p class="sub">Closures and posted restrictions take priority. The date changes the usual rules only. Check the latest orders for actual access.</p>'+
 '<details class="more"><summary>Seasonal access & sources</summary><p>Above Maple Grove the usual vehicle closure starts November 1. Reopening depends on weather and road conditions in late spring or later. The county expects more construction after snowmelt in 2027.</p><p>Salt Lake Ranger District · <a href="tel:+18017332660">801-733-2660</a></p>'+['alerts','winter','project','order','developed','rules','leash','waters','reservations'].map(k=>'<p>'+link(k)+'</p>').join('')+'<a href="Sources.html" target="_blank" rel="noopener">All map sources ↗</a></details><div id="offlineBox">'+offlineHTML()+'</div>'
}
function routeAdvice(k){
 const r=R[k],q=dayRules(date)
 const local=['BST-76','BST-84'].includes(k)||(/^13/.test(k)&&k!=='1316')||k.startsWith('SNO')||['1900G5','1900G6','Lambs','1159'].includes(k)
 const upper=['1311','1312','1900G5','1900G6'].includes(k)
 let dog=local?q.dogs+' in Mill Creek. Leash at developed sites and on roads. Keep pets out of protected watersheds.':'Outside the main canyon. Check local dog restrictions.'
 if(r.watershed)dog=(r.watershed==='cross'?'Overlaps':'Near')+' a mapped protected watershed. Keep dogs out of the protected area, even on odd days.'+(local?' Elsewhere in Mill Creek · '+q.dogs.toLowerCase()+'.':'')
 let bike='Bike permission unconfirmed. Check signs and forest orders.'
 if(r.wilderness==='cross'||r.bikeLimit)bike=r.wilderness==='cross'?'No bikes on the wilderness portion. Check signs before entering.':'Forest data flags bicycle restrictions on this route. Check posted limits.'
 else if(k==='1301'||k==='BST-76')bike='Pipeline has no odd/even bike limit. Check temporary closures.'
 else if(upper&&q.closed)bike='Check the upper canyon closure order. The usual even-day rule cannot override a closure.'
 else if(upper&&q.valid)bike=q.odd?'No bikes on upper Mill Creek sections on this odd day.':'Even day · Bikes permitted on upper Mill Creek sections only where open.'
 else if(r.wilderness==='near')bike='Near the wilderness boundary. No bikes inside. Check posted limits.'
 if(local)bike+=' No trail e-bikes.'
 if(r.bst)bike='Check posted bicycle access. The BST crosses multiple jurisdictions. No bikes in wilderness.'
 if(k.startsWith('SNO'))dog='Leash dogs on roads and at developed sites. Check signs on the winter corridor. '+(q.odd?'':'Leash throughout on even days.')
 return '<div class="advice"><div>'+icon('dog')+'<span>'+dog+'</span></div><div>'+icon('bike')+'<span>'+bike+'</span></div>'+
 (r.watershed||r.wilderness?'<button class="textbtn" data-zones="1">Show protected areas →</button>':'')+'</div>'
}
const fmtFt=n=>Math.round(n).toLocaleString('en-US')+' ft'
const miles=n=>n<40?fmtFt(n*3.28084):(n/1609.344).toFixed(2)+' mi'
function nearestWindow(x,y){
 const stations=window.canyonInfo?.stations
 if(!stations)return null
 let best=Infinity,station=null
 for(let i=0;i<stations.length;i++){
  const dx=stations[i][0]+.5-x,dy=stations[i][1]+.5-y
  if(Math.max(Math.abs(dx),Math.abs(dy))>(window.canyonInfo.radius??88)-4)continue
  const d=dx*dx+dy*dy
  if(d<best){station=i;best=d}
 }
 return station
}
function returnEstimate(pts,i,length){
 let gain=0
 for(let k=1;k<=i;k++)gain+=Math.abs(pts[k][2]-pts[k-1][2])
 return {distance:2*length*i/(pts.length-1),gain}
}
function profileHTML(){
 const r=R[selected],seg=r.profiles[part],pts=reverse?[...seg.points].reverse():seg.points
 const values=pts.map(p=>p[2]),hi=Math.max(...values),lo=Math.min(...values)
 const left=48,right=329,bottom=110,top=14
 const step=Math.max(50,Math.ceil((hi-lo)/100)*50)
 const mid=Math.round((hi+lo)/20)*10
 const lower=Math.min(lo,mid-step),upper=Math.max(hi,mid+step)
 const sx=i=>left+(right-left)*i/(pts.length-1),sy=z=>top+(bottom-top)*(upper-z)/(upper-lower)
 const path=values.map((z,i)=>(i?'L':'M')+sx(i).toFixed(2)+' '+sy(z).toFixed(2)).join('')
 let up=0,down=0
 for(let i=1;i<pts.length;i++){const diff=values[i]-values[i-1];if(diff>0)up+=diff;else down-=diff}
 const grid=[upper,mid,lower].map(n=>'<path d="M48 '+sy(n)+'H329" stroke="#d6ddce"/><text x="42" y="'+(sy(n)+4)+'" text-anchor="end">'+n.toLocaleString('en-US')+'</text>').join('')
 activeProfile={pts,sx,sy,seg};sample=clamp(sample,0,pts.length-1)
 const choice=r.profiles.length>1?'<select id="part" aria-label="Profile section">'+r.profiles.map((p,i)=>'<option value="'+i+'" '+(i===part?'selected':'')+'>Part '+(i+1)+' of '+r.profiles.length+' · '+miles(p.length)+'</option>').join('')+'</select>':'<b>'+miles(seg.length)+' mapped</b>'
 return '<section class="profile"><div class="line">'+choice+'<button class="textbtn" id="flip">⇄ Reverse</button></div>'+
 '<div class="line readout"><span class="caps">Elevation</span><output id="reading"></output></div>'+
 '<svg viewBox="0 0 340 137" id="chart" role="img" aria-label="Terrain profile from '+fmtFt(values[0])+' to '+fmtFt(values.at(-1))+'. Use the slider below to explore."><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#498c6b" stop-opacity=".65"/><stop offset="1" stop-color="#bfd3ae" stop-opacity=".32"/></linearGradient></defs>'+grid+
 '<path fill="url(#fill)" d="'+path+' L329 110H48Z"/><path stroke="#1a604b" stroke-width="2.2" stroke-linejoin="round" fill="none" d="'+path+'"/><text x="48" y="128">0</text><text x="188" text-anchor="middle" y="128">'+miles(seg.length/2)+'</text><text x="329" y="128" text-anchor="end">'+miles(seg.length)+'</text><path id="needle" stroke="#bd4420" stroke-width="1.4"/><circle id="dot" r="5" fill="#ca461c" stroke="#fff" stroke-width="2"/></svg>'+
 '<input type="range" id="cursor" min="0" max="'+(pts.length-1)+'" value="'+sample+'" aria-label="Explore distance along this section">'+
 '<div class="line tot"><span>↑ '+fmtFt(Math.round(up/10)*10)+' gain</span><span>↓ '+fmtFt(Math.round(down/10)*10)+' loss</span></div>'+
 '<div class="turnaround"><div class="line"><b>Out &amp; back</b><output id="roundTrip"></output></div>'+
 '<small id="tripNote"></small><button class="textbtn" id="trailView" data-detail="return" hidden>See this point in 3D →</button></div>'+
 '<small>Slide or tap this trail to set a turnaround. Approach distances are excluded.</small></section>'
}
function positionDot(){
 const pin=$('tracker')
 if(!activeProfile||!selected||tab!=='Trails'){pin.hidden=true;return}
 const [u,v]=activeProfile.pts[sample], [x,y]=project(u,v)
 pin.hidden=x<0||x>w||y<0||y>h;pin.style.left=x+'px';pin.style.top=y+'px'
}
function showPoint(i){
 let {pts,sx,sy,seg}=activeProfile
 sample=clamp(i,0,pts.length-1)
 let z=pts[sample][2],x=sx(sample),y=sy(z),d=seg.length*sample/(pts.length-1)
 $('needle').setAttribute('d','M'+x+' 9V110')
 $('dot').setAttribute('cx',x);$('dot').setAttribute('cy',y)
 $('reading').textContent=(d===0?'Start':miles(d))+' · '+fmtFt(z)
 const target=sample||pts.length-1,trip=returnEstimate(pts,target,seg.length)
 $('roundTrip').textContent=miles(trip.distance)+' · ↑ '+fmtFt(trip.gain)
 $('tripNote').textContent=(sample?'Start to cursor and back on this section.':'Full mapped section both ways.')+' About '+spell(30*trip.distance/1609.344+.03*trip.gain)+' on foot at a steady pace.'
 const station=nearestWindow(...pts[sample])
 $('trailView').hidden=station===null||R[selected].historicLayer||selected.startsWith('SNO')
 $('trailView').dataset.station=station??''
 $('cursor').value=sample;$('cursor').setAttribute('aria-valuetext',$('reading').textContent)
 positionDot()
}
function bindProfile(){
 const chart=$('chart')
 if(!chart)return
 const goto=e=>{
  const matrix=chart.getScreenCTM()
  if(!matrix)return
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  showPoint(Math.round((point.x-48)/281*(activeProfile.pts.length-1)))
 }
 chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);goto(e)}
 chart.onpointermove=e=>{if(e.pointerType==='mouse'||chart.hasPointerCapture(e.pointerId))goto(e)}
 $('cursor').oninput=e=>showPoint(+e.target.value)
 if($('part'))$('part').onchange=e=>{part=+e.target.value;sample=0;reverse=false;renderPanel();focusMap();$('part').focus({preventScroll:true})}
 showPoint(sample)
}
function roadNote(upper){
 let q=dayRules(date)
 if(!upper)return ''
 return '<div class="notice">'+icon('road')+'<div><b>'+q.road+'</b><br>'+(q.closed?'Access affected by the closure order.':q.cold?'No public driving beyond Maple Grove.':'Check signs and project updates before driving up.')+' <button class="textbtn" data-nav="Plan">Details →</button></div></div>'
}
function trailDetail(){
 let r=R[selected],parking=D.places.map((p,i)=>[p,i]).filter(([p])=>p[1]==='PARKING'&&p[7].split(' ').includes(selected))
 let upper=['1319','1900G5A'].includes(selected)||parking.some(([p])=>p[5]==='upper'||p[5]==='gate')
 let multi=r.profiles.length>1
 return '<div class="trail"><button class="x" id="clear" aria-label="Back to all trails">×</button><div class="caps">'+(r.bst?(r.bst==='main'?'Bonneville Shoreline':'BST access')+(r.sourceID?' · '+r.sourceID:''):selected==='Lambs'?'Utah trails':'USFS · '+selected)+'</div><h2>'+r.name+'</h2>'+
 (r.osm<75&&!selected.startsWith('SNO')?'<p class="notice">Alignment uncertain. Only '+r.osm+'% of profile samples are near a mapped community path. Check the route before relying on this line.</p>':'')+
 (multi||r.clip?'<p class="sub">'+(multi?r.mi.toFixed(2)+' mi across '+r.profiles.length+' separate parts. No connection assumed. ':'')+(r.clip?'Cut by the map edge.':'')+'</p>':'')+
 profileHTML()+'<div class="line trailbuttons"><button class="action" id="focus">Fit '+(multi?'section':'trail')+'</button><button class="textbtn" id="locate">Center on point</button></div>'+trailTools()+
 roadNote(upper)+routeAdvice(selected)+
 (selected.startsWith('SNO')?'<p>'+link('groom')+'</p><p>'+link('avy')+'</p>':'')+
 (r.bst?'<p class="bst-note sub">'+(r.bst==='main'?'BST Explorer official alignment.':'Official access trail, separate from the mainline.')+' The trail does not run continuously from Mill Creek to Neffs Canyon. '+link('bst')+'</p>':'')+
 (r.historicLayer?'<p class="notice">Overlapping inventory geometry. See the BST filter for current sections.</p>':'')+
 evidence(selected)+
 (parking.length?'<div class="caps section">Parking in the area</div>'+parking.map(([p,i])=>placeRow(i)).join('')+'<small>Trail access can require connecting paths.</small>':'')+
 '<p class="sub">Mapped length may differ from a hike. Confirm access and signs before setting out.</p>'+
 (r.old?'<p class="sub">Possible 2006 match · key '+r.old[0]+' · '+r.old[2]+' ('+r.old[1]+')</p>':'')+'<button class="textbtn" id="compare06">Compare with 2006 →</button></div>'
}
function placeRow(i){
 const [name,kind,x,y,m,zone]=D.places[i]
 const q=dayRules(date),txt=kind==='PARKING'?(zone==='gate'?'Gate':zone==='upper'?(q.blocked?'No drive-up':'Check gate'):'Lower'):kind==='PICNIC SITE'?(picnic[name]?picnic[name].length+' group':'Picnic'):'Trailhead'
 return '<button data-p="'+i+'" class="row '+(place===i?'chosen':'')+'"><b>'+name+'</b><span>'+txt+'</span><i>›</i></button>'
}
function zoneOf(p){return p[1]==='PARKING'?p[5]:p[0]==='Maple Grove'?'gate':p[2]>8850?'upper':'lower'}
function related(id){
 let p=D.places[id]
 if(p[1]==='PARKING')return p[7].split(' ').filter(Boolean)
 let names=[p[0]]
 if(p[0]==='Maple Grove')names=['Winter Gate']
 return D.places.filter(q=>q[1]==='PARKING'&&names.some(n=>q[0].startsWith(n))).flatMap(q=>q[7].split(' ').filter(Boolean))
}
function facility(){
 const [name,kind,x,y,m,source,note]=D.places[place],z=zoneOf(D.places[place])
 const groups=picnic[name],q=dayRules(date)
 let body=''
 if(kind==='PARKING'){
  body='<p>'+note+'</p><p class="sub">Approximate area only. Follow posted signs for legal spaces. No live occupancy or reserved parking.</p>'
  if(z==='gate')body+='<p>Use designated spaces and leave the turnaround clear. The gate lot can fill early.</p>'
  if(z==='upper'||z==='gate')body+=link('project')
 }else if(kind==='PICNIC SITE'){
  body='<p>'+(picnicText[name]||'The Forest Service lists individual picnic tables in this area.')+'</p><p class="sub">Summer picnic hours are normally 8 am–10 pm. Check seasonal road and facility access. Leash dogs every day.</p>'
  if(groups)body+='<div class="caps section">Group site seating</div>'+groups.map(([n,cap])=>'<div class="seats"><span>'+n+'</span><b>'+cap+'</b></div>').join('')+'<p>County listings show nearby vault toilets. A booking does not reserve parking.</p>'
  body+=link('reservations')
 }else if(kind==='TRAILHEAD')body='<p>Approximate '+(source==='heads'?'Salt Lake County':'Forest Service')+' trailhead. Leash dogs at the trailhead every day.</p>'
 else body='<p>Confirm winter yurt reservations with Salt Lake County. The public listing reports closures during roadwork.</p>'+link('reservations')
 let relatedTrails=related(place)
 let places=D.places.map((p,i)=>[p,i]).filter(([p,i])=>i!==place&&(kind==='PARKING'?p[1]==='PICNIC SITE':p[1]==='PARKING')&&Math.hypot(x-p[2],y-p[3])<230)
 const station=nearestWindow(x,y)
 const detail=x===6262&&y===4560?'church':x===10719&&y===3564?'elbow':x===14314&&y===6075?'water':''
 return '<section class="facility"><button class="x" id="backPlaces" aria-label="Back to list">×</button><div class="caps">'+kind+' · '+fmt(m)+'</div><h2>'+name+'</h2>'+
 (station!==null?'<button class="textbtn" data-detail="return" data-station="'+station+'">Explore this area in 3D →</button>':detail&&!window.canyonInfo?'<button class="textbtn" data-detail="'+detail+'">Explore LiDAR close-up →</button>':'')+
 roadNote(z==='gate'||z==='upper')+'<div id="siteNow">'+siteNow()+'</div>'+body+
 '<div class="line trailbuttons"><button class="action" id="focus">Zoom here</button><button class="textbtn" id="backList">Back to list</button></div>'+
 (places.length?'<div class="caps section">'+(kind==='PARKING'?'Nearby picnic areas':'Nearby parking')+'</div>'+places.map(([,i])=>placeRow(i)).join(''):'')+
 (relatedTrails.length?'<div class="caps section">Trails in this area</div>'+relatedTrails.map(k=>'<button class="row" data-id="'+k+'"><b>'+R[k].name+'</b><i>›</i></button>').join('')+'<small>Some routes require a connecting trail.</small>':'')+'</section>'
}
function placeList(){
 let rows=D.places.map((p,i)=>[p,i]).filter(([p])=>p[1]===category&&(!groupOnly||p[1]!=='PICNIC SITE'||picnic[p[0]])&&[p[0],...(picnic[p[0]]||[]).map(a=>a[0])].join(' ').toLowerCase().includes(placeQuery.toLowerCase().trim()))
 let result=''
 for(let [key,title] of [['lower','Lower canyon & nearby'],['gate','At the Winter Gate'],['upper','Beyond the gate']]){
  let data=rows.filter(([p])=>zoneOf(p)===key)
  if(data.length) result+='<div class="caps section">'+title+'</div>'+data.map(([,i])=>placeRow(i)).join('')
 }
 $('placeRows').innerHTML=result||'<p>No matching places.</p>'
}
function placesPanel(){
 const parking=category==='PARKING',pic=category==='PICNIC SITE'
 return '<div class="tabs">'+[['PARKING','Parking'],['PICNIC SITE','Picnics'],['TRAILHEAD','Trailheads']].map(([k,label])=>'<button class="'+(k===category?'on':'')+'" data-cat="'+k+'">'+label+'</button>').join('')+'</div>'+
 (place!==null?facility():
 '<h2>'+(parking?'Where to park':pic?'Picnic areas':'Trailheads')+'</h2>'+
 (parking?'<p class="sub">Markers show the general area. Use signed spaces only. No reserved spots or live counts.</p>':pic?'<p class="sub">11 areas · 10 group sites across four areas. Summer access varies. '+link('reservations')+'</p>':'<p class="sub">Selected county and Forest Service locations. Check signs for current entrances.</p>')+
 roadNote(true)+'<input type="search" id="findPlace" aria-label="Search places" placeholder="'+(pic?'Area or group site':'Find a place')+'">'+
 (pic?'<label class="groups"><input id="groups" type="checkbox" '+(groupOnly?'checked':'')+'> Group sites only</label>':'')+'<div id="placeRows"></div>')
}
function goPlaces(k,i=null){
 category=k;place=i;selected='';tab='Places';era='relief';placeQuery=''
 if(place===null||category==='PICNIC SITE'&&!picnic[D.places[place][0]])groupOnly=false
 renderPanel();if(i!==null)focusMap();else reset()
}
let lidarPoint=null
function showLidarPoint(point,label,station){
 if(entrance){entrance=false;tilt=previousTilt}
 tab='Plan';era='relief';place=null;selected='';visible.roads=true
 document.body.classList.remove('full')
 lidarPoint={point,label,station}
 angle=0;zoom=Math.max(1,8*FAR);x0=point[0];y0=point[1]
 if(tilt)y0-=1.133*(elev(x0,y0)-2050)
 renderPanel();paint()
}
function placeButtons(){
 let html='',used=[],pins=[]
 function room(x,y,str){
  let b=str.length*(w<520?2.8:3.32)+6
  if(x<b||x>w-b||y<77||y>h-56||used.some(([a,d,r])=>Math.abs(x-a)<r+b&&Math.abs(y-d)<20)||pins.some(([a,d])=>Math.abs(x-a)<b+9&&Math.abs(y-d)<16))return false
  used.push([x,y,b]);return true
 }
 const current=(era==='relief'||tab==='Land')&&tab!=='Weather'
 const rank=['Winter Gate','Rattlesnake','Elbow Fork','Upper Big Water','Church Fork','Alexander Basin','Porter Fork','Neffs Canyon']
 function priority(i){let n=rank.indexOf(D.places[i][0]);return i===place?-20:n<0?30:n}
 let ids=D.places.map((p,i)=>i).sort((a,b)=>priority(a)-priority(b))
 for(let i of ids){
  let [name,kind,u,v]=D.places[i],pic=kind==='PICNIC SITE'||kind==='LOOKOUT/CABIN',park=kind==='PARKING',gate=i===gateIndex
  let show=tab==='Places'?kind===category&&(!pic||!groupOnly||picnic[name])&&[name,...(picnic[name]||[]).map(a=>a[0])].join(' ').toLowerCase().includes(placeQuery.toLowerCase().trim()):park?gate&&visible.roads:visible[pic?'sites':'places']
  if((!current||!show)&&place!==i)continue
  let [x,y]=project(u,v)
  if(x<-10||x>w+10||y<0||y>h)continue
  let offset=0
  if(pins.some(([a,b])=>Math.hypot(a-x,b-y)<19)){
   if(tab!=='Places'||w<500&&zoom<2)continue
   for(let step of [24,-24,48,-48])if(!pins.some(([a,b])=>Math.hypot(a-x,b-y-step)<20)){offset=step;break}
   if(!offset)continue
  }
  pins.push([x,y+offset,i,offset])
 }
 for(let [x,y,i,offset] of pins){
  const [name,kind]=D.places[i],park=kind==='PARKING',gate=i===gateIndex,pic=kind!=='TRAILHEAD'&&!park
  let title=name==='Porter Fork / Burch Hollow'?'Porter Fork':name
  let show=(place===i||tab==='Places'||zoom>1.45||rank.includes(name))&&room(x,y-21,title)
  if(offset)html+='<i class="leader" style="left:'+x+'px;top:'+(y-Math.max(offset,0))+'px;height:'+Math.abs(offset)+'px"></i>'
  html+='<button class="pin '+(gate?'gate ':park?'parking ':pic?'pic ':'')+(place===i?'active':'')+'" data-p="'+i+'" style="left:'+x+'px;top:'+y+'px" aria-label="'+name+' '+kind+'">'+'<em aria-hidden="true">'+(gate&&tab!=='Places'?'Ⅱ':park?'P':pic?'◆':'•')+'</em>'+'<span '+(show?'':'style="display:none"')+'>'+title+'</span></button>'
 }
 if(era==='relief'&&visible.roads&&(tab==='Plan'||tab==='Land'||tab==='Places'||zoom>=4)&&tab!=='Weather'){
  const [fx,fy]=project(...D.booth),[jx,jy]=project(...D.junction)
  const tip=room(fx,fy-29,'Fee booth')
  html+='<button class="pin toll" aria-label="Fee booth and entrance directions" data-entrance="1" style="left:'+fx+'px;top:'+fy+'px">$'+(tip?'<span>Fee booth</span>':'')+'</button>'
  if(zoom>=4){
   html+='<i class="junction" style="left:'+jx+'px;top:'+jy+'px"></i>'
   for(const [i,title] of ['Wasatch Blvd','3800 South','Mill Creek Canyon Rd'].entries()){
    const [x,y]=project(...D.roadLabels[i]),ty=y+(i===0?-12:i===1?27:52)
    if(!room(x,ty,title))continue
    html+='<div class="street" style="left:'+x+'px;top:'+ty+'px">'+title+'</div>'
   }
  }
 }
 if(era==='relief'&&!entrance)for(let [name,kind,u,v] of [...O.places,['Millcreek','city',1360,5560]]){
  if(zoom<{peak:.7,city:.7,lake:1.6,pass:2.2,basin:2.2,spring:4}[kind])continue
  let [x,y]=project(u,v);if(room(x,y-12,name))html+='<div class="place '+kind+'" style="left:'+x+'px;top:'+y+'px">'+name+({peak:'<br>▲',pass:'<br>⌒',spring:'<br>•'}[kind]||'')+'</div>'
 }
 if(lidarPoint&&tab==='Plan'&&!entrance){
  const [x,y]=project(...lidarPoint.point)
  html+='<button id="lidarMarker" data-detail="return" data-station="'+lidarPoint.station+'" style="left:'+x+'px;top:'+y+'px">LiDAR · '+lidarPoint.label+'</button>'
 }
 $('labels').innerHTML=html+tripPins();positionDot();placeTripDot();placeSpot();placeHere();weatherPins()
}
function handleVisitClick(b){
 let d=b.dataset
 if(d.entrance){showEntrance();return}
 if(entrance&&(d.nav||d.id||d.p!=null||d.cat||d.mode||b.id==='reset')){
  entrance=false;tilt=previousTilt
  if(b.id==='reset'){renderPanel();reset();return}
  reset()
 }
 if(d.id||d.p!=null||d.nav||d.cat)document.body.classList.remove('full')
 tripClick(b);wxClick(b);modeClick(b)
 if(d.nav==='Weather'||d.mode)return
 if(d.nav){
  if(d.nav==='Trails'&&tab!=='Trails'&&!selected)activity='All'
  if(d.nav==='Places'){goPlaces(category);return}
  if(d.nav==='Plan'){era='relief';place=null;selected='';tab='Plan';reset()}
  if(d.nav==='Trails'&&tab==='Trails'){selected='';query='';activity='All';reset()}
  if(d.nav==='Trails')place=null
  tab=d.nav;renderPanel();paint()
 }
 if(d.cat)goPlaces(d.cat)
 if(d.p!=null)goPlaces(D.places[+d.p][1],+d.p)
 if(d.zones){visible.wilderness=true;visible.watershed=true;tab='Land';era='relief';renderPanel();paint()}
 if(b.id==='backList'||b.id==='backPlaces')goPlaces(category)
 if(b.id==='flip'){reverse=!reverse;sample=activeProfile.pts.length-1-sample;renderPanel();$('flip').focus({preventScroll:true})}
 if(b.id==='locate'){let [x,y]=activeProfile.pts[sample];x0=x;y0=y-(tilt?1.133*(elev(x,y)-2050):0);angle=0;zoom=Math.max(zoom,5*FAR);paint()}
 if(b.id==='today')changeDate(today(),true)
 if(d.day){let day=new Date(date+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+Number(d.day));changeDate(day.toISOString().slice(0,10))}
}
function panelReady(){
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.nav===tab))
 if($('findPlace')){
  $('findPlace').value=placeQuery
  $('findPlace').oninput=e=>{placeQuery=e.target.value;placeList();redraw()}
  if($('groups'))$('groups').onchange=e=>{groupOnly=e.target.checked;placeList();redraw()}
  placeList()
 }
 bindProfile()
 if(tab==='Route')bindTrip()
 dateBar()
}

Object.assign(links,{
 bst:['https://data.bonnevilleshorelinetrail.org/bstmap.html','BST Explorer'],
 trailwork:['https://trailsutah.org/millcreek-canyon/','Trails Utah'],
 reports:['https://www.trailforks.com/region/lower-mill-creek-canyon','Lower trail reports'],
 upperReports:['https://www.trailforks.com/region/upper-mill-creek-canyon','Upper trail reports'],
 groom:['https://utahnordic.org/millcreek-canyon/','Latest grooming report'],
 avy:['https://utahavalanchecenter.org/forecast/salt-lake','Salt Lake avalanche forecast'],
 approach:['https://utahavalanchecenter.org/route/mill-creek-8600-route-rating','UAC terrain notes'],
 snow:['https://wcc.sc.egov.usda.gov/reportGenerator/view/customSingleStationReport/hourly/1321:ut:SNTL/-167,0/WTEQ::value,SNWD::value,PREC::value,TOBS::value','Latest hourly snow readings'],
 station:['https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=1321','Station 1321'],
 osm:['https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'],
 stream:['https://waterdata.usgs.gov/monitoring-location/USGS-10169800/','Elbow Fork archive']
})
const pointsWX=[
 {name:'Rattlesnake',label:'Lower',grid:'104,172',lat:40.6915,lon:-111.7691,x:4009,y:5212},
 {name:'Winter Gate',label:'Gate',grid:'106,172',lat:40.7001,lon:-111.7135,x:8722,y:4290},
 {name:'Upper Big Water',label:'Upper',grid:'108,171',lat:40.6844,lon:-111.6472,x:14314,y:6075}
]
const mountain='America/Denver'
let wxIndex=1,loadingWX=false,activity='All',lastFetch=0
const clockMT=(t,day=true)=>new Date(t).toLocaleString('en-US',{timeZone:mountain,...(day?{month:'short',day:'numeric'}:{}),hour:'numeric',minute:day?'2-digit':undefined})
function safeText(str){let a=document.createElement('span');a.textContent=String(str);return a.innerHTML}
function fresh(wx,now=Date.now()){
 let data=wx.data
 if(!data||now-wx.at>60*60000||now-Date.parse(data.generatedAt)>3*3600000||now-Date.parse(data.updateTime)>24*3600000)return null
 return data.periods.find(p=>Date.parse(p.startTime)<=now&&Date.parse(p.endTime)>now&&Number.isFinite(p.temperature)&&p.temperatureUnit==='F')||null
}
async function getJSON(url){
 let controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000)
 try{
  const r=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!r.ok)throw new Error('Data unavailable')
  return await r.json()
 }finally{clearTimeout(timeout)}
}
function activeAlerts(wx,now=Date.now()){
 if(!wx.alerts||now-wx.alertAt>20*60000)return null
 return wx.alerts.filter(p=>p.status==='Actual'&&(!p.ends||Date.parse(p.ends)>now)&&(!p.expires||Date.parse(p.expires)>now))
}
function updateWX(){
 if($('wxBody'))$('wxBody').innerHTML=weatherBody()
 if($('wxMini'))$('wxMini').innerHTML=weatherMini()
 if($('wxPins'))weatherPins()
}
async function loadWeather(){
 if(loadingWX)return
 loadingWX=true;lastFetch=Date.now();updateWX()
 await Promise.allSettled(pointsWX.flatMap(wx=>[
  getJSON('https://api.weather.gov/gridpoints/SLC/'+wx.grid+'/forecast/hourly').then(({properties:v})=>{
   if(!v||!Array.isArray(v.periods)||!Number.isFinite(Date.parse(v.generatedAt))||!Number.isFinite(Date.parse(v.updateTime)))throw Error()
   wx.data=v;wx.at=Date.now();wx.failed=false
  }).catch(()=>wx.failed=true).finally(updateWX),
  getJSON('https://api.weather.gov/alerts/active?point='+wx.lat+','+wx.lon).then(v=>{
   if(!Array.isArray(v.features))throw Error()
   wx.alerts=v.features.map(f=>f.properties);wx.alertAt=Date.now()
  }).catch(()=>wx.alerts=null).finally(updateWX)
 ]))
 loadingWX=false;updateWX()
}
function weatherMini(){
 let wx=pointsWX[wxIndex],p=fresh(wx),alertsNow=activeAlerts(wx)
 return '<button data-nav="Weather" class="mini"><span><small>'+wx.name+' · Forecast now</small><br><b>'+(p?safeText(p.shortForecast):loadingWX?'Loading forecast…':'Check forecast')+'</b></span><strong>'+(p?p.temperature+'°F ':'')+'<span>›</span></strong></button>'+
 (alertsNow?.length?'<button data-nav="Weather" class="hazard">Weather alert · '+safeText(alertsNow[0].event)+' →</button>':'')
}
function weatherBody(){
 let wx=pointsWX[wxIndex],p=fresh(wx),a=activeAlerts(wx)
 const url='https://forecast.weather.gov/MapClick.php?lat='+wx.lat+'&lon='+wx.lon
 let current=''
 if(p){
  let idx=wx.data.periods.indexOf(p),hours=wx.data.periods.slice(idx,idx+12).filter((v,i)=>i%3===0)
  let chance=h=>Number.isFinite(h.probabilityOfPrecipitation?.value)?h.probabilityOfPrecipitation.value+'%':'—'
  let when=new Intl.DateTimeFormat('sv-SE',{timeZone:mountain,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date+'T18:00:00Z'))
  let selectedHours=wx.data.periods.filter(v=>new Intl.DateTimeFormat('sv-SE',{timeZone:mountain}).format(new Date(v.startTime))===when&&Number.isFinite(v.temperature))
  let otherDate=date!==today()?'<div class="visitWX"><b>Selected date · '+date+'</b><br>'+(selectedHours.length?selectedHours.length+' forecast hours · '+Math.min(...selectedHours.map(t=>t.temperature))+'–'+Math.max(...selectedHours.map(t=>t.temperature))+'°F':'Outside the hourly forecast window.')+'</div>':''
  current='<div class="current"><div class="line"><strong>'+p.temperature+'°F</strong><b>'+safeText(p.shortForecast)+'</b></div><div>'+safeText(p.windDirection)+' wind '+safeText(p.windSpeed)+' · Precip. '+chance(p)+'</div><small>Forecast for '+clockMT(p.startTime)+' MT<br>Issued '+clockMT(wx.data.updateTime)+' MT · '+(wx.failed?'Refresh failed. Last check ':'Checked ')+clockMT(wx.at)+' MT</small></div>'+
   '<div class="hours">'+hours.map(h=>'<div><small>'+clockMT(h.startTime,false)+'</small><b>'+Number(h.temperature)+'°</b><small>'+chance(h)+' precip.</small></div>').join('')+'</div>'+otherDate
 }else current='<p class="notice">'+(loadingWX?'Contacting the National Weather Service…':'No fresh hourly forecast. Check the NWS link when connected.')+'</p>'
 let alertsHTML=a===null?'<p class="sub">'+(loadingWX?'Checking weather alerts…':'Weather alerts unavailable. Check NWS directly.')+'</p>':a.length?a.map(item=>'<p class="hazard">'+safeText(item.headline||item.event)+'</p>').join(''):'<p class="sub">No active NWS alerts returned for this point at '+clockMT(wx.alertAt)+' MT. Avalanche information is separate.</p>'
 return '<div class="line"><h2>'+wx.name+'</h2><button class="textbtn" id="updateWX" '+(loadingWX?'disabled':'')+'>'+(loadingWX?'Updating…':'↻ Refresh')+'</button></div><small>Current-hour forecast · National Weather Service</small>'+current+alertsHTML+
 '<a class="textbtn" href="'+url+'" target="_blank" rel="noopener">NWS forecast & warnings ↗</a>'
}
function weatherPanel(){
 return '<div class="tabs">'+pointsWX.map((p,i)=>'<button data-wx="'+i+'" class="'+(i===wxIndex?'on':'')+'">'+p.label+'</button>').join('')+'</div>'+
 '<div id="wxBody">'+weatherBody()+'</div>'+
 '<div id="dangerBody">'+dangerBody()+'</div>'+
 '<section class="sensor"><div class="caps">Snow stations · NRCS SNOTEL</div><div id="snowBody">'+snowBody()+'</div><p class="sub">Each station measures one spot. Depth on a trail can differ a lot.</p><p>'+link('snow')+'　'+link('station')+'</p></section>'+
 '<p>'+link('groom')+'</p><details class="more"><summary>Stream gauges & data limits</summary><p>USGS daily flow records ended in 1968 above Elbow Fork, 1980 at the lower Mill Creek station and 1991 at the channel gauge. No live discharge is shown.</p>'+link('stream')+'<p>Forecasts reflect a grid area, not a trail surface. The forecast, NWS alerts and snow stations refresh here. Open agency pages for current access and conditions.</p></details>'
}
function weatherPins(){
 let marks=$('wxPins')
 if(!marks)return
 marks.innerHTML=tab!=='Weather'?'':pointsWX.map((wx,i)=>{
  let [x,y]=project(wx.x,wx.y),p=fresh(wx)
  return '<button class="wxPin '+(wxIndex===i?'on':'')+'" style="left:'+x+'px;top:'+y+'px" data-wx="'+i+'">'+wx.label+'<b>'+(p?p.temperature+'°F':'—')+'</b></button>'
 }).join('')
}
function wxClick(b){
 if(b.id==='updateWX'){loadWeather();loadWinter()}
 if(b.dataset.wx!=null){wxIndex=Number(b.dataset.wx);renderPanel();redraw()}
 if(b.dataset.nav==='Weather'){
  place=null;selected='';tab='Weather';era='relief';renderPanel();reset()
  if(Date.now()-lastFetch>10*60000)loadWeather()
 }
}
const activities=['All','Hike','Bike','XC ski','Backcountry','BST']
const localHikes=['1302','1300','1301','1308','1307','1310','1311','1312','1305','1304','1306','1309','Lambs','1319','1321','1322','1323','1315','1159','BST-75','BST-84']
const bikeRoutes=['1301','1312','1311','1900G5','1900G6']
const skiRoutes=['SNO-1313','SNO-1313A']
function activityBar(){
 return '<div class="modes">'+activities.map(k=>'<button class="'+(activity===k?'on':'')+'" data-mode="'+k+'">'+k+'</button>').join('')+'</div>'
}
function activityMessage(){
 let q=dayRules(date)
 switch(activity){
 case 'Hike':return '<p>Selected canyon walks and hikes. Lengths cover the mapped line and can omit the approach or return.</p>'+roadNote(true)+'<p>'+link('reports')+'　'+link('upperReports')+'</p>'
 case 'Bike':return '<h2>'+q.bikes+'</h2><p>Pipeline has no date restriction. For the Mill Creek portions of Big Water, Little Water and Great Western, ride only on even dates when open. No riding in wilderness. No trail e-bikes.</p>'+roadNote(true)+'<p>Community reports can be out of date. Fat bikes may share the groomed road when open. Stay off classic ski tracks. Check signs and the '+link('rules')+'.</p>'+link('reports')+'　'+link('upperReports')
 case 'XC ski':return '<h2>Winter Gate to Big Water</h2>'+roadNote(true)+'<p>The main ski corridor follows the upper road. Fat bikes may share the groomed road when open. Stay off classic ski tracks. Grooming is planned from mid-December to mid-March if snow permits. On Dec 16, 2026, the Utah Nordic Alliance reported track set over 4.5 miles. This is a dated report.</p><p>'+link('groom')+'</p><button class="entrance routeLink" id="openTrip" data-start="nordic"><span><b>Plan a ski</b><small>From the gate, with time and turnaround</small></span><span>Start →</span></button><p>Avalanches can reach the approach.</p><div id="dangerBody">'+dangerBody()+'</div>'
 case 'Backcountry':return '<h2>Winter access</h2>'+roadNote(true)+'<section class="warning"><b>Check avalanche conditions first</b><p>The Utah Avalanche Center notes exposure near Thousand Springs on the approach toward Big Water. A groomed track or existing footprints do not establish safety.</p></section><div id="dangerBody">'+dangerBody()+'</div>'+slopePanel()+'<section class="steepbox"><div class="line"><h2>Sun & shade</h2><label class="switch"><input type="checkbox" data-look="sun" '+(visible.sun?'checked':'')+'> Show on map</label></div>'+sunPanel()+'</section><button class="entrance routeLink" id="openTrip" data-start="tour"><span><b>Measure an approach</b><small>Along mapped trails and the road only</small></span><span>Start →</span></button><p>'+link('approach')+'</p><p>The highlighted ski corridor is the road approach only. No downhill lines or safe routes are identified. Verify gate access, current orders and terrain before leaving.</p>'+link('alerts')
 case 'BST':return '<h2>Bonneville Shoreline</h2><p>Solid purple shows 10 official sections. Teal dashes show five access links. The official route has gaps. Mill Creek South and Neffs Canyon South are future possibilities with no current BST access.</p><p>'+link('bst')+'　'+link('trailwork')+'</p>'
 default:return '<p>Choose a route for its elevation profile and restrictions. The activity lists are starting points. Check conditions before visiting.</p>'
 }
}
function activeRoutes(){
 if(activity==='BST')return [...D.bstCodes,...D.accessCodes]
 if(activity==='Bike')return bikeRoutes
 if(activity==='Hike')return localHikes
 if(activity==='XC ski')return skiRoutes
 if(activity==='Backcountry')return skiRoutes.slice(0,1)
 return Object.keys(R).filter(k=>!R[k].historicLayer)
}
function trailRows(){
 const q=query.trim().toLowerCase()
 const row=k=>'<button data-id="'+k+'" class="row '+(selected===k?'chosen':'')+'"><b>'+R[k].name+'</b><span>'+(R[k].bst?(R[k].bst==='main'?'BST':'Access'):k==='Lambs'?'UGRC':k)+' · '+R[k].mi.toFixed(2)+' mi</span><i>›</i></button>'
 const matches=k=>[k,R[k].name,R[k].sourceID,R[k].bst?'bonneville shoreline BST':'',k.startsWith('1900G')?'GWT':'',...(R[k].old||[])].join(' ').toLowerCase().includes(q)
 let show=activeRoutes().filter(matches),html=''
 function add(title,ids){
  let val=ids.filter(k=>show.includes(k))
  if(!val.length)return
  html+='<div class="caps section">'+title+'</div>'+val.map(row).join('')
  show=show.filter(k=>!val.includes(k))
 }
 if(activity==='All'||activity==='BST'){
  if(activity==='All')add('Canyon trails',localHikes.filter(k=>!R[k].bst))
  add('Bonneville Shoreline · official',D.bstCodes)
  add('BST access',D.accessCodes)
  add('Winter corridors',skiRoutes)
  add('Nearby & connecting trails',show.sort((a,b)=>R[a].name.localeCompare(R[b].name)))
  if(activity==='All'){
   let older=Object.keys(R).filter(k=>R[k].historicLayer&&matches(k))
   if(older.length)html+='<details class="more"><summary>Overlapping Forest Service records</summary><p>Use the BST filter for current alignments. These inventory lines can be incomplete or overlap the official trail.</p>'+older.map(row).join('')+'</details>'
  }
 }else add(activity==='Backcountry'?'Road approach only':activity==='Bike'?'Routes with published rules':'Mapped sections',show)
 $('rows').innerHTML=html||'<p>No matches in this activity. <button class="textbtn" data-mode="All">All trails →</button></p>'
}
function modeClick(b){
 if(b.dataset.mode){
  activity=b.dataset.mode;tab='Trails';selected='';place=null;query='';era='relief';renderPanel();reset()
  if(activity==='BST'){tilt=false;angle=0;x0=3450;y0=5250;zoom=Math.max(1,Math.min(w/8600,(h-148)/10500)/fit());paint()}
 }
 if(b.dataset.compare){visible.osm=!visible.osm;b.setAttribute('aria-pressed',visible.osm);b.textContent=visible.osm?'Hide OSM reference':'Compare OSM lines';paint()}
}
function evidence(k){
 let r=R[k],bst=r.bst
 return '<details class="more evidence"><summary>Trail sources & alignment</summary><p>'+
 (bst?'Listed by '+link('bst')+' as '+(bst==='main'?'an official section.':'an official access link.'):r.historicLayer?'Secondary USFS record. Compare the current '+link('bst')+'.':k==='Lambs'?'Utah Trails and Pathways.':'Forest Service trail inventory.')+
 '</p><p>'+r.osm+'% of profile points lie within 25 m of a mapped OpenStreetMap path or track. Proximity can reflect a different trail. It does not establish permission or continuity.</p><p>42 selected OSM ways are available for visual comparison, mainly along Pipeline and the BST. Ski-road coverage is limited.</p><button class="textbtn" data-compare="osm" aria-pressed="'+visible.osm+'">'+(visible.osm?'Hide OSM reference':'Compare OSM lines')+'</button><p>'+link('osm')+'</p></details>'
}
function drawNetwork(m,legend){
 if(era!=='relief'&&tab!=='Land'&&!overlay)return
 let filtered=tab==='Trails'&&activity!=='All',allowed=new Set(activeRoutes())
 let buckets={trails:[],winter:[],bst:[],access:[],review:[]}
 for(let [k,r] of Object.entries(R)){
  if(r.historicLayer||filtered&&!allowed.has(k))continue
  let layer=r.bst==='main'?'bst':r.bst?'access':k.startsWith('SNO')?'winter':'trails'
  if(filtered||visible[layer])buckets[r.osm<75&&layer==='trails'?'review':layer].push(...r.lines)
 }
 for(let [key,label,col,dash] of [['trails','Trails','#113f39',[]],['review','Check alignment','#805226',[10*m,9*m]],['winter','Ski corridor','#694490',[10*m,7*m]],['bst','BST','#5d397d',[]],['access','BST access','#006c71',[11*m,7*m]]]){
  if(!buckets[key].length)continue
  path(buckets[key],'#fffbe1af',filtered?14*m:9*m)
  path(buckets[key],col,(filtered?8:key==='trails'?4.8:6.4)*m,dash)
  legend(col,label)
 }
 if(visible.osm){
  path(D.osmLines,'#fffde6',8*m);path(D.osmLines,'#0057bc',5.5*m,[13*m,8*m]);legend('#0057bc','OSM reference')
 }
}
function selectable(k,r){
 if(r.historicLayer||era!=='relief'&&tab!=='Land'&&!overlay)return false
 if(tab==='Trails'&&activity!=='All')return activeRoutes().includes(k)
 return visible[r.bst==='main'?'bst':r.bst?'access':k.startsWith('SNO')?'winter':'trails']
}

const mesh=new Uint16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),closest=Math.max(4,26*FAR)
let w,h,zoom=1,angle=-.135,tilt=true,x0=WIDE/2,y0=HIGH/2,factor,selected='',place=null,tab='Plan',era='relief',opacity=.88,query='',renderer,scene,cam,texture,land,skirt,frame=0
const visible={bst:true,access:false,osm:false,roads:true,streams:true,trails:true,places:true,sites:false,forest:false,wilderness:false,cities:true,watershed:false,winter:false,trees:true,season:true,sun:false,slope:false}
const layers=[
 ['wilderness','Mount Olympus Wilderness','#705087','Federal designation, shown over ownership.'],
 ['forest','Forest Service land','#195b42','USFS basic ownership. Uncolored areas can include other public land.'],
 ['watershed','Protected watersheds','#2775ac','Parleys and Big Cottonwood. Regional 2021 planning layer, for context only.'],
 ['cities','Millcreek city limits','#95652c','Utah municipal boundary at the canyon mouth.'],
 ['roads','Canyon road & Wasatch Blvd','#d1a049','From Wasatch Boulevard, follow 3800 South east to Mill Creek Canyon Road.'],
 ['streams','Water','#2588a6','Selected streams and lakes from regional planning data.'],
 ['trails','Trail network','#164e46','USFS inventory plus Lambs Canyon from Utah.'],
 ['bst','Bonneville Shoreline','#5d397d','Official sections from BST Explorer. No future alignments.'],
 ['access','BST access trails','#006c71','Five official access links, separate from the main route.'],
 ['osm','OSM comparison','#0057bc','42 selected ways. Independent alignment check only. No access implied.'],
 ['winter','Snow trails','#864a93','Forest Service snow inventory.'],
 ['places','Trailheads','#173c32','Selected Forest Service and county points.'],
 ['sites','Picnic sites & yurt','#995120','Selected sites in the Forest Service inventory.']]
const eras={relief:['Terrain','USGS 3DEP · LiDAR relief'],early:['1952 / 1955','USGS · Three adjoining sheets'],late:['1998','USGS · Three adjoining sheets'],print:['2006','Forest Service · Trail brochure']}
const feet=m=>Math.round(m*3.28084/10)*10,fmt=m=>feet(m).toLocaleString('en-US')+' ft'
const img={},base=document.createElement('canvas'),ctx=base.getContext('2d')
let pen=ctx
base.width=PX;base.height=PY
let overlay=false
function elev(x,y){
 let i=clamp(x/STEP,0,COLS-1e-6),j=clamp(y/STEP,0,ROWS-1e-6)
 const k=Math.floor(i)+LINE*Math.floor(j)
 i%=1;j%=1
 // Match the two triangles in each PlaneGeometry cell for picking and pins.
 return i+j<=1?mesh[k]*(1-i-j)+mesh[k+1]*i+mesh[k+LINE]*j:
  mesh[k+LINE+1]*(i+j-1)+mesh[k+1]*(1-j)+mesh[k+LINE]*(1-i)
}
function setup(){
 let c=document.createElement('canvas')
 if(window.THREE&&c.getContext('webgl2',{alpha:true,antialias:true})){
 renderer=new THREE.WebGLRenderer({canvas:c,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 scene=new THREE.Scene();cam=new THREE.OrthographicCamera(-1,1,1,-1,1,100000*Math.max(1,FAR))
 texture=new THREE.CanvasTexture(base);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
 let geo=new THREE.PlaneGeometry(WIDE,HIGH,COLS,ROWS),p=geo.attributes.position
 for(let i=0;i<mesh.length;i++)p.setZ(i,(mesh[i]-2050)*1.45)
 land=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));scene.add(land)
 let sides=[],colors=[]
 for(let j=0;j<4;j++){
  const n=j%2?ROWS:COLS,idx=[0,COLS,LINE*(ROWS+1)-1,LINE*ROWS][j],step=[1,LINE,-1,-LINE][j]
  for(let i=0;i<n;i++){
   let a=idx+i*step,b=a+step
   for(let [id,z] of [[a,1],[b,1],[a,0],[b,1],[b,0],[a,0]]){
    sides.push(p.getX(id),p.getY(id),z?p.getZ(id):-1350)
    let v=(z?.95:.42)*(j%2?.75:1);colors.push(.085*v,.175*v,.128*v)
   }
  }
 }
 let wall=new THREE.BufferGeometry();wall.setAttribute('position',new THREE.Float32BufferAttribute(sides,3));wall.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
 skirt=new THREE.Mesh(wall,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));scene.add(skirt)
 growLines()
 }else{tilt=false;angle=0;$('raised').disabled=true;$('raised').title='3D requires WebGL 2';c=document.createElement('canvas')}
 view.append(c);new ResizeObserver(resize).observe(view);resize()
}
function resize(){w=view.clientWidth;h=view.clientHeight;if(selected&&tab==='Trails')fitSection();if(renderer)renderer.setSize(w,h);else{view.firstChild.width=w;view.firstChild.height=h}redraw()}
function redraw(){if(!frame)frame=requestAnimationFrame(draw)}
function project(x,y){
 let dx=x-x0,dy=y-y0,s=Math.sin(angle),c=Math.cos(angle)
 return [w/2+factor*(c*dx-s*dy),h/2+factor*((s*dx+c*dy)*(tilt?.788:1)-(tilt?(elev(x,y)-2050)*1.45*.61566:0))]
}
function draw(){
 frame=0
 if(window.Flight?.on){Flight.aim();renderMap();$('labels').innerHTML=flightLabels();return}
 factor=fit()*zoom
 if(renderer){
 let s=Math.sin(angle),c=Math.cos(angle),a=tilt?38*Math.PI/180:0
 let center=new THREE.Vector3(x0-WIDE/2,HIGH/2-y0,0)
 cam.position.set(s*Math.sin(a),-c*Math.sin(a),Math.cos(a)).multiplyScalar(36000*Math.max(1,FAR)).add(center)
 cam.up.set(-s,c,0);cam.lookAt(center)
 cam.right=w/2/factor;cam.left=-cam.right;cam.top=h/2/factor;cam.bottom=-cam.top;cam.updateProjectionMatrix()
 land.scale.z=tilt?1:0;skirt.visible=tilt;renderMap()
 }else{
 let g=view.firstChild.getContext('2d');g.resetTransform();g.clearRect(0,0,w,h);g.translate(w/2,h/2);g.rotate(angle);g.scale(factor,factor);g.drawImage(base,-x0,-y0,WIDE,HIGH)
 }
 $('north').style.transform='rotate('+angle+'rad)'
 $('flat').classList.toggle('on',!tilt);$('raised').classList.toggle('on',tilt)
 const mi=[20,10,5,2,1,.5,.25,.1,.05,.025].find(n=>n*1609*factor<w*.18)||.025
 $('ruler').style.width=mi*1609*factor+'px';$('miles').textContent=(tilt?'≈ ':'')+mi+' mi'
 $('hint').hidden=zoom>2
 $('hint').textContent='Drag to pan   ·   Scroll to zoom'+(tilt?'   ·   1.45× vertical scale':'')+(!renderer?'   ·   WebGL unavailable':'')
 labels()
}
function labels(){placeButtons()}
function path(lines,color,width,dash=[],fill=false){
 pen.beginPath()
 for(let line of lines)line.forEach(([x,y],i)=>i?pen.lineTo(x/CELL,y/CELL):pen.moveTo(x/CELL,y/CELL))
 if(fill){pen.fillStyle=fill;pen.fill('evenodd')}
 pen.lineWidth=width;pen.strokeStyle=color;pen.setLineDash(dash);pen.stroke()
}
function paint(){
 if(!img.relief)return
 ctx.globalAlpha=1;ctx.drawImage(img.relief,0,0,PX,PY)
 if(era!=='relief' && img[era]){ctx.globalAlpha=opacity;ctx.drawImage(img[era],0,0,PX,PY);ctx.globalAlpha=1}
 paintForest();paintSteep();paintSun()
 // Someone drew an area for this map, so the ground outside it is paler.
 if(D.area)path([[[0,0],[WIDE,0],[WIDE,HIGH],[0,HIGH],[0,0]],...D.area.flat()],'transparent',1,[],'#efe9d9b8')
 ctx.lineJoin='round';ctx.lineCap='round'
 let m=lineWidth(),items=[]
 const legend=(color,str)=>{const item='<span><i style="background:'+color+'"></i>'+str+'</span>';if(!items.includes(item))items.push(item)}
 if(visible.slope&&era==='relief')items.push('<span class="ramp">25° '+slopeColors.slice(1).map(c=>'<i style="background:'+c+'"></i>').join('')+' 45°+</span>')
 if(era==='relief'||tab==='Land'){
 for(let k of ['forest','wilderness','watershed','cities'])if(visible[k]){
  let [,title,color]=layers.find(l=>l[0]===k)
  for(let poly of D[k])path(poly,color,5*m,k==='cities'?[14*m,11*m]:[],color+(k==='cities'?'22':'55'))
  legend(color,k==='cities'?'City':k==='forest'?'USFS':k==='watershed'?'Watersheds':'Wilderness')
 }
 }
 if(Forest.pen)drawLines(legend)
 else paintLines(m,legend)
 $('attribution').innerHTML=visible.osm||(era==='relief'&&visible.roads&&tab!=='Weather')?link('osm')+' · ODbL':''
 if(era!=='relief'&&img[era])legend('#a37c48',era==='print'?'Approx. fit':'Historic sheet')
 else if(tab==='Places'&&category!=='TRAILHEAD')items.push('<span>'+(category==='PARKING'?'P · Approx. parking':'◆ Picnic area')+'</span>')
 else if(tab!=='Weather'&&(visible.places||tab==='Places'))items.push('<span>● Trailhead</span>')
 $('legend').innerHTML=items.join('');$('legend').style.display=items.length?'flex':'none'
 $('mapActions').hidden=era!=='relief'||tab==='Plan'||tab==='Places'||tab==='Weather'
 $('mapActions').innerHTML=[['Trails','peak','Trails'],['PARKING','park','Parking'],['PICNIC SITE','table','Picnics']].map(([k,ic,n])=>'<button class="'+(tab===k||tab==='Places'&&category===k?'on':'')+'" data-'+(k==='Trails'?'nav':'cat')+'="'+k+'">'+icon(ic)+n+'</button>').join('')
 $('edition').innerHTML='<div class="caps">'+eras[era][1]+(era==='relief'&&visible.season&&Forest.state==='ready'?' · '+seasonName(date)+' look':'')+'</div><b>'+(era==='relief'?(entrance?'Canyon entrance':tab==='Weather'?'Weather points':tab==='Route'?Trip.name||'Route builder':selected?R[selected].name:place!==null?D.places[place][0]:'Canyon overview'):eras[era][0]+' · historic map')+'</b>'
 if(!img[era]){
  $('edition').textContent=failedMaps.has(era)?'Historic map unavailable. Showing terrain.':'Loading historic map…'
  if(!failedMaps.has(era))loadImage(era)
 }
 if(texture)texture.needsUpdate=true;redraw()
}
function paintLines(m,legend){
 if(D.area)path(D.area.flat(),'#173c32',4*m,[18*m,9*m])
 if(era==='relief'||tab==='Land'){
 if(visible.streams){path(D.streams,'#3b86a0',3*m);for(let l of D.lakes)path(l,'#286888',2,[],'#70b4c7')}
 if(visible.roads){
   const k=D.area?.45:1   // Around a drawn area these are only for finding your way.
   path(D.wasatch,'#5e5647',16*m*k);path(D.wasatch,'#fff9df',10*m*k)
   path(D.roads,'#655531',17*m);path(D.roads,'#ffe493',11*m)
   if(entrance){
    legend('#d19a28','3800 S to canyon')
    legend('#595247','Wasatch Blvd')
   }else if(era==='relief'){
    const q=dayRules(date)
    path([D.upper],q.blocked?'#a4391a':'#a35d1b',8*m,[20*m,16*m])
    legend(q.blocked?'#a4391a':'#a35d1b',q.blocked?'No cars past gate':'Check gate')
   }else legend('#b49749','Road')
  }
 }
 drawNetwork(m,legend)
 if(window.Flight?.on)return
 if(selected){
  const r=R[selected]
  if(r.lines.length>1){path(r.lines,'#fff6d6',16*m);path(r.lines,'#c15c2a',8*m,[12*m,13*m])}
  path([r.lines[part]],'#fff0ce',22*m);path([r.lines[part]],'#d94712',11*m,r.osm<75&&!selected.startsWith('SNO')?[14*m,10*m]:[]);legend('#d94712',r.name+(r.lines.length>1?' · '+(part+1):''))
 }
 paintTrip(m,legend)
}
function rows(){trailRows()}
function renderPanel(){
 document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('on',b.dataset.nav===(tab==='Route'?'Trails':tab)))
 steepMode()
 let restore=era==='relief'?'':'<button class="action" data-era="relief" style="margin-bottom:12px">← Back to relief</button>'
 activeProfile=null
 if(tab==='Plan')panel.innerHTML=plan()
 else if(tab==='Weather')panel.innerHTML=weatherPanel()
 else if(tab==='Route')panel.innerHTML=tripPanel()
 else if(tab==='Places')panel.innerHTML=placesPanel()
 else if(tab==='Trails'){
 panel.innerHTML=restore+(selected?trailDetail()+'<div class="caps section">Explore more trails</div>':'<h2>Find a trail</h2>'+activityBar()+'<div class="intro">'+activityMessage()+'</div>')+(selected||['XC ski','Backcountry'].includes(activity)?'':'<button class="entrance routeLink" id="openTrip"><span><b>Build a route</b><small>Join trails, with time, climb and turnaround</small></span><span>Start →</span></button>')+'<input type="search" id="search" aria-label="Search trail names and numbers" placeholder="Find a trail or route number"><div id="rows"></div>'
 $('search').value=query;$('search').oninput=e=>{query=e.target.value;rows()};rows()
 }else if(tab==='Land'){
 panel.innerHTML=restore+'<h2>Who manages what?</h2><p>Salt Lake County handles group picnic and yurt reservations with the Forest Service. City limits, ownership and recreation rules describe different things.</p><small>Overlays can overlap. Blank space says nothing about public access.</small>'+layers.map(([k,n,c,t])=>'<label class="tog"><input type="checkbox" data-layer="'+k+'" '+(visible[k]?'checked':'')+'><div><b><i style="background:'+c+'"></i>'+n+'</b><small>'+t+'</small></div></label>').join('')+'<p class="sub">Land and water layers are for orientation. Check current agency maps for rules and boundaries.</p>'
 }else{
 panel.innerHTML='<div class="arch"><h2>Maps through time</h2><small>Compare printed maps on modern terrain. Sheet dates can differ from revision dates.</small>'+
 (era==='relief'?'':restore+'<div id="compare"><label for="fade">Ink</label><input type="range" min="0" max="100" id="fade" value="'+Math.round(opacity*100)+'"><span id="pct">'+Math.round(opacity*100)+'%</span></div><label><input type="checkbox" id="overlay" '+(overlay?'checked':'')+'> Show enabled trail layers</label><p class="sub">'+(era==='print'?'Approximate grid fit. Legend boxes masked.':'Sheet edges and historic positions may be offset.')+' Printed rules are historical.</p>')+
 ['print','early','late'].map(k=>'<button class="card '+(era===k?'on':'')+'" data-era="'+k+'"><img alt="" src="'+imgs[k]+'"><b>'+eras[k][0]+'</b><small>'+eras[k][1]+'</small></button>').join('')+
 '<h2>Print collection</h2><small>Original PDFs open on the source websites. Some are large.</small>'+
 [['USFS-Mill-Creek-Canyon',2,'2006 · Trail map & key'],['USFS-Yurt',2,'Winter yurt map · v0923'],['1989-Wasatch-Canyons',107,'1989 · Ski touring'],['1989-Wasatch-Canyons',112,'1989 · Summer recreation'],['2020-Wasatch-Canyons',68,'2020 · Land use'],['2020-Wasatch-Canyons',78,'2020 · Infrastructure'],['2020-Wasatch-Canyons',82,'2020 · Recreation'],['UGS-Geology',16,'Geology of the canyon'],['BST-Alignment',1,'Bonneville Shoreline plan']].map(([f,p,n])=>'<a target="_blank" rel="noopener" href="'+documentsByName[f+'.pdf']+'#page='+p+'">'+n+' ↗</a>').join('')+
 '<details><summary>USGS sheets ('+sheets.length+')</summary>'+sheets.map(([f,n])=>'<a target="_blank" rel="noopener" href="'+documentsByName[f]+'">'+n+'</a>').join('')+'</details><details><summary>2006 brochure index</summary><small>Candidate matches by name and area. Select to compare a current line. Routes can change.</small>'+D.history.map(([n,num,title,codes])=>'<p>'+n+' · '+title+' ('+num+')<br>'+codes.split(' ').map(code=>R[code]?'<button class="action" data-id="'+code+'">'+(code==='Lambs'?'UGRC':code)+' →</button>':'Outside view').join(' ')+'</p>').join('')+'</details><a href="Sources.html" target="_blank" rel="noopener">Sources & archive gaps ↗</a></div>'
 if($('fade'))$('fade').oninput=e=>{opacity=e.target.value/100;$('pct').textContent=e.target.value+'%';paint()}
 }
 panel.scrollTop=0;panelReady();updateLook();saveLink()
}
function choose(id){
 if(entrance){entrance=false;tilt=previousTilt}
 if(id&&!activeRoutes().includes(id))activity='All'
 selected=id;place=null;part=0;reverse=false;sample=0;tab='Trails';renderPanel()
 if(selected)focusMap();else reset()
}
function fitSection(){
 const pts=R[selected].profiles[part].points
 const xs=pts.map(p=>p[0]),ys=pts.map(([x,y])=>y-(tilt?1.133*(elev(x,y)-2050):0))
 const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys)
 angle=0;x0=Math.min(...xs)+dx/2;y0=Math.min(...ys)+dy/2
 const f=fit()
 zoom=clamp(Math.min((w-108)/(dx+400),(h-(w<520?148:246))/(dy*(tilt?.788:1)+350))/f,.7,Math.max(2,5*FAR))
 if(w<540)x0+=14/(zoom*f)
}
function focusMap(){
 angle=0
 if(selected)fitSection()
 else if(place!==null){
  x0=D.places[place][2];y0=D.places[place][3];zoom=Math.max(1,5*FAR)
  if(tilt)y0-=1.133*(elev(x0,y0)-2050)
 }
 paint()
}
function reset(){lidarPoint=null;zoom=1;angle=tilt?-.135:0;x0=WIDE/2;y0=HIGH/2;paint()}
function scale(n){zoom=clamp(zoom*n,.7,closest);paint()}
document.addEventListener('click',e=>{
 let b=e.target.closest('button');if(!b)return
 let d=b.dataset
 if(d.id||d.p!=null||d.nav||d.cat)document.body.classList.remove('full')
 handleVisitClick(b)
 if(d.id)choose(d.id)

 if(d.era==='relief'&&renderer)tilt=true
 if(d.era||b.id==='compare06'){
  era=d.era||'print';failedMaps.delete(era);if(b.id==='compare06')tab='Archive'
  if(era!=='relief'){tilt=false;angle=0;opacity=.88}
  if(selected)fitSection()
  renderPanel();paint()
 }
 switch(b.id){
 case 'clear':choose('');break
 case 'focus':focusMap();break
 case 'reset':reset();break
 case 'flat':tilt=false;angle=0;if(selected||place!==null)focusMap();else redraw();break
 case 'raised':tilt=true;if(selected||place!==null)focusMap();else redraw();break
 case 'left':angle-=Math.PI/12;redraw();break
 case 'right':angle+=Math.PI/12;redraw();break
 case 'plus':scale(1.4);break
 case 'minus':scale(1/1.4);break
 case 'mobile':document.body.classList.toggle('full');break
 case 'look':$('lookBox').hidden=!$('lookBox').hidden;updateLook();break
 case 'lookClose':$('lookBox').hidden=true;updateLook();$('look').focus();break
 case 'locateMe':locateMe();break
 case 'spotClose':hideSpot();break
 case 'saveOffline':saveOffline();break
 case 'dropOffline':dropOffline();break
 case 'allFacing':Steep.facing=new Set(compass);Steep.bands=new Set(bands.map(b=>b[0]));renderSteep();break
 }
 if(d.season)changeDate(seasonDate(d.season))
})
// Map look: trees, season, sun and slope angle.
function lookHTML(){
 const row=(k,title,note)=>'<label class="tog"><input type="checkbox" data-look="'+k+'" '+(visible[k]?'checked':'')+'><div><b>'+title+'</b><small>'+note+'</small></div></label>'
 const forest=Forest.state==='ready'?Forest.measured.toLocaleString('en-US')+' trees measured by LiDAR, others estimated':Forest.state==='failed'?'Trees could not load. Try again when connected.':'Loading trees…'
 return '<div class="line"><b>Map look</b><button class="x" id="lookClose" aria-label="Close map look">×</button></div>'+
  row('trees','Trees',forest)+row('season','Season colors and snow','Typical for the visit date, not a snow report')+
  '<div class="seasons" role="group" aria-label="Change the visit date to another season">'+['Winter','Spring','Summer','Fall'].map(s=>'<button data-season="'+s+'" class="'+(seasonName(date).toLowerCase().endsWith(s.toLowerCase())?'on':'')+'">'+s+'</button>').join('')+'</div>'+
  row('sun','Sun and shade','Terrain shadows on the visit date')+(visible.sun?'<div class="sunrow">'+sunPanel()+'</div>':'')+
  row('slope','Slope angle','25° and steeper from LiDAR')+(Steep.state==='failed'?'<small>The slope layer could not load.</small>':'')
}
const seasonDays={Winter:'01-20',Spring:'05-15',Summer:'07-15',Fall:'10-03'}
function seasonDate(s){const now=today(),day=now.slice(0,4)+'-'+seasonDays[s];return day>=now?day:Number(now.slice(0,4))+1+'-'+seasonDays[s]}
function updateLook(){
 const box=$('lookBox')
 $('look').setAttribute('aria-expanded',!box.hidden)
 if(box.hidden)return
 const at=document.activeElement?.closest?.('#lookBox')&&document.activeElement.dataset.look
 box.innerHTML=lookHTML()
 if(at)box.querySelector('[data-look="'+at+'"]').focus()
}
// Backcountry and ski touring open with slope angles on. Leaving puts the layer back.
function steepMode(){
 const on=tab==='Trails'&&activity==='Backcountry'&&!selected||tab==='Route'&&Trip.style==='tour'
 if(on&&!Steep.auto){Steep.auto=true;Steep.before=visible.slope;visible.slope=true}
 if(!on&&Steep.auto){Steep.auto=false;visible.slope=Steep.before}
}
function renderSteep(){
 const box=document.querySelector('.steepbox')
 if(box&&box.querySelector('[data-facing]')){
  const at=document.activeElement?.dataset?.facing
  box.outerHTML=slopePanel()
  if(at)document.querySelector('[data-facing="'+at+'"]').focus()
 }
 paint()
}
document.addEventListener('change',e=>{
 const {look,band}=e.target.dataset
 if(look){
  visible[look]=e.target.checked
  if(look==='trees'&&visible.trees&&['idle','failed'].includes(Forest.state)){Forest.state='idle';loadForest()}
  if(look==='slope'&&Steep.state==='failed')Steep.state='idle'
  document.querySelectorAll('[data-look="'+look+'"]').forEach(i=>i.checked=visible[look])
  updateLook();paint()
 }
 if(band){Steep.bands[e.target.checked?'add':'delete'](band);visible.slope=true;renderSteep()}
})
document.addEventListener('input',e=>{
 if(e.target.id!=='sunTime')return
 Sun.minute=+e.target.value;Sun.day=date
 document.querySelectorAll('#sunLabel').forEach(l=>l.textContent=clock(Sun.minute))
 if(!visible.sun){visible.sun=true;document.querySelectorAll('[data-look=sun]').forEach(i=>i.checked=true)}
 clearTimeout(timer);timer=setTimeout(paint,40)
})
function pickFacing(e){
 const key=e.target.closest?.('[data-facing]')?.dataset.facing
 if(!key)return
 if(Steep.facing.size===8)Steep.facing=new Set([key])
 else if(!Steep.facing.delete(key))Steep.facing.add(key)
 if(!Steep.facing.size)Steep.facing=new Set(compass)
 visible.slope=true;e.preventDefault();renderSteep()
}
document.addEventListener('click',pickFacing)
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'||e.key===' ')pickFacing(e)
 if(e.key==='Escape'&&!$('lookBox').hidden){$('lookBox').hidden=true;updateLook();$('look').focus()}
})
panel.onchange=e=>{let k=e.target.dataset.layer;if(k)visible[k]=e.target.checked;if(e.target.id==='overlay')overlay=e.target.checked;paint()}
function pan(dx,dy){
 if(window.Flight?.on){Flight.yaw-=dx*.004;Flight.high=clamp(Flight.high+dy*.008,.35,5);redraw();return}
 dy/=tilt?.788:1
 x0=clamp(x0-(Math.cos(angle)*dx+Math.sin(angle)*dy)/factor,0,WIDE)
 y0=clamp(y0-(-Math.sin(angle)*dx+Math.cos(angle)*dy)/factor,0,HIGH);redraw()
}
function trailHit(line,x,y,projectPoint){
 let best=Infinity,at=0,length=0
 let [u,v]=projectPoint(...line[0])
 for(let i=1;i<line.length;i++){
  const [a,b]=projectPoint(...line[i]),dx=a-u,dy=b-v
  const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)))
  const gap=Math.hypot(u+t*dx-x,v+t*dy-y)
  const span=Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1])
  if(gap<best){best=gap;at=length+t*span}
  length+=span
  u=a;v=b
 }
 return {gap:best,fraction:length?at/length:0}
}
function nearest(x,y,touch){
 if(window.Flight?.on)return
 if(tab==='Route'){tapTrip(x,y,touch);return}
 let best=touch?18:13,id='',chosenPart=0,fraction=0
 for(const [k,r] of Object.entries(R)){
  if(!selectable(k,r)&&k!==selected)continue
  for(const [index,line] of r.lines.entries()){
   const hit=trailHit(line,x,y,project)
   if(hit.gap<best){
    best=hit.gap;id=k;chosenPart=index;fraction=hit.fraction
   }
  }
 }
 if(tab==='Plan'&&era==='relief'&&visible.roads&&window.canyonInfo){
  let hit=-1
  const stations=window.canyonInfo.stations
  for(let i=0;i<stations.length;i++){
   const [u,v]=project(stations[i][0]+.5,stations[i][1]+.5)
   const gap=Math.hypot(x-u,y-v)
   if(gap<best){best=gap;hit=i}
  }
  if(hit>=0){
   $('detail').dispatchEvent(new CustomEvent('roadpick',{detail:hit}))
   return
  }
 }
 if(!id){if(era==='relief')showSpot(x,y);return}
 hideSpot()
 const current=tab==='Trails'&&selected===id&&chosenPart===part
 const pts=R[id].profiles[chosenPart].points
 const closest=Math.round(fraction*(pts.length-1))
 document.body.classList.remove('full')
 if(current){
  showPoint(reverse?pts.length-1-closest:closest)
 }else{
  choose(id)
  if(chosenPart){part=chosenPart;renderPanel();focusMap()}
  showPoint(closest)
 }
}
const pointers=new Map()
function separation(){
 let [a,b]=pointers.values()
 return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))
}
let down=null,timer
view.onpointerdown=e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);down=pointers.size===1?[e.clientX,e.clientY,0]:null;view.setPointerCapture(e.pointerId)}
view.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 if(pointers.size===2&&window.Flight?.on){const was=separation();pointers.set(e.pointerId,[e.clientX,e.clientY]);Flight.back=clamp(Flight.back*was/separation(),.35,5);redraw();return}
 if(pointers.size===2){
  let dist=separation();pointers.set(e.pointerId,[e.clientX,e.clientY])
  let prev=zoom;zoom=clamp(zoom*separation()/dist,.7,closest)
  let [a,b]=pointers.values(),rect=view.getBoundingClientRect()
  pan(((a[0]+b[0]-w)/2-rect.left)*(prev/zoom-1),((a[1]+b[1]-h)/2-rect.top)*(prev/zoom-1))
  clearTimeout(timer);timer=setTimeout(paint,120);return
 }
 pointers.set(e.pointerId,[e.clientX,e.clientY])
 if(!down)return;let x=e.clientX-down[0],y=e.clientY-down[1];down=[e.clientX,e.clientY,down[2]+Math.hypot(x,y)];pan(x,y)}
view.onpointerup=e=>{pointers.delete(e.pointerId);if(down&&down[2]<5){let b=view.getBoundingClientRect();nearest(e.clientX-b.left,e.clientY-b.top,e.pointerType==='touch')}down=null}
view.onpointercancel=e=>{pointers.delete(e.pointerId);down=null}
view.addEventListener('wheel',e=>{e.preventDefault()
 if(window.Flight?.on){Flight.back=clamp(Flight.back*Math.exp(clamp(e.deltaY,-130,130)*.002),.35,5);redraw();return}
 let old=zoom;zoom=clamp(zoom*Math.exp(-clamp(e.deltaY,-130,130)*.0035),.7,closest)
 let b=view.getBoundingClientRect();pan((e.clientX-b.left-w/2)*(old/zoom-1),(e.clientY-b.top-h/2)*(old/zoom-1));clearTimeout(timer);timer=setTimeout(paint,110)},{passive:false})
view.onkeydown=e=>{if(window.Flight?.on&&!e.key.startsWith('Arrow'))return;let d={ArrowUp:[0,75],ArrowDown:[0,-75],ArrowLeft:[75,0],ArrowRight:[-75,0]}[e.key];if(d)pan(...d);if(e.key==='Home')reset();if(e.key==='Enter')nearest(w/2,h/2,true);if('+-='.includes(e.key))scale(e.key==='-'?.8:1.25)}
$('reviewed').textContent='Rules checked '+plainDate(Access.reviewed)
$('etch').innerHTML=Array.from({length:23},(_,i)=>'<path d="M'+(12+i*5)+' 192 Q '+(-15+i*6)+' 125 '+(75+i*5)+' '+(88+i*2)+' T '+(147+i*6)+' -10" stroke="#bdd2b1" fill="none"/>').join('')
const loadingMaps=new Map(),failedMaps=new Set()
function loadImage(key){
 if(loadingMaps.has(key))return loadingMaps.get(key)
 const image=new Image()
 image.src=imgs[key]
 const task=image.decode().then(()=>{
  img[key]=image
 }).catch(error=>{
  if(key==='relief')throw error
  failedMaps.add(key)
 }).finally(()=>{
  loadingMaps.delete(key)
  if(key!=='relief'&&era===key)paint()
 })
 loadingMaps.set(key,task)
 return task
}
loadImage('relief').then(()=>{setup();renderPanel();paint();$('status').remove();loadWeather();loadWinter();openLink();window.addEventListener('hashchange',openLink)
 if(!navigator.connection?.saveData)loadForest()
 setTimeout(refreshOffline,15000)
 setInterval(()=>{if(document.hidden)return;syncDay();if(Date.now()-lastFetch>=15*60000){loadWeather();loadWinter()}else{updateWX();updateWinter()}},60000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncDay();updateWX();updateWinter();if(Date.now()-lastFetch>15*60000){loadWeather();loadWinter()}}})}).catch(e=>{$('status').textContent='Could not load terrain.';console.error(e)})
