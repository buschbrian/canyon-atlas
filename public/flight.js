// Low flight along a trail or planned route, over the same terrain and trees as the map.
window.Flight={on:false,name:'',at:0,playing:false,speed:1,yaw:0,high:1,back:1}
const flightRise=1.15
Flight.start=(route,name)=>{
 if(!renderer){say('The flyover needs 3D graphics, which this browser did not provide.');return}
 const every=20,n=Math.max(8,Math.ceil(route.far/every)),pts=[]
 for(let i=0,k=0;i<=n;i++){
  const d=route.far*i/n
  while(k<route.pts.length-2&&route.pts[k+1][3]<d)k++
  const a=route.pts[k],b=route.pts[k+1],t=clamp((d-a[3])/Math.max(.01,b[3]-a[3]),0,1)
  pts.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,d])
 }
 // Switchbacks are averaged out of the camera path. The ribbon keeps every turn.
 const smooth=(list,span)=>list.map((_,i)=>{
  let x=0,y=0,c=0
  for(let j=Math.max(0,i-span);j<=Math.min(list.length-1,i+span);j++){const wt=span+1-Math.abs(j-i);x+=list[j][0]*wt;y+=list[j][1]*wt;c+=wt}
  return [x/c,y/c]
 })
 Object.assign(Flight,{on:true,name,route,pts,rail:smooth(pts,Math.min(16,Math.floor(n/5)+1)),at:0,yaw:0,high:1,back:1,far:route.far,
  playing:!matchMedia('(prefers-reduced-motion:reduce)').matches,held:{cam,tilt,angle,zoom,x0,y0,scale:land.scale.z},eye:null,last:0})
 Flight.camera??=new THREE.PerspectiveCamera(52,1,8,26000)
 era='relief';tilt=true;angle=0;zoom=30;cam=Flight.camera
 land.scale.z=skirt.scale.z=flightRise/1.45
 for(const s of [scene,Forest.front].filter(Boolean))s.fog=new THREE.Fog('#dce7e8',2600,12500)
 ribbon(route.pts)
 document.body.classList.add('flying','full')
 hideSpot();$('lookBox').hidden=true;$('tracker').hidden=true
 $('flightBar').hidden=false;$('flightName').textContent=name;$('flightAt').max=pts.length-1
 flightProfile(pts);paint();controls();loop()
}
Flight.stop=()=>{
 if(!Flight.on)return
 cancelAnimationFrame(Flight.frame);Flight.on=false
 const v=Flight.held
 cam=v.cam;tilt=v.tilt;angle=v.angle;zoom=v.zoom;x0=v.x0;y0=v.y0;land.scale.z=v.scale;skirt.scale.z=1
 for(const s of [scene,Forest.front].filter(Boolean))s.fog=null
 if(Flight.ribbon){Flight.ribbon.removeFromParent();Flight.ribbon.geometry.dispose()}
 document.body.classList.remove('flying','full')
 $('flightBar').hidden=true;Forest.key=''
 resize();paint()
 if(tab==='Route'&&Trip.route)moveTrip(Trip.at)
}
function ribbon(line){
 const p=[],index=[],wide=3.2
 line.forEach((q,i)=>{
  const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1
  for(const s of [-1,1]){const x=q[0]-s*dy/l*wide,y=q[1]+s*dx/l*wide;p.push(x-WIDE/2,HIGH/2-y,(elev(x,y)-2050)*1.45+3)}
  if(i)index.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)
 })
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(index)
 const m=Flight.ribbon=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:'#ff5a1c',transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false}))
 m.renderOrder=2;m.scale.z=land.scale.z;m.frustumCulled=false;Forest.front.add(m)
}
const railAt=(list,i)=>{i=clamp(i,0,list.length-1);const k=Math.min(list.length-2,Math.floor(i)),t=i-k;return list[k].map((v,j)=>v+(list[k+1][j]-v)*t)}
Flight.aim=()=>{
 const spacing=Flight.far/(Flight.pts.length-1),here=railAt(Flight.rail,Flight.at),ahead=railAt(Flight.rail,Flight.at+420/spacing)
 let dx=ahead[0]-here[0],dy=ahead[1]-here[1]
 if(Math.hypot(dx,dy)<60){const behind=railAt(Flight.rail,Flight.at-420/spacing);dx=here[0]-behind[0];dy=here[1]-behind[1]}
 let heading=Math.atan2(dx,-dy)
 if(Flight.heading===undefined||!Flight.eye)Flight.heading=heading
 const turn=Math.atan2(Math.sin(heading-Flight.heading),Math.cos(heading-Flight.heading))
 Flight.heading+=turn*(Flight.playing?.03:.2)
 heading=Flight.heading+Flight.yaw
 const reach=430*Flight.back,x=clamp(here[0]-Math.sin(heading)*reach,20,WIDE-20),y=clamp(here[1]+Math.cos(heading)*reach,20,HIGH-20)
 // Stay above everything between the camera and the trail.
 let ground=0
 for(let t=0;t<=1;t+=.125)ground=Math.max(ground,elev(x+(here[0]-x)*t,y+(here[1]-y)*t)-(t*90))
 const up=v=>(v-2050)*flightRise,want=[x-WIDE/2,HIGH/2-y,up(ground)+190*Flight.high*Math.sqrt(Flight.back)]
 Flight.eye=Flight.eye?Flight.eye.map((v,i)=>v+(want[i]-v)*(Flight.playing?.06:.35)):want
 const c=Flight.camera
 c.aspect=w/h;c.position.set(...Flight.eye);c.up.set(0,0,1)
 c.lookAt(here[0]+Math.sin(heading)*170-WIDE/2,HIGH/2-here[1]+Math.cos(heading)*170,up(elev(here[0],here[1]))+20)
 c.updateProjectionMatrix();c.updateMatrixWorld()
 if(!Flight.playing&&want.some((v,i)=>Math.abs(v-Flight.eye[i])>1))redraw()
}
Flight.plant=()=>{
 const [ex,ey]=Flight.eye,x=ex+WIDE/2,y=HIGH/2-ey,s=Math.sin(Flight.heading+Flight.yaw),c=-Math.cos(Flight.heading+Flight.yaw),share=new Map(),limit=small()?.4:1,more=Math.max(1,SPARSE),edge=420*more
 for(let j=0;j<Forest.rows;j++)for(let i=0;i<Forest.cols;i++){
  const dx=(i+.5)*CHUNK-x,dy=(j+.5)*CHUNK-y,d=Math.hypot(dx,dy)-360*(more-1),along=dx*s+dy*c
  if(along<-edge||d>5200||Math.abs(dx*c-dy*s)>edge+Math.max(0,along)*1.25)continue
  share.set(j*Forest.cols+i,Math.min(1,(d<900?1:d<1500?.6:d<2400?.28:d<3600?.12:.05)*more**2)*limit)
 }
 const near=[...share.keys()].sort((a,b)=>share.get(b)-share.get(a)||a-b)
 plant(near,1,v=>share.get(v))
 Forest.uniforms.grow.value=(small()?1.35:1.12)*BULK;Forest.uniforms.tall.value=1
 Forest.uniforms.fogColor.value.set('#dce7e8');Forest.uniforms.fogRange.value.set(2600,12500)
}
function loop(now=0){
 if(!Flight.on)return
 if(Flight.playing){
  const dt=Math.min(.1,(now-(Flight.last||now))/1000)
  Flight.at+=dt*85*Flight.speed/(Flight.far/(Flight.pts.length-1))
  if(Flight.at>=Flight.pts.length-1){Flight.at=Flight.pts.length-1;Flight.playing=false;controls()}
  Flight.last=now;Flight.frame=requestAnimationFrame(loop)
 }
 redraw();flightReading()
}
function flightProfile(pts){
 const heights=pts.map(p=>p[2]),low=Math.min(...heights),high=Math.max(...heights)
 const mid=(high+low)/2,span=Math.max(100,high-low)
 Flight.profileY=ft=>22-30*(ft-mid)/span
 const line=heights.map((ft,i)=>(1000*i/(pts.length-1)).toFixed(2)+','+Flight.profileY(ft).toFixed(2)).join(' ')
 $('flightLine').setAttribute('points',line)
 $('flightFill').setAttribute('points','0,44 '+line+' 1000,44')
}
function flightReading(){
 const [,,ft,d]=railAt(Flight.pts,Flight.at)
 $('flightAt').value=Math.round(Flight.at)
 const reading=(d/1609.344).toFixed(2)+' of '+(Flight.far/1609.344).toFixed(2)+' mi · '+fmtFt(Math.round(ft/10)*10)
 $('flightWhere').textContent=reading
 $('flightAt').setAttribute('aria-valuetext',reading)
 const marker=$('flightMarker').style
 marker.left=100*Flight.at/(Flight.pts.length-1)+'%'
 marker.setProperty('--height',Flight.profileY(ft)+'px')
}
function controls(){
 $('flightPlay').textContent=Flight.playing?'❚❚':'▶';$('flightPlay').setAttribute('aria-label',Flight.playing?'Pause':'Play')
 $('flightSpeed').textContent=Flight.speed+'×'
}
function flightLabels(){
 const v=new THREE.Vector3(),used=[]
 let html=''
 for(const [name,kind,x,y,ft] of O.places){
  if(kind!=='peak'&&kind!=='lake'&&kind!=='pass')continue
  const top=(elev(x,y)-2050)*flightRise+(kind==='peak'?25:12)
  v.set(x-WIDE/2,HIGH/2-y,top)
  const d=v.distanceTo(Flight.camera.position)
  if(d>9000)continue
  let clear=true
  for(let t=.08;t<.95&&clear;t+=.045){
   const px=Flight.eye[0]+(v.x-Flight.eye[0])*t,py=Flight.eye[1]+(v.y-Flight.eye[1])*t,pz=Flight.eye[2]+(top-Flight.eye[2])*t
   clear=(elev(px+WIDE/2,HIGH/2-py)-2050)*flightRise<pz+15
  }
  v.project(Flight.camera)
  if(!clear||v.z>1||Math.abs(v.x)>.95||Math.abs(v.y)>.9)continue
  const px=(v.x+1)*w/2,py=(1-v.y)*h/2
  if(used.some(([a,b])=>Math.abs(a-px)<95&&Math.abs(b-py)<34))continue
  used.push([px,py]);html+='<div class="place peakTag" style="left:'+px+'px;top:'+py+'px">'+name+'<br><small>'+ft.toLocaleString('en-US')+' ft</small></div>'
 }
 return html
}
document.addEventListener('click',e=>{
 const b=e.target.closest('#flightBar button');if(!b)return
 if(b.id==='flightExit')Flight.stop()
 if(b.id==='flightPlay'){
  cancelAnimationFrame(Flight.frame)
  if(!Flight.playing&&Flight.at>=Flight.pts.length-1){Flight.at=0;Flight.eye=null}
  Flight.playing=!Flight.playing;Flight.last=0;controls();if(Flight.playing)loop()
 }
 if(b.id==='flightSpeed'){Flight.speed={1:2,2:4,4:1}[Flight.speed];controls()}
})
document.addEventListener('input',e=>{
 if(e.target.id!=='flightAt')return
 cancelAnimationFrame(Flight.frame)
 Flight.at=+e.target.value;Flight.playing=false;Flight.eye=null
 controls();loop()
})
document.addEventListener('keydown',e=>{
 if(!Flight.on)return
 if(e.key==='Escape')Flight.stop()
 if(e.key===' '&&!e.target.closest('button,input')){e.preventDefault();$('flightPlay').click()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&Flight.playing){Flight.playing=false;controls()}})

