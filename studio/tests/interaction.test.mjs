import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
import {requestData,teach} from '../tutor.mjs';
import {SELECTABLES,validateSelection,parseSelectionQuestion,selectionInfo,formatSelection} from '../selection.mjs';
import {createBaseline,compareReadout,formatReadoutRows,parseCompareCommand,formatComparisonReply} from '../compare.mjs';

const controlState={gain:5,t:.25};
const controlData={id:'control',revision:4,state:controlState,history:[],question:'',playback:{speed:1,playing:false}};

test('#35 selectable metadata resolves control and derivative values without changing state',()=>{
  assert.deepEqual(Object.keys(SELECTABLES.control),['gain','error','output']);
  assert.deepEqual(Object.keys(SELECTABLES.derivative),['point-a','point-b']);
  const gain=selectionInfo('control','gain',controlState,.25);
  assert.equal(gain.label,'Gain K');assert.equal(gain.value,5);assert.equal(gain.editable,'gain');
  const err=selectionInfo('control','error',controlState,.25);
  assert.ok(Math.abs(err.value-(-.1397))<.001);assert.equal(err.readOnly,true);
  const out=selectionInfo('control','output',controlState,.25);
  assert.ok(Math.abs(out.value-1.1397)<.001);
  const before=JSON.stringify(controlState);
  const plan=parseSelectionQuestion('Set this to 1',{lessonId:'control',state:controlState,t:.25,selection:{id:'gain',lessonId:'control',revision:4},revision:4});
  assert.equal(plan.status,'plan');assert.deepEqual(plan.plan,{mode:'simulate',scene:'control',patch:{gain:1},play:false});
  assert.equal(JSON.stringify(controlState),before);
  const inspect=parseSelectionQuestion('What does this do?',{lessonId:'control',state:controlState,t:.25,selection:{id:'gain',lessonId:'control',revision:4},revision:4});
  assert.equal(inspect.status,'inspect');assert.match(inspect.reply,/Gain K = 5/);assert.match(inspect.reply,/editable/);
  const pa=selectionInfo('derivative','point-a',{x:.5,h:1.5,t:0},0);
  assert.equal(pa.value,.5);assert.equal(pa.editable,'x');
  const pb=selectionInfo('derivative','point-b',{x:.5,h:1.5,t:.5},.5);
  assert.equal(pb.value,1.25);
});

test('#47 selection validation rejects missing, stale, unknown, read-only and invalid-unit edits without mutation',()=>{
  const good={id:'gain',lessonId:'control',revision:4};
  assert.equal(validateSelection(good,'control',4).ok,true);
  for(const [sel,reason] of [
    [null,'missing'],[[],'missing'],
    [{id:'invented',lessonId:'control',revision:4},'unknown-object'],
    [{id:'gain',lessonId:'derivative',revision:4},'lesson-mismatch'],
    [{id:'gain',lessonId:'control',revision:3},'stale-revision']
  ]){
    const checked=validateSelection(sel,'control',4);
    assert.equal(checked.ok,false);assert.equal(checked.reason,reason);
  }
  const parse=(question,selection=good,extra={})=>parseSelectionQuestion(question,{lessonId:'control',state:{gain:5,t:.25},t:.25,selection,revision:4,...extra});
  assert.equal(parse('Set this to 1').status,'plan');
  const readOnly=parse('Set this to 1',{id:'error',lessonId:'control',revision:4});
  assert.equal(readOnly.status,'clarify');assert.match(readOnly.reply,/read-only/);assert.equal(readOnly.plan,undefined);
  const badUnit=parse('Set this to 1 kg',good);
  assert.equal(badUnit.status,'clarify');assert.match(badUnit.reply,/unitless/);assert.equal(badUnit.plan,undefined);
  const outOfRange=parse('Set this to 99',good);
  assert.equal(outOfRange.status,'clarify');assert.equal(outOfRange.plan,undefined);
  const badStep=parse('Set this to 1.1',good);
  assert.equal(badStep.status,'clarify');assert.match(badStep.reply,/increments/);assert.equal(badStep.plan,undefined);
  const stale=parse('Set this to 1',{...good,revision:2});
  assert.equal(stale.status,'clarify');assert.match(stale.reply,/stale/);assert.equal(stale.plan,undefined);
  const missing=parse('Set this to 1',null);
  assert.equal(missing.status,'clarify');assert.match(missing.reply,/Select a component/);
  const invented=parse('Set this to 1',{id:'invented',lessonId:'control',revision:4});
  assert.equal(invented.status,'clarify');assert.equal(invented.plan,undefined);
  // requestData rejects invented object IDs instead of trusting client metadata.
  const requestBase={...controlData,question:'Set this to 1'};
  assert.throws(()=>requestData({...requestBase,selection:{id:'invented',lessonId:'control',revision:4}}));
  assert.throws(()=>requestData({...requestBase,selection:{id:'gain',lessonId:'control',revision:-1}}));
  assert.equal(requestData({...requestBase,selection:good}).selection.id,'gain');
});

