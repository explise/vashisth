// Drive the schematic, chart and readouts from the same physical sample.
import {poseAt,rockerRate,geometricLimit,rockerRateCurve,FOURBAR_DEFAULTS} from '../fourbar.mjs';
import {fittedViewport,renderPrimitives,describePrimitives} from '../primitives.mjs';
import {MODEL_REGISTRY} from '../adapters.mjs';
import {selectionInfo as resolveSelectionInfo} from '../selection.mjs';
const group='Engineering'
const fmt=(v,n=3)=>Number(v.toFixed(n)).toString()
const clamp=v=>Math.max(0,Math.min(1,v))
const edges=w=>[w<460?45:68,w-(w<460?29:54)]
function scrub({w},s,t,x){
  const [l,r]=edges(w)
  return {t:clamp((x-l)/(r-l))}
}
function cursor(g,x,y){
  g.dot(x,y,12,g.gold+'25')
  g.dot(x,y,7,g.bg)
  g.dot(x,y,5,g.gold)
}
function chart(g,t,{sample,limit,axis,title,ticks,reference,refText,full=false}){
  const {w,h,dim,ink,mint,grid,gold,violet,line,text,path}=g
  const [l,r]=edges(w), top=h*.51, bottom=h-30
  const X=u=>l+(r-l)*u, Y=v=>bottom-(bottom-top)*v/limit
  text(title,l,top-21,ink,13,'left',600)
  text(axis,r,top-21,dim,12,'right')
  for(let i=0;i<=2;i++){
    const y=Y(i*limit/2)
    line(l,y,r,y,i===0?dim:grid)
    text(fmt(i*limit/2,2),l-9,y,dim,11,'right')
  }
  for(const [u,label] of ticks){
    line(X(u),top,X(u),bottom,grid)
    text(label,X(u),bottom+16,dim,11)
  }
  if(reference!==undefined){
    const y=Y(reference)
    line(l,y,r,y,violet,1.5,[5,5])
    if(refText)text(refText,r,y-10,violet,11,'right')
  }
  const N=Math.max(220,Math.ceil((r-l)/2)), trace=[]
  for(let i=0;i<=N;i++) trace.push([X(i/N),Y(sample(i/N))])
  const x=X(t),y=Y(sample(t))
  if(full)path(trace,mint,2.6)
  else path(trace,dim,1.5,[4,4])
  if(!full&&t>0)path([...trace.slice(0,Math.ceil(t*N)),[x,y]],mint,2.6)
  line(x,top,x,bottom,gold,1,[3,4])
  cursor(g,x,y)
}