// Device position. It is drawn here and never sent or stored.
const Here={watch:null,at:null}
function locateMe(){
 if(Here.watch!==null){navigator.geolocation.clearWatch(Here.watch);Here.watch=null;Here.at=null;$('locateMe').setAttribute('aria-pressed','false');redraw();return}
 if(!navigator.geolocation){say('This browser has no location service.');return}
 let first=true
 $('locateMe').setAttribute('aria-pressed','true')
 Here.watch=navigator.geolocation.watchPosition(p=>{
  const [x,y]=fromLatLon(p.coords.latitude,p.coords.longitude)
  if(x<0||y<0||x>WIDE||y>HIGH){if(first)say('You are outside this map. Your position stays on this device.');first=false;Here.at=null;redraw();return}
  Here.at=[x,y,p.coords.accuracy]
  if(first&&!Flight.on){x0=x;y0=y-(tilt?1.133*(elev(x,y)-2050):0);angle=0;zoom=Math.max(zoom,6*FAR);paint()}
  first=false;redraw()
 },e=>{say(e.code===1?'Location is turned off for this site.':'No position yet. Try again in the open.');if(e.code===1){navigator.geolocation.clearWatch(Here.watch);Here.watch=null;Here.at=null;$('locateMe').setAttribute('aria-pressed','false');redraw()}},{enableHighAccuracy:true,maximumAge:10000,timeout:25000})
}
function placeHere(){
 const m=$('hereMark')
 m.hidden=!Here.at||Flight.on
 if(m.hidden)return
 const [x,y]=project(Here.at[0],Here.at[1]),r=Math.max(0,Here.at[2]*factor)
 m.style.left=x+'px';m.style.top=y+'px';m.style.setProperty('--r',Math.min(400,r)+'px')
}
let saying
function say(text){const t=$('toast');t.textContent=text;t.hidden=false;clearTimeout(saying);saying=setTimeout(()=>t.hidden=true,5200)}

