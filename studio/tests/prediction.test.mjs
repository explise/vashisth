import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  rangeAt,comparePair,PAIR_SETS,RANGE_TOLERANCE_M,STUDY_SPEED,
  createPilotPrediction,createPairAssessment,stringsFor,nextAssignedVersion,recordedAssignment,
  PILOT_STORAGE_KEY,ASSESSMENT_STORAGE_KEY,TOLERANCE_NOTE
} from '../prediction.mjs';

function memoryStorage(){
  const map=new Map();
  return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),_map:map};
}

test('#21/#22 range model and pair sets match independent formula and documented tolerance',()=>{
  assert.equal(STUDY_SPEED,20);
  assert.equal(rangeAt(45),400/9.81);
  assert.ok(Math.abs(rangeAt(30)-rangeAt(60))<1e-12);
  assert.ok(Math.abs(rangeAt(25)-31.238)<.01);
  assert.ok(Math.abs(rangeAt(55)-38.318)<.01);
  assert.ok(Math.abs(rangeAt(20)-26.208)<.01);
  assert.ok(Math.abs(rangeAt(40)-40.156)<.01);
  assert.equal(comparePair(25,65).winner,'equal');
  assert.equal(comparePair(25,55).winner,'b');
  assert.equal(comparePair(20,70).winner,'equal');
  assert.equal(comparePair(20,40).winner,'b');
  assert.equal(RANGE_TOLERANCE_M,.01);
  assert.match(TOLERANCE_NOTE,/unrounded/);
  assert.deepEqual(PAIR_SETS.A.map(i=>i.angles),[[25,65],[25,55]]);
  assert.deepEqual(PAIR_SETS.B.map(i=>i.angles),[[20,70],[20,40]]);
});

test('#21 pilot prediction locks an explicit choice, preserves it through reset and reveals both 35.31 m ranges',()=>{
  const storage=memoryStorage();
  const pilot=createPilotPrediction({storage});
  assert.equal(pilot.getState().selected,null);
  assert.equal(pilot.getState().lockedChoice,null);
  assert.equal(pilot.shouldShow(),true);
  assert.equal(pilot.submit().error,'Choose one option before submitting.');
  assert.equal(pilot.getState().revealed,false);
  assert.equal(pilot.select('30').selected,'30');
  const submitted=pilot.submit();
  assert.equal(submitted.locked,true);assert.equal(submitted.choice,'30');assert.equal(submitted.correct,false);
  assert.equal(submitted.reveal.thirty,35.31);assert.equal(submitted.reveal.sixty,35.31);
  assert.match(pilot.strings().revealBody,/35\.31 m/);
  assert.match(pilot.strings().revealBody,/longer|lower horizontal speed/i);
  assert.equal(pilot.select('equal').ignored,true);
  assert.equal(pilot.getState().lockedChoice,'30');
  const reset=pilot.externalEvent('reset');
  assert.equal(reset.lockedChoice,'30');assert.equal(reset.resetIgnored,true);
  assert.equal(pilot.submit().duplicate,true);
  // Reopen in the same tab keeps the locked first response, not a new answer.
  const reopened=createPilotPrediction({storage});
  assert.equal(reopened.getState().lockedChoice,'30');
  assert.equal(reopened.getState().revealed,true);
  assert.equal(reopened.select('60').ignored,true);
  assert.equal(reopened.complete().completed,true);
  assert.equal(reopened.shouldShow(),false);
  // Exit without scoring is optional and language switches preserve state.
  const exitPilot=createPilotPrediction();
  exitPilot.setLanguage('hi');
  assert.match(exitPilot.strings().pilotQuestion,/30°/);
  assert.equal(exitPilot.exit().scored,false);
  assert.equal(exitPilot.getState().lockedChoice,null);
  assert.equal(exitPilot.shouldShow(),false);
  for(const lang of ['en','hi','hinglish']){
    const s=stringsFor(lang);
    assert.ok(s.conditions.includes('20 m/s')&&s.conditions.includes('9.81 m/s²'));
    assert.ok(s.pilotQuestion.includes('30°')&&s.pilotQuestion.includes('60°'));
    assert.ok(s.assessmentConditions.includes('20 m/s'));
  }
  assert.ok(storage.getItem(PILOT_STORAGE_KEY).includes('lockedChoice'));
  assert.equal(storage.getItem(ASSESSMENT_STORAGE_KEY),null);
});

