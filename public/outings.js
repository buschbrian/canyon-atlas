// Route builder over the mapped trails and canyon road. Links use only junctions listed in outdoors.js.
// A route here is a planning line. It does not establish access, permission or conditions.
const Trip={points:[],back:true,style:'hike',pace:1,start:540,route:null,at:0,note:'',name:''}
const paceNames=[[1.3,'Relaxed'],[1,'Steady'],[.8,'Quick']]
const styles={hike:['On foot','30 minutes a mile plus 30 minutes per 1,000 ft climbed.'],
 nordic:['Groomed ski','Munter-style rate of 6 up and 12 down, an estimate for a groomed road.'],
 tour:['Ski tour','Munter rate of 4 up and 10 down, without transitions or stops.']}
// Starts and ends are names already on the map. Distances are computed when the list opens.
const ideas={
 hike:[['Church Fork','Grandeur Peak'],['Rattlesnake Gulch','Church Fork','Pipeline to Church Fork',false],['Top of Terraces','White Fir Pass'],['Elbow Fork','Mount Aire'],
  ['Alexander Basin','Alexander Basin','Alexander Basin bowl'],['Alexander Basin','Gobblers Knob'],['Upper Big Water','Dog Lake'],['Upper Big Water','Dog Lake','Dog Lake loop, up Little Water, down Big Water',false,'1312'],['Upper Big Water','Lake Desolation']],
 nordic:[['Winter Gate','Elbow Fork'],['Winter Gate','Alexander Basin','Alexander Basin pullout'],['Winter Gate','Upper Big Water','Big Water, the full track']]
}
let web=null
function network(){
 if(web)return web
 const base=[],x=[],y=[],z=[],step=[],of=[],key=[]
 for(const [s,[k,p]] of O.sections.entries()){
  const line=k==='road'?O.road:R[k].profiles[p]
  base.push(x.length);key.push(k)
  for(const q of line.points){x.push(q[0]);y.push(q[1]);z.push(q[2]);of.push(s)}
  step.push(line.length/(line.points.length-1))
 }
 base.push(x.length)
 const links=new Map(),add=(a,b,gap)=>{if(!links.has(a))links.set(a,[]);links.get(a).push([b,gap])}
 for(const [s,i,t,j,gap] of O.joins){const a=base[s]+i,b=base[t]+j;add(a,b,gap);add(b,a,gap)}
 // Doubtful alignments are used only when nothing better connects.
 const doubt=key.map(k=>k!=='road'&&R[k].osm<75?3:1)
 return web={base,x,y,z,step,of,key,links,doubt}
}
function shortest(from,to){
 const n=network(),count=n.x.length,cost=new Float64Array(count).fill(Infinity),prev=new Int32Array(count).fill(-1),heap=[[0,from]]
 cost[from]=0
 const push=(c,v)=>{let i=heap.push([c,v])-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=c)break;heap[i]=heap[p];heap[p]=[c,v];i=p}}
 const pop=()=>{
  const top=heap[0],last=heap.pop()
  if(heap.length){let i=0;for(;;){let j=2*i+1;if(j>=heap.length)break;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=last[0])break;heap[i]=heap[j];i=j}heap[i]=last}
  return top
 }
 while(heap.length){
  const [c,v]=pop()
  if(v===to)break
  if(c>cost[v])continue
  const s=n.of[v],go=(u,d)=>{if(c+d<cost[u]){cost[u]=c+d;prev[u]=v;push(c+d,u)}}
  if(v>n.base[s])go(v-1,n.step[s]*n.doubt[s])
  if(v+1<n.base[s+1])go(v+1,n.step[s]*n.doubt[s])
  for(const [u,gap] of n.links.get(v)||[])go(u,gap+3)
 }
 if(!(cost[to]<Infinity))return null
 const path=[to]
 while(path.at(-1)!==from)path.push(prev[path.at(-1)])
 return path.reverse()
}
function nodeNear(x,y,limit=260,only=null){
 const n=network()
 let best=limit*limit,at=-1
 for(let i=0;i<n.x.length;i++){
  if(only&&!only(n.key[n.of[i]]))continue
  const d=(n.x[i]-x)**2+(n.y[i]-y)**2
  if(d<best){best=d;at=i}
 }
 return at
}
function buildRoute(points){
 const n=network(),nodes=[]
 for(let i=0;i<points.length;i++){
  if(!i){nodes.push(points[0]);continue}
  const leg=shortest(points[i-1],points[i])
  if(!leg)return null
  nodes.push(...leg.slice(1))
 }
 const pts=[],legs=[],gaps=[]
 let far=0
 nodes.forEach((v,i)=>{
  const s=n.of[v],k=n.key[s],index=v-n.base[s],part=O.sections[s][1]
  if(i){
   const u=nodes[i-1]
   if(n.of[u]===s&&Math.abs(u-v)===1)far+=n.step[s]
   else{const gap=Math.hypot(n.x[u]-n.x[v],n.y[u]-n.y[v]);far+=gap;const link=(n.links.get(u)||[]).find(l=>l[0]===v);if(link&&link[1]>15)gaps.push(link[1])}
  }
  const sheet=k==='road'?0:part
  pts.push([n.x[v],n.y[v],n.z[v],far,k,+O.trees[k][sheet][index],+O.steep[k][sheet][index]])
  if(legs.at(-1)?.key===k)legs.at(-1).to=far
  else legs.push({key:k,from:far,to:far})
 })
 let up=0,down=0
 for(let i=1;i<pts.length;i++){const d=pts[i][2]-pts[i-1][2];if(d>0)up+=d;else down-=d}
 return {pts,far,up,down,gaps,legs:legs.filter(l=>l.to-l.from>25)}
}
// Minutes from the first sample to each sample, in travel order.
function travelTimes(pts,style,pace){
 const out=[0]
 for(let i=1;i<pts.length;i++){
  const d=Math.abs(pts[i][3]-pts[i-1][3]),dz=pts[i][2]-pts[i-1][2]
  let m
  if(style==='hike')m=30*d/1609.344+Math.max(0,dz)*.03
  else{const [climb,drop]=style==='tour'?[4,10]:[6,12];m=60*(d/1000+Math.abs(dz)/3.28084/100)/(dz>=0?climb:drop)}
  out.push(out[i-1]+m*pace)
 }
 return out
}
const spell=m=>{m=Math.max(5,Math.round(m/5)*5);const a=Math.floor(m/60);return (a?a+' h ':'')+(m%60?m%60+' min':'').trim()}
function tripPlan(){
 const r=Trip.route,out=travelTimes(r.pts,Trip.style,Trip.pace),back=Trip.back?travelTimes([...r.pts].reverse(),Trip.style,Trip.pace):[0]
 const there=out.at(-1),home=back.at(-1),{rise,set}=daylight(date)
 return {out,there,home,total:there+home,turn:Trip.start+there,end:Trip.start+there+home,rise,set,distance:r.far*(Trip.back?2:1),up:r.up+(Trip.back?r.down:0),down:r.down+(Trip.back?r.up:0)}
}
const roadName='Mill Creek Canyon Road'
// Follows the way in from the bottom of the canyon road. Trails can start well away from the pavement.
function pastGate(node){
 const road=network().base[O.sections.length-1],at=shortest(node,road)?.find(v=>v>=road)
 if(!(at-road>O.road.gate+4))return -1
 const terraces=buildRoute([node,placeNode('Top of Terraces').start])?.far??Infinity
 return node===at||buildRoute([node,at]).far<terraces?at:-1
}
const maxStops=30
// The spring reopening has no fixed date, so routes start at the gate until summer.
function gateClosed(){const q=dayRules(date);return q.blocked||q.announced||q.spring}
function snowSeason(){const q=dayRules(date);return q.cold||q.spring}
function setTrip(points,opts={}){
 points=points.filter((v,i)=>v!==points[i-1])
 Object.assign(Trip,opts);Trip.points=points;Trip.at=0;Trip.note=''
 Trip.route=points.length>1?buildRoute(points):null
 if(points.length>1&&!Trip.route){Trip.points=points.slice(0,-1);Trip.route=Trip.points.length>1?buildRoute(Trip.points):null;Trip.note='No mapped connection to that point.'}
 if(Trip.route)Trip.at=Trip.route.pts.length-1
}
function openTrip(){tab='Route';selected='';place=null;era='relief';hideSpot();document.body.classList.remove('full');renderPanel();if(Trip.route)fitTrip();paint()}
// The Terraces picnic drive is not in the road data, so that route starts where the trail does.
const trailStarts={'Top of Terraces':['1307',8499,4638]}
function placeNode(name,road=false){
 const own=trailStarts[name]
 if(own)return {start:nodeNear(own[1],own[2],60,k=>k===own[0]),end:-1}
 const spot=O.places.find(p=>p[0]===name),park=D.places.find(p=>p[0]===name&&p[1]==='PARKING')
 return {start:park?nodeNear(park[2],park[3],420,road?k=>k==='road':null):-1,end:spot?nodeNear(spot[2],spot[3],420,k=>k!=='road'):park?nodeNear(park[2],park[3],420):-1}
}
function idea([a,b,title,back=true,home],road=false){
 const start=placeNode(a,road).start,end=road?placeNode(b,true).start:placeNode(b).end
 if(start<0||end<0||start===end)return null
 let points=[start,end],gate=false
 if(home){const line=R[home].profiles[0].points,m=line[line.length>>1];points.push(nodeNear(m[0],m[1],30,k=>k===home),start)}
 if(gateClosed()&&pastGate(start)>=0){points=[placeNode('Winter Gate').start,...points];if(home)points.push(points[0]);gate=true}
 const route=buildRoute(points)
 return route&&{points,route,back,gate,title:title||b,from:gate?'Winter Gate':a}
}
const ideaCache=new Map()
function ideaRows(){
 const hike=Trip.style==='hike',q=dayRules(date),line=hike&&q.spring?snowLines(dayOfYear(date))[0]*3.28084:0
 const winter=hike&&q.cold,key=Trip.style==='nordic'||winter?'nordic':'hike'
 let hidden=0
 const html=ideas[key].map((spec,i)=>{
  const id=key+i+gateClosed()
  if(!ideaCache.has(id))ideaCache.set(id,idea(spec,key==='nordic'))
  const t=ideaCache.get(id)
  if(!t)return ''
  if(line&&Math.max(...t.route.pts.map(p=>p[2]))>line){hidden++;return ''}
  const twice=t.back?2:1
  return '<button class="row idea" data-idea="'+id+'"><span class="grow"><b>'+t.title+'</b><small>From '+t.from+(t.gate?dayRules(date).spring?', in case cars still stop there':', on foot or skis past the closed gate':'')+'</small></span><span>'+(t.route.far*twice/1609.344).toFixed(1)+' mi · ↑ '+fmtFt(Math.round((t.route.up+(t.back?t.route.down:0))/10)*10)+'</span><i>›</i></button>'
 }).join('')
 return (winter?'<p class="notice">Trail suggestions return in spring. In winter many trails cross or sit below avalanche terrain, and slides can reach the road too. Read the forecast first.</p>'
  :hidden?'<p class="notice">Trips that climb above about '+fmtFt(Math.round(line/100)*100)+' are left out. Shaded snow usually lasts above there on this date, and spring slides are possible. Check recent reports.</p>'
  :key==='nordic'&&snowSeason()?'<p class="notice">Slides can reach the ski road, including near Thousand Springs. Read the forecast first.</p>':'')+html
}
function tripChart(){
 const p=Trip.route.pts,z=p.map(q=>q[2]),lo=Math.min(...z),hi=Math.max(...z),pad=Math.max(60,(hi-lo)*.12),far=Trip.route.far||1
 const sx=d=>44+288*d/far,sy=v=>12+92*(hi+pad-v)/(hi-lo+2*pad)
 const line=p.map((q,i)=>(i?'L':'M')+sx(q[3]).toFixed(1)+' '+sy(q[2]).toFixed(1)).join('')
 const strip=(y,color)=>{
  let html='',from=0
  for(let i=1;i<=p.length;i++)if(i===p.length||color(p[i],i)!==color(p[from],from)){
   const c=color(p[from],from)
   if(c)html+='<rect x="'+sx(p[from][3]).toFixed(1)+'" y="'+y+'" width="'+Math.max(.6,sx(p[Math.min(i,p.length-1)][3])-sx(p[from][3])).toFixed(1)+'" height="8" fill="'+c+'"/>'
   from=i
  }
  return '<rect x="44" y="'+y+'" width="288" height="8" fill="#e3e8dc"/>'+html
 }
 const plan=tripPlan(),every=Math.max(1,Math.ceil(p.length/160))
 const lit=p.map((q,i)=>i%every?null:inSun(q[0],q[1],sunAt(mountainTime(date,Trip.start+plan.out[i]))))
 for(let i=1;i<lit.length;i++)if(lit[i]===null)lit[i]=lit[i-1]
 Trip.lit=lit
 const greens=['','','#cfdcc0','#cfdcc0','#a5c296','#a5c296','#6f9c70','#6f9c70','#3f7550','#3f7550']
 return '<svg viewBox="0 0 340 172" id="tripChart" role="img" aria-label="Elevation, trees, side slope and sun along the route"><g stroke="#d6ddce">'+[hi,lo].map(v=>'<path d="M44 '+sy(v).toFixed(1)+'H332"/>').join('')+'</g>'+
  [hi,lo].map(v=>'<text x="40" y="'+(sy(v)+4).toFixed(1)+'" text-anchor="end">'+(Math.round(v/10)*10).toLocaleString('en-US')+'</text>').join('')+
  '<path d="'+line+'L332 106H44Z" fill="#6f9c7055"/><path d="'+line+'" fill="none" stroke="#1a604b" stroke-width="2.2" stroke-linejoin="round"/>'+
  '<text x="40" y="122" text-anchor="end">Trees</text>'+strip(114,q=>greens[q[5]])+'<text x="40" y="137" text-anchor="end">Slope</text>'+strip(129,q=>slopeColors[q[6]])+
  '<text x="40" y="152" text-anchor="end">Sun</text>'+strip(144,(q,i)=>lit[i]?'#f2bf4b':'#8694ab')+
  '<text x="44" y="168">0</text><text x="332" y="168" text-anchor="end">'+(far/1609.344).toFixed(2)+' mi</text><path id="tripNeedle" stroke="#bd4420" stroke-width="1.4"/></svg>'+
  '<input type="range" id="tripAt" min="0" max="'+(p.length-1)+'" value="'+Trip.at+'" aria-label="Move along the route"><output id="tripReading"></output>'
}
function tripAvalanche(){
 if(!Trip.route||Trip.style!=='tour'&&!snowSeason())return ''
 const now=date===today()?rating():null,pts=Trip.route.pts,p=Math.round(pts.filter(q=>q[6]>=2).length/pts.length*100)
 return '<section class="warning"><b>Avalanche terrain</b>'+(now?' <i class="chip" style="background:'+dangerColors[now.level][0]+';color:'+dangerColors[now.level][1]+'">Zone today: '+dangerNames[now.level]+'</i>':'')+
  '<p>'+(p?p+'% of this line is beside slopes of 30° or more. ':'')+'Slides can start far above and reach roads and trails. This line comes from summer maps and is not a vetted winter route. Read the full forecast before you go.</p>'+link('avy')+'</section>'
}
function tripRules(){
 const q=dayRules(date),keys=[...new Set(Trip.route.legs.map(l=>l.key))],trails=keys.filter(k=>k!=='road'),notes=[]
 if(trails.some(k=>R[k].wilderness==='cross'))notes.push(['bike','Part of this uses a trail that enters the Mount Olympus Wilderness. No bikes inside.'])
 if(trails.some(k=>R[k].watershed==='cross'))notes.push(['dog','Part of this uses a trail that overlaps a protected watershed. Keep dogs out of the watershed on any day.'])
 else if(trails.some(k=>R[k].watershed==='near'))notes.push(['dog','This passes near a protected watershed. Keep dogs out of the protected area.'])
 notes.push(['dog',q.dogs+' in Mill Creek on this date.'+(q.odd?' Leash on roads and at developed sites.':'')])
 if(q.closed||q.works||q.announced||q.cold||q.spring)notes.push(['road',q.road+'. '+(q.closed?'The order also covered foot and bike traffic.':'Check for new orders before leaving.')])
 return '<div class="advice">'+notes.map(([i,t])=>'<div>'+icon(i)+'<span>'+t+'</span></div>').join('')+'</div>'
}
function tripPanel(){
 const r=Trip.route,head='<button class="textbtn" data-nav="Trails">← All trails</button>'+
  '<div class="line"><h2>'+(r?Trip.name||'Your route':'Build a route')+'</h2>'+(Trip.points.length?'<span><button class="textbtn" id="tripUndo">Undo</button> &nbsp; <button class="textbtn" id="tripClear">Clear</button></span>':'')+'</div>'+
  '<div class="modes">'+Object.entries(styles).map(([k,[n]])=>'<button data-style="'+k+'" class="'+(Trip.style===k?'on':'')+'">'+n+'</button>').join('')+'</div>'+
  (Trip.note?'<p class="notice">'+Trip.note+'</p>':'')
 if(!r)return head+'<p>'+(Trip.points.length?'Start set. Now tap where you want to go. Tap again to add more stops.':'Tap a trail or the canyon road on the map to set a start, then tap a destination.')+'</p>'+
  (Trip.style==='tour'?'<section class="warning"><b>Avalanche terrain</b><p>Lines follow summer trails and the road. They are not vetted winter routes, and many cross or sit below steep slopes. Use the slope layer and the forecast.</p>'+link('avy')+'</section>'
   :'<div class="caps section">'+(Trip.style==='nordic'?'Along the ski road':'Places to start')+'</div>'+ideaRows()+'<small>Lengths follow mapped lines both ways where shown as out and back.</small>')
 const t=tripPlan(),late=t.end>t.set,start=network(),first=Trip.points[0],closed=gateClosed()&&pastGate(first)>=0
 const wooded=Math.round(r.pts.filter(p=>p[5]>=5).length/r.pts.length*100),steep=r.pts.filter(p=>p[6]>=2).length/r.pts.length
 const chart=tripChart(),sunny=Math.round(Trip.lit.filter(Boolean).length/Trip.lit.length*100)
 return head+
 (closed?'<div class="notice">'+icon('road')+'<div><b>Cars '+(dayRules(date).spring?'may still ':'')+'stop at the Winter Gate</b><br>Coming up Mill Creek, this start is past the gate. If you are starting from another canyon, this does not apply. <button class="textbtn" id="fromGate">Start from the gate</button></div></div>':'')+
 '<div class="tripstats"><div><b>'+(t.distance/1609.344).toFixed(1)+'</b>miles</div><div><b>'+(Math.round(t.up/10)*10).toLocaleString('en-US')+'</b>ft up</div><div><b>'+spell(t.total)+'</b>moving</div><div><b>'+Math.max(...r.pts.map(p=>p[2])).toLocaleString('en-US')+'</b>ft high</div></div>'+
 '<div class="line tripopts"><label><input type="checkbox" id="tripBack" '+(Trip.back?'checked':'')+'> Out and back</label><button class="textbtn" id="tripFlip">⇄ Reverse</button><select id="tripPace" aria-label="Pace">'+paceNames.map(([v,n])=>'<option value="'+v+'" '+(v===Trip.pace?'selected':'')+'>'+n+'</option>').join('')+'</select></div>'+
 '<section class="clock '+(late?'late':'')+'"><div class="line"><label>Leave <input type="time" id="tripStart" value="'+String(Math.floor(Trip.start/60)).padStart(2,'0')+':'+String(Trip.start%60).padStart(2,'0')+'"></label><span>'+(Trip.back?'Turn around <b>'+clock(t.turn)+'</b>':'')+'</span><span>Finish <b>'+clock(t.end)+'</b></span></div>'+
 '<p>'+(late?'Finishes '+spell(t.end-t.set)+' after sunset at '+clock(t.set)+'. '+(t.set-t.total>t.rise-60?'Leave by '+clock(Math.floor((t.set-t.total)/5)*5)+' to be out in daylight, or carry a light.':'Longer than the daylight on this date.'):Trip.start<t.rise?'Starts before sunrise at '+clock(t.rise)+'.':'Sunset '+clock(t.set)+', '+spell(t.set-t.end)+' after you finish.')+' '+styles[Trip.style][1]+' Add time for stops, snow and heat.</p></section>'+
 '<div id="tripDanger">'+tripAvalanche()+'</div>'+
 '<section class="profile">'+chart+'<div class="line keyrow"><small>'+wooded+'% in the trees · '+sunny+'% clear of mountain shadow'+(Trip.back?' on the way there':'')+(steep>.02?' · '+Math.round(steep*100)+'% beside slopes of 30° or more':'')+'</small></div></section>'+
 (r.gaps.length?'<p class="sub">'+(r.gaps.length===1?'One mapped gap':r.gaps.length+' mapped gaps')+' of up to '+Math.round(Math.max(...r.gaps)*3.28)+' ft. Look for the connection on the ground.</p>':'')+
 (r.legs.some(l=>l.key!=='road'&&R[l.key].osm<75)?'<p class="notice">Uses a line with uncertain alignment. Check it before relying on this route.</p>':'')+
 '<div class="trailbuttons line"><button class="action" id="tripFly">▶ Fly the route</button><button class="textbtn" id="tripGPX">Save GPX</button><button class="textbtn" id="tripShare">Copy link</button></div>'+
 tripRules()+
 '<div class="caps section">Along the way</div>'+r.legs.map(l=>'<button class="row" '+(l.key==='road'?'data-nav="Plan"':'data-id="'+l.key+'"')+'><b>'+(l.key==='road'?roadName:R[l.key].name)+'</b><span>'+miles(l.to-l.from)+'</span><i>›</i></button>').join('')+
 '<p class="sub">A planning line from mapped trails. It does not confirm access, conditions or a safe winter route. Check signs and orders.</p>'
}
function bindTrip(){
 if(!Trip.route){$('tripNeedle')?.remove();return}
 const chart=$('tripChart'),go=e=>{
  const m=chart.getScreenCTM();if(!m)return
  const d=(new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()).x-44)/288*Trip.route.far,p=Trip.route.pts
  let i=p.findIndex(q=>q[3]>=d);moveTrip(i<0?p.length-1:i)
 }
 chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);go(e)}
 chart.onpointermove=e=>{if(e.pointerType==='mouse'||chart.hasPointerCapture(e.pointerId))go(e)}
 $('tripAt').oninput=e=>moveTrip(+e.target.value)
 $('tripBack').onchange=e=>{Trip.back=e.target.checked;refreshTrip()}
 $('tripPace').onchange=e=>{Trip.pace=+e.target.value;refreshTrip()}
 $('tripStart').onchange=e=>{const [a,b]=e.target.value.split(':').map(Number);if(Number.isFinite(a+b)){Trip.start=a*60+b;refreshTrip()}}
 moveTrip(Trip.at)
}
function moveTrip(i){
 const p=Trip.route.pts
 Trip.at=i=clamp(i,0,p.length-1)
 const q=p[i],x=44+288*q[3]/(Trip.route.far||1),t=Trip.start+tripPlan().out[i]
 $('tripNeedle').setAttribute('d','M'+x+' 8V154')
 $('tripAt').value=i
 $('tripReading').textContent=miles(q[3])+' · '+fmtFt(q[2])+' · about '+clock(t)
 $('tripAt').setAttribute('aria-valuetext',$('tripReading').textContent)
 placeTripDot()
}
function placeTripDot(){
 if(tab!=='Route'||!Trip.route||window.Flight?.on)return
 const pin=$('tracker'),[x,y]=project(...Trip.route.pts[Trip.at])
 pin.hidden=x<0||x>w||y<0||y>h;pin.style.left=x+'px';pin.style.top=y+'px'
}
function refreshTrip(){const top=panel.scrollTop;renderPanel();panel.scrollTop=top;paint();saveLink()}
function tapTrip(px,py,touch){
 if(Trip.points.length>=maxStops){Trip.note='That is the most stops one route can hold.';refreshTrip();return}
 const n=network(),reach=touch?34:22
 let best=reach*reach,at=-1
 for(let i=0;i<n.x.length;i++){const [x,y]=project(n.x[i],n.y[i]),d=(x-px)**2+(y-py)**2;if(d<best){best=d;at=i}}
 if(at<0){Trip.note='Tap closer to a mapped trail or the canyon road.';refreshTrip();return}
 setTrip([...Trip.points,at],{name:''});refreshTrip()
}
function fitTrip(){
 const pts=Trip.route.pts,xs=pts.map(p=>p[0]),ys=pts.map(([x,y])=>y-(tilt?1.133*(elev(x,y)-2050):0))
 const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys),f=Math.min(w/22000,h/(tilt?13200:12200))
 angle=0;x0=Math.min(...xs)+dx/2;y0=Math.min(...ys)+dy/2
 zoom=clamp(Math.min((w-108)/(dx+400),(h-(w<520?148:246))/(dy*(tilt?.788:1)+350))/f,.7,12);paint()
}
function paintTrip(m,legend){
 if(tab!=='Route'||era!=='relief')return
 if(Trip.route){
  const line=[Trip.route.pts]
  path(line,'#fff0ce',22*m);path(line,'#d94712',11*m);legend('#d94712',Trip.name||'Your route')
 }
}
function tripPins(){
 if(tab!=='Route'||!Trip.points.length)return ''
 const n=network()
 return Trip.points.map((v,i)=>{const [x,y]=project(n.x[v],n.y[v]);return '<i class="stop" style="left:'+x+'px;top:'+y+'px">'+(i?i===Trip.points.length-1?'◎':i+1:'●')+'</i>'}).join('')
}
function xmlText(s){return String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')}
function gpxText(route,name){
 const row=p=>{const {lat,lon}=toLatLon(p[0],p[1]);return '<trkpt lat="'+lat.toFixed(6)+'" lon="'+lon.toFixed(6)+'"><ele>'+(p[2]/3.28084).toFixed(1)+'</ele></trkpt>'}
 return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Mill Creek Canyon atlas" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>'+xmlText(name)+'</name><desc>Planning line from mapped trails. Check current access, orders and conditions. Contains no GPS survey.</desc></metadata><trk><name>'+xmlText(name)+'</name><trkseg>\n'+route.pts.map(row).join('\n')+'\n</trkseg></trk></gpx>\n'
}
function saveGPX(route,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([gpxText(route,name)],{type:'application/gpx+xml'}))
 a.download=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.gpx'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
function sectionRoute(){
 const seg=R[selected].profiles[part],pts=reverse?[...seg.points].reverse():seg.points,step=seg.length/(pts.length-1)
 return {pts:pts.map((p,i)=>[p[0],p[1],p[2],i*step,selected,0,0]),far:seg.length}
}
// Enough stops that the planner stays on this trail instead of cutting across.
function alongTrail(key,p,flip){
 const n=network(),s=O.sections.findIndex(([k,q])=>k===key&&q===p)
 if(s<0)return []
 const split=(u,v)=>{
  if(v-u<2||Math.abs((buildRoute([u,v])?.far??1e9)-(v-u)*n.step[s])<5)return [u]
  const m=(u+v)>>1
  return [...split(u,m),...split(m,v)]
 }
 const last=n.base[s+1]-1,stops=[...split(n.base[s],last),last]
 return flip?stops.reverse():stops
}
function trailTools(){
 if(R[selected].historicLayer)return ''
 const planned=O.sections.some(([k,p])=>k===selected&&p===part)
 return '<div class="line trailbuttons tools"><button class="action" id="trailFly">▶ Fly this trail</button>'+(planned?'<button class="textbtn" id="trailRoute">Plan with this</button>':'')+'<button class="textbtn" id="trailGPX">Save GPX</button></div>'
}
// Links hold only the view: a trail or route and the visit date.
let linkRead=false
function saveLink(){
 if(!linkRead)return
 let hash=''
 if(tab==='Route'&&Trip.points.length>1){
  const n=network();hash='go='+[Trip.style,Trip.back?1:0,Trip.start,Trip.pace].join()+';'+Trip.points.map(v=>Math.round(n.x[v])+','+Math.round(n.y[v])).join(';')
 }else if(tab==='Trails'&&selected)hash='trail='+selected
 if(!hash&&/^#lidar=/.test(location.hash))return
 const url=location.pathname+location.search+(hash?'#'+hash+'&d='+date:'')
 if(url!==location.pathname+location.search+location.hash)history.replaceState(null,'',url)
}
function openLink(){
 linkRead=true
 try{readLink()}catch(e){console.warn(e.message);say('That link could not be opened.')}
}
function readLink(){
 const q=new URLSearchParams(location.hash.slice(1)),d=q.get('d'),trail=q.get('trail'),go=q.get('go')
 if(!trail&&!go)return
 if(d&&/^\d{4}-\d\d-\d\d$/.test(d)&&d>='2025-01-01'&&d<='2036-12-31'&&new Date(Date.parse(d)||0).toISOString().slice(0,10)===d){date=d;followToday=d===today();dateBar()}
 if(trail&&Object.hasOwn(R,trail)){choose(trail);return}
 if(!go)return
 const [head,...stops]=go.split(';'),[style,back,start,pace]=head.split(',')
 const points=stops.slice(0,maxStops).map(s=>s.split(',').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite)).map(p=>nodeNear(...p,60)).filter(v=>v>=0)
 if(points.length<2)return
 setTrip(points,{style:Object.hasOwn(styles,style)?style:'hike',back:back!=='0',start:/^\d{1,4}$/.test(start)?Math.min(+start,1435):540,pace:paceNames.some(([v])=>v===Number(pace))?Number(pace):1,name:''})
 openTrip()
}
function tripClick(b){
 const d=b.dataset
 if(b.id==='openTrip'){if(d.start)Trip.style=d.start;openTrip()}
 if(d.style){Trip.style=d.style;refreshTrip()}
 if(d.idea){const t=ideaCache.get(d.idea);setTrip(t.points,{back:t.back,name:t.title,start:gateClosed()?600:540});openTrip()}
 if(b.id==='tripUndo'){setTrip(Trip.points.slice(0,-1),{name:''});refreshTrip()}
 if(b.id==='tripClear'){setTrip([],{name:''});refreshTrip()}
 if(b.id==='tripFlip'){setTrip([...Trip.points].reverse());refreshTrip()}
 if(b.id==='fromGate'){
  const gate=placeNode('Winter Gate').start,loop=!Trip.back&&Trip.points[0]===Trip.points.at(-1)
  setTrip([gate,...Trip.points,...(loop?[gate]:[])]);refreshTrip();fitTrip()
 }
 if(b.id==='tripGPX')saveGPX(Trip.route,Trip.name||'Mill Creek route')
 if(b.id==='tripShare'){saveLink();navigator.clipboard.writeText(location.href).then(()=>b.textContent='Link copied',()=>b.textContent='Copy from the address bar')}
 if(b.id==='tripFly')Flight.start(Trip.route,Trip.name||'Your route')
 if(b.id==='trailFly')Flight.start(sectionRoute(),R[selected].name)
 if(b.id==='trailGPX')saveGPX(sectionRoute(),R[selected].name)
 if(b.id==='trailRoute'){
  setTrip(alongTrail(selected,part,reverse),{name:R[selected].name,back:true});openTrip()
 }
}
