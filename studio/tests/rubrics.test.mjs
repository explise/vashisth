import test from 'node:test';
import assert from 'node:assert/strict';
import {score,flight,planningSize} from '../studies/score.mjs';
const cases={
  27:{english:2,hindi:2,hinglish:2,phone:3,keyboard:3,help:1,leaks:0},
  28:{bothCorrect:5},
  64:{disclosures:0,altered:0},
  74:{skips:0,solutions:1,leaks:0},
  75:{assisted:1,missed:2,unattempted:1},
  76:{wholeAnswerTrustErrors:0},
  77:{timeEdits:0,phone:3,keyboard:3},
  78:{english:4,hindi:4,hinglish:4,unintendedEdits:0,plantedErrors:12},
  79:{stillTrials:6}
};
for(const [id,extra] of Object.entries(cases)){
  test('#'+id+' synthetic rubric thresholds and invalid data',()=>{
    const observed=['75','78'].includes(id)?12:6;
    const qualified=({28:4,74:4,75:8,78:10})[id]??5;
    const d={observed,completed:observed-(extra.unattempted||0),qualified,...extra};
    assert.match(score(id,d).signal,/threshold met/);
    assert.equal(score(id,{...d,qualified:qualified-1,...(id==='75'?{missed:3}:{})}).signal,'revise');
    if(id==='27')assert.throws(()=>score(id,{...d,help:2}));
    assert.throws(()=>score(id,{...d,name:'dummy'}));
    assert.throws(()=>score(id,{...d,completed:0}));
    for(const key of ['leaks','altered','timeEdits','unintendedEdits','disclosures','wholeAnswerTrustErrors'])
      if(key in extra)assert.equal(score(id,{...d,[key]:1}).signal,'hold');
  });
}
test('#29 missing follow-ups, uncertainty, sensitivity and strict denominator',()=>{
  const d={interactiveReturns:16,interactiveBoth:13,staticReturns:16,staticBoth:10};
  const result=flight(d);
  assert.deepEqual(result.primary,[.65,.5]);
  assert.deepEqual(result.returnersOnly,[13/16,10/16]);
  assert.deepEqual(result.missingBounds,[-.05,.35]);
  assert.ok(result.newcombe95[0]<0&&result.newcombe95[1]>.15);
  assert.match(result.signal,/consider/);
  assert.match(flight({...d,interactiveReturns:15}).signal,/revise/);
  assert.throws(()=>flight({...d,staticBoth:17}));
});
test('#44 and #80 require review and cannot be passed by synthetic data',()=>{
  assert.deepEqual(planningSize(.5,.15,.2),{completePerArm:170,invitePerArm:213,requiresQualifiedReview:true});
  assert.throws(()=>planningSize(.99,.15,.2));
  for(const id of [44,80])assert.throws(()=>score(id,{}));
});

import {transcribe} from '../studies/speech.mjs';
test('#78 rehearsal sends only a bounded sample with a server-side key',async()=>{
  const audio=new Uint8Array([1,2,3]);
  const fake=async(url,req)=>{
    assert.equal(url,'https://api.sarvam.ai/speech-to-text');
    assert.equal(req.headers['api-subscription-key'],'dummy');
    assert.equal(req.body.get('mode'),'codemix');
    assert.equal(req.body.get('file').size,3);
    return {ok:true,json:async()=>({transcript:'55'})};
  };
  assert.equal(await transcribe(audio,'codemix','dummy',fake),'55');
  await assert.rejects(transcribe(audio,'unknown','dummy',fake));
  await assert.rejects(transcribe(new Uint8Array(1000001),'codemix','dummy',fake));
});
