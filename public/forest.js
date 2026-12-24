// Measured forest for the main map. Colors and snow follow the visit date and are typical for the season.
// Shares the globals in app.js. Every entry point is safe to call before the files arrive.
// The window comes from data.js, in meters. One cell is one pixel of the pictures. Heights and kinds of forest come every five cells.
const WIDE=Area.width,HIGH=Area.height,CELL=Area.cell,STEP=CELL*5,COLS=WIDE/STEP,ROWS=HIGH/STEP,LINE=COLS+1,PX=WIDE/CELL,PY=HIGH/CELL
// The drawing was tuned for 20 by 10 km with 5 m cells. FAR compares the whole view with that, and SPARSE the distance between trees.
const FAR=Math.max((WIDE+.2*HIGH)/22000,(.92*HIGH+.2*WIDE)/13200),SPARSE=CELL/5,CHUNK=512*SPARSE,BULK=Math.max(1,SPARSE**.6)
const fit=()=>Math.min(w/(WIDE+.2*HIGH),h/(tilt?.92*HIGH+.2*WIDE:1.22*HIGH))
const lineWidth=()=>1.2/Math.pow(zoom,.54)/Math.pow(clamp(zoom,1,Math.max(1,FAR)),.46)
const Forest={state:'idle',cols:Math.ceil(WIDE/CHUNK),rows:Math.ceil(HIGH/CHUNK),key:'',look:''}
const forestKinds=['Mixed conifer','Spruce and fir','Aspen','Bigtooth maple','Gambel oak','Pinyon, juniper and mahogany','Other trees']
// Day of year, color and leaf cover for each group.
const evergreen={0:'#35614a',1:'#2b564d',5:'#5d7352'}
const leafYear={
 2:[[1,'#a89f8e',.35],[128,'#a89f8e',.35],[148,'#96b862',.9],[185,'#7ba354',1],[250,'#8aa84d',1],[266,'#dcb035',1],[282,'#e3a526',.95],[300,'#bf9a4b',.5],[312,'#a89f8e',.35],[366,'#a89f8e',.35]],
 3:[[1,'#93806f',.35],[118,'#93806f',.35],[138,'#8aad5a',.95],[180,'#5f8c49',1],[246,'#78904a',1],[260,'#b9592f',1],[276,'#ab4a2e',.95],[294,'#96623f',.5],[305,'#93806f',.35],[366,'#93806f',.35]],
 4:[[1,'#8c7a62',.45],[132,'#8c7a62',.45],[154,'#86a25a',.95],[190,'#64854a',1],[258,'#7d8748',1],[276,'#b0692f',1],[300,'#96683f',.75],[320,'#8c7a62',.45],[366,'#8c7a62',.45]],
 6:[[1,'#998c7b',.4],[110,'#998c7b',.4],[132,'#8cae66',.95],[180,'#668f55',1],[270,'#85984f',1],[290,'#d0a344',.95],[312,'#998c7b',.4],[366,'#998c7b',.4]]
}
// Typical lower edge of snow cover in meters on shaded and sunny slopes. Illustrative only.
const snowYear=[[1,1500,1950],[60,1500,1900],[79,1700,2200],[105,2050,2650],[130,2450,3000],[156,2850,3350],[172,3500,3700],[298,3500,3700],[319,2300,2950],[335,2000,2500],[355,1650,2100],[366,1500,1950]]
// Share of dry grass color on open ground.
const dryYear=[[1,.8],[95,.7],[135,.05],[185,.1],[235,.4],[285,.65],[320,.8],[366,.8]]
function dayOfYear(d){return Math.round((Date.parse(d+'T00:00Z')-Date.parse(d.slice(0,4)+'-01-01T00:00Z'))/864e5)+1}
function betweenDays(table,day){
 let i=1
 while(i<table.length-1&&table[i][0]<day)i++
 const a=table[i-1],b=table[i]
 return [a,b,Math.max(0,Math.min(1,(day-a[0])/(b[0]-a[0])))]
}
const hexRGB=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
function treeLook(kind,day){
 if(evergreen[kind])return {rgb:hexRGB(evergreen[kind]),leaf:1}
 const [a,b,t]=betweenDays(leafYear[kind],day),p=hexRGB(a[1]),q=hexRGB(b[1])
 return {rgb:p.map((n,i)=>n+(q[i]-n)*t),leaf:a[2]+(b[2]-a[2])*t}
}
function snowLines(day){
 const [a,b,t]=betweenDays(snowYear,day)
 return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
}
function seasonName(d){
 const m=Number(d.slice(5,7)),day=dayOfYear(d)
 return m===12||m<3?'Winter':day<152?'Spring':day<255?'Summer':day<310?'Fall':'Late fall'
}
const small=()=>matchMedia('(max-width:740px),(max-height:500px)').matches
async function treeFile(name){
 const r=await fetch(name)
 if(!r.ok)throw Error('Forest unavailable')
 return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
// Trees are stored as four byte planes, chunk after chunk.
function unpackTrees(packed,bytes,at,from,to){
 const n=(bytes.byteLength-at)/4,p=new Uint8Array(bytes,at)
 let k=0
 for(let c=0;c<Forest.cols*Forest.rows;c++)for(let i=from(c);i<to(c);i++,k++)packed[i]=p[k]|p[k+n]<<8|p[k+2*n]<<16|p[k+3*n]<<24
 if(k!==n)throw Error('Forest file is incomplete')
}
// The rest of the trees arrive the first time a view needs them.
async function loadGrove(){
 if(Forest.grove!=='idle')return
 Forest.grove='loading'
 try{
  unpackTrees(Forest.packed,await treeFile('grove.bin'),0,c=>Forest.start[c]+Forest.have[c],c=>Forest.start[c+1])
  Forest.have=Forest.have.map((_,c)=>Forest.start[c+1]-Forest.start[c])
  Forest.heights.clear();Forest.key='';Forest.grove='ready';redraw()
 }catch(e){console.warn(e.message);Forest.grove='failed';setTimeout(()=>Forest.grove='idle',30000)}
}
async function loadForest(){
 if(Forest.state!=='idle')return
 Forest.state='loading'
 try{
  const picture=new Image()
  picture.src='canopy.webp'
  const [bytes]=await Promise.all([treeFile('trees.bin'),picture.decode()])
  const [count,measured,cols,rows,base]=new Uint32Array(bytes,0,5)
  if(cols!==Forest.cols||rows!==Forest.rows)throw Error('Unexpected forest grid')
  const counts=new Uint32Array(bytes,20,cols*rows),start=new Uint32Array(cols*rows+1)
  counts.forEach((n,i)=>start[i+1]=start[i]+n)
  if(start[cols*rows]!==count)throw Error('Forest file is incomplete')
  const have=counts.map(n=>Math.floor((n*base+99)/100)),packed=new Uint32Array(count)
  unpackTrees(packed,bytes,20+counts.byteLength+COLS*ROWS,i=>start[i],i=>start[i]+have[i])
  Object.assign(Forest,{picture,packed,start,have,count,measured,kinds:new Uint8Array(bytes,20+counts.byteLength,COLS*ROWS),heights:new Map(),grove:'idle',state:'ready'})
  if(renderer)growMeshes()
  paint()
 }catch(e){
  Forest.state='failed';console.warn(e.message);if(tab==='Land')renderPanel()
 }
}
function layerCanvas(name){
 const scale=small()?.5:1
 let c=Forest[name]
 if(!c||c.width!==PX*scale){c=Forest[name]=document.createElement('canvas');c.width=PX*scale;c.height=PY*scale}
 const g=c.getContext('2d')
 g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,c.width,c.height)
 return [c,g]
}
function smallMask(width,height,fill){
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 const g=c.getContext('2d'),image=g.createImageData(width,height)
 fill(image.data);g.putImageData(image,0,0)
 return c
}
// Slope and facing on the mesh. North is negative y in atlas meters.
function meshFacing(i,j){
 const k=i+LINE*j,l=i>0?k-1:k,r=i<COLS?k+1:k,u=j>0?k-LINE:k,d=j<ROWS?k+LINE:k
 return [(mesh[r]-mesh[l])/((r-l)*STEP),(mesh[d]-mesh[u])/((d-u)/LINE*STEP)]
}
function snowGrid(day){
 if(Forest.snowDay===day)return Forest.snowField
 const [shade,sun]=snowLines(day),field=new Uint8Array(mesh.length)
 for(let j=0,k=0;j<=ROWS;j++)for(let i=0;i<LINE;i++,k++){
  const [dx,dy]=meshFacing(i,j),steep=Math.hypot(dx,dy)
  // Facing north lowers the line. Facing south raises it.
  const south=steep>.05?-dy/steep*Math.min(1,steep*2.5):0
  const line=shade+(sun-shade)*(south+1)/2
  field[k]=Math.max(0,Math.min(1,(mesh[k]-line)/160+.5))*Math.max(.35,Math.min(1,1.9-steep*1.05))*255
 }
 Forest.snowDay=day;Forest.snowField=field
 return field
}
function dressForest(){
 const day=dayOfYear(date),want=[day,small(),Forest.state,visible.season].join()
 if(Forest.look===want)return
 Forest.look=want;Forest.key=''
 const wear=visible.season?day:190
 const looks=forestKinds.map((_,i)=>treeLook(i,wear))
 Forest.looks=looks
 Forest.snow=visible.season&&snowLines(day)[0]<3400?snowGrid(day):null
 if(Forest.state==='ready'){
  const tint=smallMask(COLS,ROWS,p=>{
   for(let i=0;i<COLS*ROWS;i++){
    const k=Forest.kinds[i],a=looks[k===7?0:k].rgb,b=k===7?looks[2].rgb:a
    for(let c=0;c<3;c++)p[4*i+c]=Math.min(255,(a[c]+b[c])/2*1.32)
    p[4*i+3]=255
   }
  })
  const [c,g]=layerCanvas('canopy')
  g.imageSmoothingQuality='high'
  g.drawImage(Forest.picture,0,0,c.width,c.height)
  g.globalCompositeOperation='multiply';g.drawImage(tint,0,0,c.width,c.height)
  g.globalCompositeOperation='destination-in';g.drawImage(Forest.picture,0,0,c.width,c.height)
 }
 if(Forest.snow){
  const field=Forest.snow,mask=smallMask(LINE,ROWS+1,p=>{for(let k=0;k<field.length;k++)p[4*k+3]=field[k]})
  const [c,g]=layerCanvas('white')
  g.drawImage(img.relief,0,0,c.width,c.height)
  for(const [mode,color] of [['saturation','#808080'],['screen','#93a5b8'],['soft-light','#f4f8ff']]){
   g.globalCompositeOperation=mode;g.fillStyle=color;g.fillRect(0,0,c.width,c.height)
  }
  g.globalCompositeOperation='destination-in';g.imageSmoothingQuality='high'
  g.drawImage(mask,-c.width/COLS/2,-c.height/ROWS/2,c.width*LINE/COLS,c.height*(ROWS+1)/ROWS)
 }
 if(Forest.uniforms)looks.forEach((l,i)=>{Forest.uniforms.tint.value[i].set(...l.rgb.map(n=>n/255));Forest.uniforms.leaf.value[i]=l.leaf})
}
const forestShown=()=>visible.trees&&era==='relief'&&Forest.state==='ready'
function paintForest(){
 dressForest()
 if(era!=='relief')return
 if(visible.season){
  const [a,b,t]=betweenDays(dryYear,dayOfYear(date))
  ctx.globalCompositeOperation='color';ctx.globalAlpha=a[1]+(b[1]-a[1])*t;ctx.fillStyle='#b09a72';ctx.fillRect(0,0,PX,PY)
  ctx.globalCompositeOperation='source-over'
 }
 if(Forest.snow){ctx.globalAlpha=.94;ctx.drawImage(Forest.white,0,0,PX,PY)}
 if(forestShown()){
  ctx.globalAlpha=.9;ctx.drawImage(Forest.canopy,0,0,PX,PY)
  // Light snow settles over the canopy so winter woods do not read as summer shade.
  if(Forest.snow){ctx.globalAlpha=.24;ctx.drawImage(Forest.white,0,0,PX,PY)}
 }
 ctx.globalAlpha=1
}

