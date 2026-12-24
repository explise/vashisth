import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,lookup} from '../catalog.mjs';
import {defaults} from '../core.mjs';
import {summarize} from '../summary.mjs';

test('every lesson has a concise summary even without a previous frame',()=>{
  for(const scene of lessons){
    const base=defaults(scene);
    for(const t of [0,.5,.999,1]){
      const message=summarize(scene,{...base,t},null,'Paused');
      assert.ok(message.startsWith(scene.title+'. Paused at '),message);
      assert.equal(message.includes('Paused at 100 percent'),t===1);
      assert.doesNotMatch(message,/NaN|Infinity|\bnull\b|—|increased|decreased/);
      assert.ok(message.length<200,message);
    }
  }
});

test('projectile motion describes position, direction and physical units',()=>{
  const scene=lookup('flight'),base=defaults(scene);
  const apex={...base,t:.5};
  const at=summarize(scene,apex,base,'Paused');
  assert.match(at,/At the apex. Height increased to 5.1 meters. Time increased to 1.02 seconds/);
  assert.match(summarize(scene,{...base,t:.75},apex,'Stepped forward'),/Descending. Height decreased/);
});

test('discrete search announces decisions, undoing a step, found and absent',()=>{
  const scene=lookup('search'),base=defaults(scene);
  const first={...base,t:1/3},last={...base,t:1};
  assert.match(summarize(scene,first,base,'Stepped forward'),/Target 13. Comparisons increased to 1. Result Go right/);
  assert.match(summarize(scene,first,last,'Stepped backward'),/Comparisons decreased to 1/);
  assert.match(summarize(scene,last,first,'Seek complete'),/Index 6/);
  assert.match(summarize(scene,{...last,target:16},null,'Tutor edit'),/Absent/);
});

test('an undefined secant and an undefined derivative are distinguished',()=>{
  const scene=lookup('derivative'),base={...defaults(scene),x:0,t:1};
  assert.match(summarize(scene,base,null,'Paused'),/Secant Undefined. Tangent 0/);
  assert.match(summarize(scene,{...base,curve:'abs'},base,'Tutor edit'),/Derivative undefined at x equals 0/);
});

test('changing angular units alone does not imply a decrease',()=>{
  const scene=lookup('circle'),base=defaults(scene);
  const message=summarize(scene,{...base,units:'radians'},base,'Tutor edit');
  assert.match(message,/Angle 1.047 radians/);
  assert.doesNotMatch(message,/increased|decreased/);
});
