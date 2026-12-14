import * as T from 'three'
import {road,slope,zone,clamp,follow} from './drive.js'
import {materials,random} from './materials.js'
import {probeFaces,probeHeight} from './probe.js'

const S=48, PI=Math.PI
const tone=(a,f)=>[a[0]*f,a[1]*f,a[2]*f]
const plain=[0,0,1,1]
class Batch {
  constructor(center){
    this.org=road(center)
    this.s=center
    this.P=[];this.C=[];this.U=[];this.K=[];this.I=[];this.far=[];this.facing=[]
  }
  point(x,y,l){return [x+road(l)-this.org,y,this.s-l]}
  q(a,b,c,d,color,mode=0,uv=plain,top=null,far=true){
    const i=this.K.length
    this.P.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2])
    this.I.push(i,i+1,i+2,i+2,i+3,i)
    if(far)this.far.push(i,i+1,i+2,i+2,i+3,i)
    this.K.push(mode,mode,mode,mode)
    this.U.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3])
    const t=top||color
    this.C.push(color[0],color[1],color[2],color[0],color[1],color[2],t[0],t[1],t[2],t[0],t[1],t[2])
  }
  surface(target,mat){
    if(this.K.length===0)return
    const g=new T.BufferGeometry()
    for(const [n,k,size] of [['position','P',3],['tint','C',3],['uv','U',2],['kind','K',1]])g.setAttribute(n,new T.Float32BufferAttribute(this[k],size))
    if(this.facing.length)g.setAttribute('axis',new T.Float32BufferAttribute(this.facing,3))
    // Both levels share the same attributes. Selecting the distant
    // silhouette only changes the index range, without reallocating buffers.
    g.userData.near=this.I.length
    g.setIndex(this.I.concat(this.far));g.setDrawRange(0,this.I.length)
    g.computeBoundingBox();g.computeBoundingSphere()
    const mesh=new T.Mesh(g,mat)
    // Resolve solid trunks and stone before sampling overlapping leaves.
    mesh.renderOrder=mat.alphaToCoverage?1:0
    if(mat.alphaToCoverage){
      // Wind-driven petals travel through a six-metre vertical loop.
      g.boundingBox.expandByScalar(1.5)
      g.boundingSphere.radius+=1.5
    }
    target.add(mesh)
  }
}

// A ribbon follows the same road frame as the tyres at all segment seams.
function ribbon(batch,u,v,h,k,start,end,tint,mode=0,last=null){
  batch.q(batch.point(u,h,start),batch.point(v,k,start),batch.point(v,k,end),batch.point(u,h,end),
    tint,mode,[u,start,v,end],last)
}

