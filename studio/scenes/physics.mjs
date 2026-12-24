const {PI,sin,cos,sqrt,atan2,hypot,abs,min,max}=Math;
const tau=2*PI, rad=PI/180, G=9.81;
const clamp=(v,a=0,b=1)=>min(b,max(a,v));
const fmt=(v,n=2)=>Number(v.toFixed(n)).toString();
const points=(f,n=128)=>Array.from({length:n+1},(_,i)=>f(i/n));
const group='Physics';
function fill(g,polygon,color){
 const c=g.c;c.beginPath();polygon.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 c.closePath();c.fillStyle=color;c.fill();
}
function bead(g,x,y,r,color){
 g.dot(x,y,r+5,color+'29');g.dot(x,y,r+2,g.bg);g.dot(x,y,r,color);
 g.dot(x-.25*r,y-.32*r,r*.32,'#ffffff99');
}
function key(g,x,y,color,label,dash=[]){
 g.line(x,y,x+18,y,color,2.5,dash);g.text(label,x+24,y,color,13,'left',600);
}
export function flightAt({angle,speed},t){
 const vx=speed*cos(angle*rad),u=speed*sin(angle*rad),duration=2*u/G;
 const range=vx*duration,peak=u*u/(2*G);
 return {vx,vy:u*(1-2*t),time:duration*t,range,peak,x:range*t,y:4*peak*t*(1-t)};
}
function flightFrame(g,s){
 const {range,peak}=flightAt(s,0);
 const other=flightAt({...s,angle:90-s.angle},0).peak;
 // Reserve the full velocity vector even at impact. Use the same frame for
 // complementary launches so switching angles keeps both arcs aligned.
 const length=clamp(g.w*.16,62,82);
 const scale=min((g.w-64-length)/range,(g.h-73-length)/max(peak,other));
 const width=range*scale,height=max(peak,other)*scale;
 return {left:(g.w-width-length)/2+20,bottom:(g.h+height-length)/2+24,
         width,height,scale,peak,range,other,length};
}
const flight={
 group,id:'flight',title:'Projectile motion',formula:'R = v₀² sin(2θ) / g',
 intro:'Compare complementary angles on level ground without air drag. Drag across the arcs to follow the solid path with gravity fixed at 9.81 m/s².',
 questions:['Why is the range the same?','What changes at the apex?'],
 params:{angle:['Angle',15,75,1,30,'°'],speed:['Speed',5,60,1,20,'m/s']},
 start:.32,steps:40,duration:9,progress:'Flight',
 metrics(s,t){const p=flightAt(s,t);return {Height:fmt(p.y)+' m',Time:fmt(p.time)+' s',Range:fmt(p.range)+' m'}},
 drag(g,s,t,x){const f=flightFrame(g,s);return {t:clamp((x-f.left)/f.width)}},
 draw(g,s,t){
  const {w,h,line,text,mint,gold,violet,dim,grid}=g;
  const {left:L,bottom:B,width:W,height:H,scale,peak,range,other,length}=flightFrame(g,s);
  const pos=(p,top)=>[L+p*W,B-4*p*(1-p)*top*scale];
  const {vx,vy}=flightAt(s,t),[x,y]=pos(t,peak);
  key(g,12,16,mint,s.angle+'°');
  if(s.angle!==45)key(g,74,16,violet,(90-s.angle)+'°',[5,4]);
  text('vₓ '+fmt(vx,1)+'   vᵧ '+fmt(vy,1)+' m/s',w-10,16,gold,12,'right',600);
  const nx=max(1,Math.floor(W/72)),ny=max(1,Math.floor(H/42));
  for(let i=0;i<=nx;i++){
   const p=i/nx,X=L+p*W;
   line(X,B+5,X,B-H-8,i?grid:dim);
   text(fmt(range*p,1),X-(i===nx?10:0),B+18,dim,12,i===nx?'right':'center');
  }
  for(let i=1;i<=ny;i++){
   const Y=B-H*i/ny;
   line(L-4,Y,L+W,Y,grid);text(fmt(H*i/ny/scale,1),L-8,Y,dim,12,'right');
  }
  line(L-5,B,L+W+6,B,dim,1.2);
  text('Height (m)',L,B-H-24,dim,12,'left');
  text('Distance (m)',L+W/2,B+37,dim,12);
  if(s.angle!==45)g.path(points(p=>pos(p,other)),violet,2,[7,5]);
  fill(g,points(p=>pos(t*p,peak)).concat([[x,B]]),mint+'12');
  g.path(points(p=>pos(p,peak)),mint+'99',2);
  g.path(points(p=>pos(p*t,peak)),mint,3);
  if(y<B-2)line(x,B,x,y,gold+'88',1,[3,4]);
  for(let i=0;i<=10;i++)g.dot(...pos(i/10,peak),i===0||i===10?4:2.2,mint);
  const k=length/s.speed;
  const X=x+vx*k,Y=y-vy*k;
  if(abs(Y-y)>2){line(x,y,X,y,gold,1.6,[4,3]);line(X,y,X,Y,gold,1.6,[4,3]);}
  g.arrow(x,y,X,Y,gold,2.5);
  bead(g,x,y,7,gold);
 }
};
export function pendulumAt({length,angle},t){
 const omega=sqrt(G/length),period=tau/omega;
 return {period,theta:angle*rad*cos(tau*t),speed:-length*omega*angle*rad*sin(tau*t)};
}
const pendulum={
 group,id:'pendulum',title:'Simple pendulum',formula:'T ≈ 2π√(L/g)',
 intro:'A small-angle pendulum swings freely without friction. Drag along the angle trace to scrub one period, then compare masses and lengths.',
 questions:['Does mass affect the period?','Where is speed greatest?'],
 params:{length:['Length',.5,2,.05,1.5,'m'],angle:['Release',2,10,1,10,'°'],mass:['Mass',1,5,1,2,'kg']},
 start:.12,steps:40,duration:8,progress:'Cycle',
 metrics(s,t){const p=pendulumAt(s,t);return {Period:fmt(p.period)+' s',Angle:fmt(p.theta/rad,1)+'°',Speed:fmt(abs(p.speed))+' m/s'}},
 drag(g,s,t,x){return {t:clamp((x-40)/(g.w-70))}},
 draw(g,s,t){
  const {w,h,line,text,dim,grid,mint,violet,gold}=g;
  const r=min(h*.51,w*.69)*s.length/2,cx=w/2,cy=35,base=h*.82,p=pendulumAt(s,t);
  const bob=a=>[cx+r*sin(a),cy+r*cos(a)], [x,y]=bob(p.theta),a=s.angle*rad;
  line(cx-54,cy,cx+54,cy,dim,3);
  for(let j=-4;j<=4;j++)line(cx+j*10,cy-2,cx+j*10+7,cy-10,dim);
  line(cx,cy,cx,cy+r+18,dim,1,[3,5]);
  for(const limit of [-a,a])line(cx,cy,...bob(limit),violet,1,[4,4]);
  g.path(points(q=>bob(a*(2*q-1))),violet,2);
  line(cx,cy,x,y,mint,2.5);
  bead(g,cx,cy,4,dim);bead(g,x,y,8+sqrt(s.mass)*2,gold);
  const edge=cx+r*sin(a)+30;
  line(edge,cy,edge,cy+r,dim);
  for(const top of [cy,cy+r])line(edge-4,top,edge+4,top,dim);
  text(fmt(s.length)+' m',edge+8,cy+r/2,dim,12,'left');
  const amp=h*.105*s.angle/10;
  const graph=q=>[40+(w-70)*q,base-amp*cos(tau*q)];
  line(40,base,w-30,base,dim);
  for(let i=0;i<=4;i++){
   const X=graph(i/4)[0];line(X,base-h*.11,X,base+h*.11,grid);
   text(fmt(p.period*i/4)+' s',X,h-10,dim,11);
  }
  text('θ',19,base,mint,16);g.path(points(graph),mint,2);
  line(graph(t)[0],base,...graph(t),gold,1.5);bead(g,...graph(t),5,gold);
 }
};
export function orbitAt({axis,e},t){
 const M=t*tau;
 let E=M;
 for(let i=0;i<12;i++)E-=(E-e*sin(E)-M)/(1-e*cos(E));
 const r=axis*(1-e*cos(E)),period=axis**1.5;
 return {E,r,x:axis*(cos(E)-e),y:axis*sqrt(1-e*e)*sin(E),period,
         speed:tau*sqrt(2/r-1/axis),time:period*t};
}
function orbitFrame({w,h},{e}){
 const b=sqrt(1-e*e),a=min((h-92)/(2*b),w*.42);
 return {cx:w/2,cy:h/2,a,b};
}
const orbit={
 group,id:'orbit',title:'Kepler’s second law',formula:'ΔA / Δt = constant',
 intro:'Drag the planet around a one-solar-mass star. Compare the two sectors swept in equal times as you change the eccentricity.',
 questions:[s=>s.e===0?'Why is the speed constant?':'Why does the planet speed up?','Are these sectors equal in area?'],
 params:{axis:['Semimajor axis',.5,4,.1,1,'AU'],e:['Eccentricity',0,.8,.01,.55,'']},
 start:.08,steps:48,duration:14,progress:'Orbit',
 metrics(s,t){const p=orbitAt(s,t);return {Distance:fmt(p.r)+' AU',Speed:fmt(p.speed)+' AU/yr',Period:fmt(p.period)+' yr'}},
 drag(g,s,t,x,y){
  const {cx,cy,b}=orbitFrame(g,s);
  const E=atan2((cy-y)/b,x-cx);
  return {t:((E-s.e*sin(E))/tau+1)%1};
 },
 draw(g,s,t){
  const {cx,cy,a,b}=orbitFrame(g,s),{mint,violet,gold,dim,grid,line,text}=g;
  const xy=p=>[cx+a*cos(p.E),cy-a*b*sin(p.E)];
  const point=q=>xy(orbitAt(s,q)),star=[cx+a*s.e,cy];
  line(cx-a-10,cy,cx+a+10,cy,grid,1,[4,5]);line(cx,cy-a*b,cx,cy+a*b,grid,1,[4,5]);
  for(const [start,color] of [[-.05,mint],[.45,violet]]){
   const sector=[star,...points(q=>point(start+.1*q),60),star];
   fill(g,sector,color+'30');g.path(sector,color,1.5);
  }
  g.path(points(q=>xy({E:q*tau}),180),dim,1.6);
  for(let i=0;i<24;i++)g.dot(...point(i/24),2.5,g.ink);
  const planet=point(t);
  line(...star,...planet,gold,1.6,[6,4]);bead(g,...star,9,gold);
  bead(g,...planet,6,g.blue);
  key(g,12,16,violet,s.e===0?'Left sector':'Far sector');
  key(g,g.w-118,16,mint,s.e===0?'Right sector':'Near sector');
  text('Each sector spans '+fmt(orbitAt(s,t).period*.1,3)+' yr',cx,g.h-16,dim,13);
 }
};
export function waveAt({phase,amplitude,wavelength},t,x=0){
 const a=tau*(x/wavelength-t),delta=phase*rad;
 const first=sin(a),second=amplitude*sin(a+delta);
 return {first,second,sum:first+second,peak:hypot(1+amplitude*cos(delta),amplitude*sin(delta))};
}
const wave={
 group,id:'wave',title:'Wave interference',formula:'y = y₁ + y₂',
 intro:'Two right-moving sinusoidal waves have the same frequency and wavelength. Drag horizontally to scrub one cycle and compare their displacements at the dotted guide.',
 questions:['How can the sum vanish?','What if their amplitudes differ?'],
 params:{phase:['Phase offset',0,360,5,120,'°'],amplitude:['Amplitude B',0,2,.1,1,'cm'],wavelength:['Wavelength',1,6,.1,3,'m']},
 start:.16,steps:40,duration:8,progress:'Cycle',
 metrics(s,t){const p=waveAt(s,t,3);return {'A at 3 m':fmt(p.first)+' cm','B at 3 m':fmt(p.second)+' cm',Sum:fmt(p.sum)+' cm'}},
 drag(g,s,t,x){return {t:clamp((x-28)/(g.w-56))}},
 draw(g,s,t){
  const {w,h,line,text,mint,violet,gold,grid,dim}=g;
  const top=h*.32,bottom=h*.724,amp=h*.066,X=q=>28+(w-56)*q;
  key(g,16,17,mint,'A');key(g,80,17,violet,'B',[6,4]);key(g,146,17,gold,'A + B');
  text('cm',w-14,17,dim,12,'right');
  for(let i=0;i<=6;i++){
   const x=X(i/6);
   line(x,38,x,h-32,i===3?dim:grid,1,i===3?[3,4]:[]);
   text(i+' m',x,h-14,dim,12);
  }
  for(const y of [top,bottom])line(X(0),y,X(1),y,dim);
  const row=(key,y)=>points(q=>[X(q),y-amp*waveAt(s,t,6*q)[key]],240);
  const sum=row('sum',bottom);
  fill(g,[[X(0),bottom],...sum,[X(1),bottom]],gold+'16');
  g.path(row('first',top),mint,2.5);g.path(row('second',top),violet,2.5,[6,4]);g.path(sum,gold,3);
  const p=waveAt(s,t,3);
  for(const [v,y,c] of [[p.first,top,mint],[p.second,top,violet],[p.sum,bottom,gold]]){
   line(w/2,y,w/2,y-v*amp,c,2);g.dot(w/2,y-v*amp,4.5,c);
  }
 }
};
export default [flight,pendulum,orbit,wave];
