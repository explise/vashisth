// Models and renderers share a normalized timeline. No wall clock is read here.
import {selectionInfo as resolveSelectionInfo} from '../selection.mjs';
const pi=Math.PI, tau=2*pi, clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const fmt=n=>Math.abs(n)<1e-12?'0':Math.abs(n)<.001?n.toExponential(1):String(+n.toFixed(3));
const samples=(n,point)=>Array.from({length:n+1},(_,i)=>point(i/n));
const group='Mathematics';
function spacing(range,pixels){
 const target=range*60/pixels, unit=10**Math.floor(Math.log10(target));
 return unit*[1,2,5,10].find(k=>unit*k>=target);
}
function plot(g,l,r,b,u){
 const L=42,R=g.w-22,T=42,B=g.h-32;
 const X=x=>L+(x-l)*(R-L)/(r-l), Y=y=>B-(y-b)*(B-T)/(u-b);
 function grid(a,z,span,mark){
   const step=spacing(z-a,span);
   for(let k=Math.ceil((a-1e-9)/step);k*step<=z+1e-9;k++) mark(k*step,k===0?'#506276':g.grid);
 }
 grid(l,r,R-L,(v,c)=>{
   g.line(X(v),T,X(v),B,c);g.text(fmt(v),X(v),B+17,g.dim,12);
 });
 grid(b,u,B-T,(v,c)=>{
   g.line(L,Y(v),R,Y(v),c);g.text(fmt(v),L-8,Y(v),g.dim,12,'right');
 });
 return {X,Y,L,R,T,B,read:px=>l+(px-L)*(r-l)/(R-L),
   clip(fn){
      g.c.save();g.c.beginPath();g.c.rect(L,T,R-L,B-T);g.c.clip();fn();g.c.restore();
   },
   curve(f,color,width=3,dash=[]){
     g.path(samples(Math.ceil(R-L),t=>[X(l+(r-l)*t),Y(f(l+(r-l)*t))]),color,width,dash);
   }};
}
function legend(g,labels){
 let x=14;
 for(const [text,color,dash=[]] of labels){
   g.line(x,19,x+16,19,color,2.5,dash);
   g.text(text,x+22,19,color,13,'left',600);
   x+=38+text.length*7;
 }
}
function pin(g,x,y,color){
 g.dot(x,y,12,color+'22');g.dot(x,y,8,g.bg);g.dot(x,y,5.5,color);
}
const curves={
 square:['x²',x=>x*x,x=>2*x,(x,h)=>2*x+h],
 cube:['x³',x=>x*x*x,x=>3*x*x,(x,h)=>3*x*x+3*x*h+h*h],
 sin:['sin x',Math.sin,Math.cos],
 cos:['cos x',Math.cos,x=>-Math.sin(x)],
 abs:['|x|',Math.abs,x=>x===0?null:Math.sign(x),
     (x,h)=>x*(x+h)>=0?Math.sign(x||h):(Math.abs(x+h)-Math.abs(x))/h]
};
function slope(s,t){
 const [name,f,d,divided]=curves[s.curve], x=s.x,h=s.h*(1-t);
 const m=h===0?null:divided?divided(x,h):d(x+h/2)*Math.sin(h/2)/(h/2);
 return {name,f,x,h,m,a:f(x),b:f(x+h),tangent:d(x)};
}
function slopeView(g,s,t,draw=true){
 const data=slope(s,t), {f,x,h,a,b}=data;
 const trig=s.curve==='sin'||s.curve==='cos';
 const zoom=s.zoom??1;
 const xSpan=Math.max((trig?5:2.7)/zoom,Math.abs(s.h)*.68);
 const middle=clamp(zoom>1?x+s.h/2:0,Math.max(x,x+s.h)-xSpan*.82,Math.min(x,x+s.h)+xSpan*.82);
 const end=f(x+s.h);
 let low=trig?-1.4:Math.min(-.6,a,end),high=trig?1.4:Math.max(2,a,end);
 if(zoom>1){
    const half=Math.max((high-low)/zoom,Math.abs(a-end),.2)*.5;
    const center=(a+end)/2;
    low=center-half;high=center+half;
    // Fit the whole path B travels so its scale stays fixed through playback.
    const left=Math.min(x,x+s.h),right=Math.max(x,x+s.h);
    if(trig){
      const phase=s.curve==='sin'?pi/2:0;
      for(let k=Math.ceil((left-phase)/pi);phase+k*pi<=right;k++){
        const value=f(phase+k*pi);
        low=Math.min(low,value);high=Math.max(high,value);
      }
    }else if(left<=0&&right>=0)low=Math.min(0,low);
 }
 const pad=(high-low)*.18;
 if(!draw)return px=>middle-xSpan+(px-42)*2*xSpan/(g.w-64);
 return {...data,...plot(g,middle-xSpan,middle+xSpan,low-pad,high+pad)};
}
const derivative={
 id:'derivative',group,title:'The derivative',formula:'Δy / h → f′(x)',
 intro:'Drag A or B and watch the slope as B approaches A. For |x|, compare both sides of zero.',
 questions:['Why move B closer?','Does |x| have a slope at zero?'],
 params:{curve:['Curve',Object.keys(curves),'square'],x:['Point A',-3,3,.01,.5,''],h:['Initial gap',-3,3,.01,1.5,''],tangent:['Tangent',['show','hide'],'show'],zoom:['Zoom',.5,4,.25,1,'×']},
 start:0,steps:30,duration:9,progress:'Approach A',
 selectionInfo(s,t,id){return resolveSelectionInfo('derivative',id,s,t)},
 selectionAt(g,s,t,px,py){
   const {X,Y,x,h,a,b}=slopeView(g,s,t);
   const A=[X(x),Y(a)],B=[X(x+h),Y(b)];
   const dA=Math.hypot(px-A[0],py-A[1]),dB=Math.hypot(px-B[0],py-B[1]);
   const hits=[];
   if(dA<=20)hits.push({id:'point-a',d:dA});
   if(h&&dB<=20)hits.push({id:'point-b',d:dB});
   hits.sort((a,b)=>a.d-b.d);
   return hits[0]?.id??null;
 },
 selectionBounds(g,s,t,id){
   const {X,Y,x,h,a,b}=slopeView(g,s,t);
   const A=[X(x),Y(a)],B=[X(x+h),Y(b)];
   if(id==='point-a')return {x:A[0]-15,y:A[1]-15,w:30,h:30};
   if(id==='point-b'&&h)return {x:B[0]-15,y:B[1]-15,w:30,h:30};
   return null;
 },
 metrics(s,t){
   const {h,m,tangent}=slope(s,t);
   return {'Gap h':fmt(h),Secant:m===null?'Undefined':fmt(m),Tangent:tangent===null?'No derivative':fmt(tangent)};
 },
 draw(g,s,t){
   const {name,X,Y,L,R,T,B,clip,curve,read,f,x,h,a,b,m,tangent}=slopeView(g,s,t);
   const p=X(x),q=Y(a),u=X(x+h),v=Y(b);
   const keys=[[name,g.mint],['Secant',g.gold]];
   if(s.tangent==='show')keys.push([tangent===null?'One-sided':'Tangent',g.violet,[5,4]]);
   legend(g,keys);
   clip(()=>{
     if(h){
       g.c.beginPath();g.c.moveTo(p,q);g.c.lineTo(u,q);g.c.lineTo(u,v);
       g.c.fillStyle=g.gold+'16';g.c.fill();
       g.path([[p,q],[u,q],[u,v]],g.gold+'a0',1,[4,4]);
     }
     curve(f,g.mint);
     const ray=(k,color,dash=[])=>g.line(L,Y(a+k*(read(L)-x)),R,Y(a+k*(read(R)-x)),color,2,dash);
     if(tangent!==null&&s.tangent==='show')ray(tangent,g.violet,[7,5]);
     if(m!==null)ray(m,g.gold);
   });
   if(tangent===null&&s.tangent==='show'){
     const distance=Math.min(.8,Math.abs(read(L))*.6,Math.abs(read(R))*.6);
     g.text('−1',X(-distance),Y(distance)-16,g.violet,14);
     g.text('+1',X(distance),Y(distance)-16,g.violet,14);
   }
   if(Math.abs(u-p)>78&&Math.abs(v-q)>28){
     g.text('h',(p+u)/2,q+(v<q?12:-12),g.gold,13);
     g.text('Δy',u+(u>p?16:-16),(v+q)/2,g.gold,13);
   }
   pin(g,p,q,g.gold);
   if(h)pin(g,u,v,g.gold);
   const side=h<0?-1:1;
   const label=(str,px,py)=>{
     const lx=clamp(px,L+14,R-14),ly=clamp(py,T+7,B-6);
     if(h)g.dot(lx,ly,8,g.bg);
     g.text(str,lx,ly,g.ink,14,'center',700);
   };
   label(h?'A':'A = B',p-(h?side*15:0),q+(v>=q?-17:17));
   if(h)label('B',u+side*15,v+(v>=q?17:-17));
 },
 drag(g,s,t,px,py,gesture={}){
   // Crossing the other point must not swap handles or remap pointer coordinates.
   if(!gesture.read){
     gesture.read=slopeView(g,s,t,false);
     const at=gesture.read(px),b=s.x+s.h*(1-t);
     gesture.moveA=Math.abs(at-s.x)<Math.abs(at-b);
     gesture.anchor=gesture.moveA?b:s.x;
   }
   const x=gesture.read(px),round=v=>+clamp(v,-3,3).toFixed(2);
   if(gesture.moveA){
     const a=round(x);return {x:a,h:round(gesture.anchor-a),t:0};
   }
   return {h:round(x-gesture.anchor),t:0};
 }
};
function circleFrame(g){
 const r=Math.min(g.w*.179,(g.h-108)/2),cx=r+29,cy=g.h/2+6;
 return {cx,cy,r,left:cx+r+30,right:g.w-20};
}
const circle={
 id:'circle',group,title:'Unit circle',formula:'(cos θ, sin θ)',
 intro:'Drag the radius or scrub the wave. Its marked point shares the same angle as the radius.',
 questions:['Why is sine positive at 150°?','Show a full turn in radians'],
 params:{wave:['Projection',['sin','cos'],'sin'],units:['Angle',['degrees','radians'],'degrees']},
 start:1/6,steps:24,duration:12,progress:'One turn',
 metrics(s,t){
   return {Angle:s.units==='degrees'?fmt(360*t)+'°':fmt(tau*t)+' rad',Cosine:fmt(Math.cos(tau*t)),Sine:fmt(Math.sin(tau*t))};
 },
 draw(g,s,t){
   const {cx,cy,r,left,right}=circleFrame(g);
   const a=tau*t,px=cx+r*Math.cos(a),py=cy-r*Math.sin(a);
   const X=k=>left+k*(right-left),Y=k=>cy-r*Math[s.wave](k*tau);
   legend(g,[['Radius',g.gold],[s.wave+' θ',g.mint]]);
   for(let k=0;k<=4;k++){
     const x=X(k/4);
     g.line(x,cy-r,x,cy+r,g.grid);
     if(g.w>430||k%2===0)g.text(s.units==='degrees'?90*k+'°':['0','π/2','π','3π/2','2π'][k],x,cy+r+21,g.dim,12);
   }
   for(const sign of [-1,0,1]){
     const y=cy-sign*r;
     g.line(left,y,right,y,sign?g.grid:'#506276');
     g.text(String(sign),left-7,y,g.dim,12,'right');
   }
   g.line(cx-r-8,cy,cx+r+8,cy,g.dim);g.line(cx,cy-r-8,cx,cy+r+8,g.dim);
   for(let k=0;k<24;k++){
     const dx=Math.cos(k*pi/12),dy=Math.sin(k*pi/12);
     g.line(cx+dx*r,cy+dy*r,cx+dx*(r+4),cy+dy*(r+4),g.dim);
   }
   g.path(samples(160,k=>[cx+r*Math.cos(k*tau),cy-r*Math.sin(k*tau)]),g.dim,1.5);
   const arc=samples(60,k=>[cx+r*.32*Math.cos(k*a),cy-r*.32*Math.sin(k*a)]);
   g.path(arc,g.gold,2);
   g.path(samples(220,k=>[X(k),Y(k)]),g.mint+'65',2,[4,5]);
   g.path(samples(220,k=>[X(k*t),Y(k*t)]),g.mint,3);
   if(s.wave==='sin'){
     g.line(px,py,px,cy,g.mint,3);
     g.line(px,py,X(t),Y(t),g.mint,1.5,[5,4]);
   }else{
     g.line(px,py,px,cy,g.dim,1,[4,4]);
     g.line(cx,cy,px,cy,g.mint,3);
     g.path(samples(45,k=>[cx+(px-cx)*Math.cos(k*pi/2),cy-(px-cx)*Math.sin(k*pi/2)]),g.mint,1.5,[5,4]);
     g.line(cx,Y(t),X(t),Y(t),g.mint,1.5,[5,4]);
   }
   g.line(X(t),cy,X(t),Y(t),g.mint,2);
   g.line(cx,cy,px,py,g.gold,2.5);g.dot(cx,cy,4,g.gold);
   pin(g,px,py,g.gold);pin(g,X(t),Y(t),g.mint);
 },
 drag(g,s,t,x,y){
   const {cx,cy,left,right}=circleFrame(g);
   if(x>=left-10)return {t:clamp((x-left)/(right-left))};
   if(Math.hypot(cx-x,cy-y)<5)return {t};
   const turn=Math.atan2(cy-y,x-cx)/tau;
   return {t:turn<0?turn+1:turn===0&&t>.5?1:turn};
 }
};
const integrands={
 square:['x²',x=>x*x,0,1,1/3,-.1,1.15],
 sin:['sin x',Math.sin,0,tau,0,-1.25,1.25],
 linear:['x',x=>x,-1,2,1.5,-1.35,2.35]
};
function sum(s,t){
 const [name,f,a,b,exact,low,high]=integrands[s.curve];
 const n=1+Math.round((s.maxN-1)*t),dx=(b-a)/n;
 const shift={left:0,midpoint:.5,right:1}[s.method];
 const heights=Array.from({length:n},(_,i)=>f(a+(i+shift)*dx));
 return {name,f,a,b,exact,low,high,n,dx,shift,heights,area:dx*heights.reduce((a,b)=>a+b,0)};
}
const integral={
 id:'integral',group,title:'Signed area',formula:'Σ f(xᵢ) Δx → ∫ f(x) dx',
 intro:'Drag across the graph to refine the partition. Each rectangle contributes a signed area, negative below the axis.',
 questions:['Why do the sine areas cancel?','Compare left and right sums'],
 params:{curve:['Curve',Object.keys(integrands),'square'],method:['Sample',['left','midpoint','right'],'left'],maxN:['Final count',4,80,1,32,'']},
 start:5/31,steps:s=>s.maxN-1,duration:12,progress:'Refinement',
 metrics(s,t){
   const {n,area,exact}=sum(s,t);
   return {Rectangles:String(n),'Signed sum':fmt(area),Exact:s.curve==='square'?'⅓':fmt(exact)};
 },
 draw(g,s,t){
   const {name,f,a,b,low,high,n,dx,shift,heights}=sum(s,t);
   const {X,Y,curve}=plot(g,a,b,low,high);
   legend(g,[[name,g.mint],['Positive',g.gold],['Negative',g.violet]]);
   for(let i=0;i<n;i++){
     const y=heights[i],color=y>=0?g.gold:g.violet;
     const p=X(a+i*dx),q=X(a+(i+1)*dx);
     g.rect(p,Math.min(Y(0),Y(y)),q-p,Math.abs(Y(y)-Y(0)),color+'30');
     g.path([[p,Y(0)],[p,Y(y)],[q,Y(y)],[q,Y(0)]],color+'af',1);
   }
   curve(f,g.mint);
   heights.forEach((y,i)=>g.dot(X(a+(i+shift)*dx),Y(y),Math.min(4,(X(a+dx)-X(a))*.28),y>=0?g.gold:g.violet));
   g.text('['+a+', '+(s.curve==='sin'?'2π':b)+']',g.w-10,19,g.dim,12,'right');
 },
 drag(g,s,t,x){return {t:clamp((x-42)/(g.w-64))}}
};
function decay(s,t){
 const factor=1-s.rate*s.dt,time=t*s.count*s.dt,step=Math.min(s.count,Math.floor(t*s.count+1e-9));
 return {factor,step,time,exact:Math.exp(-s.rate*time),estimate:factor**step*(1-(t*s.count-step)*s.rate*s.dt)};
}
const euler={
 id:'euler',group,title:'Euler’s method',formula:'y′ = −ky,  y(0) = 1',
 intro:'Drag along time to compare exponential decay with Euler steps. Between nodes, the gold line follows the previous slope.',
 questions:['Why can Euler steps grow?','Show a stable step size'],
 params:{rate:['Decay k',1,4,.25,4,'s⁻¹'],dt:['Step Δt',.05,.7,.05,.3,'s'],count:['Steps',4,12,1,8,'']},
 start:.375,steps:s=>s.count,duration:9,progress:'Elapsed time',
 metrics(s,t){
   const {time,exact,estimate}=decay(s,t);
   return {Time:fmt(time)+' s',Exact:fmt(exact),Euler:fmt(estimate)};
 },
 draw(g,s,t){
   const {time,exact,estimate,factor,step}=decay(s,t),end=s.count*s.dt;
   const nodes=Array.from({length:s.count+1},(_,i)=>factor**i);
   const lo=Math.min(0,...nodes),hi=Math.max(...nodes),margin=.13*(hi-lo);
   const {X,Y,curve}=plot(g,0,end,lo-margin,hi+margin);
   legend(g,[['Exact',g.mint],['Euler',g.gold]]);
   const stability=Math.abs(Math.abs(factor)-1)<1e-10?'Boundary':Math.abs(factor)<1?'Decay':'Growth';
   g.text(stability+'  ·  × '+fmt(factor),g.w-12,19,g.dim,13,'right');
   curve(x=>Math.exp(-s.rate*x),g.mint);
   const points=nodes.map((y,i)=>[X(i*s.dt),Y(y)]);
   g.path(points,g.gold+'78',1.7,[5,4]);
   g.path([...points.slice(0,step+1),[X(time),Y(estimate)]],g.gold,2.5);
   points.forEach(([x,y],i)=>g.dot(x,y,3.5,i<=step?g.gold:g.dim));
   g.line(X(time),Y(exact),X(time),Y(estimate),g.violet,2,[4,3]);
   pin(g,X(time),Y(exact),g.mint);pin(g,X(time),Y(estimate),g.gold);
 },
 drag(g,s,t,x){return {t:clamp((x-42)/(g.w-64))}}
};
export default [derivative,circle,integral,euler];
