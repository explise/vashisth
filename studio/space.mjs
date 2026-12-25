// Orthographic projection of the same samples used in the diagram and readouts.
import {flightAt,pendulumAt} from './scenes/physics.mjs';
import {reactions} from './scenes/engineering.mjs';
export const spatial=['flight','pendulum','beam'];
export function projector(w,h,degrees){
 const a=degrees*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
 const scale=Math.min(w/11.6,(h-48)/7);
 return (x,y,z=0)=>[w/2+scale*(x*ca-z*sa),h/2+scale*(1.65+.36*(x*sa+z*ca)-.933*y)];
}
export function renderSpace(g,id,s,t,degrees){
 const {c,w,h}=g,P=projector(w,h,degrees);
 const unit=Math.min(w/11.6,(h-48)/7);
 function segment(a,b,color=g.grid,width=1,dash=[]){g.line(...P(...a),...P(...b),color,width,dash)}
 function block(x,y,z,dx,dy,dz,tone){
   const point=(i,j,k)=>P(x+i*dx,y+j*dy,z+k*dz);
   const face=(pts,color)=>{
     c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));
     c.closePath();c.fillStyle=color;c.fill();c.strokeStyle=g.bg;c.lineWidth=.8;c.stroke();
   };
   const side=degrees<0?0:1;
   face([point(side,0,0),point(side,1,0),point(side,1,1),point(side,0,1)],tone+'77');
   face([point(0,0,1),point(0,1,1),point(1,1,1),point(1,0,1)],tone+'bd');
   face([point(0,1,0),point(1,1,0),point(1,1,1),point(0,1,1)],tone);
 }
 function ball(x,y,r){
   const [a,b]=P(x,y);
   const paint=c.createRadialGradient(a-.32*r,b-.42*r,0,a,b,r);
   paint.addColorStop(0,g.ink);paint.addColorStop(.42,g.gold);paint.addColorStop(1,'#a04b19');
   g.dot(a,b,r,paint);
 }
 const trail=fn=>Array.from({length:81},(_,i)=>fn(i/80));
 for(let i=-5;i<=5;i++)segment([i,0,-2],[i,0,2]);
 for(let i=-2;i<=2;i++)segment([-5,0,i],[5,0,i],i?g.grid:g.dim);
 if(id==='flight'){
   const sample=flightAt(s,t),other={...s,angle:90-s.angle};
   const scale=Math.min(8.6/sample.range,3.8/Math.max(sample.peak,flightAt(other,0).peak));
   const pos=(params,u)=>{const f=flightAt(params,u);return [(f.x-sample.range/2)*scale,f.y*scale]};
   for(const [params,color,dash] of [[other,g.violet,[5,5]],[s,g.mint,[]]])
     g.path(trail(u=>P(...pos(params,u))),color,2,dash);
   const [x,y]=pos(s,t);
   segment([x,0],[x,y],g.dim,1,[3,4]);g.dot(...P(x,0),4,g.dim);
   ball(x,y,Math.max(7,unit*.18));
   g.text(s.angle+'° launch',12,15,g.mint,13,'left',600);
   g.text((90-s.angle)+'° comparison',w-12,15,g.violet,13,'right');
 }else if(id==='pendulum'){
   const length=1.9*s.length;
   const point=u=>{const {theta}=pendulumAt(s,u);return [length*Math.sin(theta),4.12-length*Math.cos(theta)]};
   for(const x of [-1.8,1.8])block(x-.08,0,-.08,.16,4.1,.16,g.blue);
   block(-2,4.1,-.16,4,.19,.32,g.blue);
   g.path(trail(u=>P(...point(u))),g.mint,2,[4,3]);
   segment([0,4.1],[0,0],g.dim,1,[3,4]);
   const p=point(t);segment([0,4.12],p,g.ink,2);
   ball(...p,unit*.22*Math.cbrt(s.mass));g.dot(...P(0,4.12),4,g.gold);
   g.text(s.length+' m string · '+s.mass+' kg bob',12,15,g.mint,13,'left');
 }else if(id==='beam'){
   const r=reactions(s,t),width=4+s.span/3,x=width*(t-.5);
   for(const j of [-1,1])block(j*width/2-.3,0,-.46,.6,1.04,.92,g.blue);
   block(-width/2-.36,1.04,-.36,width+.72,.4,.72,g.mint);
   const high=2.1+1.7*s.load/30;
   g.arrow(...P(x,high),...P(x,1.46),g.gold,3);
   g.text(s.load+' kN',...P(x,high+.42),g.gold,13);
   for(const [j,force] of [[-1,r.left],[1,r.right]]){
     if(force>0)g.arrow(...P(j*width/2,-.45-force/30,.64),...P(j*width/2,1,.64),g.violet,2);
   }
   g.text('Span '+s.span+' m · load at '+Number(r.position.toFixed(2))+' m',12,15,g.mint,13,'left');
 }
}
