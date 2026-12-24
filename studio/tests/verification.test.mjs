import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
import {teach} from '../tutor.mjs';
import {rcCalculation, quantities} from '../units.mjs';
import {
  countsCheck, groundCountReply, countsEvidence,
  eulerCheck, parseEulerQuestion, groundEulerReply, canonicalEulerReply,
  rcCheck, groundRcReply, canonicalRcReply, rcEvidence,
  checkDetails, verifyQuestion
} from '../verification.mjs';
import {checkDerivative, parsePolynomial, derivativeOf, formatPoly} from '../polynomial.mjs';

const flight={id:'flight',revision:0,state:defaults(lookup('flight')),question:'',history:[]};

test('#31 computes all four cells and keeps undefined ratios null',()=>{
  const check=countsCheck({total:200,positives:40,truePositives:30,falsePositives:10});
  assert.equal(check.v.TP,30);assert.equal(check.v.TN,150);assert.equal(check.v.FP,10);assert.equal(check.v.FN,10);
  assert.equal(check.v.accuracyPct,90);assert.equal(check.v.precisionPct,75);assert.equal(check.v.recallPct,75);
  assert.equal(check.v.alwaysNegativeAccuracyPct,80);
  assert.equal(countsEvidence(check),'TP 30 · TN 150 · FP 10 · FN 10\n180 / 200 = 90%');
  const noPred=countsCheck({total:10,positives:0,truePositives:0,falsePositives:0});
  assert.equal(noPred.v.precisionPct,null);assert.equal(noPred.v.recallPct,null);
  const reply=groundCountReply('Accuracy 0%; precision 0%.',noPred,'What is precision?');
  assert.equal(reply.rejectedDraft,true);
  assert.match(reply.reply,/undefined/);
  assert.doesNotMatch(reply.reply,/precision: 0%/);
});

test('#31 suppresses conflicting metric claims after model review and keeps accuracy/precision/recall distinct',()=>{
  const check=countsCheck({total:200,positives:40,truePositives:30,falsePositives:10});
  const bad=groundCountReply('Both passes gave 17% accuracy. Precision is 17% and recall is 17%.',check,'What are accuracy, precision and recall?');
  assert.equal(bad.rejectedDraft,true);
  assert.match(bad.reply,/Accuracy: 90%/);
  assert.match(bad.reply,/Precision: 75%/);
  assert.match(bad.reply,/Recall: 75%/);
  assert.doesNotMatch(bad.reply,/17%/);
  const good=groundCountReply('Accuracy 90%, precision 75%, recall 75%.',check,'accuracy precision recall');
  assert.equal(good.rejectedDraft,false);
  assert.equal(good.reply,'Accuracy 90%, precision 75%, recall 75%.');
  const omitted=groundCountReply('Accuracy is 90%.',check,'What are accuracy, precision and recall?');
  assert.match(omitted.reply,/Precision: 75%/);assert.match(omitted.reply,/Recall: 75%/);
});

test('#31 missing or impossible counts ask for the missing quantity with no verified result',async()=>{
  const missing=await teach({...flight,question:'Of 200 items, my classifier flags parts. What is the accuracy?'},async(_,input)=>{
    if(Object.hasOwn(input,'active'))return {mode:'answer'};
    if(input.question&&!input.task&&!input.draft)return {};
    return {mode:'answer'};
  });
  assert.equal(missing.mode,'clarify');assert.equal(missing.command,null);assert.equal(missing.evidence,'');
  assert.equal(missing.checks[0].verified,false);
  assert.match(missing.reply,/total items.*actual positives.*true positives/i);
  const impossible=await teach({...flight,question:'A classifier gets 12 true positives out of 10 actual positives among 20 items with 3 false positives. Accuracy?'},async()=>({mode:'answer'}));
  assert.equal(impossible.mode,'clarify');assert.equal(impossible.evidence,'');
  assert.match(impossible.reply,/impossible/i);
});