test('#47 tutor applies selected edits once, preserves progress and Undo restores the previous state',async()=>{
  let modelCalls=0,confirmed=null;
  const data={...controlData,question:'Set this to 1',selection:{id:'gain',lessonId:'control',revision:4}};
  const result=await teach(data,async()=>{modelCalls++;return {mode:'answer'};},async command=>{confirmed=command;return {...command,playing:false};});
  assert.equal(modelCalls,0);
  assert.equal(result.mode,'simulate');
  assert.equal(result.command.id,'control');
  assert.equal(result.command.state.gain,1);
  assert.equal(result.command.state.t,.25);
  assert.equal(result.command.play,false);
  assert.ok(confirmed);
  assert.match(result.reply,/Set Gain K to 1/);
  const derived=await teach({...controlData,question:'Set this to 1',selection:{id:'error',lessonId:'control',revision:4}},
    async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(derived.command,null);assert.equal(derived.mode,'clarify');assert.equal(modelCalls,0);
  const stale=await teach({...controlData,revision:5,question:'Set this to 1',selection:{id:'gain',lessonId:'control',revision:4}},
    async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(stale.command,null);assert.match(stale.reply,/stale/);assert.equal(modelCalls,0);
  const inspect=await teach({...controlData,question:'What does this do?',selection:{id:'gain',lessonId:'control',revision:4}},
    async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(inspect.mode,'inspect');assert.equal(inspect.command,null);assert.match(inspect.reply,/Gain K = 5/);assert.equal(modelCalls,0);
});

test('#36 pinned baseline compares control at the same physical time with signed differences',()=>{
  const baseline=createBaseline('control',{gain:5,t:.25});
  assert.deepEqual(baseline.params,{gain:5});
  const readout=compareReadout('control',{gain:1,t:.25},baseline,.25);
  assert.equal(readout.input.value,2);
  assert.equal(readout.input.unit,'s');
  const rows=Object.fromEntries(formatReadoutRows(readout).map(r=>[r.id,r]));
  assert.equal(rows.output.reference,1.1397);
  assert.equal(rows.output.live,.594);
  assert.equal(rows.output.difference,-.5457);
  assert.equal(rows.error.reference,-.1397);
  assert.equal(rows.error.live,.406);
  assert.equal(rows.error.difference,.5457);
  // Move time: paired samples remain at the same seconds.
  const later=compareReadout('control',{gain:1,t:.5},baseline,.5);
  assert.equal(later.input.value,4);
  assert.equal(later.rows[0].reference,compareReadout('control',{gain:5,t:.5},baseline,.5).rows[0].reference);
  // Vibration pairs at the same drive frequency in Hz and flags outside baseline domain.
  const vibBase=createBaseline('vibration',{damping:.2,natural:5,t:.3});
  const vib=compareReadout('vibration',{damping:.4,natural:10,t:.2},vibBase,.2);
  assert.equal(vib.rows[0].live,vib.rows[0].reference);
  assert.ok(vib.rows[0].live>0&&vib.rows[0].reference>0);
  assert.ok(vib.rows[1].reference!==null&&vib.rows[1].live!==null);
  const outside=compareReadout('vibration',{damping:.2,natural:20,t:.5},vibBase,.5);
  assert.equal(outside.input.value,25);
  assert.equal(outside.available,false);
  assert.equal(outside.rows[1].reference,null);
  assert.match(formatReadoutRows(outside)[1].referenceText,/Unavailable/);
  assert.match(formatComparisonReply(outside),/Outside the pinned baseline domain/);
  assert.throws(()=>requestData({...controlData,baseline:{lessonId:'control',params:{gain:999}}}));
});

test('#68 relative edits preserve the pinned baseline, ask on ambiguity and answer English/Hindi what-changed',async()=>{
  const baseline=createBaseline('control',{gain:5,t:.25});
  const state={gain:1,t:.25};
  const explicit=parseCompareCommand('Double the current gain',{lessonId:'control',state,t:.25,baseline});
  assert.equal(explicit.status,'plan');assert.deepEqual(explicit.plan.patch,{gain:2});
  assert.match(explicit.reply,/Pinned baseline stays at gain 5/);
  const ambiguous=parseCompareCommand('Double the gain',{lessonId:'control',state,t:.25,baseline});
  assert.equal(ambiguous.status,'clarify');
  assert.match(ambiguous.reply,/live gain \(K = 1\)/);
  assert.match(ambiguous.reply,/pinned baseline gain \(K = 5\)/);
  assert.equal(ambiguous.plan,undefined);
  const frozen=parseCompareCommand('Double the baseline gain',{lessonId:'control',state,t:.25,baseline});
  assert.equal(frozen.status,'clarify');assert.match(frozen.reply,/frozen|deliberate/);
  const whatEn=parseCompareCommand('What changed?',{lessonId:'control',state,t:.25,baseline});
  assert.equal(whatEn.status,'answer');assert.match(whatEn.reply,/1\.1397/);assert.match(whatEn.reply,/0\.5940/);
  const whatHi=parseCompareCommand('क्या बदला?',{lessonId:'control',state,t:.25,baseline});
  assert.equal(whatHi.status,'answer');assert.match(whatHi.reply,/1\.1397/);assert.match(whatHi.reply,/0\.5940/);assert.match(whatHi.reply,/तुलना/);
  // Tutor resolves explicit relative edit once with the baseline context.
  let modelCalls=0,confirmed=null;
  const result=await teach({...controlData,state,revision:4,question:'Double the current gain',
    baseline:{lessonId:'control',params:{gain:5}}},
    async()=>{modelCalls++;return {mode:'answer'};},
    async command=>{confirmed=command;return {...command,playing:false};});
  assert.equal(modelCalls,0);assert.equal(result.command.state.gain,2);assert.equal(confirmed.state.gain,2);
  const changed=await teach({...controlData,state,revision:4,question:'क्या बदला?',
    baseline:{lessonId:'control',params:{gain:5}}},async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(modelCalls,0);assert.equal(changed.command,null);assert.match(changed.reply,/1\.1397/);assert.match(changed.reply,/0\.5940/);
  // Without a baseline the regular tutor handles 'what changed'.
  assert.equal(parseCompareCommand('What changed?',{lessonId:'control',state,t:.25,baseline:null}),null);
});
