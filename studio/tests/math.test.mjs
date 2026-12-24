import test from 'node:test';
import assert from 'node:assert/strict';
import scenes from '../scenes/math.mjs';
const [D,C,I,E]=scenes;
function equal(actual,expected){
 if(typeof expected==='number')assert.ok(Math.abs(Number(actual)-expected)<.00051,actual+' ≠ '+expected);
 else assert.equal(actual,expected);
}
for(const [curve,x,h,t,m,d] of [
 ['square',.5,1.5,0,2.5,1],['square',-2,2,.5,-3,-4],['square',0,-2,1,'Undefined',0],
 ['cube',2,-2,.5,7,12],['cube',-1,2,0,1,3],['cube',-3,-3,0,63,27],
 ['sin',0,Math.PI/2,0,2/Math.PI,1],['cos',0,Math.PI,0,-2/Math.PI,0],
 ['sin',0,.001,.99999,1,1],['cos',0,1,1,'Undefined',0],
 ['abs',0,2,.25,1,'No derivative'],['abs',0,-1,.5,-1,'No derivative'],
 ['abs',0,0,1,'Undefined','No derivative'],['abs',-1,2,0,0,-1],['abs',2,-2,0,1,1]
]){
 test('Derivative '+curve+' at '+x+' with gap '+h+' progress '+t,()=>{
   const a=D.metrics({curve,x,h},t);equal(a.Secant,m);equal(a.Tangent,d);equal(a['Gap h'],h*(1-t));
 });
}
const q=Math.sqrt(.5),r=Math.sqrt(.75);
for(const [degrees,x,y] of [[0,1,0],[30,r,.5],[45,q,q],[60,.5,r],[90,0,1],[120,-.5,r],[135,-q,q],[150,-r,.5],[180,-1,0],[210,-r,-.5],[225,-q,-q],[240,-.5,-r],[270,0,-1],[315,q,-q],[360,1,0]]){
 test('Circle signed projections '+degrees+'°',()=>{
   const a=C.metrics({units:'degrees'},degrees/360);
   equal(a.Angle,degrees+'°');equal(a.Cosine,x);equal(a.Sine,y);
 });
}
for(const [curve,method,n,sum,exact] of [
 ['square','left',1,0,'⅓'],['square','right',1,1,'⅓'],['square','midpoint',1,.25,'⅓'],
 ['square','left',2,.125,'⅓'],['square','right',2,.625,'⅓'],['square','midpoint',2,.3125,'⅓'],
 ['square','left',4,.21875,'⅓'],['square','right',4,.46875,'⅓'],['square','midpoint',4,.328125,'⅓'],
 ['linear','left',3,0,1.5],['linear','right',3,3,1.5],['linear','midpoint',1,1.5,1.5],
 ['sin','left',5,0,0],['sin','right',6,0,0],['sin','midpoint',80,0,0]
]){
 test('Integral '+curve+' '+method+' with '+n+' rectangles',()=>{
   const a=I.metrics({curve,method,maxN:80},(n-1)/79);
   equal(a.Rectangles,n);equal(a['Signed sum'],sum);equal(a.Exact,exact);
 });
}
for(const [rate,dt,node,expected] of [
 [4,.6,0,1],[4,.6,.5,-.2],[4,.6,1,-1.4],[4,.6,2,1.96],[4,.6,3,-2.744],
 [4,.5,1,-1],[4,.5,2,1],[4,.5,8,1],[4,.25,1,0],[4,.25,8,0],
 [2,.25,2,.25],[1,.1,2,.81],[1,.1,3,.729],[3,.5,3,-.125],[1,.5,8,1/256]
]){
 test('Euler k='+rate+' dt='+dt+' node '+node,()=>{
   const a=E.metrics({rate,dt,count:8},node/8);
   equal(a.Euler,expected);equal(a.Exact,Math.exp(-rate*dt*node));
 });
}