// Swept rings on each leader. Shared end rings eliminate gaps at bends.
// The last shoot disappears into its own branch card.
function limb(batch,control,bark,sides){
  const path=[],first=batch.K.length,stops=[]
  // Keep the contact rings of the fork in place as each segment curves.
  for(let i=0;i<control.length;i++){
    const a=control[Math.max(0,i-1)],b=control[i],c=control[i+1]
    stops.push(path.length)
    path.push(b)
    if(c&&sides<=6&&Math.abs(c[1]-b[1])>.5){
      const d=control[Math.min(control.length-1,i+2)]
      path.push(b.map((v,k)=>.5625*(v+c[k])-.0625*(a[k]+d[k])))
    }
  }
  let previous
  for(let j=0;j<path.length;j++){
    const [x,y,z,r]=path[j],a=path[Math.max(0,j-1)],b=path[Math.min(j+1,path.length-1)]
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const l=Math.hypot(dx,dy),inv=1/Math.hypot(l,dz)
    const ux=dy/l,uy=-dx/l
    const ring=[]
    for(let i=0;i<sides;i++){
      const t=2*PI*i/sides,v=Math.cos(t),w=Math.sin(t)*inv
      ring.push([x+r*(ux*v+uy*dz*w),y+r*(uy*v-ux*dz*w),z+r*l*w])
    }
    if(previous)for(let i=0;i<sides;i++){
      const next=(i+1)%sides
      const rads=2*PI*(i+.5)/sides
      const c=tone(bark,.96+.4*Math.sin(rads-.35))
      batch.q(previous[i],previous[next],ring[next],ring[i],c,5,[i*.32,path[j-1][1],(i+1)*.32,y],null,false)
    }
    previous=ring
  }
  // At distance preserve the fork junctions and tips, dropping only the
  // intermediate smoothing rings and angular detail under a pixel.
  const step=sides===6?2:1
  for(let j=1;j<stops.length;j++){
    const a=first+4*sides*stops[j-1],b=first+4*sides*(stops[j]-1)
    for(let i=0;i<sides;i+=step){
      const lo=a+4*i,hi=b+4*i+3,k=4*(step-1)
      batch.far.push(lo,lo+k+1,hi+k-1,hi+k-1,hi,lo)
    }
  }
}
function leafCard(f,x,y,z,width,height,angle,lean,tip,index,tag,shade,high,far=true){
  const dx=.5*width*Math.cos(angle),dz=.5*width*Math.sin(angle)
  let uv=plain
  if(tag===4){
    const u=(index%9)/9,v=(2-Math.floor(index/9))/3
    uv=[u+.001,v+.001,u+1/9-.001,v+1/3-.001]
  }else if(tag===6){
    const u=index===0?0:index===1?.5:.75
    uv=[u+.003,.006,u+(index===0?.496:.246),.994]
  }else if(tag===2||tag===3||tag===7||tag===8||tag===9){
    const u=(index&1)*.5,v=(index>>1)*.5
    uv=[u+.005,v+.005,u+.495,v+.495]
  }
  // Structural silhouettes come from the nearer-facing cards. Passing a
  // card edge-on should reveal its neighbouring lobes, not a sharp spike.
  const nx=-dz*height,ny=dz*lean-dx*tip,nz=dx*height,scale=1/Math.hypot(nx,ny,nz)
  for(let j=0;j<4;j++)f.facing.push(nx*scale,ny*scale,nz*scale)
  f.q([x-dx,y,z-dz],[x+dx,y,z+dz],[x+lean+dx,y+height,z+tip+dz],
    [x+lean-dx,y+height,z+tip-dz],shade,tag,uv,high,far&&tag!==1&&tag<20)
}

function fir(b,f,r,s,l,scale){
  const clearance=12.28+r()*1.86
  const [x,,z]=b.point(s*clearance,0,l)
  const h=(11.2+r()*7.4)*scale,w=Math.min(h*(.35+r()*.117),2*(clearance-9.64))
  const species=[9,9,18,21,12][Math.floor(5*r())]
  const tint=tone([1.06,1.12,1.03],.88+.29*r())
  const angle=r()*.81-.44
  // Different views of the same tree, not duplicate adjacent impostors.
  for(let j=0;j<3;j++)leafCard(f,x,-h*.046,z,w,h,angle+PI*j/3,0,0,
    species+j,4,tone(tint,.55),tint,j!==2)
  limb(b,[[x,0,z,.34],[x,h*.16,z,.22],[x,h*.48,z,.07]], [.21,.186,.16],5)
  // Branchlets, each based at the stem and growing down and out. These
  // thin sprays disappear under the full tree silhouette at distance.
  for(let j=0;j<20;j++){
    const top=.217+j*.027,hair=w*(.656-top*.59)
    const a=2.4*j+l
    const dx=hair*Math.cos(a),dz=hair*Math.sin(a),y=top*h
    const c=tone([.382,.63,.58],.48+.56*r()+top*.27)
    for(let i=0;i<4;i++)f.facing.push(0,1,0)
    f.q([x-.23*dx,y-.12*hair,z-.23*dz],[x+.77*dx,y-.76*hair,z+.77*dz],
      [x+.77*dx,y+.04*hair,z+.77*dz],[x-.23*dx,y+.68*hair,z-.23*dz],c,5,plain,tone(c,1.22),false)
  }
}

