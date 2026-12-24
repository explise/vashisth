import {test} from 'node:test';
import assert from 'node:assert/strict';
import {problems,grade} from '../transfer.mjs';
import {lookup} from '../catalog.mjs';

const tangent=(curve,x)=>Number(lookup('derivative').metrics({curve,x,h:1},1).Tangent);
const expected={
 flight:[20**2/9.81,10/9.81],
 derivative:[tangent('square',2),tangent('cube',2)],
 search:[12,3]
};
for(const [id,answers] of Object.entries(expected)){
 test(id+' has two verified transfer problems and a single scored retry',()=>{
   const tasks=problems[id];
   assert.equal(tasks.length,2);
   assert.notEqual(tasks[0].question,tasks[1].question);
   for(const [i,p] of tasks.entries()){
     assert.ok(Math.abs(p.answer-answers[i])<1e-9);
     const right=answers[i].toFixed(2);
     assert.equal(grade(p,right),'independent');
     assert.equal(grade(p,'0'),'hint');
     assert.equal(grade(p,right,'hint'),'assisted');
     assert.equal(grade(p,'0','hint'),'missed');
     assert.equal(grade(p,right,'missed'),'missed');
     assert.equal(grade(p,'0','independent'),'independent');
     assert.equal(grade(p,right,'assisted'),'assisted');
   }
 });
}
test('invalid input consumes no attempts and decimal commas are accepted',()=>{
 for(const value of ['',' ','e4','Infinity','1.2.3','40 m']){
   assert.equal(grade(problems.flight[0],value,'hint'),null);
 }
 assert.equal(grade(problems.flight[0],'40,77'),'independent');
 assert.equal(grade(problems.search[1],'3.001'),'hint');
});
