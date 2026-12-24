// Measured forest for the main map. Colors and snow follow the visit date and are typical for the season.
// Shares the globals in app.js. Every entry point is safe to call before the files arrive.
const Forest={state:'idle',size:512,cols:40,rows:20,key:'',look:''}
const forestKinds=['Pine','Spruce and fir','Aspen and birch','Maple','Evergreen oak and similar','Bald cypress','Other leafy trees']
// Day of year, color and leaf cover for each group.
const evergreen={0:'#35614a',1:'#2b564d',4:'#566b45'}
const leafYear={
 2:[[1,'#a89f8e',0.35],[53,'#a89f8e',0.35],[73,'#96b862',0.9],[140,'#7ba354',1],[294,'#8aa84d',1],[310,'#dcb035',1],[326,'#e3a526',0.95],[342,'#bf9a4b',0.5],[346,'#a89f8e',0.35],[366,'#a89f8e',0.35]],
 3:[[1,'#93806f',0.35],[47,'#93806f',0.35],[63,'#8aad5a',0.95],[123,'#5f8c49',1],[290,'#78904a',1],[304,'#cf6a2c',1],[320,'#c4482a',0.95],[338,'#a5643c',0.5],[344,'#93806f',0.35],[366,'#93806f',0.35]],
 5:[[1,'#8d8069',0.4],[47,'#8d8069',0.4],[65,'#93b06a',0.9],[123,'#6b9058',1],[302,'#7d9a58',1],[320,'#c9a93c',1],[334,'#dfae2f',1],[344,'#c08f3c',0.7],[349,'#8d8069',0.4],[366,'#8d8069',0.4]],
 6:[[1,'#998c7b',0.4],[44,'#998c7b',0.4],[57,'#8cae66',0.95],[123,'#668f55',1],[302,'#85984f',1],[324,'#d0a344',0.95],[345,'#998c7b',0.4],[366,'#998c7b',0.4]]
}
// Typical lower edge of snow cover in meters on shaded and sunny slopes. Illustrative only.
const snowYear=[[1,350,350],[8,350,350],[23,350,350],[38,350,350],[53,350,350],[68,350,350],[83,350,350],[98,350,350],[113,350,350],[128,350,350],[143,350,350],[158,350,350],[173,350,350],[188,350,350],[203,350,350],[218,350,350],[233,350,350],[248,350,350],[263,350,350],[278,350,350],[293,350,350],[308,350,350],[323,350,350],[338,350,350],[353,350,350],[366,350,350]]
// Share of dry grass color on open ground.
const dryYear=[[1,0.07],[31,0.14],[61,0.19],[91,0.2],[121,0.1],[151,0.05],[181,0.11],[211,0.11],[241,0.12],[271,0.05],[301,0.05],[331,0.05],[366,0.07]]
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
  unpackTrees(packed,bytes,20+counts.byteLength+320000,i=>start[i],i=>start[i]+have[i])
  Object.assign(Forest,{picture,packed,start,have,count,measured,kinds:new Uint8Array(bytes,20+counts.byteLength,320000),heights:new Map(),grove:'idle',state:'ready'})
  if(renderer)growMeshes()
  paint()
 }catch(e){
  Forest.state='failed';console.warn(e.message);if(tab==='Land')renderPanel()
 }
}
function layerCanvas(name){
 const scale=small()?.5:1
 let c=Forest[name]
 if(!c||c.width!==4000*scale){c=Forest[name]=document.createElement('canvas');c.width=4000*scale;c.height=2000*scale}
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
// Slope and facing on the 25 m mesh. North is negative y in atlas meters.
function meshFacing(i,j){
 const k=i+801*j,l=i>0?k-1:k,r=i<800?k+1:k,u=j>0?k-801:k,d=j<400?k+801:k
 return [(mesh[r]-mesh[l])/((r-l)*25),(mesh[d]-mesh[u])/((d-u)/801*25)]
}
function snowGrid(day){
 if(Forest.snowDay===day)return Forest.snowField
 const [shade,sun]=snowLines(day),field=new Uint8Array(mesh.length)
 for(let j=0,k=0;j<401;j++)for(let i=0;i<801;i++,k++){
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
  const tint=smallMask(800,400,p=>{
   for(let i=0;i<320000;i++){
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
  const field=Forest.snow,mask=smallMask(801,401,p=>{for(let k=0;k<field.length;k++)p[4*k+3]=field[k]})
  const [c,g]=layerCanvas('white')
  g.drawImage(img.relief,0,0,c.width,c.height)
  for(const [mode,color] of [['saturation','#808080'],['screen','#93a5b8'],['soft-light','#f4f8ff']]){
   g.globalCompositeOperation=mode;g.fillStyle=color;g.fillRect(0,0,c.width,c.height)
  }
  g.globalCompositeOperation='destination-in';g.imageSmoothingQuality='high'
  g.drawImage(mask,-c.width/1600,-c.height/800,c.width*801/800,c.height*401/400)
 }
 if(Forest.uniforms)looks.forEach((l,i)=>{Forest.uniforms.tint.value[i].set(...l.rgb.map(n=>n/255));Forest.uniforms.leaf.value[i]=l.leaf})
}
const forestShown=()=>visible.trees&&era==='relief'&&Forest.state==='ready'
function paintForest(){
 dressForest()
 if(era!=='relief')return
 if(visible.season){
  const [a,b,t]=betweenDays(dryYear,dayOfYear(date))
  ctx.globalCompositeOperation='color';ctx.globalAlpha=a[1]+(b[1]-a[1])*t;ctx.fillStyle='#b09a72';ctx.fillRect(0,0,4000,2000)
  ctx.globalCompositeOperation='source-over'
 }
 if(Forest.snow){ctx.globalAlpha=.94;ctx.drawImage(Forest.white,0,0,4000,2000)}
 if(forestShown()){
  ctx.globalAlpha=.9;ctx.drawImage(Forest.canopy,0,0,4000,2000)
  // Light snow settles over the canopy so winter woods do not read as summer shade.
  if(Forest.snow){ctx.globalAlpha=.24;ctx.drawImage(Forest.white,0,0,4000,2000)}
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
 c.width=4096;c.height=2048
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
 if(window.Flight?.on){const [x,y]=Flight.eye?[Flight.eye[0]+10000,5000-Flight.eye[1]]:Flight.pts[0];return [x-4000*room,y-2000*room,x+4000*room,y+2000*room]}
 const s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle)),a=w/2/factor,b=h/2/factor/(tilt?.788:1),dx=(c*a+s*b)*room,dy=(s*a+c*b)*room,lean=tilt?1300:0
 return [x0-dx-lean*s,y0-dy-lean*s,x0+dx+lean*s,y0+dy+lean]
}
function drawLines(legend=()=>{}){
 const g=Forest.pen,c=g.canvas
 factor=Math.min(w/22000,h/(tilt?13200:12200))*zoom
 let [l,t,r,b]=lineSpan(1.35).map(v=>v/5),wide=Math.min(4000,Math.max(r-l,2*(b-t)))
 const left=clamp((l+r-wide)/2,0,4000-wide),top=clamp((t+b-wide/2)/2,0,2000-wide/2),k=c.width/wide
 g.resetTransform();g.clearRect(0,0,c.width,c.height);g.setTransform(k,0,0,k,-left*k,-top*k)
 g.lineJoin='round';g.lineCap='round'
 pen=g;paintLines(1.2/Math.pow(zoom,.54),legend);pen=ctx
 g.resetTransform()
 if(wide<4000){g.lineWidth=6;g.setLineDash([]);g.globalCompositeOperation='destination-out';g.strokeStyle='#000';g.strokeRect(0,0,c.width,c.height);g.globalCompositeOperation='source-over'}
 Forest.lineTexture.repeat.set(4000/wide,4000/wide);Forest.lineTexture.offset.set(-left/wide,1-(2000-top)/(wide/2))
 Forest.lineTexture.needsUpdate=true
 Forest.span=[left*5,top*5,(left+wide)*5,(top+wide/2)*5]
}
function keepLines(){
 const [l,t,r,b]=lineSpan(1),s=Forest.span
 if(s&&(Math.max(0,l)<s[0]-1||Math.max(0,t)<s[1]-1||Math.min(20000,r)>s[2]+1||Math.min(10000,b)>s[3]+1))drawLines()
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
 if(kind==0&&part<.5){p.xy*=.75;p.z=.5+.5*(p.z-.3)/.7;}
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
 const from=Forest.start[c],n=Forest.start[c+1]-from,left=c%40*512,top=Math.floor(c/40)*512
 z=new Float32Array(n)
 for(let i=0;i<n;i++){const v=Forest.packed[from+i];z[i]=(elev(left+(v&1023)/2,top+(v>>>10&1023)/2)-27)*7.4}
 Forest.heights.set(c,z)
 return z
}
function plant(chunks,share,sort){
 const key=chunks.join()+'|'+share.toFixed(3)+'|'+Forest.look+'|'+(Forest.shadeKey||'')
 if(key===Forest.key)return
 Forest.key=key
 const used=[0,0],data=Forest.stands.map(s=>s.buffer.array),snow=Forest.snow,shadow=Forest.shadow
 for(const c of chunks){
  const from=Forest.start[c],total=Forest.start[c+1]-from,left=c%40*512,top=Math.floor(c/40)*512,z=chunkHeights(c)
  const need=Math.ceil(total*(sort?Math.min(1,sort(c)):share)),n=Math.min(need,Forest.have[c])
  if(need>n)loadGrove()
  for(let i=0;i<n;i++){
   const v=Forest.packed[from+i],kind=v>>>28&7,k=kind===1||kind===5?0:1
   if(used[k]>=Forest.budget)continue
   const x=left+(v&1023)/2,y=top+(v>>>10&1023)/2,at=4*used[k]++,a=data[k]
   const cell=Math.round(x/25)+801*Math.round(y/25)
   a[at]=x-10000;a[at+1]=5000-y;a[at+2]=z[i]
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
 const s=Math.sin(angle),c=Math.cos(angle),k=tilt?.788:1,reach=tilt?1700:60,found=[]
 let total=0
 for(let j=0;j<20;j++)for(let i=0;i<40;i++){
  const dx=i*512+256-x0,dy=j*512+256-y0
  if(Math.abs(c*dx-s*dy)*factor>w/2+400*factor)continue
  const v=(s*dx+c*dy)*k*factor
  if(v<-h/2-400*factor||v>h/2+(400+reach)*factor)continue
  const id=j*40+i
  if(Forest.start[id+1]>Forest.start[id]){found.push(id);total+=Forest.start[id+1]-Forest.start[id]}
 }
 const scale=Math.max(1,(small()?1.9:2.7)/(4.4*factor)),share=Math.min(1,1.35/scale**2,Forest.budget/Math.max(1,total))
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
