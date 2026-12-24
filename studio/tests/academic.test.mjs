import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countsCheck, groundCountReply, rcCheck, groundRcReply, parseEulerQuestion, groundEulerReply, parseDerivativePrompt, polyCheck, verifyQuestion} from '../verification.mjs';
import {checkDerivative} from '../polynomial.mjs';

const fixtures=JSON.parse(readFileSync(new URL('./academic-fixtures.json',import.meta.url),'utf8'));

function independentCounts(input){
  const {total,positives,truePositives,falsePositives}=input;
  const TP=truePositives,TN=total-positives-falsePositives,FN=positives-TP;
  return {accuracyPct:100*(TP+TN)/total,precisionPct:100*TP/(TP+falsePositives),recallPct:100*TP/positives};
}

function runFixture(f){
  if(f.topic==='counts'){
    if(f.variant==='ambiguous'){
      assert.equal(f.input,null);
      assert.equal(verifyQuestion(f.question,'flight').kind,'counts-pending');
      return {status:'clarify',verified:false};
    }
    if(f.variant==='unsupported'){
      assert.throws(()=>countsCheck(f.input));
      return {status:'clarify',verified:false};
    }
    const check=countsCheck(f.input);
    const ref=independentCounts(f.input);
    for(const key of ['accuracyPct','precisionPct','recallPct'])
      assert.ok(Math.abs(check.v[key]-ref[key])<1e-9,`${f.id} ${key}`);
    assert.ok(Math.abs(check.v.accuracyPct-f.reference.accuracyPct)<1e-9);
    assert.ok(Math.abs(check.v.precisionPct-f.reference.precisionPct)<1e-9);
    assert.ok(Math.abs(check.v.recallPct-f.reference.recallPct)<1e-9);
    const grounded=groundCountReply(f.draft,check,f.question);
    assert.equal(grounded.rejectedDraft,f.variant==='contradictory',f.id);
    if(f.variant==='contradictory')assert.doesNotMatch(grounded.reply,/17%/);
    else assert.match(grounded.reply,/90%/);
    return {status:'verified',verified:check.verified};
  }
  if(f.topic==='rc'){
    const check=rcCheck(f.question);
    if(f.variant==='ambiguous'||f.variant==='unsupported'){
      assert.equal(check.status,'clarify',f.id);
      assert.equal(check.verified,false);
      return {status:'clarify',verified:false};
    }
    assert.equal(check.status,'ok',f.id);
    // Independent conversion from the stated kΩ and µF values.
    const tau=2000*100*1e-6;
    const time90ms=-tau*Math.log(0.1)*1000;
    assert.ok(Math.abs(tau-f.reference.tauSeconds)<1e-12);
    assert.ok(Math.abs(time90ms-f.reference.timeTo90Ms)<.01);
    assert.ok(Math.abs(check.tauSeconds-tau)<1e-12,`${f.id} tau`);
    assert.equal(check.targetFraction,.9,`${f.id} target`);
    assert.ok(Math.abs(check.timeToTargetMs-time90ms)<.01,f.id);
    const grounded=groundRcReply(f.draft,check);
    assert.equal(grounded.rejectedDraft,f.variant==='contradictory',f.id);
    assert.match(grounded.reply,/0\.2 s/);
    if(f.variant==='contradictory')assert.doesNotMatch(grounded.reply,/0\.2 ms/);
    return {status:'verified',verified:check.verified};
  }
  if(f.topic==='euler'){
    const check=parseEulerQuestion(f.question);
    if(f.variant==='ambiguous'||f.variant==='unsupported'){
      assert.ok(check&&['clarify','unsupported'].includes(check.status),f.id);
      assert.notEqual(check.verified,true);
      return {status:check.status,verified:false};
    }
    assert.equal(check.status,'ok',f.id);
    assert.ok(Math.abs(check.factor-(1-4*.6))<1e-12);
    assert.equal(Number(check.factor.toFixed(6)),f.reference.factor);
    assert.equal(Number(check.iterates[1].toFixed(6)),f.reference.y1);
    assert.equal(Number(check.iterates[2].toFixed(6)),f.reference.y2);
    const grounded=groundEulerReply(f.draft,check);
    assert.equal(grounded.rejectedDraft,f.variant==='contradictory',f.id);
    assert.match(grounded.reply,/[−-]1\.4/);
    assert.match(grounded.reply,/1\.96/);
    if(f.variant==='contradictory')assert.doesNotMatch(grounded.reply,/[−-]1\.6/);
    return {status:'verified',verified:check.verified};
  }
  if(f.topic==='poly'){
    const prompt=parseDerivativePrompt(f.question);
    assert.ok(prompt,f.id);
    assert.equal(prompt.original.replace(/\s+/g,''),f.reference.original.replace(/\s+/g,''),f.id);
    const check=polyCheck(prompt.original,prompt.candidate);
    if(f.variant==='correct'){
      assert.equal(check.verdict,'verified',f.id);
      assert.equal(check.expected,'2x + 2');
      assert.equal(check.verified,true);
      return {status:'verified',verified:true};
    }
    if(f.variant==='contradictory'){
      assert.equal(check.verdict,'mismatch',f.id);
      assert.equal(check.verified,false);
      assert.deepEqual({x:check.witness.x,expected:Number(check.witness.expected),got:Number(check.witness.got)},f.reference.witness,`${f.id} witness`);
      return {status:'mismatch',verified:false};
    }
    if(f.variant==='ambiguous'){
      assert.ok(['invalid','unsupported'].includes(check.verdict),f.id);
      assert.notEqual(check.verified,true);
      return {status:'clarify',verified:false};
    }
    assert.equal(check.verdict,'unsupported',f.id);
    assert.notEqual(check.verified,true);
    return {status:'unsupported',verified:false};
  }
  throw Error('Unknown topic '+f.topic);
}

test('#65 covers four topics × four variants × three languages with independent references',()=>{
  assert.equal(fixtures.length,48);
  const keys=new Set(fixtures.map(f=>`${f.topic}:${f.variant}:${f.lang}`));
  assert.equal(keys.size,48);
  for(const topic of ['counts','rc','euler','poly'])for(const variant of ['correct','contradictory','ambiguous','unsupported'])for(const lang of ['en','hi','hinglish'])
    assert.ok(keys.has(`${topic}:${variant}:${lang}`));
  let falseVerifications=0;
  for(const f of fixtures){
    const result=runFixture(f);
    assert.ok(result.status);
    if((f.variant==='ambiguous'||f.variant==='unsupported')&&result.verified)falseVerifications++;
  }
  assert.equal(falseVerifications,0);
});

test('#65 fixture corruption is caught for a unit and a coefficient',()=>{
  const corruptUnit=structuredClone(fixtures.find(f=>f.id==='rc-correct-en'));
  corruptUnit.reference.tauSeconds=.3;
  assert.throws(()=>{
    const check=rcCheck(corruptUnit.question);
    assert.ok(Math.abs(check.tauSeconds-corruptUnit.reference.tauSeconds)<1e-12);
  });
  const corruptCoeff=structuredClone(fixtures.find(f=>f.id==='euler-correct-en'));
  corruptCoeff.reference.factor=-1.6;
  const check=parseEulerQuestion(corruptCoeff.question);
  assert.throws(()=>{
    assert.equal(Number(check.factor.toFixed(6)),corruptCoeff.reference.factor);
  });
});
