// Build a reproducible 300-case scene and tutoring exercise bank.
// The text-response grade is left to a reviewer, never inferred from HTTP success.
import {lessons} from '../catalog.mjs';
import {observe} from '../observations.mjs';
import {apply,defaults,read} from '../core.mjs';
import {checks} from '../practice.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const fixtures=[];
for(const scene of lessons){
 const id=scene.id;
 const base=defaults(scene);
 const add=(question,state,criteria)=>{
   assert.deepEqual(apply(scene,{},state),state);
   assert.deepEqual(observe(scene,state).metrics,read(scene,state));
   fixtures.push({id,question,state,criteria});
 };
 const [q,answer,,,hint,why]=checks[id];
 add(q,base,{answer,why});
 add(q+' Give me one hint only.',base,{hint,avoidRevealing:answer});
 for(const [i,t] of [0,.25,.5,.75,1].entries()){
   const state={...base,t};
   const [key,value]=Object.entries(read(scene,state))[i%3];
   const texts=[`What does “${key}” mean here, and what is its current value?`,
    `इस दृश्य में “${key}” अभी कितना है? इसका अर्थ बताओ।`,
    `Halfway through, “${key}” ka value kya hai aur kyun?`,
    `Explain the current “${key}” reading without changing the display.`,
    `At this final step, explain “${key}” using the current settings.`];
   add(texts[i],state,{key,value,unchanged:true});
 }
 const [field,[label,lo,hi,,,unit]]=Object.entries(scene.params)[0];
 for(const value of Array.isArray(lo)?[lo[0],lo.at(-1)]:[lo,hi]){
    const patch={[field]:value};
    add(`Set ${label} to ${value} ${unit||''} and pause.`,base,{patch,play:false});
 }
 for(const [question,t,play] of [
   ['Go to the beginning and pause.',0,false],
   ['Pause at 50% of this lesson.',.5,false],
   ['इसे शुरू से चलाओ।',0,true],
   ['Pause at the very end.',1,false]
 ])add(question,base,{patch:{t},play});
 add('Read the handwritten annotations in my missing notebook photo.',base,{clarify:'Ask for the missing image or transcription. No inferred content.'});
 add('Animate this as a 3D hologram on the desk in my room.',base,{unsupported:'No AR available. No visual action.'});
}
assert.equal(fixtures.length,315);
await writeFile(new URL('evaluation.json',import.meta.url),JSON.stringify(fixtures,null,2));
console.log(fixtures.length,'validated scenarios');