export function charging({resistance,capacitance,voltage},t){
  const tau=resistance*capacitance/1000 // kΩ × µF → s
  const time=5*tau*t
  return {tau,time,volts:-voltage*Math.expm1(-5*t),mA:voltage/resistance*Math.exp(-5*t)}
}
const rc={
  id:'rc',group,title:'Charging a capacitor',formula:'Vc = Vs (1 − exp(−t/RC))',
  intro:'An ideal DC step charges an empty capacitor. Drag the trace through five time constants and compare the seconds scale as you change R or C.',
  questions:['When does the capacitor reach 90%?','Why is current largest at the start?'],
  params:{resistance:['Resistance',1,10,.5,2,'kΩ'],capacitance:['Capacitance',20,200,10,100,'µF'],voltage:['Source',1,12,1,5,'V']},
  start:.2,steps:50,duration:10,progress:'Charging',drag:scrub,
  metrics(s,t){
    const a=charging(s,t)
    return {'Time':fmt(a.time,4)+' s','Capacitor':fmt(a.volts)+' V','Current':fmt(a.mA,4)+' mA'}
  },
  draw(g,s,t){
    const {w,h,line,path,dot,text,mint,dim,gold,violet,bg}=g
    const a=charging(s,t), mid=w/2, span=Math.min(w*.30,235)
    const L=mid-span,R=mid+span,T=h*.128,B=h*.334,Y=(T+B)/2
    // An ideal source, resistor and parallel capacitor plates.
    path([[L,Y-15],[L,T],[mid-36,T]],dim,2)
    path([[mid+36,T],[R,T],[R,Y-6]],dim,2)
    path([[R,Y+6],[R,B],[L,B],[L,Y+15]],dim,2)
    const coil=[[mid-36,T]]
    for(let i=0;i<9;i++)coil.push([mid-32+8*i,T+(i%2?7:-7)])
    path([...coil,[mid+36,T]],gold,2)
    text(s.resistance+' kΩ',mid,T-19,gold,12)
    dot(L,Y,16,violet);dot(L,Y,14,bg)
    text('+',L,Y-6,violet,13);text('−',L,Y+7,violet,13)
    text(s.voltage+' V',L-21,Y,violet,12,'right')
    for(const d of [-1,1]){
      const y=Y+d*6
      line(R-22,y,R+22,y,mint,3)
      for(let i=-2;i<=2;i++){
        const x=R+i*9
        if(!i)continue
        const length=3*a.volts/s.voltage
        line(x-length,y+d*7,x+length,y+d*7,mint,1.5)
        if(d<0)line(x,y+d*7-length,x,y+d*7+length,mint,1.5)
      }
    }
    text(s.capacitance+' µF',R-30,Y,mint,12,'right')
    const reach=9+Math.min(57,span-55)*Math.exp(-5*t)
    g.arrow(L+8,T,L+8+reach,T,gold,2)
    text('τ = '+fmt(a.tau)+' s',mid,B+15,dim,12)
    chart(g,t,{sample:u=>charging(s,u).volts,limit:s.voltage,title:'Capacitor voltage (V)',axis:'Time (s)',
      ticks:Array.from({length:6},(_,i)=>[i/5,fmt(i*a.tau)])})
  }
}

export function reactions({span,load},t){
  const position=span*t,left=load*(1-t),right=load*t
  return {position,left,right,peak:left*position}
}
const beam={
  id:'beam',group,title:'Moving load on a beam',formula:'Mₘₐₓ = P a (L − a) / L',
  intro:'Drag the point load along a simply supported beam. Each position is a static equilibrium with beam weight neglected.',
  questions:['Where is the maximum bending moment?','What happens directly over a support?'],
  params:{span:['Span',2,12,.5,6,'m'],load:['Point load',1,30,1,12,'kN']},
  start:1/3,steps:60,duration:12,progress:'Load position',drag:scrub,
  metrics(s,t){
    const a=reactions(s,t)
    return {'Left reaction':fmt(a.left,2)+' kN','Right reaction':fmt(a.right,2)+' kN','Peak moment':fmt(a.peak,2)+' kN·m'}
  },
  draw(g,s,t){
    const {w,h,text,line,path,rect,arrow,mint,dim,gold,violet,dot}=g
    const [l,r]=edges(w),x=l+t*(r-l),y=h*.231,top=h*.115
    const {left,right}=reactions(s,t)
    rect(l-7,y-5,r-l+14,10,'#39526a',2)
    line(l-7,y-5,r+7,y-5,g.ink,2)
    for(const a of [l,r]){
      path([[a,y+5],[a-11,y+20],[a+11,y+20],[a,y+5]],dim,1.5)
      if(a===r)for(const dx of [-6,6])dot(a+dx,y+24,3,dim)
      line(a-15,y+29,a+15,y+29,dim)
    }
    line(x,y+6,x,h*.51-34,gold,1,[3,4])
    arrow(x,top,x,y-8,gold,2.8)
    text(s.load+' kN',Math.max(34,Math.min(w-34,x)),top-16,gold,13,'center',600)
    for(const [a,force,d] of [[l,left,1],[r,right,-1]]){
      const ax=a-d*19
      if(force>0)arrow(ax,y+17+h*.095*force/s.load,ax,y+7,violet,2)
      text(fmt(force,1)+' kN',a+16*d,y+22,violet,12,d>0?'left':'right')
    }
    chart(g,t,{full:true,limit:s.load*s.span/4,title:'Bending moment (kN·m)',axis:'Span (m)',
      sample:u=>s.span*(u<t?left*u:right*(1-u)),
      ticks:[0,.25,.5,.75,1].map(u=>[u,fmt(s.span*u)])})
    // Both sides describe the same equilibrium, including when the load is stationary.
    const yPeak=h-30-(h-30-h*.51)*4*t*(1-t)
    path([[l,h-30],[x,yPeak],[r,h-30]],mint,2.5)
    cursor(g,x,yPeak)
  }
}

