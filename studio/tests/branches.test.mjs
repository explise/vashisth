import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teach} from '../tutor.mjs';
import {lookup} from '../catalog.mjs';
import {defaults} from '../core.mjs';

const ambiguous='In ((A,B),C), I rotate the A–B branch. Is B now closer to C?';
const rooted='In a rooted phylogenetic tree '+ambiguous.slice(3);
const fail=()=>assert.fail('Unexpected planner call or graph edit');
for(const id of ['derivative','flight','search']){
 test('tree topology stays separate from '+id,async()=>{
   const data={revision:5,id,state:defaults(lookup(id)),history:[]};
   const initial=structuredClone(data);
   const clarify=await teach({...data,question:ambiguous},fail,fail);
   assert.equal(clarify.mode,'clarify');
   assert.equal(clarify.command,null);
   assert.match(clarify.reply,/phylogenetic tree.*\?$/);
   for(const request of [{question:rooted},{question:'A phylogenetic tree',history:[{question:ambiguous,reply:clarify.reply}]}]){
     const result=await teach({...data,...request},fail,fail);
     assert.equal(result.mode,'answer');
     assert.equal(result.command,null);
     assert.match(result.reply,/A and B still share a more recent common ancestor/);
     assert.doesNotMatch(result.reply,/\d|graph|angle|derivative/);
   }
   assert.deepEqual(data,initial);
 });
}
test('a genuine point B request reaches the graph editor',async()=>{
 const data={id:'derivative',state:defaults(lookup('derivative')),revision:3,history:[],question:'Move point B to a gap of 1'};
 const result=await teach(data,async(_,input)=>input.task?{reply:'The gap is one.'}:
   {mode:'simulate',scene:'derivative',patch:{h:1,t:0},play:false});
 assert.equal(result.command.state.h,1);
});