function willow(b,f,r,s,l,scale){
  const [x,,z]=b.point(s*(11.94+r()*1.27),0,l)
  const h=(7.4+r()*3.24)*scale,w=(4.3+r()*1.54)*scale,side=.5-r()
  const bark=[.181,.147,.121],tip=tone([.941,1.01,.66],.89+.23*r())
  limb(b,[[x,0,z,.43],[x-side,.22*h,z+.1,.246],[x+s*.45,.53*h,z,.141],[x,h*.8,z,.027]],bark,6)
  for(let j=0;j<3;j++){
    const a=PI*2*j/3+l,dx=Math.cos(a),dz=Math.sin(a)
    limb(b,[[x-side,.22*h,z+.1,.163],[x+w*.42*dx,.496*h,z+w*.42*dz,.099],
      [x+w*.63*dx,h*.61,z+w*.63*dz,.02]],bark,4)
    leafCard(f,x,h*.28,z,w*1.88,h*.715,a,dx*w*.32,dz*w*.32,j%2?1:3,9,tone(tip,.41),tip)
  }
  for(let j=0;j<15;j++){
    const a=j*2*PI/15+l,dx=Math.cos(a),dz=Math.sin(a)
    const x0=x+w*.83*dx,z0=z+w*.83*dz
    const y0=Math.max(dx*s<-.2?2.67:1.32,h*(.125+r()*.28))
    leafCard(f,x0,y0,z0,w*(.35+r()*.266),h*.81-y0,a+PI/2,-dx*w*.24,-dz*w*.24,
      r()<.5?1:2,8,tone(tip,.54),tip,j%3!==0)
  }
}

// A mature cherry has a short, crooked bole, open fork, one leader trained
// towards the avenue and a lower fan extending into the park.
function sakura(b,f,r,i,s,l,garden,green=false){
  const [x,,z]=b.point((10.68+r()*1.78)*s,0,l)
  const h=(.86+.29*r())*garden.scale*(green?1.12:1)
  const fork=(2.14+.77*r())*h+.56*r(),reach=green?3+r()*2.1:4.65+r()*2.99
  const a=x-s*(r()-.15),c=z+r()-.5,d=a-s*(.45+r())
  const y=fork+1.18*h
  const wood=tone([.176,.143,.145],.81+.44*r())
  limb(b,[[x,-.06,z,.53],[x,.52,z,.359],[a,fork,c,.274],[d,y,c+.28,.20],
    [a-s*reach*.55,y+.92,c+.45,.135],[a-s*reach*.68,y+2.58,c+.69,.029]],wood,6)
  const outer=a+s*(1.1+r())
  limb(b,[[a,fork-.16,c,.222],[outer,fork+1.19,c-.81,.139],
    [outer+s*.39,y+2.36,c-1.44,.054]],wood,5)
  const third=(i%2?1:-1)*(2.4+r())
  limb(b,[[d,y-.13,c+.24,.163],[d-s*.47,y+1.46,c+third*.61,.098],
    [d,y+2.89,c+third,.03]],wood,4)

  limb(b,[[a,fork-.3,c,.126],[a-s*.91,fork+.84,c-1.21,.094],[a-s*2.5,y+.32,c-1.72,.056],[a-s*3.2,y+2.13,c-2.1,.019]],wood,4)
  limb(b,[[d,y-.19,c+.25,.127],[d-s*.7,y+.68,c+1.42,.067],[d-s*.84,y+1.23,c+2.89,.016]],wood,4)
  const grade=(s===1?1.07:.84)*(.90+r()*.26)
  const top=tone(green?[.97,1.27,.816]:garden.pink,grade),base=tone(top,.53),tag=green?9:3
  const heart=a-s*reach*.55
  const cell=2*(r()<.53?0:1)
  // Independent depths and growth directions retain parallax in the mirror.
  leafCard(f,heart,y+.49,c+.45,10+r()*4,5.98*h+r(),r()-.5,-s*reach*.39,.5,cell,tag,base,top)
  leafCard(f,heart,y+.47,c+.45,9.4+r()*2.9,6.8*h,PI*.5+r()-.5,-s*reach*.37,-2,cell+1,tag,base,top)
  leafCard(f,outer,fork+.77,c-.8,12.3,8.5*h,.3-r(),s*1.1,-1.4,cell,tag,base,tone(top,.92))
  leafCard(f,d-s*.47,y+1.04,c+third*.61,10.7,6.41*h,PI*.26+r()*.53,-.3,third,cell+1,tag,base,top)
  leafCard(f,a,fork-.14,c,9.3+r()*2,6.58*h,.65+r()*1.92,-s*1.5,1.7,cell,tag,base,tone(top,.81))
  leafCard(f,a-s*2.47,y-.012,c-1.72,7.7,5.05*h,.34-s*.74,-s*2.04,-1.07,cell+1,tag,base,tone(top,.83))
  for(let j=0;j<4;j++){
    const a=j*1.54+l,v=1.66+r()*1.3
    leafCard(f,heart+Math.cos(a)*1.12,y+1.66+r(),c+Math.sin(a)*1.12,
      v,v*(.8+.35*r()),a+.6,-s*.67,.38,j,green?8:7,tone(top,.64),tone(top,.9),false)
  }
}

