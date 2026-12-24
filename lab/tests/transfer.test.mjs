import test from 'node:test';
import assert from 'node:assert/strict';
import {derive as circle} from '../models/circle.mjs';
import {derive as flight} from '../models/flight.mjs';
import {trace} from '../models/search.mjs';

test('same launch speed and angle connect the circle to the velocity arrow',()=>{
  for(let angleDeg=1;angleDeg<=89;angleDeg++){
    const unit=circle({thetaRad:angleDeg*Math.PI/180,displayUnit:'deg'});
    const input={speed:20,angleDeg,g:9.81,time:0};
    const initial=flight(input);
    const apex=flight({...input,time:initial.apexTime});
    assert.ok(Math.abs(initial.vy-20*unit.y)<1e-9);
    assert.ok(Math.abs(apex.vx-20*unit.x)<1e-9);
    assert.equal(apex.vy,0);
    assert.equal(apex.ay,-9.81);
  }
});

test('search agrees with linear membership at every permitted input size',()=>{
  for(let n=0;n<=64;n++){
    const values=Array.from({length:n},(_,i)=>Math.floor(i/2)*2);
    for(let target=-1;target<=65;target++){
      const steps=trace({values,target});
      const end=steps.at(-1);
      assert.equal(end.status,values.includes(target)?'found':'missing');
      if(end.status==='found')assert.equal(values[end.mid],target);
      assert.ok(steps.length<=Math.ceil(Math.log2(n+1))+1);
    }
  }
});
