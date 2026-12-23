// Road views share a moving camera. Z is up, north is +Y.
;(() => {
 const stops={wasatch:'Wasatch Blvd',booth:'Fee booth',church:'Church Fork',elbow:'Elbow Fork',water:'Upper Big Water'}
 const radius=window.canyonInfo?.radius??88,side=2*radius
 const dialog=$('detail'),stage=$('diorama'),T=window.THREE
 const canvas=document.createElement('canvas')
 canvas.tabIndex=0
 canvas.setAttribute('aria-label','Close-up. Drag to orbit, use arrows to pan, plus and minus to zoom, Home to reset.')
 stage.append(canvas)
 let gpu,scene,camera,trees,wood,buildings,surface,data,request,frame,flatMap
 let yaw,pitch,zoom,dx,dy,range,focus,mid
 let inspected=null,inspection=0,overviewNote='',matrices
 function localTrails(){
  const lines=[]
  for(const [key,r] of Object.entries(R)){
   if(r.historicLayer||key.startsWith('SNO')||r.osm<75)continue
   for(const line of r.lines){
    let run=null
    for(let i=1;i<line.length;i++){
     const [a,b]=line[i-1],[c,d]=line[i]
     if(Math.min(a,c)>data.x+radius+1||Math.max(a,c)<data.x-radius-1||
        Math.min(b,d)>data.y+radius+1||Math.max(b,d)<data.y-radius-1){run=null;continue}
     if(!run){run=[line[i-1]];lines.push(run)}
     run.push(line[i])
    }
   }
  }
  return lines
 }
 const at=(x,y)=>data.ground[Math.round(radius-y)*(side+1)+Math.round(radius+x)]/10

 function groundMap(flat){
  const c=document.createElement('canvas')
  c.width=c.height=side*6
  const g=c.getContext('2d')
  g.scale(6,6)
  g.translate(radius,radius)
  for(let y=-radius;y<radius;y++)for(let x=-radius;x<radius;x++){
   const a=at(x,-y),b=at(x+1,-y),d=at(x,-y-1)
   const slope=Math.hypot(b-a,d-a)
   const contour=[b,d].some(z=>Math.floor(z/5)!==Math.floor(a/5))
   const light=clamp(77+slope*7+(flat?(b+d-2*a)*14:0),53,89)-(contour?10:0)
   g.fillStyle='hsl('+Math.max(40,76-40*slope)+' 29% '+light+'%)'
   g.fillRect(x,y,1,1)
  }
  function trace(paths,color,width){
   g.beginPath()
   for(const path of paths)path.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x-data.x,y-data.y))
   g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.lineCap='round';g.stroke()
  }
  if($('lines').checked){
   trace(D.streams,'#51889a',2)
   const roads=D.roads.concat(D.wasatch)
   trace(roads,'#987653',8)
   trace(roads,'#fff2cd',6.5)
  }
  if($('sceneTrails').checked){
   const lines=data.trailLines??=localTrails()
   trace(lines,'#fff8d9',2.1)
   trace(lines,'#9d421e',.94)
   if(data.pin){
    const [x,y]=data.pin
    g.beginPath();g.arc(x-data.x,y-data.y,2.1,0,Math.PI*2)
    g.fillStyle='#bc391b';g.fill();g.strokeStyle='#fffdf4';g.lineWidth=.8;g.stroke()
   }
  }
  if(flat){
   if($('buildings').checked)for(const [roof,[ring]] of data.faces)if(roof){
    g.beginPath()
    ring.forEach(([x,y])=>g.lineTo(x,-y))
    g.closePath();g.fillStyle='#c67448';g.fill();g.lineWidth=.3;g.strokeStyle='#834125';g.stroke()
   }
   if($('trees').checked){
    g.fillStyle='#245e44aa'
    const p=data.points
    if(inspected)for(const i of inspected.ids)g.fillRect(p[3*i]/100,-p[3*i+1]/100,.3,.3)
    else for(let i=0;i<p.length;i+=3)g.fillRect(p[i]/100,-p[i+1]/100,.4,.4)
   }
  }
  if(flat&&$('wood').checked){
   g.strokeStyle='#9e4425';g.lineWidth=.4
   const p=data.points
   g.beginPath()
   for(const group of inspected?[data.paths[inspected.index]]:data.paths)for(const [a,b] of group){
    g.moveTo(p[3*a]/100,-p[3*a+1]/100)
    g.lineTo(p[3*b]/100,-p[3*b+1]/100)
   }
   g.stroke()
  }
  return c
 }

 function solid(vertices,color){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,side:T.DoubleSide,flatShading:true}))
  obj.castShadow=obj.receiveShadow=true
  return obj
 }

 function model(){
  const low=data.ground.reduce((a,b)=>Math.min(a,b))/10,high=data.ground.reduce((a,b)=>Math.max(a,b))/10
  range=high-low
  scene=new T.Scene()
  camera=new T.OrthographicCamera(-1,1,1,-1,1,1500)
  const tile=new T.Group()
  mid=(high+low)/2
  tile.position.z=-mid
  scene.add(tile)
  const geometry=new T.PlaneGeometry(side,side,side,side)
  data.ground.forEach((v,i)=>geometry.attributes.position.setZ(i,v/10))
  geometry.computeVertexNormals()
  const texture=new T.CanvasTexture(groundMap(false))
  texture.colorSpace=T.SRGBColorSpace
  surface=new T.Mesh(geometry,new T.MeshStandardMaterial({map:texture}))
  surface.receiveShadow=true
  tile.add(surface)
  const edge=[]
  for(let i=-radius;i<radius;i++)for(const [x,y,u,v] of [
   [i,-radius,i+1,-radius],[radius,i,radius,i+1],[-i,radius,-i-1,radius],[-radius,-i,-radius,-i-1]]){
   const a=at(x,y),b=at(u,v),z=low-6
   edge.push(x,y,z,u,v,z,u,v,b,x,y,z,u,v,b,x,y,a)
  }
  tile.add(solid(edge,0xa59071))

  buildings=new T.Group()
  const walls=[],roofs=[]
  for(const [roof,rings] of data.faces){
   // Project walls onto the vertical plane with the larger horizontal span.
   const span=axis=>Math.max(...rings[0].map(p=>p[axis]))-Math.min(...rings[0].map(p=>p[axis]))
   const axis=span(0)>span(1)?0:1
   const [outer,...holes]=rings.map(r=>r.map(p=>new T.Vector2(p[roof?0:axis],p[roof?1:2])))
   const points=rings.flat()
   for(const triangle of T.ShapeUtils.triangulateShape(outer,holes)){
    for(const i of triangle)(roof?roofs:walls).push(...points[i])
   }
  }
  if(roofs.length)buildings.add(solid(roofs,0xc3653b),solid(walls,0xf8e1bc))
  tile.add(buildings)

  const p=data.points,positions=new Float32Array(p.length),colors=new Float32Array(p.length)
  const dark=new T.Color('#0f3b32'),light=new T.Color('#abc164'),color=new T.Color()
  const width=side+3
  const top=new Int16Array(width*width).fill(-32768)
  const cell=(x,y)=>Math.round(x*.01+radius+1)+width*Math.round(radius+1-y*.01)
  for(let i=0;i<p.length;i+=3){
   const k=cell(p[i],p[i+1])
   if(p[i+2]>top[k])top[k]=p[i+2]
  }
  for(let i=0;i<p.length;i+=3){
   const x=p[i]/100,y=p[i+1]/100,z=data.base+p[i+2]/100
   positions[i]=x;positions[i+1]=y;positions[i+2]=z
   const k=cell(p[i],p[i+1]),height=clamp((z-at(x,y))/24,0,1)
   const depth=Math.max(top[k],top[k-1]-90,top[k-width]-90)-p[i+2]
   const sun=1/(1+Math.max(0,depth)/195)
   color.copy(dark).lerp(light,(.09+.78*height)*sun).multiplyScalar(.64+.46*sun).toArray(colors,i)
  }
  const cloud=new T.BufferGeometry()
  cloud.setAttribute('position',new T.BufferAttribute(positions,3))
  cloud.setAttribute('color',new T.BufferAttribute(colors,3))
  const material=new T.PointsMaterial({vertexColors:true,sizeAttenuation:false})
  material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\nvec2 q=gl_PointCoord*2.0-1.0; if(dot(q,q)>1.0) discard; diffuseColor.rgb*=1.0-.25*dot(q,q);')
  }
  trees=new T.Points(cloud,material)
  trees.castShadow=true
  tile.add(trees)
  const segments=data.paths.flat()
  const radii=new Map()
  for(const group of data.paths){
   for(let j=group.length-1;j>=0;j--){
    const [a,b]=group[j]
    radii.set(a,(radii.get(a)||0)+1+(radii.get(b)||0))
   }
  }
  wood=new T.InstancedMesh(new T.CylinderGeometry(.78,1,1,7),new T.MeshStandardMaterial({color:0x984524}),segments.length)
  const up=new T.Vector3(0,1,0)
  segments.forEach(([a,b,branch],i)=>{
   const start=new T.Vector3().fromArray(positions,a*3)
   const end=new T.Vector3().fromArray(positions,b*3)
   const direction=end.clone().sub(start)
   // Display taper follows supported branch length. Diameters are illustrative.
   const radius=Math.min(branch?.085:.18,.029+.015*Math.sqrt(1+(radii.get(b)||0)))
   const size=new T.Vector3(radius,direction.length()+.04,radius)
   const rotation=new T.Quaternion().setFromUnitVectors(up,direction.normalize())
   wood.setMatrixAt(i,new T.Matrix4().compose(start.lerp(end,.5),rotation,size))
  })
  matrices=wood.instanceMatrix.array.slice()
  wood.castShadow=true
  tile.add(wood)
  const sun=new T.DirectionalLight(0xfff3dc,2.15)
  sun.position.set(-140,65,200)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-side,right:side,top:side,bottom:-side,near:1,far:500})
  sun.shadow.mapSize.set(1536,1536)
  sun.shadow.normalBias=.22
  scene.add(sun,new T.HemisphereLight(0xf6ffff,0xffe3c5,1.55))
 }

 function release(){
  if(scene)scene.traverse(o=>{
   o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()
   o.shadow?.dispose()
   if(o.isInstancedMesh)o.dispose()
  })
  inspection++
  inspected=matrices=flatMap=data=scene=trees=wood=buildings=surface=null
  $('inspectTree').textContent='Inspect tree →'
  $('allTrees').hidden=true
  canvas.hidden=true
 }
 function draw(){
  frame=0
  if(!data||!dialog.open)return
  const w=stage.clientWidth,h=stage.clientHeight
  const scale=zoom*(following?Math.max(w,h)/(radius+8):Math.min(w/(side*1.45),(h-80)/(gpu?side*1.2+range*.65:side*1.42)))
  $('compass').style.transform='rotate('+yaw+'rad)'
  if(gpu){
   trees.visible=$('trees').checked
   wood.visible=$('wood').checked
   trees.material.size=clamp(scale*(wood.visible?.17:.32),wood.visible?1.1:1.65,inspected?5:4)
   buildings.visible=$('buildings').checked
   camera.position.set(500*Math.sin(yaw)*Math.sin(pitch),-500*Math.cos(yaw)*Math.sin(pitch),500*Math.cos(pitch))
   camera.up.set(-Math.sin(yaw),Math.cos(yaw),0)
   camera.position.add(focus)
   camera.lookAt(focus)
   Object.assign(camera,{left:(-w/2-dx)/scale,right:(w/2-dx)/scale,top:(h/2+dy)/scale,bottom:(-h/2+dy)/scale})
   camera.updateProjectionMatrix()
   if(canvas.width!==Math.floor(w*gpu.getPixelRatio())||canvas.height!==Math.floor(h*gpu.getPixelRatio()))gpu.setSize(w,h,false)
   gpu.render(scene,camera)
  }else{
   canvas.width=w*2;canvas.height=h*2
   const g=canvas.getContext('2d')
   g.scale(2,2);g.translate(w/2+dx,h/2+dy);g.rotate(yaw);g.scale(scale,scale);g.translate(-focus.x,focus.y)
   flatMap??=groundMap(true)
   g.drawImage(flatMap,-radius,-radius,side,side)
  }
 }
 function repaint(){if(!frame)frame=requestAnimationFrame(draw)}
 function isolate(item){
  inspected=item
  flatMap=null
  $('allTrees').hidden=!item
  $('inspectTree').textContent=item?'Next tree →':'Inspect tree →'
  $('detailNote').textContent=item?item.ids.length.toLocaleString('en-US')+' measured returns · One estimated tree group · Reset to see the full scene':overviewNote
  if(!gpu)return
  const geo=trees.geometry
  if(item){
   if(!geo.index)geo.setIndex(new T.BufferAttribute(new Uint32Array(data.points.length/3),1))
   geo.index.array.set(item.ids)
   geo.index.needsUpdate=true
   geo.setDrawRange(0,item.ids.length)
   const start=data.paths.slice(0,item.index).reduce((n,p)=>n+p.length,0)
   wood.count=data.paths[item.index].length
   wood.instanceMatrix.array.set(matrices.subarray(start*16,(start+wood.count)*16))
  }else{
   if(geo.index){
    const a=geo.index.array
    for(let i=0;i<a.length;i++)a[i]=i
    geo.index.needsUpdate=true
    geo.setDrawRange(0,a.length)
   }
   wood.count=matrices.length/16
   wood.instanceMatrix.array.set(matrices)
  }
  wood.instanceMatrix.needsUpdate=true
  wood.boundingSphere=null
 }
 async function inspect(){
  if(!data?.paths.length)return
  const key=++inspection
  const order=data.paths.map((path,i)=>i).sort((a,b)=>data.paths[b].length-data.paths[a].length)
  const rank=((inspected?.rank??-1)+1)%order.length,index=order[rank]
  if(data.refs?.length){
   try{
    const ids=await road.members(data,index,request.signal)
    if(inspection!==key)return
    isolate({index,ids,rank})
   }catch(error){
    if(inspection===key)$('detailNote').textContent='Tree group unavailable. Try another location.'
    return
   }
  }
  control('inspect')
 }
 function control(action){
  if(!data)return
  if(action==='home'||action==='inspect'){
   pauseRide()
   following=false
   if(roofFocused){
    roofFocused=false
    $('locateSite').textContent='Show on map →'
    $('siteName').textContent='Mile '+(meter/1609.344).toFixed(2)
    $('siteInfo').textContent=sceneDescription()
   }
  }
  if(action==='home'){inspection++;if(inspected)isolate(null);yaw=gpu?-.38:0;pitch=gpu?.74:0;zoom=1;dx=0;dy=0;focus=new T.Vector3()}
  if(action==='inspect'&&data.paths.length){
   const group=inspected?data.paths[inspected.index]:data.paths.reduce((a,b)=>a.length>=b.length?a:b)
   const p=data.points
   const box=new T.Box3()
   for(const [a,b] of group)for(const i of [a,b])box.expandByPoint(new T.Vector3(p[3*i]/100,p[3*i+1]/100,data.base+p[3*i+2]/100-(mid??data.base)))
   if(inspected)for(const i of inspected.ids)box.expandByPoint(new T.Vector3(p[3*i]/100,p[3*i+1]/100,data.base+p[3*i+2]/100-(mid??data.base)))
   focus=box.getCenter(new T.Vector3())
   zoom=clamp(150/box.getSize(new T.Vector3()).length(),3,10)
   dx=dy=0;pitch=gpu?1.04:0
   $('wood').checked=true
   flatMap=null
  }
  if(action==='overhead'){pitch=pitch?0:.74;yaw=0}
  if(action==='rotate')yaw+=Math.PI/6
  if(action==='in'||action==='out')zoom=clamp(zoom*(action==='in'?1.27:1/1.27),.65,12)
  $('sceneBar').querySelector('[data-view=overhead]').textContent=pitch?'Top view':'Tilt view'
  repaint()
 }

 const road=window.canyonInfo?new CanyonTiles(window.canyonInfo):null
 let meter=0,slideTimer,roofLayer=true,center=0,ride=null,following=false
 const end=road?road.info.stations.length-1:0
 const roofs=road?[...road.info.models].sort((a,b)=>a.station-b.station):[]
 let roofIndex=-1,roofFocused=false
 const mile=m=>(m/1609.344).toFixed(2)+' mi'

 function setDistance(m){
  meter=clamp(m,0,road.info.stations.length-1)
  $('distance').value=meter
  $('distance').setAttribute('aria-valuetext',mile(meter)+' from Wasatch Boulevard')
  $('mile').textContent=mile(meter)
 }

 function pauseRide(){
  if(!ride)return
  cancelAnimationFrame(ride.frame)
  ride.controller.abort()
  ride=null
  $('sceneMsg').textContent=''
  $('ride').textContent=meter===end?'↻ Restart':'▶ Ride up'
 }

 function track(position){
  const [x,y]=road.position(position)
  focus.set(x-data.x,data.y-y,gpu?elev(x,y)+4-mid:0)
  repaint()
 }

 function followRoad(){
  following=true
  pitch=gpu?.46:0
  yaw=0
  track(meter)
 }

 function startRide(){
  if(!data||ride)return
  if(meter===end){loadSite(0).then(()=>{if(data&&meter===0&&dialog.open)startRide()});return}
  if(!following){
   control('home')
   followRoad()
  }
  dx=dy=0
  roofIndex=-1
  const trip=ride={position:meter,controller:new AbortController()}
  $('ride').textContent='Ⅱ Pause'
  let last=performance.now()
  function prepare(){
   trip.target=Math.min(center+48,end)
   trip.next=null
   road.load(trip.target,trip.controller.signal).then(view=>{trip.next=view}).catch(()=>{
    if(ride!==trip)return
    pauseRide()
    $('sceneMsg').textContent='Connection interrupted. Tap Ride up to retry.'
   })
  }
  function advance(now){
   if(ride!==trip)return
   const boundary=(center+trip.target)/2
   const m=Math.min(end,trip.position+clamp(now-last,0,100)*.02)
   last=now
   if(center<end&&m>=boundary){
    if(!trip.next){
     $('sceneMsg').textContent='Loading the road ahead…'
     trip.frame=requestAnimationFrame(advance)
     return
    }
    center=trip.target
    present(trip.next,null)
    if(center<end)prepare()
   }
   trip.position=m
   if(meter!==Math.round(m)){
    setDistance(Math.round(m))
    $('siteName').textContent=meter===end?stops.water:'Mile '+(meter/1609.344).toFixed(2)
   }
   track(m)
   if(meter===end){track(end);pauseRide();return}
   trip.frame=requestAnimationFrame(advance)
  }
  if(center<end)prepare()
  trip.frame=requestAnimationFrame(advance)
 }

 if(road){
  $('stops').hidden=true
  $('rideBar').hidden=$('roadStrip').hidden=false
  for(const [key,title] of Object.entries(stops))$('jump').add(new Option(title,key))
  $('jump').onchange=e=>{if(e.target.value)loadSite(e.target.value);e.target.value=''}
  $('ride').onclick=()=>ride?pauseRide():startRide()
  dialog.addEventListener('roadpick',e=>{dialog.showModal();loadSite(e.detail)})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseRide()})
  $('detailTitle').textContent='Canyon road · '+mile(road.info.stations.length-1)
  $('detailLimit').textContent=road.info.mobileSample?'Sampled tree points · Inferred branches · New views need a connection.':'Tree structure is inferred. Roofs appear only where the scan supports a model.'
  $('distance').max=road.info.stations.length-1
  const heights=road.info.stations.map(([x,y])=>elev(x+.5,y+.5))
  const low=Math.min(...heights),span=Math.max(...heights)-low
  let path='M0 34'
  for(let i=0;i<=700;i++){
   const z=heights[Math.round(i*(heights.length-1)/700)]
   path+='L'+i+' '+(31-28*(z-low)/span).toFixed(1)
  }
  $('roadProfile').innerHTML='<path fill="#d4e4cf" d="'+path+'L700 34Z"/>'
  $('distance').oninput=e=>{
   pauseRide()
   $('ride').disabled=true
   request?.abort()
   clearTimeout(slideTimer)
   setDistance(+e.target.value)
   $('sceneMsg').textContent='Moving to '+mile(meter)+'…'
   $('locateSite').disabled=true
   slideTimer=setTimeout(()=>loadSite(meter),130)
  }
  $('roadStrip').onclick=e=>{
   const move=e.target.dataset.move
   if(move)loadSite(meter+Number(move))
  }
  $('nextRoof').disabled=!roofs.length
  $('nextRoof').onclick=()=>{
   const i=roofIndex<0?roofs.findIndex(m=>m.station>=meter):roofIndex+1
   const next=i<0||i>=roofs.length?0:i
   roofLayer=true
   loadSite(roofs[next].station,null,next)
  }
 }

 async function singleSite(id,signal){
  const response=await fetch(id+'.json',{signal})
  if(!response.ok)throw Error('Scene unavailable')
  const next=await response.json()
  const packed=atob(next.points)
  if(!packed.length||packed.length%6)throw Error('Invalid point data')
  const bytes=new Uint8Array(packed.length)
  for(let i=0;i<packed.length;i++)bytes[i]=packed.charCodeAt(i)
  next.points=new Int16Array(bytes.buffer)
  next.project=next.project.includes('2023')?'2023':'2020'
  return next
 }

 function sceneDescription(){
  const count=data.models?.length
  return 'USGS '+data.project+' · '+side+' m view'+(road?' · '+(count?count+' building'+(count===1?'':'s'):'No model'):'')
 }

 function present(next,pin){
  release()
  data=next
  data.pin=pin
  if(pin)$('siteName').textContent=R[selected].name+' · '+mile(meter)
  $('locateSite').disabled=false
  $('buildings').disabled=!data.faces.length
  $('buildings').checked=roofLayer&&!!data.faces.length
  if(!gpu&&canvas.getContext('webgl2',{alpha:true,antialias:true})){
   gpu=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
   gpu.setPixelRatio(Math.min(2,devicePixelRatio))
   gpu.shadowMap.enabled=true
   gpu.shadowMap.type=T.PCFShadowMap
  }
  $('sceneBar').querySelector('[data-view=overhead]').hidden=!gpu
  if(gpu)model()
  $('wood').disabled=$('inspectTree').disabled=!data.paths.length
  $('siteInfo').textContent=sceneDescription()
  overviewNote=$('detailNote').textContent=(data.points.length/3).toLocaleString('en-US')+' returns · '+data.paths.length+' partial stem estimates · '+(gpu?(matchMedia('(pointer:coarse)').matches?'Drag to orbit. Pan in Top view.':'Drag to orbit. Shift-drag or use arrows to pan.'):'2D view · WebGL unavailable. Drag to pan.')
  $('sceneMsg').textContent=''
  canvas.hidden=false
  $('ride').disabled=false
 }

 function focusRoof(index){
  const model=roofs[index]
  const [x0,y0,x1,y1]=model.bounds
  const z=Math.max(...model.faces.flatMap(([,rings])=>rings.flatMap(r=>r.map(p=>p[2]))))
  focus.set((x0+x1)/2-data.x,data.y-(y0+y1)/2,gpu?z-mid:0)
  zoom=clamp(side*.78/Math.max(x1-x0,y1-y0),1.5,12)
  roofFocused=true
  $('locateSite').textContent='Road on map →'
  $('siteName').textContent='Roof '+(index+1)+' of '+roofs.length
  $('siteInfo').textContent='LoD 2.2 · '+({city:'City',county:'County',osm:'OpenStreetMap'}[model.source])+' footprint'
  repaint()
 }

 async function loadSite(id,pin=null,index=-1){
  roofIndex=index
  roofFocused=false
  $('locateSite').textContent='Show on map →'
  pauseRide()
  clearTimeout(slideTimer)
  if(road){
   setDistance(typeof id==='number'?id:road.info.stops[id])
   id=Object.keys(stops).find(k=>road.info.stops[k]===meter)
  }else if(!Object.hasOwn(stops,id))return
  request?.abort()
  const current=request=new AbortController()
  $('inspectTree').disabled=$('ride').disabled=true
  $('ride').textContent=road&&meter===end?'↻ Restart':'▶ Ride up'
  for(const b of $('stops').children)b.setAttribute('aria-pressed',b.dataset.stop===id)
  $('siteName').textContent=stops[id]||'Mile '+(meter/1609.344).toFixed(2)
  $('siteInfo').textContent=$('detailNote').textContent=''
  $('sceneMsg').textContent='Loading LiDAR…'
  $('buildings').disabled=$('locateSite').disabled=true
  try{
   const next=road?await road.load(meter,current.signal):await singleSite(id,current.signal)
   if(request!==current||current.signal.aborted)return
   center=meter
   present(next,pin)
   control('home')
   if(index>=0)focusRoof(index)
   else if(road&&!pin)followRoad()
  }catch(error){
   if(request!==current||current.signal.aborted)return
   release()
   $('sceneMsg').textContent=road?'LiDAR unavailable. Move the slider to retry.':'Close-up unavailable. Select a stop to retry.'
  }
 }

 $('stops').innerHTML=Object.entries(stops).map(([key,title])=>'<button data-stop="'+key+'">'+title+'</button>').join('')
 document.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button)return
  const {detail,stop,view}=button.dataset
  if(detail){
   const pin=button.id==='trailView'?activeProfile.pts[sample]:null
   dialog.showModal()
   loadSite(detail==='return'?Number(button.dataset.station):detail,pin)
  }
  if(stop)loadSite(stop)
  if(view==='inspect'){pauseRide();inspect()}
  else if(view)control(view)
  if(button.id==='allTrees')control('home')
 })
 $('locateSite').onclick=()=>{
  if(road&&data){
   pauseRide()
   const point=road.info.stations[meter].map(v=>v+.5)
   dialog.close()
   showLidarPoint(point,mile(meter),meter)
   return
  }
  const id=$('stops').querySelector('[aria-pressed=true]').dataset.stop
  dialog.close()
  if(id==='wasatch'||id==='booth'){showEntrance();return}
  const index=D.places.findIndex(p=>p[0]===stops[id]&&p[1]===(id==='church'?'PICNIC SITE':'TRAILHEAD'))
  if(index>=0)handleVisitClick({dataset:{p:String(index)}})
 }
 $('detailClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(dialog.open)return;pauseRide();clearTimeout(slideTimer);request?.abort();request=null;release()}
 $('sceneLayers').onchange=e=>{
  flatMap=null
  if(e.target.id==='buildings')roofLayer=$('buildings').checked
  if(['lines','sceneTrails'].includes(e.target.id)&&surface){
   surface.material.map.image=groundMap(false)
   surface.material.map.needsUpdate=true
  }
  repaint()
 }
 let drag
 canvas.onpointerdown=e=>{
  if(!e.isPrimary)return
  pauseRide()
  canvas.setPointerCapture(e.pointerId)
  drag=[e.clientX,e.clientY]
 }
 canvas.onpointermove=e=>{
  if(!data||!canvas.hasPointerCapture(e.pointerId))return
  const x=e.clientX-drag[0],y=e.clientY-drag[1]
  drag=[e.clientX,e.clientY]
  if(!gpu||e.shiftKey||(!pitch&&e.pointerType==='touch')){dx+=x;dy+=y}
  else{yaw+=x*.009;pitch=clamp(pitch+y*.006,.01,1.27)}
  control()
 }
 canvas.onwheel=e=>{e.preventDefault();control(e.deltaY<0?'in':'out')}
 canvas.onkeydown=e=>{
  const move={ArrowLeft:[25,0],ArrowRight:[-25,0],ArrowUp:[0,25],ArrowDown:[0,-25]}[e.key]
  if(move){e.preventDefault();dx+=move[0];dy+=move[1];repaint()}
  control({Home:'home','+':'in','=':'in','-':'out'}[e.key])
 }
 new ResizeObserver(repaint).observe(stage)
 if(road){
  const openStation=()=>{
   const match=/^#lidar=(\d{1,5})$/.exec(location.hash)
   if(!match||Number(match[1])>=road.info.stations.length)return
   if(!dialog.open)dialog.showModal()
   loadSite(Number(match[1]))
  }
  window.addEventListener('hashchange',openStation)
  openStation()
 }
})()
