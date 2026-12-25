// Generic renderer for validated composed plans. All visual branches are driven
// by view types and model adapter data, never by lesson IDs.
import {applyScenePlan} from './sceneplan.mjs';
import {fittedViewport,renderPrimitives} from './primitives.mjs';

export function composeFrame(plan){
  return applyScenePlan(plan);
}

function boundsOfPoints(points,pad=0){
  if(!points.length)return {xmin:-1,xmax:1,ymin:-1,ymax:1};
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  let xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
  if(xmin===xmax){xmin-=1;xmax+=1;}
  if(ymin===ymax){ymin-=.5;ymax+=.5;}
  const dx=(xmax-xmin)*pad,dy=(ymax-ymin)*pad;
  return {xmin:xmin-dx,xmax:xmax+dx,ymin:ymin-dy,ymax:ymax+dy};
}

export function plotBounds(view,current){
  const finite=view.segments.flat().concat(view.samples.filter(p=>Number.isFinite(p.y)));
  const ys=finite.map(p=>p.y);
  let ymin=Math.min(...ys),ymax=Math.max(...ys);
  if(current&&Number.isFinite(current.y)){ymin=Math.min(ymin,current.y);ymax=Math.max(ymax,current.y);}
  if(ymin===ymax){ymin-=.5;ymax+=.5;}
  const dy=(ymax-ymin)*.15;
  return {xmin:view.axis.min,xmax:view.axis.max,ymin:ymin-dy,ymax:ymax+dy};
}

export function renderComposedFrame(g,frame,{width=g.w,height=g.h}={}){
  const diagramViews=frame.views.filter(v=>v.type==='diagram');
  const plotViews=frame.views.filter(v=>v.type==='plot');
  const equationViews=frame.views.filter(v=>v.type==='equation');
  const visual=diagramViews.length+plotViews.length;
  g.c?.clearRect?.(0,0,width,height);
  if(!visual){
    let y=Math.max(40,height/2-30);
    for(const eq of equationViews){
      g.text(eq.text,width/2,y,g.ink,14,'center',500);
      y+=34;
    }
    return {panes:equationViews.length,scale:null};
  }
  const horizontal=width>=760&&visual>1;
  const paneW=horizontal?width/visual:width;
  const paneH=horizontal?height:(height-Math.min(80,height*.18)*Math.min(equationViews.length,2))/visual;
  let index=0,scales=[];
  const panes=[...diagramViews,...plotViews];
  for(const view of panes){
    const px0=horizontal?index*paneW:0;
    const py0=horizontal?0:index*paneH;
    const sub={...g,w:paneW,h:paneH};
    if(g.c?.save){g.c.save();g.c.translate(px0,py0);}
    if(view.type==='diagram'){
      const pts=view.elements.flatMap(el=>[el.from,el.to,el.at,...(el.points??[])].filter(Array.isArray));
      const bounds=boundsOfPoints(pts,.14);
      const vp=fittedViewport({bounds,width:paneW,height:paneH,padding:32});
      scales.push(vp.scale);
      renderPrimitives(sub,view.elements,vp);
    }else{
      const bounds=plotBounds(view,view.current);
      const vp=fittedViewport({bounds,width:paneW,height:paneH,padding:38});
      scales.push(vp.scale);
      const elements=[
        {id:view.id+'-axes',kind:'axes',x:{min:view.axis.min,max:view.axis.max,label:view.axis.label,unit:view.axis.unit},y:{min:bounds.ymin,max:bounds.ymax,label:view.output.label,unit:view.output.unit}},
        ...view.segments.map((seg,i)=>({id:view.id+'-seg-'+(i+1),kind:'path',points:seg.map(p=>[p.x,p.y]),color:'#86efd1',width:2.5,unit:view.output.unit}))
      ];
      if(view.current&&Number.isFinite(view.current.y)){
        const poseNow={x:view.current.x,y:view.current.y};
        elements.push({id:view.id+'-current',kind:'joint',at:[poseNow.x,poseNow.y],r:5,color:'#ffc477',unit:view.output.unit});
        elements.push({id:view.id+'-cursor',kind:'segment',from:[poseNow.x,bounds.ymin],to:[poseNow.x,poseNow.y],color:'#ffc477',width:1,unit:view.output.unit,dash:[4,4]});
      }
      renderPrimitives(sub,elements,vp);
    }
    if(g.c?.restore)g.c.restore();
    index++;
  }
  if(equationViews.length){
    let y=height-16;
    for(const eq of equationViews.slice().reverse()){
      g.text(eq.text,width/2,y,g.ink,13,'center',500);
      y-=22;
    }
  }
  return {panes:visual,scales};
}
