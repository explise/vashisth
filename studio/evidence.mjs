// Local evidence ledger. Only first unaided attempts on distinct items count
// toward independent success; assisted and repeated attempts stay separate.
const VALID_MODES=new Set(['unaided','assisted','retry','worked','invalid','delayed']);

export function createEvidenceLedger({skills=['secant-slope','limiting-slope','instantaneous-velocity']}={}){
  const attempts=[]; // {skillId,itemId,mode,correct,at}
  const seenItems=new Set();
  return {
    rule:'Two distinct unaided first attempts answered correctly are required before showing independent success. Retries, hints, worked examples, invalid submissions, delayed recall and repeated item IDs never earn independent credit.',
    record({skillId,itemId,mode='unaided',correct=false}={}){
      if(!skillId||!itemId)throw Error('skillId and itemId are required');
      if(!VALID_MODES.has(mode))throw Error('Unknown attempt mode');
      const firstAttempt=!seenItems.has(itemId);
      const entry={skillId,itemId,mode,correct:!!correct,countsAsIndependent:
        mode==='unaided'&&correct===true&&firstAttempt};
      seenItems.add(itemId);
      attempts.push(entry);
      return entry;
    },
    // Convenience for a graded response after a hint stage.
    recordResponse({skillId,itemId,correct,hintUsed=false,invalid=false,worked=false}={}){
      if(invalid)return this.record({skillId,itemId,mode:'invalid',correct:false});
      if(worked)return this.record({skillId,itemId,mode:'worked',correct:false});
      return this.record({skillId,itemId,mode:hintUsed?'assisted':'unaided',correct});
    },
    attempts(){return attempts.map(a=>({...a}));},
    skill(skillId){
      const rows=attempts.filter(a=>a.skillId===skillId);
      const independentItems=[...new Set(rows.filter(a=>a.countsAsIndependent).map(a=>a.itemId))];
      const assistedItems=[...new Set(rows.filter(a=>a.mode==='assisted'&&a.correct).map(a=>a.itemId))];
      const misses=rows.filter(a=>!a.correct&&tooModeIsFresh(a));
      const delayed=rows.filter(a=>a.mode==='delayed');
      const hasEvidence=rows.length>0;
      const independentCount=independentItems.length;
      const status=!hasEvidence?'no-evidence':
        independentCount>=2?'independent-success':
        misses.length&&!assistedItems.length?'fresh-miss':
        assistedItems.length&&!independentCount?'assisted-only':
        'building-evidence';
      return {skillId,independentCount,independentItems:independentItems.slice(),assistedCount:assistedItems.length,
        misses:misses.length,delayedCount:delayed.length,
        delayedCorrect:delayed.filter(a=>a.correct).length,
        status,hasEvidence,
        rule:this.rule};
    },
    summary(){
      return Object.fromEntries(skills.map(skill=>[skill,this.skill(skill)]));
    },
    erase(){attempts.length=0;seenItems.clear();}
  };
}

function tooModeIsFresh(attempt){
  return ['unaided','assisted'].includes(attempt.mode);
}
