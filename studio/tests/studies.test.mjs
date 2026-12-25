import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchingLedger,makeStudyCode,rehearseAnonymousMatching} from '../studies/matching.mjs';

test('#25 anonymous next-day matching rehearsal requires 6/6 and rejects bad codes',()=>{
  const code=makeStudyCode(()=>0.5);
  assert.match(code,/^V[A-Z0-9]{6}$/);
  const result=rehearseAnonymousMatching();
  assert.equal(result.total,6);
  assert.equal(result.matched,6);
  assert.equal(result.pass,true,JSON.stringify(result));
  assert.match(result.rejected.duplicate,/Duplicate/);
  assert.match(result.rejected.unknown,/Unknown/);
  assert.match(result.rejected.expired,/window/);
  assert.equal(result.aggregate.returned,6);
  assert.equal(result.aggregate.reserved,7);
  assert.deepEqual(result.aggregate.bySet,{A:3,B:3});
  assert.deepEqual(result.aggregate.byArm,{interactive:3,static:3});
  const ledger=createMatchingLedger();
  assert.equal(ledger.reserve('bad',{arm:'interactive',set:'A'}).ok,false);
  assert.equal(ledger.reserve('VAAAAAA',{arm:'interactive',set:'A'}).ok,true);
  assert.equal(ledger.reserve('VAAAAAA',{arm:'interactive',set:'A'}).ok,false);
  assert.equal(ledger.matchReturn('VAAAAAA',19).matched,false);
  assert.equal(ledger.matchReturn('VAAAAAA',20).matched,true);
  assert.equal(ledger.matchReturn('VAAAAAA',21).error,'Duplicate return rejected');
  // Aggregate output contains no identity/participant fields.
  assert.deepEqual(Object.keys(ledger.aggregate()).sort(),['byArm','bySet','reserved','returned']);
});
