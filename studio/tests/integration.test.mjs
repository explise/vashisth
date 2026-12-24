import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,lookup} from '../catalog.mjs';
import {action,apply,defaults,read,count} from '../core.mjs';
import {requestData,teach} from '../tutor.mjs';
import {checks} from '../practice.mjs';
const current={id:'flight',revision:7,state:defaults(lookup('flight')),question:'What does this mean?',history:[]};
const command={mode:'simulate',scene:'derivative',patch:{curve:'abs',x:0,t:0},play:false};
test('a cusp shows no fabricated tangent',()=>{
 const next=action(lessons,current,command);
 assert.equal(read(lookup(next.id),next.state).Tangent,'No derivative');
});
test('server discards malformed commands and their unsupported claims in full',async()=>{
 for(const fault of [
   {patch:{curve:'abs',x:7,h:1},play:true},
   {patch:{curve:'sin',x:8}},
   {patch:{zoom:400},play:true},
   {patch:{curve:'exp',h:1}},
   {scene:'missing'},{reply:'Already showing a fake visual'},{mode:'answer'},{play:'yes'}
 ]){
   const result=await teach(current,async(_,input)=>input.task?{reply:'No such visual available.'}:{...command,...fault});
   assert.equal(result.mode,'unsupported');assert.equal(result.command,null);
   assert.equal(result.revision,7);
 }
});
test('unrelated explanations never receive graph metadata or mutate the display',async()=>{
 const result=await teach(current,async(_,input)=>{
   if(!input.task&&!input.draft)return {mode:'answer'};
   assert.equal(input.lesson,undefined);
   return {reply:'General explanation',command};
 });
 assert.equal(result.command,null);
});
test('client state cannot invent measurements',()=>{
 for(const fault of [{revision:NaN},{question:{}},{history:[1]},{state:{...current.state,range:500}},{state:{angle:7}},{id:'__proto__'}])
   assert.throws(()=>requestData({...current,...fault}));
});
test('all lessons use the same transaction model under 1000 deterministic edits',()=>{
 assert.equal(new Set(lessons.map(s=>s.id)).size,20);
 for(const lesson of lessons){
   assert.ok(checks[lesson.id]?.length===6);
   const base=defaults(lesson);
   for(let n=0;n<50;n++){
     const patch={t:n/49};
     for(const [key,[,lo,hi,step]] of Object.entries(lesson.params)){
       patch[key]=Array.isArray(lo)?lo[n%lo.length]:+(lo+Math.round(n*(hi-lo)/step/49)*step).toFixed(8);
     }
     const state=apply(lesson,base,patch);
     assert.ok(count(lesson,state)>0);
     const result=read(lesson,state);
     assert.equal(Object.keys(result).length,3);
     assert.doesNotMatch(JSON.stringify(result),/NaN|Infinity|:null/);
     assert.throws(()=>apply(lesson,state,{...patch,wrong:1}));
     assert.deepEqual(base,defaults(lesson));
   }
 }
});
test('inspecting a charging circuit transmits SI equivalents and time constant',async()=>{
 const data={...current,id:'rc',state:defaults(lookup('rc'))};
 await teach(data,async(_,input)=>{
   if(!input.task)return {mode:'inspect'};
   assert.equal(input.lesson.values.Resistance,'2 kΩ');
   assert.equal(input.lesson.derived.resistanceOhms,2000);
   assert.equal(input.lesson.derived.tauSeconds,.2);
   return {reply:'RC'};
 });
});
import {classification} from '../metrics.mjs';
test('computed classification metrics use all four cells',()=>{
 const v=classification({total:1000,positives:10,truePositives:8,falsePositives:32});
 assert.deepEqual([v.accuracyPct,v.precisionPct,v.recallPct],[96.6,20,80]);
 for(let i=1;i<=100;i++){
   const out=classification({total:200,positives:100,truePositives:i,falsePositives:100-i});
   assert.equal(out.accuracyPct,i);
 }
 assert.equal(classification({total:20,positives:0,truePositives:0,falsePositives:0}).precisionPct,null);
 assert.throws(()=>classification({total:10,positives:9,truePositives:8,falsePositives:2}));
});
import {explicitCounts} from '../metrics.mjs';
test('direct count statements work with different populations and numbers',()=>{
 const counts=explicitCounts('A classifier finds 70 of 95 actual positives in 3,000 samples with 9 false alarms.');
 assert.equal(classification(counts).correct,2966);
 assert.equal(explicitCounts('A classifier finds 30% of cases with 9 false alarms.'),null);
});
test('count statements with written numbers',()=>{
 const counts=explicitCounts('Of 2,000 items, 22 are positive. A classifier detects twelve with 3 false alarms.');
 assert.equal(classification(counts).correct,1987);
});
