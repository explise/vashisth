import test from 'node:test';
import assert from 'node:assert/strict';
import {capacitorWrongFeedback,resolveCapacitorFollowup,capacitorCorrectFeedback} from '../capacitor-tutor.mjs';
import {createHintFlow,guardHintDraft,hintLadders} from '../hints.mjs';
import {detectAmbiguity,parseExplicitSpeed,resolveClarification} from '../clarify.mjs';
import {createActiveAttempt,attachAttemptToPayload,formatActiveAttempt,clearAttemptOn} from '../active-attempt.mjs';
import {createReasoningCheck} from '../reasoning-check.mjs';
import {concepts,validateConceptGraph,prerequisitePath} from '../concepts.mjs';
import {derivativeBank,validateDerivativeBank,gradeDerivative,findItem,selectNextDerivative,itemsForSkill,practiceItems,heldOutItems} from '../derivative-bank.mjs';
import {createEvidenceLedger} from '../evidence.mjs';
import {recommendNext,skipRecommendation} from '../recommend.mjs';
import {createPracticeStore} from '../practice-store.mjs';
import {createDelayedReview,reviewWindow,feasibilityDecision,HOUR} from '../review.mjs';

test('#37 capacitor distractors get two distinct reasoning questions without the correct percentage',()=>{
  const a=capacitorWrongFeedback('37%','The missing fraction is exp(−1).');
  const b=capacitorWrongFeedback('90%','1 − exp(−1) ≈ 0.632.');
  assert.equal(a.kind,'followup');assert.equal(b.kind,'followup');
  assert.notEqual(a.question,b.question);
  assert.doesNotMatch(a.question,/63%|0\.632/);
  assert.doesNotMatch(b.question,/63%|0\.632/);
  for(const follow of [a,b]){
    assert.ok(follow.options.some(o=>o.id==='unsure'));
    const unsure=resolveCapacitorFollowup(follow===a?'37%':'90%','unsure');
    assert.equal(unsure.kind,'unsure');assert.equal(unsure.done,false);
  }
  const corrected=resolveCapacitorFollowup('37%','correct-it');
  assert.match(corrected.feedback,/63%/);
  const explained=resolveCapacitorFollowup('90%','later');
  assert.match(explained.feedback,/2\.30/);
  const correct=capacitorCorrectFeedback('1 − exp(−1) ≈ 0.632, so about 63% is charged.');
  assert.equal(correct.kind,'correct');assert.match(correct.feedback,/63/);
});

test('#49 hint flow reveals one hint at a time and withholds final values until explain',()=>{
  const flow=createHintFlow({lessonId:'rc'});
  const first=flow.next();
  assert.equal(first.stage,1);
  assert.doesNotMatch(first.hint.text.toLowerCase(),/63|0\.63/);
  const second=flow.next();
  assert.equal(second.stage,2);
  assert.doesNotMatch(second.hint.text.toLowerCase(),/63|0\.63/);
  assert.equal(flow.next().exhausted,true);
  const explained=flow.explain();
  assert.equal(explained.final,true);
  assert.match(explained.text,/63%|0\.632/);
  assert.equal(flow.backToProblem().display,'problem');
  assert.equal(flow.cancel().cancelled,true);
  const blocked=createHintFlow({lessonId:'rc',assessment:true});
  assert.equal(blocked.next().blocked,true);
  assert.equal(blocked.explain().blocked,true);
});

test('#49 model drafts containing answers are filtered at hint stages but allowed on explicit explain',()=>{
  const rcDraft='The answer is 63%: 1 − e^-1 ≈ 0.632.';
  const stripped=guardHintDraft(rcDraft,{lessonId:'rc',stage:0});
  assert.equal(stripped.stripped,true);assert.doesNotMatch(stripped.reply,/63|0\.632/);
  const stronger=guardHintDraft('It is sixty-three percent.',{lessonId:'rc',stage:1});
  assert.equal(stronger.stripped,true);assert.doesNotMatch(stronger.reply,/sixty|63/i);
  const explain=guardHintDraft(rcDraft,{lessonId:'rc',stage:'explain'});
  assert.equal(explain.final,true);assert.match(explain.reply,/63%/);
  const search=guardHintDraft('The midpoint checks index 3 with value 7.',{lessonId:'search',stage:0});
  assert.equal(search.stripped,true);assert.doesNotMatch(search.reply,/index 3|value 7/i);
  assert.match(hintLadders.search.solution,/index 3/i);
});