test('#32 normalizes Ω/kΩ and F/µF/uF with dimensions and computes RC timing',()=>{
  const a=rcCalculation('What is the time constant of a 2 kΩ resistor and 100 µF capacitor?');
  const b=rcCalculation('A 2000 Ω resistor charges a 0.0001 F capacitor. How long to reach 90%?');
  assert.equal(a.status,'ok');assert.equal(b.status,'ok');
  assert.ok(Math.abs(a.tauSeconds-.2)<1e-12);
  assert.ok(Math.abs(b.tauSeconds-.2)<1e-12);
  assert.equal(a.normalized.resistanceOhms,2000);assert.equal(a.normalized.capacitanceFarads,.0001);
  assert.ok(Math.abs(b.timeToTargetSeconds-.4605170185988092)<1e-9);
  assert.equal(b.timeToTargetMs.toFixed(2),'460.52');
  const uf=rcCalculation('Use 1 uF with 3 kΩ. Time constant?');
  assert.equal(uf.status,'ok');assert.ok(Math.abs(uf.tauSeconds-.003)<1e-12);
  assert.equal(quantities('2 kΩ and 100 µF')[1].dimension,'capacitance');
  const bad=rcCalculation('Replace capacitance with 100 mA and give the time constant for 2 kΩ.');
  assert.equal(bad.status,'clarify');
  assert.match(bad.message,/capacitance.*farads.*mA is a current/i);
  assert.doesNotMatch(bad.message,/\d+(?:\.\d+)?\s*(?:ms|s)\b/);
});

test('#32 ambiguous or hypothetical RC requests do not mutate the lesson and disclose assumptions',async()=>{
  let calls=0;
  const clarify=await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'Replace capacitance with 100 mA and give the time constant for 2 kΩ.'},async()=>{calls++;return {mode:'answer',reply:'bad'};});
  assert.equal(calls,0);assert.equal(clarify.mode,'clarify');assert.equal(clarify.command,null);
  const ok=await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'What is the time constant for 2 kΩ and 100 µF?'},async(_,input)=>input.task?{reply:'τ is 17%.'}:{mode:'answer'});
  assert.equal(ok.mode,'answer');assert.equal(ok.command,null);
  assert.match(ok.reply,/0\.2 s/);assert.doesNotMatch(ok.reply,/17%/);
  const d=ok.checks[0];
  assert.equal(d.verified,true);
  assert.ok(d.assumptions.some(a=>/ideal DC step/i.test(a)));
  assert.ok(d.inputs.resistance.original==='2 kΩ'&&d.inputs.capacitance.original==='100 µF');
});

test('#33 verifies Euler iterates and stability at decay boundaries',()=>{
  const cases=[[4,.4,-.6,'decaying alternating'],[4,.5,-1,'constant-magnitude alternating'],[4,.6,-1.4,'growing alternating']];
  for(const [rate,dt,factor,behavior] of cases){
    const c=eulerCheck({rate,dt});
    assert.ok(Math.abs(c.factor-factor)<1e-12);
    assert.equal(c.behavior,behavior);
    assert.equal(c.verified,true);
  }
  const c=eulerCheck({rate:4,dt:.6});
  assert.equal(c.iterates[1],-1.4);assert.equal(c.iterates[2],1.96);
  assert.ok(c.continuousAtStep[1]>0&&c.continuousAtStep[2]>0);
  assert.equal(parseEulerQuestion('For y′ = −4y with y(0) = 1, replay h = 0.6').factor,-1.4);
  assert.equal(parseEulerQuestion('For y′ = −4y with y(0) = 1, replay h = 0.4').factor,-.6);
  assert.equal(parseEulerQuestion('For y′ = −4y with y(0) = 1, replay h = 0.5').factor,-1);
});