// Road channels are asphalt value, petal tint and shoulder finish.
// Rows mix cherry, willow, fir, broadleaf and clearings in different ratios.
const gardens=[
  {scale:1.02,pink:[1,1,1],         row:'cccbccccfw',road:[.99,.83,0]},
  {scale:.93,pink:[.99,1.39,1.23], row:'cwc-cbccwc',road:[1.05,.54,2],wall:1,meadow:1},
  {scale:.91,pink:[.98,1.04,1.18], row:'fffcfbfffb',road:[.83,.08,1],rail:1},
  {scale:1.1,pink:[1,1.21,1.17],   row:'cbccfwcc-c',road:[.95,.57,2],wall:2,gate:1},
  {scale:1.13,pink:[1,.91,.94],    row:'ccccwbcccc',road:[.92,.94,0]},
  {scale:.94,pink:[1,1,1],         row:'wc-wwbcc-w',road:[1.08,.48,2],meadow:1,gate:1},
  {scale:.98,pink:[.95,.92,1.06],  row:'fffcf-ffcb',road:[.88,.17,1],meadow:1,rail:1},
  {scale:.84,pink:[1,1.62,1.31],   row:'bc-cccbc-c',road:[1.04,.48,2],meadow:1,rail:1},
  {scale:1.1,pink:[1,.92,.93],     row:'ccbwcccfcw',road:[.91,.73,0],gate:1},
  {scale:1.05,pink:[1,1.21,1.17],  row:'ww-cbbw-wc',road:[.94,.26,2],meadow:1,wall:-1},
  {scale:.89,pink:[.96,1.12,1.21], row:'bfcbwfbcbc',road:[.84,.36,1],rail:1,gate:1},
  {scale:1.1,pink:[1,1.29,1.18],   row:'cccbccc-fc',road:[1,.77,0],meadow:1}
]
function understory(b,f,r,s,start,garden){
  const meadow=garden.meadow&&(s===1||garden.rail)
  const dark=[.142,.14,.13],stone=[.44,.428,.384]
  for(let i=0;i<9;i++){
    const [x,,z]=b.point(s*(18+r()*11),0,start+i*5.33+r()*4)
    const h=10+r()*11
    const foliage=tone([.86,.993,.813],.69+r()*.46)
    if(meadow||i%3!==0){
      const tree=meadow?(i%2?0:3):[9,12,15,18,21,24][i%6]
      if(!meadow||i%3!==0)for(let j=0;j<2;j++){
        leafCard(f,x,0,z,h*.49,h*(meadow?.58:1.08),j*PI*.5+.27-r()*.42,
          0,0,tree+j,4,tone(foliage,.53),tone(foliage,1.5))
      }
    }else{
      for(let j=0;j<2;j++)leafCard(f,x,0,z,13+r()*8,h*(1-j*.16),j*PI/2+.55*r()-.26,2*s,0,(i+j)%4,2,tone(foliage,.23),foliage)
    }
  }
  // A planted bank breaks up otherwise empty sky between distant stems.
  for(let j=0;j<7;j++){
    const [x,,z]=b.point(s*(24+r()*6),0,start+7*j+r()*3)
    const h=meadow?4.75+r()*3:6+r()*4.3
    leafCard(f,x,-h*.27,z,h*2.56,h*1.41,PI*.4+r()*.57,0,0,j%4,2,[.254,.197,.164],[.94,1.14,.794])
  }
  for(let i=0;i<20;i++){
    const [x,,z]=b.point(s*(i%3?13.52+r()*2:10.82+r()),0,start+i*2.4+r())
    const h=i%3?(meadow?.84+r()*.68:2.81+r()*3.5):.63+r()*1.02,w=1.93*h
    const tip=tone([1.06,1.24,.66],.68+.54*r())
    leafCard(f,x,-h*.46,z,w,h*1.51,i%3?PI*.43+r()*.61:r()-.5,0,0,1+i%2*2,2,tone(tip,.12),tip)
    leafCard(f,x,-h*.42,z,w*.95,h*1.51,i%3?r()-.5:PI*.5+r()-.5,0,0,3,2,tone(tip,.17),tip)
  }
  for(let i=0;i<53;i++){
    const [x,,z]=b.point(s*(10.52+r()*1.26),0,start+i*.9+r()*.9)
    const h=.51+r()*.73
    leafCard(f,x,.09,z,1.39*h,h,PI*.48+r()-.54,-s*.14,.1,0,6,[.158,.18,.09],[.843,.983,.602])
    if(i%2)leafCard(f,x,.085,z,h*.73,h*1.22,r()-.5,s*.08,.12,1+i%3%2,6,[.142,.134,.09],[.85,1.07,.72],false)
  }
  for(let i=0;i<74;i++){
    const [x,,z]=b.point(s*(9.85+r()*.56),0,start+r()*S)
    const size=.46+r()*.72
    leafCard(f,x,.062,z,size,size*.76,r()*PI,0,0,0,1,[.171,.157,.117],meadow?[1.22,1.09,.71]:[1.06,1.04,.71])
  }
  if(garden.wall===s||garden.wall===2){
    for(let j=start;j<start+S;j+=6){
      const x=14.45*s
      ribbon(b,x,x,.1,1.16,j,j+6,stone,7)
      ribbon(b,x,x,1.16,2.53,j,j+6,[.741,.666,.551],4)
      ribbon(b,x-.32*s,x-.32*s,2.38,2.56,j,j+6,dark)
      ribbon(b,x-.32*s,x+.19*s,2.56,2.82,j,j+6,stone)
      const [u,,z]=b.point(x-.14*s,0,j)
      limb(b,[[u,1.12,z,.108],[u,2.55,z,.108]],dark,4)
    }
  }
  if(garden.rail){
    const x=10.06*s
    for(let j=start;j<start+S;j+=4){
      for(const y of [.46,.88]){
        ribbon(b,x,x,y,y+.117,j,j+4,[.417,.308,.212],8)
        ribbon(b,x,x+.125*s,y+.117,y+.117,j,j+4,[.54,.43,.32],8)
      }
      const [u,,z]=b.point(x+.078*s,0,j)
      limb(b,[[u,.14,z,.119],[u,1.18,z,.113]],[.3,.21,.158],4)
      limb(b,[[u,1.18,z,.115],[u,1.29,z,.113]],[.86,.632,.296],4)
    }
  }
  if(garden.gate){
    for(const offset of [8,32]){
      const [x,,z]=b.point(s*(garden.rail?10.8:10.1),0,start+offset)
      limb(b,[[x,.16,z,.43],[x,.32,z,.38],[x,.45,z,.15],[x,1.25,z,.147],[x,1.36,z,.41]],stone,6)
      limb(b,[[x,1.36,z,.302],[x,1.74,z,.286]],[1.46,1.06,.669],6)
      limb(b,[[x,1.74,z,.444],[x,1.84,z,.41],[x,2,z,.148],[x,2.16,z,.02]],dark,6)
    }
  }
}
function chunk(n,mat){
  const start=n*S,group=new T.Group(),district=zone(n),garden=gardens[district.id]
  const b=new Batch(start+24),f=new Batch(start+24),r=random(41119^Math.imul(n,362437))
  const prev=district.index?garden.road:gardens[zone(n-1).id].road
  const cross=t=>garden.road.map((v,i)=>v*t+prev[i]*(1-t))
  const curb=garden.rail?[.483,.464,.427]:garden.gate?[.77,.641,.52]:[.647,.59,.604]
  for(let j=start;j<start+S;j+=4){
    ribbon(b,-9.22,9.22,0,0,j,j+4,cross((j-start)/S),1,cross((j+4-start)/S))
    for(const s of [-1,1]){
      ribbon(b,s*9.22,s*9.235,0,.138,j,j+4,tone(curb,.84),4)
      ribbon(b,s*9.235,s*9.51,.138,.138,j,j+4,tone(curb,1.27),4)
      ribbon(b,s*9.51,s*15,.138,.23,j,j+4,garden.meadow?[.294,.337,.157]:[.233,.309,.163],6)
      ribbon(b,s*15,s*38,.23,4,j,j+4,[.19,.23,.123],6)
    }
  }
  for(const s of [-1,1]){
    const row=garden.row,shift=Math.floor(r()*row.length)
    for(let i=0;i<6;i++){
      const l=start+i*8+2.36+r()*3.24
      const tree=row[(i+shift)%row.length]
      if(tree==='f')fir(b,f,r,s,l,garden.scale)
      if(tree==='w')willow(b,f,r,s,l,garden.scale)
      if(tree==='b'||tree==='c')sakura(b,f,r,i,s,l,garden,tree==='b')
    }
    understory(b,f,r,s,start,garden)
  }
  // Wind carries a sparse handful of loose petals under the canopy.
  for(let j=0;j<12+garden.road[1]*25;j++){
    const [x,,z]=b.point(17*r()-8.5,0,start+r()*S)
    const h=.038+r()*.045
    leafCard(f,x,0,z,h,h*.77,r()*PI,.021,.046,0,20+5.9*r(),[1,.5,.67],[1,.88,.86])
  }
  b.surface(group,mat.main);f.surface(group,mat.foliage)
  group.name='Blossom avenue / '+n
  return group
}