test('#38 ambiguous speed questions ask one clarifying question and explicit commands work',()=>{
  const state={speed:20,angle:30,t:0};
  for(const [q,expect] of [
    ['double the speed','launch speed'],
    ['speed double karo','launch speed'],
    ['गति दोगुनी करो','launch speed']
  ]){
    const pending=detectAmbiguity(q,'flight',state);
    assert.ok(pending, q);
    assert.equal(pending.kind,'clarify-speed');
    assert.match(pending.question,/launch speed.*m\/s|launch speed \(m\/s\)/i);
    assert.equal(pending.options.length,3);
    assert.equal(pending.question.includes('63'),false);
  }
  assert.ok(detectAmbiguity('Play at 2×','flight',state)===null);
  assert.ok(detectAmbiguity('Increase the speed to 50 m/s','flight',state)===null);
  assert.equal(parseExplicitSpeed('launch at 30 m/s','flight',state).plan.patch.speed,30);
  assert.equal(parseExplicitSpeed('launch at 30 m/s','flight',state).plan.play,false);
  assert.equal(parseExplicitSpeed('play at 2×','flight',state).plan.operation.value,2);
  assert.equal(parseExplicitSpeed('play at half speed','flight',state).plan.operation.value,.5);
  assert.equal(parseExplicitSpeed('launch at 200 m/s','flight',state).status,'clarify');
});

test('#38 clarification resolution handles launch, playback, cancel, correction, stale lesson and bounds',()=>{
  const state={speed:20,angle:30,t:0};
  const pending=detectAmbiguity('double the speed','flight',state);
  const launch=resolveClarification(pending,'launch speed',{lessonId:'flight',state,speed:1});
  assert.equal(launch.resolved,true);assert.equal(launch.target,'launch');
  assert.deepEqual(launch.plan,{mode:'simulate',scene:'flight',patch:{speed:40},play:false});
  const playback=resolveClarification(pending,'playback rate',{lessonId:'flight',state,speed:1});
  assert.equal(playback.target,'playback');assert.deepEqual(playback.plan,{mode:'transport',operation:{kind:'speed',value:2}});
  const cancel=resolveClarification(pending,'cancel',{lessonId:'flight',state,speed:1});
  assert.equal(cancel.cancelled,true);assert.equal(cancel.plan,null);assert.equal(cancel.noChange,true);
  const unclear=resolveClarification(pending,'what?',{lessonId:'flight',state,speed:1});
  assert.equal(unclear.clarify,true);
  const stale=resolveClarification(pending,'launch',{lessonId:'rc',state,speed:1});
  assert.equal(stale.discarded,true);assert.equal(stale.plan,null);
  const atMax=resolveClarification({...pending,lessonId:'flight'},'launch',{lessonId:'flight',state:{...state,speed:50},speed:1});
  assert.equal(atMax.clarify,true);
  const hinglish=resolveClarification(pending,'playback ki speed',{lessonId:'flight',state,speed:1});
  assert.equal(hinglish.target,'playback');
  // The original state object is untouched.
  assert.deepEqual(state,{speed:20,angle:30,t:0});
});

