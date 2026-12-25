// Reusable, data-driven scene primitives. All model-to-pixel mapping uses one
// fitted viewport with equal x and y scale so geometry is not distorted.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finitePoint=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);

export function fittedViewport({bounds,width,height,padding=28}){
  if(!bounds)throw Error('bounds required');
  const {xmin,xmax,ymin,ymax}=bounds;
  if(![xmin,xmax,ymin,ymax,width,height,padding].every(Number.isFinite)||!(xmax>xmin)||!(ymax>ymin))
    throw Error('Invalid viewport bounds');
  const usableW=Math.max(1,width-2*padding),usableH=Math.max(1,height-2*padding);
  const scale=Math.min(usableW/(xmax-xmin),usableH/(ymax-ymin));
  const midX=(xmin+xmax)/2,midY=(ymin+ymax)/2;
  const toPx=([x,y])=>[width/2+(x-midX)*scale,height/2-(y-midY)*scale];
  const toModel=([px,py])=>[midX+(px-width/2)/scale,midY-(py-height/2)/scale];
  return {bounds:{...bounds},width,height,padding,scale,scaleX:scale,scaleY:scale,toPx,toModel,
    pixelBounds:{left:width/2+(xmin-midX)*scale,right:width/2+(xmax-midX)*scale,
      top:height/2-(ymax-midY)*scale,bottom:height/2-(ymin-midY)*scale}};
}

function fitLabel(g,str,px,py,color,size,align,weight,width,height){
  const x=clamp(px,4,width-4),y=clamp(py,4,height-4);
  g.text(String(str),x,y,color,size,align,weight);
}

export function renderPrimitives(g,elements,viewport){
  const {toPx,width,height}=viewport;
  for(const el of elements){
    if(!el||typeof el.id!=='string')throw Error('Primitive needs a stable id');
    switch(el.kind){
      case 'segment':{
        if(!finitePoint(el.from)||!finitePoint(el.to))break;
        const [x1,y1]=toPx(el.from),[x2,y2]=toPx(el.to);
        g.line(x1,y1,x2,y2,el.color??g.ink,el.width??2,el.dash??[]);
        break;
      }
      case 'joint':{
        if(!finitePoint(el.at))break;
        const [x,y]=toPx(el.at);
        g.dot(x,y,el.r??5,el.color??g.gold);
        if(el.label)fitLabel(g,el.label,x+(el.labelDx??10),y-(el.labelDy??12),el.labelColor??el.color??g.ink,el.labelSize??12,'left',600,width,height);
        break;
      }
      case 'arrow':{
        if(!finitePoint(el.from)||!finitePoint(el.to))break;
        const [x1,y1]=toPx(el.from),[x2,y2]=toPx(el.to);
        g.arrow(x1,y1,x2,y2,el.color??g.gold,el.width??2);
        break;
      }
      case 'path':
      case 'polyline':{
        const pts=(el.points??[]).map(p=>finitePoint(p)?toPx(p):null);
        if(pts.some(p=>p===null))break;
        if(el.closed&&pts.length)pts.push(pts[0]);
        if(pts.length>=2)g.path(pts,el.color??g.mint,el.width??2,el.dash??[]);
        break;
      }
      case 'label':{
        if(!finitePoint(el.at))break;
        const [x,y]=toPx(el.at);
        fitLabel(g,el.text??'',x+(el.dx??0),y+(el.dy??0),el.color??g.ink,el.size??13,el.align??'center',el.weight??500,width,height);
        break;
      }
      case 'axes':{
        const pad=viewport.padding;
        const x0=pad,x1=width-pad,y0=pad,y1=height-pad;
        const xr=el.x??{min:viewport.bounds.xmin,max:viewport.bounds.xmax,ticks:4,label:'x',unit:''};
        const yr=el.y??{min:viewport.bounds.ymin,max:viewport.bounds.ymax,ticks:3,label:'y',unit:''};
        g.line(x0,y1,x1,y1,el.color??g.dim,1.2);
        g.line(x0,y0,x0,y1,el.color??g.dim,1.2);
        const nx=Math.max(1,el.xTicks??4);
        for(let i=0;i<=nx;i++){
          const model=xr.min+(xr.max-xr.min)*i/nx;
          const [px]=toPx([model,yr.min]);
          const tx=clamp(px,x0+12,x1-12);
          g.line(tx,y1-4,tx,y1+4,el.color??g.dim,1);
          g.text(Number(model.toFixed(2)).toString(),tx,y1+16,g.dim,11,i===0?'left':i===nx?'right':'center');
        }
        const ny=Math.max(1,el.yTicks??3);
        for(let i=0;i<=ny;i++){
          const model=yr.min+(yr.max-yr.min)*i/ny;
          const [,py]=toPx([xr.min,model]);
          const ty=clamp(py,y0+8,y1-8);
          g.line(x0-4,ty,x0+4,ty,el.color??g.dim,1);
          g.text(Number(model.toFixed(2)).toString(),x0-8,ty,g.dim,11,'right');
        }
        if(xr.label)fitLabel(g,xr.label+(xr.unit?' ('+xr.unit+')':''),(x0+x1)/2,y1+32,g.dim,12,'center',500,width,height);
        if(yr.label)fitLabel(g,yr.label+(yr.unit?' ('+yr.unit+')':''),pad,Math.max(12,y0-12),g.dim,12,'left',500,width,height);
        break;
      }
      default:
        throw Error('Unknown primitive kind '+el.kind);
    }
  }
  return {drawn:elements.length,scale:viewport.scale};
}

