import {derive as circle} from './models/circle.mjs';
import {derive as flight} from './models/flight.mjs';
import {trace} from './models/search.mjs';
const speed=20,g=9.81;
console.table([30,60].map(angleDeg=>{
  const unit=circle({thetaRad:angleDeg*Math.PI/180,displayUnit:'deg'});
  const input={speed,angleDeg,g,time:0};
  const launch=flight(input);
  const apex=flight({...input,time:launch.apexTime});
  return {angleDeg,verticalSpeed:(speed*unit.y).toFixed(2),apexHeight:apex.y.toFixed(2),flightSeconds:launch.duration.toFixed(2),rangeMetres:launch.range.toFixed(2)};
}));
console.log('Find 13 in [1, 3, 5, 7, 9, 11, 13, 15]');
console.table(trace({values:[1,3,5,7,9,11,13,15],target:13}));