test('#69 active attempt is compact, whitelisted and carried only for learner-requested handoff',()=>{
  const attempt=createActiveAttempt({lessonId:'rc',question:'How far has an initially empty capacitor charged after one time constant?',chosen:'37%',hintStage:0});
  assert.deepEqual(Object.keys(attempt).sort(),['chosen','hintStage','lessonId','question']);
  assert.equal(createActiveAttempt({lessonId:'rc',question:'q',chosen:'37%',assessment:true}),null);
  const payload={question:'Why was my answer wrong?',id:'rc'};
  const attached=attachAttemptToPayload(payload,attempt);
  assert.deepEqual(attached.attempt,attempt);
  assert.equal(attachAttemptToPayload(payload,{...attempt,extra:'secret'}).attempt,undefined);
  assert.equal(attachAttemptToPayload({question:'pause',id:'rc'},attempt).attempt,undefined);
  assert.equal(attachAttemptToPayload(payload,attempt,{assessment:true}).attempt,undefined);
  assert.match(formatActiveAttempt(attempt),/q|How far|37%/);
  assert.equal(formatActiveAttempt(attempt).includes('63%'),false);
  assert.equal(clearAttemptOn('reset',attempt),null);
  assert.equal(clearAttemptOn('lesson-switch',attempt),null);
  assert.equal(clearAttemptOn('new-question',attempt),null);
  assert.equal(clearAttemptOn('pause',attempt),attempt);
  // Four unrelated control turns keep the attempt object unchanged for the later question.
  let current=attempt;
  for(const e of ['pause','seek','step','clear-selection'])current=clearAttemptOn(e,current);
  assert.equal(current,attempt);
});

test('#60 fresh-case reasoning check locks first answer and reveals feedback only after reason or skip',()=>{
  const a=createReasoningCheck();
  const locked=a.submitNumber('82');
  assert.equal(locked.locked,true);assert.equal(locked.feedbackVisible,false);assert.equal(locked.numberCorrect,null);
  const valid=a.submitReason('Because 18% is unfilled, the remaining 82% is filled; they add to 100%.');
  assert.equal(valid.outcome,'correct-with-reason');assert.equal(valid.feedbackVisible,true);
  assert.equal(a.state().separate,true);

  const b=createReasoningCheck();
  b.submitNumber('82%');
  const wrongReason=b.submitReason('Because 18% is filled and 82% missing.');
  assert.equal(wrongReason.outcome,'reason-incorrect');
  assert.match(wrongReason.feedback.text,/reason needs work/);

  const c=createReasoningCheck();
  c.submitNumber('18');
  const wrongNumber=c.submitReason('18% is unfilled so 82% is filled.');
  assert.equal(wrongNumber.outcome,'incorrect-number');

  const d=createReasoningCheck();
  const skipped=d.skip();
  assert.equal(skipped.outcome,'skipped');assert.equal(skipped.feedbackVisible,true);

  const e=createReasoningCheck();
  e.submitNumber('82');
  const unclear=e.submitReason('because it is obvious');
  assert.equal(unclear.needsClarification,true);assert.equal(unclear.feedbackVisible,false);assert.equal(unclear.outcome,null);
  const clarified=e.submitReason('The unfilled 18% leaves 82% charged.');
  assert.equal(clarified.outcome,'correct-with-reason');
  const equivalent=createReasoningCheck();
  equivalent.submitNumber('0.82');
  assert.equal(equivalent.submitReason('The remaining 18% means 82% charged.').outcome,'correct-with-reason');
});

test('#43 prerequisite map is ordered and rejects cycles, duplicates and missing targets',()=>{
  assert.equal(validateConceptGraph(),true);
  assert.deepEqual(prerequisitePath('instantaneous-velocity'),['secant-slope','limiting-slope','instantaneous-velocity']);
  assert.equal(concepts['cusp-at-zero'].id,'cusp-at-zero');
  assert.notEqual(concepts['cusp-at-zero'],concepts['limiting-slope']);
  assert.throws(()=>validateConceptGraph([{id:'a',prerequisites:['b']},{id:'b',prerequisites:['a']}]),/cycle/i);
  assert.throws(()=>validateConceptGraph([{id:'a',prerequisites:['missing']}]),/Missing prerequisite/);
  assert.throws(()=>validateConceptGraph([{id:'a',prerequisites:['b']},{id:'a',prerequisites:[]}]),/Duplicate/);
  assert.throws(()=>validateConceptGraph([{id:'a',prerequisites:['b','b']},{id:'b',prerequisites:[]}]),/Duplicate prerequisite/);
});

