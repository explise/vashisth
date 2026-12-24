import {flightAt} from './scenes/physics.mjs';
import {charging,response,reactions} from './scenes/engineering.mjs';
import {insertion} from './scenes/computing.mjs';
import {trace} from '../lab/models/search.mjs';
import {controls,read} from './core.mjs';

// Only calculated observations enter the explanation prompt. Include units even at t=0.
export function observe(scene,state){
 const {s,t}=controls(scene,state);
 const values=Object.fromEntries(Object.entries(s).map(([key,value])=>{
   const [label,,,,,unit]=scene.params[key];
   return [label,unit?value+' '+unit:value];
 }));
 const details={
   rc:()=>{
     const {tau}=charging(s,t);
     return {resistanceOhms:s.resistance*1000,capacitanceFarads:s.capacitance/1e6,tauSeconds:tau,secondsTo90percent:tau*Math.log(10)};
   },
   derivative:()=>({xA:s.x,xB:s.x+s.h*(1-t),actualGap:s.h*(1-t)}),
   beam:()=>({loadPositionMetres:reactions(s,t).position}),
   vibration:()=>({frequencyRatio:response(s,t).ratio,peakFrequencyRatio:response(s,t).peak}),
   flight:()=>{
     const {peak,duration,vx,vy}=flightAt(s,t);
     return {phase:t===.5?'at apex':t===0?'launch':t===1?'landing':t<.5?'ascending':'descending',
      peakMetres:peak,flightSeconds:duration,elapsedSeconds:t*duration,apexSeconds:duration/2,
      velocityMetresPerSecond:[vx,vy],otherAngleDegrees:90-s.angle};
   },
   integral:()=>({domain:{square:[0,1],sin:[0,2*Math.PI],linear:[-1,2]}[s.curve]}),
   euler:()=>({multiplier:1-s.rate*s.dt}),
   search:()=>{
     const values=[1,3,5,7,9,11,13,15];
     return {values,comparisons:trace({values,target:s.target}).map(r=>r.mid===null?'missing':values[r.mid])};
   },
   sort:()=>({initial:insertion(s)[0].cards.map(c=>c.v)}),
   melt:()=>({latentHeatKJperKg:334,specificHeatKJperKgK:4.18}),
   bayes:()=>scene.derive(s,t)
 };
 return {name:scene.title,assumptions:scene.intro,formula:scene.formula,values,
   progress:scene.progress,progressFraction:t,metrics:read(scene,state),derived:details[scene.id]?.()||{}};
}