test('#22 assessment set A/B all nine response combinations score exactly with locked first responses',()=>{
  for(const version of ['A','B']){
    const expectedWrongItem=version==='A'?['25','65']:['20','70'];
    const equalItemId=version==='A'?'A1':'B1',unequalId=version==='A'?'A2':'B2';
    let alwaysEqualScore=null;
    for(const c1 of ['a','b','equal']){
      for(const c2 of ['a','b','equal']){
        const storage=memoryStorage();
        const a=createPairAssessment({version,language:'en',storage});
        assert.equal(a.assignedVersion,version);
        assert.deepEqual(a.itemOrder,version==='A'?['A1','A2']:['B1','B2']);
        assert.equal(a.reveal().error,'Lock both first responses before feedback.');
        a.choose(equalItemId,c1);
        assert.equal(a.reveal().error,'Lock both first responses before feedback.');
        assert.equal(a.lockedCount(),1);
        // Second choice on a locked item is ignored; first response survives.
        assert.equal(a.choose(equalItemId,'equal').ignored,true);
        a.choose(unequalId,c2);
        assert.equal(a.choose(unequalId,'a').ignored,true);
        assert.equal(a.bothLocked(),true);
        const out=a.reveal();
        assert.equal(out.feedbackVisible,true);assert.equal(out.revealed,true);
        assert.equal(out.result.separateFromPractice,true);
        assert.equal(out.result.toleranceM,.01);
        const expected=(c1==='equal'?1:0)+(c2==='b'?1:0);
        assert.equal(out.result.correctCount,expected,`${version} ${c1} ${c2}`);
        const rows=Object.fromEntries(out.result.items.map(i=>[i.id,i]));
        assert.equal(rows[equalItemId].winner,'equal');
        assert.equal(rows[equalItemId].correct,c1==='equal');
        assert.equal(rows[unequalId].winner,'b');
        assert.equal(rows[unequalId].correct,c2==='b');
        assert.ok(Math.abs(rows[equalItemId].rA-rows[equalItemId].rB)<=.01);
        assert.ok(rows[unequalId].rB>rows[unequalId].rA);
        const recorded=recordedAssignment(storage);
        assert.equal(recorded.assignedVersion,version);assert.equal(recorded.revealed,true);
        assert.equal(JSON.stringify(recorded).includes('student'),false);
        // Retry/change after reveal is ignored; no retry credit.
        assert.equal(a.choose(equalItemId,'equal').ignored,true);
        assert.equal(a.reveal().duplicate,true);
        if(c1==='equal'&&c2==='equal')alwaysEqualScore=out.result.correctCount;
      }
    }
    assert.equal(alwaysEqualScore,1,version+' always choosing equal scores one of two');
  }
});

test('#22 assessment varies item and option order, records assignment and uses the unused follow-up set',()=>{
  const seenOrders=new Set();
  for(let seed=0;seed<4;seed++){
    const a=createPairAssessment({version:'A',seed,language:'hi'});
    assert.equal(a.itemOrder.length,2);
    assert.equal(new Set(a.itemOrder).size,2);
    const options=a.items().flatMap(i=>i.choices.map(c=>c.id));
    for(const id of ['A1','A2']){
      const order=a.optionOrder[id];
      assert.equal(new Set(order).size,3);
      seenOrders.add(order.join(','));
    }
    assert.ok(a.items().every(i=>i.prompt.includes('°')));
    assert.equal(a.followUpVersion(),'B');
    const b=createPairAssessment({version:'B',seed,language:'en'});
    assert.equal(b.followUpVersion(),'A');
    assert.equal(nextAssignedVersion(memoryStorage()),'A');
    const storage=memoryStorage();
    const first=createPairAssessment({version:'A',storage});
    first.choose('A1','equal');first.choose('A2','b');first.reveal();
    assert.equal(nextAssignedVersion(storage),'B');
    assert.equal(recordedAssignment(storage).assignedVersion,'A');
  }
  assert.ok(seenOrders.size>=2,'option order should vary');
});

test('#26 saved synthetic case table matches every set/response combination and independent formula',()=>{
  const table=JSON.parse(readFileSync(new URL('./prediction-cases.json',import.meta.url),'utf8'));
  assert.deepEqual(table.languages,['en','hi','hinglish']);
  assert.deepEqual(table.widths,[375,1360]);
  assert.equal(table.cases.length,18);
  assert.match(table.command,/prediction\.py/);
  for(const row of table.cases){
    const items=PAIR_SETS[row.set];
    const assessment=createPairAssessment({version:row.set});
    assessment.choose(items[0].id,row.item1);
    assessment.choose(items[1].id,row.item2);
    const out=assessment.reveal();
    assert.equal(out.result.correctCount,row.expectedCorrect,JSON.stringify(row));
    const pair1=comparePair(...items[0].angles),pair2=comparePair(...items[1].angles);
    assert.ok(Math.abs(row.independentRanges.item1[0]-pair1.rA)<1e-9);
    assert.ok(Math.abs(row.independentRanges.item1[1]-pair1.rB)<1e-9);
    assert.ok(Math.abs(row.independentRanges.item2[0]-pair2.rA)<1e-9);
    assert.ok(Math.abs(row.independentRanges.item2[1]-pair2.rB)<1e-9);
  }
});
