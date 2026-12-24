import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
import {requestData,teach} from '../tutor.mjs';

const flight={id:'flight',revision:2,state:defaults(lookup('flight')),question:'',history:[],playback:{speed:1,playing:false}};

test('#38 tutor clarifies ambiguous speed then applies exactly one quantity',async()=>{
  let modelCalls=0;
  const ambiguous=await teach({...flight,question:'double the speed'},async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(modelCalls,0);
  assert.equal(ambiguous.mode,'clarify');assert.equal(ambiguous.command,null);
  assert.match(ambiguous.reply,/launch speed.*playback rate/i);
  assert.equal(ambiguous.clarification.kind,'clarify-speed');
  assert.equal(ambiguous.clarification.options.length,3);
  const launch=await teach({...flight,question:'launch speed',clarification:ambiguous.clarification},
    async()=>({mode:'answer'}),async c=>c);
  assert.equal(launch.mode,'simulate');
  assert.equal(launch.command.id,'flight');
  assert.equal(launch.command.state.speed,40);
  assert.equal(launch.command.state.angle,flight.state.angle);
  assert.equal(launch.command.speed,undefined);
  assert.equal(launch.clarification,null);
  const playback=await teach({...flight,question:'playback rate',clarification:ambiguous.clarification},
    async()=>({mode:'answer'}),async c=>c);
  assert.equal(playback.command.speed,2);
  assert.equal(playback.command.state.speed,flight.state.speed);
  const cancel=await teach({...flight,question:'cancel',clarification:ambiguous.clarification},async()=>({mode:'answer'}));
  assert.equal(cancel.command,null);assert.match(cancel.reply,/Cancelled/);
  const stale=await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'launch speed',clarification:ambiguous.clarification},
    async(_,input)=>input.task?{reply:'General answer'}:{mode:'answer'});
  assert.equal(stale.command,null);assert.match(stale.reply,/General answer/);
});

test('#38 explicit launch speed and playback rate skip the clarification question',async()=>{
  for(const [question,assertion] of [
    ['launch at 30 m/s',r=>{assert.equal(r.command.state.speed,30);assert.equal(r.command.play,false);}],
    ['play at 2×',r=>{assert.equal(r.command.speed,2);assert.equal(r.command.state.t,flight.state.t);}]
  ]){
    let plannerCalls=0;
    const result=await teach({...flight,question},async(_,input)=>{
      if(!input.task){plannerCalls++;return {mode:'answer'};}
      return {reply:'Applied.'};
    },async c=>c);
    assert.equal(plannerCalls,0,question);
    assert.match(result.reply,/Applied|set to/);
    assertion(result);
  }
});

test('#69 tutor attaches a whitelisted active attempt to the teacher context once',async()=>{
  const attempt={lessonId:'rc',question:'How far has an initially empty capacitor charged after one time constant?',chosen:'37%',hintStage:0};
  const data=requestData({...flight,id:'rc',state:defaults(lookup('rc')),question:'Why was my answer wrong?',attempt,
    frame:{session:'123e4567-e89b-12d3-a456-426614174000',seq:1,revision:2,event:'ask',id:'rc',state:defaults(lookup('rc')),speed:1,playing:false}});
  assert.deepEqual(data.attempt,attempt);
  let teacherInput=null;
  await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'Why was my answer wrong?',attempt},
    async(_,input)=>{if(input.task)teacherInput=input;else return {mode:'answer'};return {reply:'Because 37% is the missing fraction.'};});
  assert.ok(teacherInput.activeAttempt);
  assert.match(teacherInput.activeAttempt,/chosen option "37%"/);
  assert.doesNotMatch(teacherInput.activeAttempt,/63%|correct answer/);
  assert.equal((teacherInput.activeAttempt.match(/chosen option/g)??[]).length,1);
  assert.throws(()=>requestData({...flight,question:'q',attempt:{...attempt,extra:'x'}}));
  let irrelevant=null;
  await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'What is the time constant of 2 kΩ and 100 µF?',attempt},
    async(_,input)=>{if(input.task)irrelevant=input;else return {mode:'answer'};return {reply:'0.2 s'};});
  assert.equal(irrelevant.activeAttempt,undefined);
});

test('#49 tutor filters an injected answer at hint stages and reveals on explicit explain',async()=>{
  const data={...flight,id:'rc',state:defaults(lookup('rc'))};
  const draft='The answer is 63% (0.632). The capacitor charges quickly.';
  const hint=await teach({...data,question:'Give me a hint about the capacitor charging question.'},
    async(_,input)=>input.task?{reply:draft}:{mode:'answer'});
  assert.doesNotMatch(hint.reply,/63%|0\.632/);
  assert.match(hint.reply,/exp\(−t\/RC\)/);
  const stronger=await teach({...data,question:'Give me a stronger hint about the capacitor.'},
    async(_,input)=>input.task?{reply:draft}:{mode:'answer'});
  assert.doesNotMatch(stronger.reply,/63%|0\.632/);
  assert.match(stronger.reply,/1 − exp/);
  const explain=await teach({...data,question:'Explain the capacitor charging value.'},
    async(_,input)=>input.task?{reply:draft}:{mode:'answer'});
  assert.match(explain.reply,/63%/);
});