test('#55 derivative bank has four reviewed variants per skill including held-out and grades independently',()=>{
  assert.equal(validateDerivativeBank(),true);
  const answers={
    'secant-x2-1-05':2.5,'secant-x2-2-01':4.1,'secant-x3-1-05':4.75,'secant-2x2-3-02':12.4,
    'limit-2x2-3':12,'limit-x3-1':3,'limit-3x2-x-2':11,'limit-x2-4':8,
    'vel-2t3-2':24,'vel-t2-3':6,'vel-3t2-t-1':7,'vel-t4-2':32
  };
  assert.equal(derivativeBank.length,12);
  for(const item of derivativeBank){
    assert.equal(item.answer,answers[item.id],item.id);
    assert.ok(item.hint);
    assert.ok(item.distractors.length>=2&&item.distractors.every(d=>d.feedback));
    assert.equal(gradeDerivative(item,String(item.answer)).correct,true,item.id);
  }
  assert.equal(gradeDerivative(findItem('limit-2x2-3'),'12').correct,true);
  assert.equal(gradeDerivative(findItem('vel-2t3-2'),'24 m/s').correct,true);
  for(const skill of ['secant-slope','limiting-slope','instantaneous-velocity']){
    assert.ok(itemsForSkill(skill).length>=4);
    assert.equal(heldOutItems(skill).length,1);
  }
  const next=selectNextDerivative({skillId:'limiting-slope',solved:['limit-2x2-3','limit-x3-1','limit-3x2-x-2']});
  assert.equal(next.exhausted,true);
  assert.equal(next.repeats.some(item=>item.heldOut),false);
  const unseen=selectNextDerivative({skillId:'limiting-slope',solved:['limit-2x2-3']});
  assert.ok(unseen.item&&!unseen.item.heldOut&&unseen.item.id!=='limit-2x2-3');
  assert.equal(gradeDerivative(findItem('limit-2x2-3'),'not a number').valid,false);
});

test('#63 evidence separates independent success from assisted, repeated, invalid and delayed attempts',()=>{
  const ledger=createEvidenceLedger({skills:['limiting-slope']});
  ledger.recordResponse({skillId:'limiting-slope',itemId:'i1',correct:true,hintUsed:true});
  assert.equal(ledger.skill('limiting-slope').independentCount,0);
  ledger.recordResponse({skillId:'limiting-slope',itemId:'i1',correct:true,hintUsed:false});
  assert.equal(ledger.skill('limiting-slope').independentCount,0);
  ledger.recordResponse({skillId:'limiting-slope',itemId:'i2',correct:true,hintUsed:false});
  assert.equal(ledger.skill('limiting-slope').independentCount,1);
  assert.notEqual(ledger.skill('limiting-slope').status,'independent-success');
  ledger.recordResponse({skillId:'limiting-slope',itemId:'i3',correct:true,hintUsed:false});
  const success=ledger.skill('limiting-slope');
  assert.equal(success.independentCount,2);
  assert.equal(success.status,'independent-success');
  ledger.record({skillId:'limiting-slope',itemId:'i4',mode:'retry',correct:true});
  ledger.record({skillId:'limiting-slope',itemId:'i5',mode:'worked',correct:true});
  ledger.record({skillId:'limiting-slope',itemId:'i6',mode:'invalid',correct:true});
  ledger.record({skillId:'limiting-slope',itemId:'i7',mode:'delayed',correct:true});
  assert.equal(ledger.skill('limiting-slope').independentCount,2);
  assert.equal(ledger.skill('limiting-slope').delayedCount,1);
  assert.match(success.rule,/Two distinct unaided first attempts/);
  const fresh=createEvidenceLedger({skills:['limiting-slope']});
  assert.equal(fresh.skill('limiting-slope').status,'no-evidence');
  fresh.recordResponse({skillId:'limiting-slope',itemId:'x1',correct:false});
  assert.equal(fresh.skill('limiting-slope').status,'fresh-miss');
  assert.equal(fresh.skill('limiting-slope').misses,1);
});

