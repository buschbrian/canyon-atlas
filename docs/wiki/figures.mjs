// Draws the diagrams in docs/wiki/images from the tables in public/forest.js.
// Run from the repository root after changing leafYear, evergreen or snowYear: node docs/wiki/figures.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import vm from 'node:vm'

const {kinds,look,lines} = vm.runInNewContext(readFileSync('public/forest.js','utf8').split('const small=')[0]+
  '\n;({kinds:forestKinds,look:treeLook,lines:snowLines})',{})
const ink='#173d35',soft='#536c62',paper='#fdfbf4',rule='#d7ddd0'
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],starts=[1,32,60,91,121,152,182,213,244,274,305,335,366]
const text=(x,y,s,size=16,more='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${ink}" ${more}>${s}</text>`
const save=(name,w,h,title,body)=>writeFileSync('docs/wiki/images/'+name,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" font-family="-apple-system,'Segoe UI','Helvetica Neue',Arial,sans-serif"><title>${title}</title><rect width="${w}" height="${h}" rx="14" fill="${paper}"/>${body}</svg>\n`)
const rgb=c=>'rgb('+c.map(Math.round).join()+')'

{ // Leaf color through the year. The thickness of a band is how full the leaves are.
  const left=270,wide=880,row=52,top=92,x=d=>left+(d-1)/365*wide
  let s=text(28,42,'Tree color through the year',24,'font-weight="700"')+text(28,66,'A thinner band means fewer leaves',15,`style="fill:${soft}"`)
  const order=[2,3,4,6,0,1,5]
  months.forEach((m,i)=>{
    s+=`<line x1="${x(starts[i])}" x2="${x(starts[i])}" y1="${top-8}" y2="${top+order.length*row}" stroke="${rule}"/>`
    s+=text((x(starts[i])+x(starts[i+1]))/2,top+order.length*row+24,m,15,`text-anchor="middle" style="fill:${soft}"`)
  })
  order.forEach((k,i)=>{
    const mid=top+i*row+row/2
    s+=text(left-16,mid+5,kinds[k],16,'text-anchor="end"')
    const days=Array.from({length:74},(_,n)=>1+5*n),half=d=>18*look(k,d).leaf
    s+=`<linearGradient id="g${k}">${days.map(d=>`<stop offset="${((d-1)/365).toFixed(4)}" stop-color="${rgb(look(k,d).rgb)}"/>`).join('')}</linearGradient>`
    s+=`<path fill="url(#g${k})" d="M${days.map(d=>x(d).toFixed(1)+' '+(mid-half(d)).toFixed(1)).join('L')}L${days.reverse().map(d=>x(d).toFixed(1)+' '+(mid+half(d)).toFixed(1)).join('L')}Z"/>`
  })
  save('season-colors.svg',1180,top+order.length*row+44,'Leaf color of each tree group through the year',s)
}

{ // Where snow is drawn, by date and height.
  const left=92,wide=1040,top=100,tall=330,low=1400,high=3400,x=d=>left+(d-1)/365*wide,y=m=>top+tall-(Math.min(high,m)-low)/(high-low)*tall
  const days=Array.from({length:366},(_,i)=>i+1),shade=days.map(d=>[x(d),y(lines(d)[0])]),sun=days.map(d=>[x(d),y(lines(d)[1])])
  const open=side=>path(days.filter(d=>d<235&&lines(d)[side]<high).map(d=>[x(d),y(lines(d)[side])]))+path(days.filter(d=>d>235&&lines(d)[side]<high).map(d=>[x(d),y(lines(d)[side])]))
  const path=p=>p.map(([a,b],i)=>(i?'L':'M')+a.toFixed(1)+' '+b.toFixed(1)).join('')
  const above=p=>path(p)+`L${x(366)} ${y(high)}L${x(1)} ${y(high)}Z`
  let s=text(28,42,'Where snow is drawn',24,'font-weight="700"')+text(28,66,'Height above sea level, by date. Typical, not a snow report',15,`style="fill:${soft}"`)
  s+=`<path d="${above(shade)}" fill="#dceafa"/><path d="${above(sun)}" fill="#b5d2f3"/>`
  for(let m=1500;m<=3000;m+=500)s+=`<line x1="${left}" x2="${left+wide}" y1="${y(m)}" y2="${y(m)}" stroke="${rule}"/>`+text(left-10,y(m)+5,m.toLocaleString('en-US')+' m',14,`text-anchor="end" style="fill:${soft}"`)
  s+=`<line x1="${left}" x2="${left+wide}" y1="${top+tall}" y2="${top+tall}" stroke="${soft}"/>`
  s+=`<path d="${open(1)}" fill="none" stroke="#c2571a" stroke-width="3"/><path d="${open(0)}" fill="none" stroke="#2a78d6" stroke-width="3"/>`
  months.forEach((m,i)=>s+=text((x(starts[i])+x(starts[i+1]))/2,top+tall+24,m,15,`text-anchor="middle" style="fill:${soft}"`))
  const tag=(d,m,color,words)=>`<circle cx="${x(d)}" cy="${y(m)}" r="5" fill="${color}" stroke="${paper}" stroke-width="2"/>`+text(x(d)+12,y(m)+5,words,15,'font-weight="600"')
  s+=tag(112,lines(112)[0],'#2a78d6','Shaded slopes')+tag(40,lines(40)[1],'#c2571a','')+text(x(40)-20,y(lines(40)[1])-12,'Sunny slopes',15,'font-weight="600"')
  s+=text(x(28),y(2850),'Snow on every slope',16)+text(x(235),y(2350),'No snow drawn',16,'text-anchor="middle"')
  save('snow-line.svg',1160,top+tall+44,'Typical lower edge of snow on shaded and sunny slopes through the year',s)
}

{ // From laser points to trees. An illustration, not real data.
  const w=282,h=250,gap=14,top=76
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
  const trees=[[38,96,20,1],[84,128,22,1],[128,84,26,0],[176,100,28,0],[218,70,24,0],[250,112,18,1]]   // x, height, half width, cone
  const ground=x=>h-34-x*.06,edge=(x,[tx,th,r,cone])=>{const u=Math.abs(x-tx)/r;return u>1?0:cone?th*(1-u*.85):th*(.45+.55*Math.sqrt(1-u*u))}
  const crown=x=>Math.max(...trees.map(t=>edge(x,t)))
  const at=i=>28+i*(w+gap),panel=(i,title,lineA,lineB,art)=>`<g transform="translate(${at(i)} ${top})"><rect width="${w}" height="${h}" rx="10" fill="#fff" stroke="${rule}"/>${art}</g>`+
    text(at(i),top+h+30,(i+1)+'. '+title,18,'font-weight="700"')+text(at(i),top+h+54,lineA,15,`style="fill:${soft}"`)+text(at(i),top+h+74,lineB,15,`style="fill:${soft}"`)
  const soil=`<path d="M0 ${ground(0)}L${w} ${ground(w)}L${w} ${h-10}Q${w} ${h} ${w-10} ${h}L10 ${h}Q0 ${h} 0 ${h-10}Z" fill="#e6dcc3"/>`
  let dots=''
  for(let i=0;i<620;i++){const x=4+rnd()*(w-8),c=crown(x),up=c&&rnd()<.82?c*(1-.55*rnd()**2):0;dots+=`<circle cx="${x.toFixed(1)}" cy="${(ground(x)-up-rnd()*2).toFixed(1)}" r="1.7" fill="${up?'#4b7f6c':'#a37c48'}"/>`}
  const outline='M'+Array.from({length:w-3},(_,i)=>i+2).map(x=>x+' '+(ground(x)-crown(x)).toFixed(1)).join('L')
  const tops=trees.map(([x,t])=>`<path d="M${x} ${(ground(x)-t-6).toFixed(1)}l-7 -13h14z" fill="#c2571a"/>`).join('')
  const day=276,fill=k=>rgb(look(k,day).rgb),kind=[0,0,2,2,3,0]
  const cells=[[0,106,0],[106,196,2],[196,236,3],[236,w,0]].map(([a,b,k])=>`<rect x="${a}" y="${h-30}" width="${b-a}" height="20" fill="${fill(k)}" stroke="#fff"/>`).join('')
  const draw=trees.map(([x,t,r,cone],i)=>{const g=ground(x),c=fill(kind[i]);return cone?
    `<path d="M${x-r} ${g-t*.08}L${x} ${g-t*.68}L${x+r} ${g-t*.08}Z" fill="${c}"/><path d="M${x-r*.66} ${g-t*.42}L${x} ${g-t}L${x+r*.66} ${g-t*.42}Z" fill="${c}"/>`:
    `<rect x="${x-2.5}" y="${g-t*.4}" width="5" height="${t*.4}" fill="${kind[i]===2?'#dbd9c9':'#6b594a'}"/><path d="M${x-r*.55} ${g-t*.3}L${x-r} ${g-t*.55}L${x-r*.72} ${g-t*.86}L${x} ${g-t}L${x+r*.72} ${g-t*.86}L${x+r} ${g-t*.55}L${x+r*.55} ${g-t*.3}Z" fill="${c}"/>`}).join('')
  save('points-to-trees.svg',28*2+4*w+3*gap,top+h+98,'From laser points to colored trees, in four steps',
    text(28,46,'From laser points to colored trees',24,'font-weight="700"')+
    panel(0,'Measure','A plane scans the canyon.','Each dot is one laser return.',soil+dots)+
    panel(1,'Find the tops','The highest spot around','is counted as one tree.',soil+`<path d="${outline}" fill="none" stroke="#4b7f6c" stroke-width="2.5"/>`+tops)+
    panel(2,'Look up the kind','A national vegetation map','says what grows there.',soil+`<path d="${outline}" fill="none" stroke="#b9c8bf" stroke-width="2"/>`+tops+cells)+
    panel(3,'Draw it','Two simple shapes, colored','for the date. This is October 3.',soil+draw))
}
console.log('Drew season-colors.svg, snow-line.svg and points-to-trees.svg')