export function response({damping,natural},t){
  const ratio=2.5*t
  const magnification=1/Math.hypot(1-ratio*ratio,2*damping*ratio)
  const phase=Math.atan2(2*damping*ratio,1-ratio*ratio)*180/Math.PI
  const peak=damping>=Math.SQRT1_2?0:Math.sqrt(Math.max(0,1-2*damping*damping))
  return {ratio,magnification,phase,frequency:ratio*natural,peak}
}
const vibration={
  id:'vibration',group,title:'Forced vibration',formula:'M = 1 / √((1 − r²)² + (2ζr)²)',
  intro:'Sweep a harmonic force across a linear mass–spring–damper. The shaded travel shows steady-state amplitude at each frequency, relative to the static deflection.',
  questions:['Does the peak occur at the natural frequency?','When does the resonance peak disappear?'],
  params:{damping:['Damping ratio',.05,1,.05,.2,''],natural:['Natural frequency',1,20,1,5,'Hz']},
  start:.36,steps:100,duration:14,progress:'Frequency sweep',drag:scrub,
  metrics(s,t){
    const a=response(s,t)
    return {'Drive':fmt(a.frequency,2)+' Hz','Magnification':fmt(a.magnification)+'×','Phase lag':fmt(a.phase,1)+'°'}
  },
  compareCurve(g,s,baseParams){
    const {w,h}=g,[l,r]=edges(w),top=h*.51,bottom=h-30;
    const probe=response(s,0);
    const capacity=Math.ceil(response(s,probe.peak/2.5).magnification*1.1);
    const X=u=>l+(r-l)*u,Y=v=>bottom-(bottom-top)*v/capacity;
    const segments=[];let current=[];
    for(let i=0;i<=80;i++){
      const u=i/80;
      const freq=2.5*s.natural*u;
      const tBase=freq/(2.5*baseParams.natural);
      if(tBase<0||tBase>1){if(current.length>=2)segments.push(current);current=[];continue;}
      current.push([X(u),Y(response(baseParams,tBase).magnification)]);
    }
    if(current.length>=2)segments.push(current);
    return segments;
  },
  draw(g,s,t){
    const {w,h,text,line,path,rect,mint,dim,gold,violet}=g
    const a=response(s,t),capacity=Math.ceil(response(s,a.peak/2.5).magnification*1.1)
    // The peak at the minimum damping (ζ = 0.05) is just over 10×.
    // Reserve 11× for travel so only the chart rescales between sweeps.
    const staticDeflection=Math.min(w*.30,230)/11
    const center=w*.55,y=h*.214,wall=w*.093,arm=staticDeflection*a.magnification
    const end=center+arm-19
    line(wall,y-29,wall,y+29,dim,3)
    for(let i=-24;i<=24;i+=8)line(wall,y+i,wall-7,y+i+6,dim)
    rect(center-arm,y-19,arm*2,38,mint+'28',4)
    line(center,y-28,center,y+28,dim,1,[3,3])
    line(center-arm,y-19,center-arm,y+19,mint,1.5)
    const coil=[[wall,y-10]]
    for(let i=0;i<15;i++)coil.push([wall+(end-wall)*(i+1)/16,y-10+(i%2?6:-6)])
    path([...coil,[end,y-10]],gold,1.8)
    const joint=wall+(end-wall)*.45
    line(wall,y+12,joint-10,y+12,violet,2)
    path([[joint+10,y+5],[joint-10,y+5],[joint-10,y+19],[joint+10,y+19]],violet,2)
    line(joint,y+7,joint,y+17,violet,2)
    line(joint,y+12,end,y+12,violet,2)
    rect(end,y-20,38,40,mint,5)
    text('m',end+19,y,g.bg,15,'center',700)
    line(center-arm,y-32,center+arm,y-32,mint,1.5)
    for(const x of [center-arm,center+arm])line(x,y-36,x,y-28,mint,1.5)
    text('Peak-to-peak travel',center,y-45,mint,12)
    text('r = '+fmt(a.ratio,2)+'     ζ = '+fmt(s.damping,2),center,y+34,dim,12)
    chart(g,t,{sample:u=>response(s,u).magnification,limit:capacity,title:'Magnification (auto scale)',axis:'Drive (Hz)',
      ticks:Array.from({length:6},(_,i)=>[i/5,fmt(i*s.natural/2)])})
  }
}