test('#71 recommends same-skill after a hint, prerequisite after two misses and application after success',()=>{
  const assisted=recommendNext({skillId:'limiting-slope',history:[
    {skillId:'limiting-slope',itemId:'limit-2x2-3',mode:'assisted',correct:true}
  ]});
  assert.equal(assisted.action,'same-skill');assert.equal(assisted.skillId,'limiting-slope');
  const assistedItem=assisted.item;
  assert.ok(assistedItem&&assistedItem.id!=='limit-2x2-3'&&assistedItem.heldOut===false);
  assert.equal('answer' in assistedItem,false);
  assert.match(assisted.explanation,/another unseen limiting slope/i);

  const misses=recommendNext({skillId:'limiting-slope',history:[
    {skillId:'limiting-slope',itemId:'limit-2x2-3',mode:'unaided',correct:false},
    {skillId:'limiting-slope',itemId:'limit-x3-1',mode:'unaided',correct:false}
  ]});
  assert.equal(misses.action,'prerequisite');assert.equal(misses.skillId,'secant-slope');
  assert.match(misses.explanation,/revisit secant slope/i);

  const independent=recommendNext({skillId:'limiting-slope',history:[
    {skillId:'limiting-slope',itemId:'limit-2x2-3',mode:'unaided',correct:true}
  ]});
  assert.equal(independent.action,'application');assert.equal(independent.skillId,'instantaneous-velocity');
  assert.match(independent.explanation,/apply it to an unseen instantaneous velocity/i);

  const history=[{skillId:'limiting-slope',itemId:'limit-2x2-3',mode:'assisted',correct:true}];
  const snapshot=JSON.stringify(history);
  const skipped=skipRecommendation(history);
  assert.equal(skipped.historyUnchanged,true);
  assert.equal(JSON.stringify(history),snapshot);
  const seen=JSON.stringify(recommendNext({skillId:'limiting-slope',history,solved:[]}));
  assert.equal(seen.includes('heldOut'),true);
  assert.equal(JSON.stringify(recommendNext({skillId:'limiting-slope',history,solved:[]})),seen);
});

function memoryStorage(){
  const map=new Map();
  return {
    getItem:k=>map.has(k)?map.get(k):null,
    setItem:(k,v)=>map.set(k,String(v)),
    removeItem:k=>map.delete(k),
    get length(){return map.size},
    key:i=>[...map.keys()][i]??null,
    _map:map
  };
}

test('#72 practice storage defaults to tab-only, opts in explicitly, whitelists fields and erases all records',()=>{
  const tab=memoryStorage(),device=memoryStorage();
  tab.setItem('vashisth.practice.v1.flight',JSON.stringify(['independent','hint']));
  tab.setItem('astra.practice.v1.search',JSON.stringify(['assisted']));
  device.setItem('vashisth.practice.v1.rc',JSON.stringify(['missed']));
  const store=createPracticeStore({tabStorage:tab,deviceStorage:device});
  assert.match(store.disclosure,/shared device/i);
  const rec=store.record({conceptId:'limiting-slope',itemId:'limit-2x2-3',outcome:'assisted',day:2,rawAnswer:'SECRET',identity:'student@example.com'});
  assert.equal(rec.ok,true);assert.equal(rec.scope,'tab');assert.equal(rec.persisted,true);
  assert.equal(device.getItem('vashisth.practice.v2'),null);
  const stored=tab.getItem('vashisth.practice.v2.tab');
  assert.doesNotMatch(stored,/SECRET|student@example\.com/);
  const listed=store.review();
  assert.ok(listed.some(r=>r.itemId==='limit-2x2-3'&&r.outcome==='assisted'));
  assert.ok(listed.some(r=>r.conceptId==='flight'));
  assert.ok(listed.every(r=>Object.keys(r).every(k=>['conceptId','itemId','outcome','day','legacy'].includes(k))));
  assert.equal(store.record({conceptId:'x',itemId:'y',outcome:'unknown'}).ok,false);
  const opt=store.optIn();assert.equal(opt.ok,true);assert.equal(store.optedIn(),true);
  assert.ok(device.getItem('vashisth.practice.v2'));
  store.record({conceptId:'secant-slope',itemId:'secant-x2-1-05',outcome:'independent',day:3});
  assert.match(device.getItem('vashisth.practice.v2'),/secant-x2-1-05/);
  const erased=store.erase();
  assert.equal(erased.ok,true);
  assert.equal(store.optedIn(),false);
  assert.equal(store.list().length,0);
  for(const s of [tab,device])for(const k of s._map.keys())assert.doesNotMatch(k,/^(?:vashisth|astra)\.practice/);
  // Reopen in a fresh instance: nothing resurrects.
  assert.equal(createPracticeStore({tabStorage:tab,deviceStorage:device}).list().length,0);
});