// The saved copy covers the map, trails, forest and slope layer. Road LiDAR, old maps and live readings need a connection.
const offlineFiles=['./','index.html','style.css','three-global.js','three.module.js','three.core.js','data.js','outdoors.js','access.js','route.js','corridor.js','forest.js','conditions.js','outings.js','app.js','flight.js','detail.js','relief.jpg','canopy.webp','slope.png','trees.bin','grove.bin','Sources.html']
const offlineName='canyon-atlas-'
const canSave=()=>'serviceWorker' in navigator&&'caches' in window&&isSecureContext
const savedCopies=async()=>(await caches.keys()).filter(k=>k.startsWith(offlineName))
// Each copy is one matched set. The last one goes only after the new one is complete.
async function saveCopy(step=()=>{}){
 const name=offlineName+Date.now(),files=offlineFiles,cache=await caches.open(name)
 try{
  for(const [i,f] of files.entries()){
   step(i/files.length)
   let r=await fetch(f,{cache:'no-cache',headers:{'x-save-copy':'1'}})
   if(!r.ok)throw Error(f)
   if(r.redirected)r=new Response(await r.blob(),{headers:r.headers})
   await cache.put(f,r)
  }
  await cache.put('complete',new Response(''))
 }catch(e){await caches.delete(name);throw e}
 for(const k of await savedCopies())if(k!==name)await caches.delete(k)
 localStorage.setItem('savedOffline',today());offlineState()
}
async function saveOffline(){
 const b=$('saveOffline')
 b.disabled=true
 try{
  await navigator.serviceWorker.register('sw.js')
  await saveCopy(t=>b.textContent='Saving '+Math.round(100*t)+'%')
 }catch(e){console.warn(e.message);b.disabled=false;b.textContent='Could not save. Try again'}
}
async function refreshOffline(){
 if(!canSave()||!localStorage.getItem('savedOffline')||navigator.connection?.saveData)return
 const last=Math.max(0,...(await savedCopies()).map(k=>Number(k.slice(offlineName.length))))
 if(Date.now()-last>3600000)await saveCopy().catch(()=>{})
}
async function dropOffline(){
 for(const k of await savedCopies())await caches.delete(k)
 for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister()
 localStorage.removeItem('savedOffline');offlineState()
}
function offlineHTML(){
 const day=localStorage.getItem('savedOffline')
 return !canSave()?'':'<section class="offline"><div><b>'+(day?'Saved for offline use':'No signal in the canyon')+'</b><small>'+(day?'Map copy from '+day+'. Weather, snow and alerts still need a connection.':'Save the map, trails and routes to this device, about 17 MB.')+'</small></div>'+
  (day?'<button class="textbtn" id="dropOffline">Remove</button>':'<button class="action" id="saveOffline">Save map</button>')+'</section>'
}
function offlineState(){if($('offlineBox'))$('offlineBox').innerHTML=offlineHTML()}