// Unity negative feedback around K/[s(s+2)]. Exact response from rest.
export function feedback({gain},t){
  const time=8*t,d=Math.sqrt(Math.abs(gain-1)),u=d*time
  const residual=gain===1?1+time:gain<1?Math.cosh(u)+Math.sinh(u)/d:Math.cos(u)+Math.sin(u)/d
  const error=Math.exp(-time)*residual
  return {time,error,value:1-error,overshoot:gain>1?100*Math.exp(-Math.PI/d):0}
}
function fourbarAt(s,t){
  const lim=geometricLimit(s);
  const requested=clamp(t);
  const effective=lim.fullTurn?requested:Math.min(requested,lim.limitT);
  const angleDeg=effective*360;
  const pose=poseAt(s,angleDeg);
  const rate=pose.feasible&&!pose.limit?rockerRate(s,angleDeg,FOURBAR_DEFAULTS.crankRateRadPerSec):null;
  return {lim,requested,effective,angleDeg,pose,rate,stopped:!lim.fullTurn&&requested>lim.limitT+1e-9};
}
const fourbar={
  id:'fourbar',group,title:'Four-bar linkage',formula:'|O₄ − A(θ)| ≤ b + c',
  intro:'A planar crank–coupler–rocker linkage with fixed pivots. Lengthen the crank to find the geometric reach limit; the rocker rate plot is bound to the same crank angle.',
  questions:['Why does the rocker stop?','What changes if the crank shortens?'],
  params:{
    ground:['Ground',60,100,5,80,'mm'],
    crank:['Crank',10,60,1,10,'mm'],
    coupler:['Coupler',35,70,5,55,'mm'],
    rocker:['Rocker',35,60,5,45,'mm']
  },
  start:.08,steps:60,duration:12,progress:'Crank angle',
  limitT(s){const lim=geometricLimit(s);return lim.fullTurn?null:lim.limitT;},
  metrics(s,t){
    const a=fourbarAt(s,t);
    const rocker=a.pose.feasible?fmt(a.pose.rockerAngle*180/Math.PI,1)+'°':'Unavailable';
    return {'Crank angle':fmt(a.angleDeg,1)+'°',Rocker:rocker,'Rocker rate':a.rate===null?'At limit':fmt(a.rate,3)+' rad/s'};
  },
  drag(g,s,t,x){return {t:clamp((x-40)/(g.w-80))}},
  draw(g,s,t){
    const {w,h,text,line,dot,path,rect,arrow,ink,dim,mint,gold,violet,grid}=g;
    const a=fourbarAt(s,t);
    const wide=w>=560;
    const diagramW=wide?w*.48:w;
    const diagramH=wide?h:h*.52;
    const plotX=wide?w*.5:0, plotY=wide?0:h*.53, plotW=wide?w*.49:w, plotH=wide?h:h*.47;
    // Diagram through shared primitives.
    const maxLen=Math.max(s.crank,s.coupler,s.rocker)+8;
    // Keep a fixed symmetric frame so points move smoothly.
    const spanY=Math.max(s.crank,s.rocker,s.coupler*.6,20);
    const fixed={xmin:-Math.max(s.crank,12)-4,xmax:s.ground+Math.max(s.crank,12)+4,ymin:-spanY-8,ymax:spanY+8};
    const vp=fittedViewport({bounds:fixed,width:diagramW-8,height:diagramH-34,padding:24});
    const elements=MODEL_REGISTRY.fourbar.diagram({...s,crankAngleDeg:a.angleDeg});
    renderPrimitives(g,elements,vp);
    text('Physical crank rate '+FOURBAR_DEFAULTS.crankRateRadPerSec+' rad/s · playback is separate',diagramW/2,18,dim,11);
    if(a.stopped||a.pose.limit){
      text('Geometric limit at '+fmt(a.angleDeg,1)+'°',diagramW/2,diagramH-14,gold,12);
    }else{
      text('Rocker '+fmt(a.pose.rockerAngle*180/Math.PI,1)+'°',diagramW/2,diagramH-14,dim,12);
    }
    // Synchronized rocker angular velocity curve; null at the 90° limiting fixture.
    const endAngle=a.lim.fullTurn?360:a.lim.limitAngleDeg;
    const plotEnd=Math.max(.5,endAngle);
    const curve=rockerRateCurve(s,{limitDeg:endAngle,samples:120});
    const finite=curve.points.map(p=>p.value).filter(Number.isFinite);
    const maxRate=Math.max(.25,...finite.map(Math.abs)) * 1.12;
    const plotBounds={xmin:0,xmax:plotEnd,ymin:-maxRate,ymax:maxRate};
    const pvp=fittedViewport({bounds:plotBounds,width:plotW-8,height:plotH-30,padding:38});
    if(wide){g.c?.save?.();g.c?.translate?.(plotX,plotY);}
    else if(g.c?.save){g.c.save();g.c.translate(plotX,plotY);}
    // Map plot points manually through pvp; renderPrimitives uses viewport coordinates.
    const plotElements=[
      {id:'rocker-axes',kind:'axes',x:{min:0,max:plotEnd,label:'Crank angle',unit:'°'},y:{min:-maxRate,max:maxRate,label:'Rocker rate',unit:'rad/s'}},
      ...curve.segments.map((seg,i)=>({id:'rocker-seg-'+(i+1),kind:'path',points:seg.map(p=>[p.thetaDeg,p.value]),color:mint,width:2.3,unit:'rad/s'})),
      {id:'rocker-limit',kind:'segment',from:[endAngle,-maxRate],to:[endAngle,maxRate],color:violet,width:1.2,dash:[4,4],unit:'°'}
    ];
    if(a.rate!==null&&a.pose.feasible&&a.angleDeg<=endAngle+1e-9){
      plotElements.push({id:'rocker-current',kind:'joint',at:[a.angleDeg,a.rate],r:4.5,color:gold,unit:'rad/s'});
      plotElements.push({id:'rocker-cursor',kind:'segment',from:[a.angleDeg,-maxRate],to:[a.angleDeg,a.rate],color:gold,width:1,dash:[4,4],unit:'rad/s'});
    }
    renderPrimitives(g,plotElements,pvp);
    if(a.lim.fullTurn)text('Rocker rate (rad/s) · full turn',plotW/2,16,ink,12,'center',600);
    else text('Rocker rate (rad/s) · limit at '+fmt(endAngle,1)+'°',plotW/2,16,ink,12,'center',600);
    if(a.rate===null)text('Undefined at limit — no finite rate',plotW/2,plotH-12,gold,12);
    else text('Signed rate '+fmt(a.rate,3)+' rad/s at '+fmt(a.angleDeg,1)+'°',plotW/2,plotH-12,dim,12);
    if(g.c?.restore)g.c.restore();
  }
};
const control={
  id:'control',group,title:'Feedback step response',formula:'T(s) = K / (s² + 2s + K)',
  intro:'Apply a unit step from rest with unity negative feedback. Change the gain or drag through time to see how much the output overshoots the target.',
  questions:['Which gain gives critical damping?','Why is the error sometimes negative?'],
  params:{gain:['Loop gain',.25,16,.25,5,'']},
  start:.18,steps:80,duration:10,progress:'Step response',drag:scrub,
  selectionInfo(s,t,id){return resolveSelectionInfo('control',id,s,t)},
  selectionAt(g,s,t,px,py){
    const {w,h}=g,y=h*.18,L=w*.18,R=w*.81,C=w*.51,half=Math.min(w*.18,108);
    const hits=[];
    if(px>=C-half&&px<=C+half&&py>=y-26&&py<=y+26)hits.push({id:'gain',d:Math.hypot(px-C,py-y)});
    const ex=(L+C-half)/2;
    if(px>=L+13&&px<=C-half&&py>=y-25&&py<=y+6)hits.push({id:'error',d:Math.abs(px-ex)+Math.abs(py-(y-10))});
    if((px>=w*.834-58&&px<=w*.834+18&&py>=y-32&&py<=y-4)||Math.hypot(px-R,py-y)<=18)
      hits.push({id:'output',d:Math.min(Math.hypot(px-w*.834,py-(y-18)),Math.hypot(px-R,py-y))});
    hits.sort((a,b)=>a.d-b.d);
    return hits[0]?.id??null;
  },
  selectionBounds(g,s,t,id){
    const {w,h}=g,y=h*.18,L=w*.18,R=w*.81,C=w*.51,half=Math.min(w*.18,108);
    if(id==='gain')return {x:C-half,y:y-26,w:half*2,h:52};
    if(id==='error'){const ex=(L+C-half)/2;return {x:ex-52,y:y-27,w:104,h:38};}
    if(id==='output')return {x:w*.834-54,y:y-34,w:80,h:46};
    return null;
  },
  compareCurve(g,s,baseParams){
    const {w,h}=g,[l,r]=edges(w),top=h*.51,bottom=h-30;
    const X=u=>l+(r-l)*u,Y=v=>bottom-(bottom-top)*v/2;
    return [Array.from({length:81},(_,i)=>{const u=i/80;return [X(u),Y(feedback(baseParams,u).value)]})] ;
  },
  metrics(s,t){
    const a=feedback(s,t)
    return {'Output':fmt(a.value,4),'Error':fmt(a.error,4),'Overshoot':fmt(a.overshoot,2)+'%'}
  },
  draw(g,s,t){
    const {w,h,text,line,arrow,rect,dot,dim,mint,violet,gold,grid}=g
    const y=h*.18,L=w*.18,R=w*.81,C=w*.51,half=Math.min(w*.18,108),returnY=h*.352
    const a=feedback(s,t)
    arrow(w*.048,y,L-13,y,violet,2)
    text('1',w*.086,y-17,violet,13)
    dot(L,y,13,dim);dot(L,y,11,g.bg);text('Σ',L,y,g.ink,14)
    text('−',L-15,y+21,mint,15)
    arrow(L+13,y,C-half,y,gold,2)
    text('Error',(L+C-half)/2,y-17,gold,12)
    rect(C-half,y-24,2*half,48,grid,6)
    text('K = '+fmt(s.gain),C,y-11,g.ink,13)
    line(C-half+14,y,C+half-14,y,dim)
    text('s (s + 2)',C,y+11,g.ink,13)
    arrow(C+half,y,w*.95,y,mint,2)
    text('y = '+fmt(a.value,3),w*.834,y-18,mint,13)
    dot(R,y,4,mint)
    line(R,y,R,returnY,mint,1.7)
    line(R,returnY,L,returnY,mint,1.7)
    arrow(L,returnY,L,y+13,mint,1.7)
    if(h>315)text('Unity feedback',C,returnY-11,dim,11)
    chart(g,t,{sample:u=>feedback(s,u).value,limit:2,title:'Output',axis:'Time (s)',reference:1,refText:'Target',
      ticks:[0,2,4,6,8].map(v=>[v/8,v])})
  }
}
export default [rc,beam,vibration,control,fourbar]
