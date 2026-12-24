import test from 'node:test';
import assert from 'node:assert/strict';
import scenes,{flightAt,pendulumAt,orbitAt,waveAt} from '../scenes/physics.mjs';
const [flight,pendulum,orbit,wave]=scenes;
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' differs from '+y);
const G=9.81,pi=Math.PI,base={speed:20,angle:30};
for(const angle of [15,30,45,60,75]){
 const s={...base,angle},start=flightAt(s,0),apex=flightAt(s,.5),land=flightAt(s,1);
 test('flight '+angle+'° launch components',()=>{
  near(Math.hypot(start.vx,start.vy),20);
  near(Math.atan2(start.vy,start.vx)*180/pi,angle);
 });
 test('flight '+angle+'° apex conserves energy',()=>{
  near(apex.vy,0);near(apex.vx**2+2*G*apex.y,400);near(apex.time*2,land.time);
 });
 test('flight '+angle+'° landing and equal range',()=>{
  near(land.y,0);near(land.vy,-start.vy);
  near(land.x,400*Math.sin(2*angle*pi/180)/G);
  near(land.x,flightAt({...base,angle:90-angle},1).x);
 });
}
for(const length of [.5,.75,1,1.5,2]){
 const s={length,mass:1,angle:10},p=t=>pendulumAt(s,t);
 test('pendulum '+length+' m period and mass independence',()=>{
  near(p(0).period**2,4*pi*pi*length/G);
  near(p(0).period,pendulumAt({...s,mass:5},0).period);
 });
 test('pendulum '+length+' m turning points',()=>{
  near(p(0).theta,pi/18);near(p(.5).theta,-pi/18);
  near(p(.5).speed,0);near(p(1).theta,p(0).theta);
 });
 test('pendulum '+length+' m equilibrium crossing',()=>{
  near(p(.25).theta,0);near(p(.25).speed,-pi/18*Math.sqrt(G*length));
  near(p(.75).speed,-p(.25).speed);
 });
}
for(const e of [0,.1,.45,.65,.8]){
 const s={axis:2,e},p=t=>orbitAt(s,t);
 test('orbit e='+e+' apsides and closure',()=>{
  near(p(0).r,2*(1-e));near(p(.5).r,2*(1+e));near(p(1).x,p(0).x);near(p(1).y,0);
 });
 test('orbit e='+e+' equal area in equal time',()=>{
  const area=t=>(p(t).E-e*Math.sin(p(t).E))*2*Math.sqrt(1-e*e);
  near(area(.1)-area(0),area(.6)-area(.5));
  near(area(.1),.4*pi*Math.sqrt(1-e*e));
 });
 test('orbit e='+e+' angular momentum and period',()=>{
  near(p(0).speed*p(0).r,p(.5).speed*p(.5).r);near(p(.3).period**2,8);
  near(Math.hypot(p(.3).x,p(.3).y),p(.3).r);
 });
}
for(const [phase,expected] of [[0,2],[90,Math.SQRT2],[120,1],[180,0],[360,2]]){
 const s={amplitude:1,wavelength:3,phase},p=(t,x)=>waveAt(s,t,x);
 test('wave '+phase+'° resultant amplitude',()=>{
  near(p(0,0).peak,expected);
  near(Math.hypot(p(0,0).sum,p(.25,0).sum),expected);
 });
 test('wave '+phase+'° travels right one quarter wavelength',()=>{
  near(p(.25,.75).sum,p(0,0).sum);near(p(.3,4).sum,p(.3,1).sum);
 });
 test('wave '+phase+'° single wave limit',()=>{
  const sample=waveAt({...s,amplitude:0},.25,0);
  near(sample.peak,1);near(sample.sum,-1);near(sample.second,0);
 });
}
for(const scene of [flight,pendulum,orbit,wave]){
 const s=Object.fromEntries(Object.entries(scene.params).map(([k,v])=>[k,v[4]]));
 test(scene.id+' safe drag and finite metrics at canvas boundaries',()=>{
  for(const [w,h] of [[320,270],[1400,680]]){
   for(const x of [0,w/2,w]){
    const {t}=scene.drag({w,h},s,.32,x,h/2);
    assert.ok(t>=0&&t<=1);
    assert.equal(Object.keys(scene.metrics(s,t)).length,3);
    for(const value of Object.values(scene.metrics(s,t)))assert.ok(Number.isFinite(parseFloat(value)));
   }
  }
 });
}

function render(scene,s,t,w,h){
 const noop=()=>{},labels=[],arrows=[];
 scene.draw({w,h,c:{beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop,fill:noop},
  path:noop,dot:noop,line:noop,text:label=>labels.push(label),arrow:(...args)=>arrows.push(args)
 },s,t);
 return {labels,arrows};
}
test('flight arrow keeps one velocity scale through impact on phone and desktop',()=>{
 for(const [w,h] of [[320,270],[375,321],[926,462]]){
  for(const angle of [15,30,45,60,75]){
   const s={...base,angle};
   let scale;
   for(const t of [0,.5,.9,.95,.975,1]){
    const {arrows}=render(flight,s,t,w,h);
    assert.equal(arrows.length,1);
    const [[x,y,X,Y]]=arrows,{vx,vy}=flightAt(s,t);
    scale??=(X-x)/vx;
    assert.ok(X-x>10 && X<w && Y>0 && Y<h);
    near(X-x,vx*scale);near(y-Y,vy*scale);
   }
  }
 }
});
test('orbit switches sector labels and speed question when passing through e=0',()=>{
 for(const e of [.55,0,.01]){
  const s={axis:1,e};
  const {labels}=render(orbit,s,.08,375,321);
  assert.deepEqual(labels.slice(0,2),e===0?['Left sector','Right sector']:['Far sector','Near sector']);
  assert.match(orbit.questions[0](s),e===0?/speed constant/:/speed up/);
 }
});