test('#72 unavailable storage is handled without claiming persistence',()=>{
  const broken={getItem(){throw Error('denied')},setItem(){throw Error('denied')},removeItem(){throw Error('denied')},length:0,key(){return null}};
  const store=createPracticeStore({tabStorage:broken,deviceStorage:broken});
  const rec=store.record({conceptId:'rc',itemId:'rc-1',outcome:'assisted',day:1});
  assert.equal(rec.ok,true);assert.equal(rec.persisted,false);assert.match(rec.reason,/only in this page memory/i);
  assert.equal(store.list().length,1);
  const opt=store.optIn();assert.equal(opt.ok,false);assert.match(opt.reason,/unavailable/i);
  const erased=store.erase();assert.match(erased.note,/unavailable/i);
});

test('#75 delayed review uses 48–72 hour test-clock boundaries and distinguishes four outcomes',()=>{
  const assistedAt=1000*HOUR;
  const at=h=>assistedAt+h*HOUR;
  assert.equal(reviewWindow(assistedAt,at(47)).state,'early');
  assert.equal(reviewWindow(assistedAt,at(48)).state,'due');
  assert.equal(reviewWindow(assistedAt,at(72)).state,'due');
  assert.equal(reviewWindow(assistedAt,at(73)).state,'overdue');
  assert.equal(reviewWindow(assistedAt,at(48),true).state,'dismissed');
  const item=findItem('vel-2t3-2');
  let clock=at(47);
  const review=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>clock});
  assert.equal(review.offer(),null);
  clock=at(48);
  assert.ok(review.offer());
  assert.equal(review.start().started,true);
  const first=review.submitFirst('16');
  assert.equal(first.locked,true);assert.equal(first.feedbackVisible,false);
  assert.equal(review.submitFirst('24').alreadyLocked,true);
  const help=review.requestHelp();assert.equal(help.answerWithheld,true);assert.ok(help.hint);
  const final=review.submitFinal('24');
  assert.equal(final.outcome,'delayed-assisted');assert.equal(final.categories['delayed-assisted'],true);
  assert.equal(review.state().outcome,'delayed-assisted');

  const unaided=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(48)});
  unaided.start();assert.equal(unaided.submitFirst('24').outcome,'delayed-unaided');

  const missed=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(48)});
  missed.start();missed.submitFirst('16');assert.equal(missed.finish().outcome,'delayed-missed');

  const unattempted=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(48)});
  unattempted.start();assert.equal(unattempted.skip().outcome,'unattempted');
  const dismissed=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(48)});
  dismissed.dismiss();assert.equal(dismissed.offer(),null);
  const late=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(73)});
  assert.equal(late.offer(),null);assert.equal(late.start().started,false);

  assert.equal(feasibilityDecision({assigned:12,succeededUnaided:8}).met,true);
  assert.equal(feasibilityDecision({assigned:12,succeededUnaided:7}).met,false);
  assert.equal(feasibilityDecision({assigned:12,succeededUnaided:8}).decision,'proceed-to-plan-controlled-comparison');
});
test('delayed review rejects a late first answer and a second final answer',()=>{
  const assistedAt=1000*HOUR;
  const at=h=>assistedAt+h*HOUR;
  const item=findItem('vel-2t3-2');

  let clock=at(48);
  const late=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>clock});
  assert.equal(late.start().started,true);
  clock=at(73);
  const lateFirst=late.submitFirst('16');
  assert.notEqual(lateFirst.locked,true);
  assert.equal(late.state().firstLocked,false);
  assert.equal(late.finish().outcome,'unattempted');

  const finished=createDelayedReview({skillId:'instantaneous-velocity',item,assistedAt,now:()=>at(48)});
  finished.start();
  finished.submitFirst('16');
  finished.requestHelp();
  assert.equal(finished.submitFinal('3').outcome,'delayed-missed');
  finished.submitFinal('24');
  assert.equal(finished.state().outcome,'delayed-missed');
  assert.equal(finished.finish().outcome,'delayed-missed');
});