// The road and car share broad pools of diffused light as sunlight passes
// through different crowns. Their world-space phase never follows the camera.
function opening(p){
  return clamp(.54+.31*Math.sin(.143*p.s+.53*p.x)+.27*Math.sin(.42*p.s-.24*p.x))
}
export async function createWorld(scene){
  const mat=await materials(scene),pool=new Map(),u=mat.uniforms
  let last=null,lastView=0,light=0
  function sync(s,quality){
    const center=Math.floor(s/S),count=quality==='Eco'?5:6
    if(last===center&&lastView===count)return
    last=center;lastView=count
    for(const [i,g] of pool)if(Math.abs(i-center)>count){
      scene.remove(g)
      for(const obj of g.children)obj.geometry.dispose()
      pool.delete(i)
    }
    for(let i=center-count;i<=center+count;i++)if(!pool.has(i)){
      const g=chunk(i,mat);pool.set(i,g);scene.add(g)
    }
  }
  scene.fog=new T.FogExp2(0x688793,.0056)
  function resetLight(p){light=opening(p)}
  function update(dt,p,quality){
    sync(p.s,quality)
    const off=road(p.s),n=Math.floor(p.s/S)
    for(const [i,g] of pool){
      const abs=i*S+24
      g.position.set(road(abs)-off,0,p.s-abs)
      const reflect=Math.abs(i-n)<=2
      g.visible=Math.abs(g.position.z)<(p.rain>.78?255:342)
      for(const mesh of g.children){
        const geom=mesh.geometry,split=geom.userData.near
        if(Math.abs(g.position.z)>84)geom.setDrawRange(split,geom.index.count-split)
        else geom.setDrawRange(0,split)
        const pad=mesh.material===mat.foliage?1.2:.01
        mesh.layers.mask=reflect?1|probeFaces(mesh.geometry.boundingBox,g.position.x-p.x,-probeHeight,g.position.z,pad):1
      }
    }
    light=follow(light,opening(p),9,dt)
    const rain=p.rain||0,cloud=Math.max(rain,p.overcast?1:0)
    u.rain.value=rain
    u.cloud.value=cloud
    u.flash.value=p.flash||0
    u.mist.value=(quality==='Eco'?.00678:.00561)*(1+rain*.36)
    u.lightDir.value.set(41,43,-80).normalize()
    scene.fog.density=u.mist.value*.904
    scene.fog.color.setRGB(.202+.038*cloud-.056*rain,.355-.064*cloud-.024*rain,.455-.094*cloud-.078*rain)
    u.beam.value=cloud*.3
    u.playerX.value=p.x
    u.brake.value=p.brake
    u.lamps.value=p.lights?1:0
    u.advance.value=p.s
    u.worldX.value=off
    u.clock.value=p.time
    mat.sun.position.copy(u.lightDir.value);mat.sun.position.y=.73
    mat.sun.intensity=(1.82+2.53*light)*(1-.71*cloud)*(1-.53*rain)
    mat.fill.intensity=(1.44+.32*light)*(1-.12*cloud-.39*rain)
    scene.environmentIntensity=(.85+.28*light)*(1-.13*cloud-.27*rain)
    scene.environmentRotation.y=.88+slope(p.s)
    return 0
  }
  return {update,pool,mat,resetLight}
}