export function describePrimitives(elements){
  return elements.map(el=>{
    const id=el.id,unit=el.unit?' '+el.unit:'';
    if(el.kind==='segment')return `${id}: segment from (${el.from.join(', ')})${unit} to (${el.to.join(', ')})${unit}`;
    if(el.kind==='joint')return `${id}: joint at (${el.at.join(', ')})${unit}${el.label?' labelled '+el.label:''}`;
    if(el.kind==='arrow')return `${id}: arrow from (${el.from.join(', ')}) to (${el.to.join(', ')})${unit}`;
    if(el.kind==='path'||el.kind==='polyline')return `${id}: ${el.points?.length??0}-point path${unit}`;
    if(el.kind==='label')return `${id}: label "${el.text}" at (${el.at.join(', ')})${unit}`;
    if(el.kind==='axes')return `${id}: axes x=${el.x?.label??'x'} y=${el.y?.label??'y'}`;
    return `${id}: ${el.kind}`;
  });
}

export function buildPendulumFixture({length=1,angleDeg=30,unit='m'}={}){
  const rad=angleDeg*Math.PI/180;
  const bob=[length*Math.sin(rad),-length*Math.cos(rad)];
  const elements=[
    {id:'support',kind:'segment',from:[-length*.35,0],to:[length*.35,0],unit,color:'#a0afbe',width:3},
    {id:'rod',kind:'segment',from:[0,0],to:bob,unit,color:'#86efd1',width:2.5},
    {id:'pivot',kind:'joint',at:[0,0],r:4,unit,color:'#a0afbe',label:'Pivot'},
    {id:'bob',kind:'joint',at:bob,r:7,unit,color:'#ffc477',label:'Bob '+length+unit,labelDx:10,labelDy:-10}
  ];
  const r=Math.max(.2,length*.35);
  return {elements,bounds:{xmin:-length-r,xmax:length+r,ymin:-length-0.15,ymax:0.2},
    text:describePrimitives(elements)};
}

export function buildLinePlotFixture({segments=[],xLabel='x',yLabel='y',xUnit='',yUnit='',color='#86efd1'}={}){
  const finite=segments.flat().filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y));
  if(!finite.length)throw Error('Line plot needs finite points');
  const xs=finite.map(p=>p[0]),ys=finite.map(p=>p[1]);
  let xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
  if(xmin===xmax){xmin-=.5;xmax+=.5;}
  if(ymin===ymax){ymin-=.5;ymax+=.5;}
  const padY=Math.max(.05,(ymax-ymin)*.15);ymin-=padY;ymax+=padY;
  const padX=Math.max(.05,(xmax-xmin)*.05);xmin-=padX;xmax+=padX;
  const elements=[{id:'axes',kind:'axes',x:{min:xmin,max:xmax,label:xLabel,unit:xUnit},y:{min:ymin,max:ymax,label:yLabel,unit:yUnit}}];
  segments.forEach((seg,i)=>{
    const points=seg.filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y));
    if(points.length>=2)elements.push({id:'curve-'+(i+1),kind:'path',points,color,width:2.5,unit:yUnit});
  });
  return {elements,bounds:{xmin,xmax,ymin,ymax},text:describePrimitives(elements)};
}