test('#33 rejects an injected wrong Euler multiplier twice and keeps the accurate explanation',async()=>{
  const data={...flight,question:'For y′ = −4y with y(0) = 1, replay h = 0.6. What is the multiplier and y₂?'};
  const result=await teach(data,async(_,input)=>input.task?{reply:'The multiplier is 1 − 2.4 = −1.6. Then y₂ = 1.96.'}:{mode:'answer'});
  assert.equal(result.mode,'answer');assert.equal(result.command,null);
  assert.match(result.reply,/-1\.4/);assert.match(result.reply,/1\.96/);assert.doesNotMatch(result.reply,/-1\.6/);
  assert.match(result.reply,/growing alternating/);
  assert.equal(result.checks[0].verified,true);
  assert.equal(result.checks[0].normalized.factor,-1.4);
  const direct=groundEulerReply('Multiplier is -1.6.',eulerCheck({rate:4,dt:.6}));
  assert.equal(direct.rejectedDraft,true);assert.match(direct.reply,/-1\.4/);
});

test('#45 every checked calculation exposes inputs, formula, substitutions, units, rounding and limits',()=>{
  const countDetails=checkDetails(countsCheck({total:200,positives:40,truePositives:30,falsePositives:10}));
  const rcDetails=checkDetails(rcCheck('What is the time constant for 2 kΩ and 100 µF?'));
  const eulerDetails=checkDetails(eulerCheck({rate:4,dt:.6}));
  for(const d of [countDetails,rcDetails,eulerDetails]){
    assert.ok(d.formula&&d.substitution&&d.units&&d.rounding&&d.assumptions?.length&&d.limits?.length);
    assert.ok(d.verified);
  }
  assert.equal(countDetails.inputs.total,200);
  assert.equal(rcDetails.inputs.resistance.si,2000);
  assert.equal(eulerDetails.inputs.dt,.6);
  assert.equal(verifyQuestion('Give me one hint only about the 2 kΩ and 100 µF time constant.', 'rc'),null);
  const hint=rcCalculation('Give a hint only: what is the time constant for 2 kΩ and 100 µF?');
  assert.equal(hint.status,'ok');assert.equal(hint.hintOnly,true);
  assert.equal(groundRcReply('Use τ = RC after converting units.',hint).reply,'Use τ = RC after converting units.');
  assert.equal(rcEvidence({...hint,hintOnly:true}).length>0,true);
});

test('#56 checks polynomial derivatives exactly in the declared subset',()=>{
  assert.equal(checkDerivative('(x+1)^2','2x+2').verdict,'verified');
  assert.equal(checkDerivative('(x+1)^2','2(x+1)').verdict,'verified');
  const wrong=checkDerivative('(x+1)^2','2x^2+2');
  assert.equal(wrong.verdict,'mismatch');
  assert.ok(wrong.witness&&wrong.witness.expected!==wrong.witness.got);
  assert.equal(checkDerivative('2x^2','4x').verdict,'verified');
  assert.equal(checkDerivative('3x^4 - 2x + 1','12x^3 - 2').verdict,'verified');
  assert.equal(checkDerivative('|x|','1').verdict,'unsupported');
  assert.equal(checkDerivative('x/x','1').verdict,'unsupported');
  assert.equal(checkDerivative('x^5','5x^4').verdict,'unsupported');
  assert.equal(parsePolynomial('x^2 +').ok,false);
  const d=derivativeOf(parsePolynomial('(x+1)^2').poly);
  assert.equal(formatPoly(d),'2x + 2');
  const suspicious=checkDerivative('(x+1)^2','2x+2');assert.equal(suspicious.verified,true);
});

test('#45 hint-only question returns no final checked result and no verified label',async()=>{
  const result=await teach({...flight,id:'rc',state:defaults(lookup('rc')),question:'Give me a hint only for the RC time constant with 2 kΩ and 100 µF.'},async(_,input)=>input.task?{reply:'Convert kΩ to Ω and µF to F first.'}:{mode:'answer'});
  assert.equal(result.mode,'answer');assert.equal(result.evidence,'');assert.deepEqual(result.checks,[]);
  assert.doesNotMatch(result.reply,/0\.2 s|460/);
});