function treeShape(broad){
 const p=[],n=[],part=[],sides=broad?6:7
 const tri=(a,b,c,na,nb,nc,k)=>{p.push(...a,...b,...c);n.push(...na,...nb,...nc);part.push(k,k,k)}
 const ring=(r,z,i,turn=0)=>{const t=(i+turn)/sides*2*Math.PI;return [r*Math.cos(t),r*Math.sin(t),z]}
 const out=(v,up)=>{const l=Math.hypot(v[0],v[1])||1;return [v[0]/l,v[1]/l,up]}
 for(let i=0;i<sides;i++){
  if(broad){
   const rows=[[.55,.3,-.5],[1,.55,.1],[.72,.86,.9]]
   for(let k=0;k<2;k++){
    const [r,z,u]=rows[k],[r2,z2,u2]=rows[k+1]
    const a=ring(r,z,i),b=ring(r,z,i+1),c=ring(r2,z2,i),d=ring(r2,z2,i+1)
    tri(a,b,d,out(a,u),out(b,u),out(d,u2),0);tri(a,d,c,out(a,u),out(d,u2),out(c,u2),0)
   }
   const a=ring(.72,.86,i),b=ring(.72,.86,i+1)
   tri(a,b,[0,0,1],out(a,.9),out(b,.9),[0,0,2],0)
   if(i%2===0){const s=ring(.09,0,i),t=ring(.09,0,i+2);tri(s,t,[0,0,.75],out(s,0),out(t,0),[0,0,1],1)}
  }else for(const [r,z,peak] of [[1,.1,.68],[.66,.42,1]]){
   const a=ring(r,z,i),b=ring(r,z,i+1),mid=ring(r,z,i,.5)
   tri(a,b,[0,0,peak],out(a,.45),out(b,.45),out(mid,.8),0)
  }
 }
 const g=new THREE.InstancedBufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3))
 g.setAttribute('part',new THREE.Float32BufferAttribute(part,1))
 g.instanceCount=0
 return g
}
// Mapped lines get their own sheet, redrawn for the area in view so they stay sharp up close.
// They stay readable through the trees while ridges still hide them.
function growLines(){
 const c=document.createElement('canvas')
 c.width=Math.min(4096,Math.round(Math.sqrt(8388608*WIDE/HIGH)));c.height=Math.min(4096,Math.round(c.width*HIGH/WIDE))
 Forest.pen=c.getContext('2d')
 Forest.lineTexture=new THREE.CanvasTexture(c)
 Forest.lineTexture.colorSpace=THREE.SRGBColorSpace;Forest.lineTexture.anisotropy=texture.anisotropy
 Forest.front=new THREE.Scene()
 Forest.veil=new THREE.Mesh(land.geometry,new THREE.MeshBasicMaterial({colorWrite:false,side:THREE.DoubleSide}))
 Forest.over=new THREE.Mesh(land.geometry,new THREE.MeshBasicMaterial({map:Forest.lineTexture,transparent:true,depthWrite:false,side:THREE.DoubleSide}))
 Forest.veil.renderOrder=0;Forest.over.renderOrder=1
 Forest.front.add(Forest.veil,Forest.over)
 renderer.autoClear=false
}
// Ground covered by the window, in meters, with room for terrain that leans into view.
function lineSpan(room){
 if(window.Flight?.on){const [x,y]=Flight.eye?[Flight.eye[0]+WIDE/2,HIGH/2-Flight.eye[1]]:Flight.pts[0],a=4000*room,b=a*HIGH/WIDE;return [x-a,y-b,x+a,y+b]}
 const s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle)),a=w/2/factor,b=h/2/factor/(tilt?.788:1),dx=(c*a+s*b)*room,dy=(s*a+c*b)*room,lean=tilt?1300:0
 return [x0-dx-lean*s,y0-dy-lean*s,x0+dx+lean*s,y0+dy+lean]
}
function drawLines(legend=()=>{}){
 const g=Forest.pen,c=g.canvas
 factor=fit()*zoom
 let [l,t,r,b]=lineSpan(1.35).map(v=>v/CELL),wide=Math.min(PX,Math.max(r-l,PX/PY*(b-t))),high=wide*PY/PX
 const left=clamp((l+r-wide)/2,0,PX-wide),top=clamp((t+b-high)/2,0,PY-high),k=c.width/wide
 g.resetTransform();g.clearRect(0,0,c.width,c.height);g.setTransform(k,0,0,k,-left*k,-top*k)
 g.lineJoin='round';g.lineCap='round'
 pen=g;paintLines(lineWidth(),legend);pen=ctx
 g.resetTransform()
 if(wide<PX){g.lineWidth=6;g.setLineDash([]);g.globalCompositeOperation='destination-out';g.strokeStyle='#000';g.strokeRect(0,0,c.width,c.height);g.globalCompositeOperation='source-over'}
 Forest.lineTexture.repeat.set(PX/wide,PX/wide);Forest.lineTexture.offset.set(-left/wide,1-(PY-top)/high)
 Forest.lineTexture.needsUpdate=true
 Forest.span=[left*CELL,top*CELL,(left+wide)*CELL,(top+high)*CELL]
}
function keepLines(){
 const [l,t,r,b]=lineSpan(1),s=Forest.span
 if(s&&(Math.max(0,l)<s[0]-1||Math.max(0,t)<s[1]-1||Math.min(WIDE,r)>s[2]+1||Math.min(HIGH,b)>s[3]+1))drawLines()
}
function growMeshes(){
 const budget=small()?45000:150000
 Forest.uniforms={
  tint:{value:forestKinds.map(()=>new THREE.Vector3())},leaf:{value:forestKinds.map(()=>1)},
  grow:{value:1},tall:{value:1},light:{value:new THREE.Vector3(-.55,.6,.85).normalize()},dim:{value:0},
  fogColor:{value:new THREE.Color('#dfe9ec')},fogRange:{value:new THREE.Vector2(1e9,2e9)}
 }
 const material=new THREE.ShaderMaterial({uniforms:Forest.uniforms,side:THREE.DoubleSide,
  vertexShader:`attribute vec4 tree;attribute float part;
uniform vec3 tint[7];uniform float leaf[7];uniform float grow,tall,dim;uniform vec3 light;
varying vec3 shade;varying float depth;
void main(){
 float q=tree.w,h=mod(q,32.)+2.;q=floor(q/32.);
 float r=mod(q,8.)*.5+1.;q=floor(q/8.);
 float k=mod(q,8.);q=floor(q/8.);
 float snow=mod(q,4.)/3.;q=floor(q/4.);
 float dark=mod(q,2.);float seed=floor(q/2.)/255.;
 int kind=int(k+.5);
 vec3 color=tint[0];float leafy=leaf[0];
 for(int i=0;i<7;i++)if(i==kind){color=tint[i];leafy=leaf[i];}
 float turn=seed*6.283,c=cos(turn),s=sin(turn);
 mat2 spin=mat2(c,s,-s,c);
 vec3 p=position;
 p.xy=spin*p.xy*(part>.5?1.:mix(.6,1.,leafy))*r*grow*(.85+.3*seed);
 p.z*=h*1.45*tall;
 vec3 n=normalize(vec3(spin*normal.xy,normal.z));
 float lit=.62+.5*max(0.,dot(n,light))*(1.-.75*dark*dim)-.12*(1.-position.z)-.16*dark*dim;
 if(part>.5)color=kind==2?vec3(.86,.85,.79):vec3(.42,.35,.29);
 color*=lit*(.9+.22*seed);
 float cap=snow*(leafy>.99?1.:.55)*smoothstep(.12,.98,n.z)*(part>.5?.25:.85);
 shade=mix(color,vec3(.93,.96,1.)*(.78+.24*max(0.,dot(n,light))),cap);
 vec4 world=modelMatrix*vec4(tree.xyz+p,1.);
 vec4 eye=viewMatrix*world;
 depth=-eye.z;
 gl_Position=projectionMatrix*eye;
}`,
  fragmentShader:`varying vec3 shade;varying float depth;uniform vec3 fogColor;uniform vec2 fogRange;
void main(){gl_FragColor=vec4(mix(shade,fogColor,smoothstep(fogRange.x,fogRange.y,depth)),1.);}`})
 Forest.group=new THREE.Scene()
 Forest.stands=[false,true].map(broad=>{
  const g=treeShape(broad),buffer=new THREE.InstancedBufferAttribute(new Float32Array(budget*4),4)
  buffer.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('tree',buffer)
  const m=new THREE.Mesh(g,material)
  m.frustumCulled=false;Forest.group.add(m)
  return {geometry:g,buffer,broad}
 })
 Forest.budget=budget
}
// Ground heights are looked up once for each chunk.
function chunkHeights(c){
 let z=Forest.heights.get(c)
 if(z)return z
 const from=Forest.start[c],n=Forest.start[c+1]-from,left=c%Forest.cols*CHUNK,top=Math.floor(c/Forest.cols)*CHUNK
 z=new Float32Array(n)
 for(let i=0;i<n;i++){const v=Forest.packed[from+i];z[i]=(elev(left+(v&1023)/2*SPARSE,top+(v>>>10&1023)/2*SPARSE)-2050)*1.45}
 Forest.heights.set(c,z)
 return z
}
function plant(chunks,share,sort){
 const key=chunks.join()+'|'+share.toFixed(3)+'|'+Forest.look+'|'+(Forest.shadeKey||'')
 if(key===Forest.key)return
 Forest.key=key
 const used=[0,0],data=Forest.stands.map(s=>s.buffer.array),snow=Forest.snow,shadow=Forest.shadow
 for(const c of chunks){
  const from=Forest.start[c],total=Forest.start[c+1]-from,left=c%Forest.cols*CHUNK,top=Math.floor(c/Forest.cols)*CHUNK,z=chunkHeights(c)
  const need=Math.ceil(total*(sort?Math.min(1,sort(c)):share)),n=Math.min(need,Forest.have[c])
  if(need>n)loadGrove()
  for(let i=0;i<n;i++){
   const v=Forest.packed[from+i],kind=v>>>28&7,k=kind===0||kind===1||kind===5?0:1
   if(used[k]>=Forest.budget)continue
   const x=left+(v&1023)/2*SPARSE,y=top+(v>>>10&1023)/2*SPARSE,at=4*used[k]++,a=data[k]
   const cell=Math.min(COLS,Math.round(x/STEP))+LINE*Math.min(ROWS,Math.round(y/STEP))
   a[at]=x-WIDE/2;a[at+1]=HIGH/2-y;a[at+2]=z[i]
   a[at+3]=(v>>>20&31)+32*(v>>>25&7)+256*kind+2048*(snow?Math.round(snow[cell]/85):0)+8192*(shadow?shadow[cell]:0)+16384*((v*2654435761>>>0)>>>24)
  }
 }
 Forest.stands.forEach((s,k)=>{
  s.geometry.instanceCount=used[k]
  s.buffer.clearUpdateRanges();s.buffer.addUpdateRange(0,used[k]*4);s.buffer.needsUpdate=true
 })
 Forest.drawn=used[0]+used[1]
}
function forestView(){
 // Chunks under the window, with room for ridges that lean into view.
 const s=Math.sin(angle),c=Math.cos(angle),k=tilt?.788:1,reach=tilt?1700:60,edge=CHUNK*.78125,found=[]
 let total=0
 for(let j=0;j<Forest.rows;j++)for(let i=0;i<Forest.cols;i++){
  const dx=(i+.5)*CHUNK-x0,dy=(j+.5)*CHUNK-y0
  if(Math.abs(c*dx-s*dy)*factor>w/2+edge*factor)continue
  const v=(s*dx+c*dy)*k*factor
  if(v<-h/2-edge*factor||v>h/2+(edge+reach)*factor)continue
  const id=j*Forest.cols+i
  if(Forest.start[id+1]>Forest.start[id]){found.push(id);total+=Forest.start[id+1]-Forest.start[id]}
 }
 // Where trees stand farther apart than in a real wood, each one is drawn larger.
 const scale=Math.max(BULK,(small()?1.9:2.7)/(4.4*factor)),share=Math.min(1,1.35*Math.max(1,SPARSE**2)/scale**2,Forest.budget/Math.max(1,total))
 return {found,share:Math.max(share,.002),scale:Math.max(scale,Math.min(3,.8/Math.sqrt(share)))}
}
function renderMap(){
 const flight=window.Flight?.on
 renderer.clear()
 renderer.render(scene,cam)
 if(forestShown()&&Forest.group){
  const u=Forest.uniforms
  if(flight)Flight.plant()
  else{
   const {found,share,scale}=forestView()
   plant(found,share)
   u.grow.value=scale;u.tall.value=scale**.72;u.fogRange.value.set(1e9,2e9)
  }
  Forest.group.scale.z=land.scale.z||.004
  renderer.render(Forest.group,cam)
 }
 keepLines()
 renderer.clearDepth()
 Forest.veil.scale.z=Forest.over.scale.z=land.scale.z
 Forest.over.material.opacity=flight?.62:forestShown()?.88:1
 renderer.render(Forest.front,cam)
}
