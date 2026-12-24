// The road viewer keeps the current window and prepares the next one during playback.
class CanyonTiles {
 constructor(info){
  this.info=info
  this.radius=info.radius??88
  // Released road files live in City storage. A local package keeps its own copy.
  this.files=info.files&&!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?info.files:'corridor/'
  this.cache=new Map()
 }
 // Interpolate between four-meter samples to soften one-meter grid steps.
 position(m){
  const stations=this.info.stations
  const a=Math.floor(m/4)*4,b=Math.min(a+4,stations.length-1)
  const t=(m-a)/(b-a||1)
  return stations[a].map((v,k)=>v+.5+(stations[b][k]-v)*t)
 }
 async bytes(response){
  if(!this.info.compressed)return response.arrayBuffer()
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 }
 async block(x,y,signal){
  const id=x+'-'+y
  if(this.cache.has(id)){
   const tile=this.cache.get(id)
   this.cache.delete(id)
   this.cache.set(id,tile)
   return tile
  }
  const r=await fetch(this.files+id+'.bin',{signal})
  if(!r.ok)throw Error('Missing corridor block '+id)
  const tile=this.decode(x,y,await this.bytes(r))
  this.cache.set(id,tile)
  if(this.cache.size>12)this.cache.delete(this.cache.keys().next().value)
  return tile
 }
 decode(x,y,buffer){
  const [n,base,groups,size]=new Int32Array(buffer,0,4)
  if(size!==this.info.size||n<0||groups<0)throw Error('Invalid block')
  const cells=size*size
  const ground=new Int16Array(buffer,16,cells)
  const source=new Uint8Array(buffer,16+2*cells,cells)
  const points=new Int16Array(buffer,16+3*cells,n*3)
  const links=new Uint32Array(buffer,16+3*cells+n*6+(n%2)*2)
  const paths=[]
  let off=0
  for(let i=0;i<groups;i++){
   const count=links[off++]
   paths.push(links.subarray(off,off+count*2))
   off+=count*2
  }
  if(off!==links.length)throw Error('Truncated block')
  return {x,y,ground,source,points,paths,base}
 }
 async load(m,signal){
  const [cx,cy]=this.info.stations[m],s=this.info.size,r=this.radius
  const jobs=[]
  for(let x=Math.floor((cx-r)/s)*s;x<=cx+r;x+=s)
   for(let y=Math.floor((cy-r)/s)*s;y<=cy+r;y+=s)
    jobs.push(this.block(x,y,signal))
  return this.assemble(cx,cy,await Promise.all(jobs))
 }
 async members(view,index,signal){
  const {tile,group,ids}=view.refs[index]
  if(!tile.members){
   const response=await fetch(this.files+tile.x+'-'+tile.y+'.idx',{signal})
   if(!response.ok)throw Error('Tree index unavailable')
   const raw=new Uint32Array(await this.bytes(response)),start=tile.paths.length+1
   if(raw[0]!==0||raw[start-1]+start!==raw.length)throw Error('Invalid tree index')
   tile.members=raw
  }
  const a=tile.members,offset=tile.paths.length+1
  const members=[]
  for(let k=offset+a[group];k<offset+a[group+1];k++){
   if(a[k]>=ids.length)throw Error('Invalid tree point')
   if(ids[a[k]]>=0)members.push(ids[a[k]])
  }
  return members
 }
 assemble(cx,cy,tiles){
  const r=this.radius,width=2*r+1
  const ground=new Int16Array(width**2),years=new Set(),s=this.info.size
  for(const tile of tiles){
   const i0=Math.max(cx-r,tile.x),i1=Math.min(cx+r,tile.x+s-1)
   const j0=Math.max(cy-r,tile.y),j1=Math.min(cy+r,tile.y+s-1)
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const k=(j-tile.y)*s+i-tile.x
    ground[(j-cy+r)*width+i-cx+r]=tile.ground[k]
    years.add(tile.source[k])
   }
  }
  if(ground.includes(0)||years.has(0))throw Error('Missing terrain')
  const base=Math.floor(ground.reduce((a,b)=>Math.min(a,b))/10),paths=[],refs=[]
  const points=new Int16Array(tiles.reduce((n,t)=>n+t.points.length,0))
  let used=0
  for(const t of tiles){
   const dx=Math.round((t.x+s/2-cx-.5)*100),dy=Math.round((cy+.5-t.y-s/2)*100)
   const offset=(t.base-base)*100,p=t.points
   const ids=new Int32Array(p.length/3).fill(-1)
   for(let i=0;i<p.length;i+=3){
    const x=p[i]+dx,y=p[i+1]+dy
    if(Math.abs(x)>r*100||Math.abs(y)>r*100)continue
    ids[i/3]=used/3
    const z=p[i+2]+offset
    if(z>32767||z< -32768)throw Error('Point elevation exceeds window range')
    points[used++]=x;points[used++]=y;points[used++]=z
   }
   for(const [number,path] of t.paths.entries()){
    const group=[],connected=new Set()
    for(let k=0;k<path.length;k+=2){
     const from=ids[path[k]],to=ids[path[k+1]>>>1]
     if(from<0||to<0)continue
     const branch=path[k+1]&1
     if(this.info.refined&&(group.length?!connected.has(from):branch))continue
     group.push([from,to,branch])
     connected.add(from)
     connected.add(to)
    }
    if(group.length>=3){
     paths.push(group)
     if(this.info.groupIndex)refs.push({tile:t,group:number,ids})
    }
   }
  }
  const faces=[],models=[]
  for(const b of this.info.models){
   const [x0,y0,x1,y1]=b.bounds
   if(x0<cx+.5-r||x1>cx+.5+r||y0<cy+.5-r||y1>cy+.5+r)continue
   models.push(b)
   for(const [kind,rings] of b.faces){
    faces.push([kind,rings.map(r=>r.map(([x,y,z])=>[x-cx-.5,cy+.5-y,z]))])
   }
  }
  return {x:cx+.5,y:cy+.5,base,ground,points:points.slice(0,used),paths,refs,faces,models,
          project:[...years].sort().map(y=>'20'+y).join(' + ')}
 }
}
