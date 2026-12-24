import {practiceItems,selectNextDerivative,publicItem,findItem} from './derivative-bank.mjs';
import {directPrerequisite} from './concepts.mjs';

const skillTitles={
  'secant-slope':'secant slope',
  'limiting-slope':'limiting slope',
  'instantaneous-velocity':'instantaneous velocity'
};
const applicationSkill={
  'secant-slope':'limiting-slope',
  'limiting-slope':'instantaneous-velocity',
  'instantaneous-velocity':null
};

// Pure recommendation: calling it never changes history.
export function recommendNext({skillId,history=[],solved=[]}={}){
  if(!skillTitles[skillId])throw Error('Unknown skill '+skillId);
  const rows=history.filter(h=>h.skillId===skillId);
  const last=rows.at(-1);
  const solvedSet=new Set(solved);
  const unseen=s=>practiceItems(s).filter(item=>!solvedSet.has(item.id));
  const pick=(s,reason)=>{
    const item=unseen(s)[0];
    return {action:item?'same-skill':'exhausted',skillId:s,item:item?publicItem({...item,answer:undefined,distractors:undefined}):null,
      reason,explanation:reason};
  };
  if(!last){
    const item=unseen(skillId)[0];
    return {action:'start',skillId,item:item?publicItem({...item,answer:undefined,distractors:undefined}):null,
      explanation:`Start with one reviewed ${skillTitles[skillId]} problem; nothing is assumed about prior mastery.`};
  }
  // Two distinct missed items (fresh or assisted misses) recommend the prerequisite.
  const missedItems=new Set(rows.filter(r=>r.correct===false&&['unaided','assisted'].includes(r.mode)).map(r=>r.itemId));
  const prerequisite=directPrerequisite(skillId);
  if(missedItems.size>=2&&prerequisite){
    const item=unseen(prerequisite)[0];
    return {action:'prerequisite',skillId:prerequisite,item:item?publicItem({...item,answer:undefined,distractors:undefined}):null,
      explanation:`You missed two different ${skillTitles[skillId]} items, so revisit ${skillTitles[prerequisite]} before trying ${skillTitles[skillId]} again.`};
  }
  // Assisted success -> a different unseen item on the same skill.
  const lastAssisted=last.mode==='assisted'&&last.correct===true;
  if(lastAssisted){
    const nextItem=unseen(skillId).find(item=>item.id!==last.itemId);
    return {action:nextItem?'same-skill':'exhausted',skillId,item:nextItem?publicItem({...nextItem,answer:undefined,distractors:undefined}):null,
      explanation:`You needed a hint on ${skillTitles[skillId]}, so try another unseen ${skillTitles[skillId]} problem without a hint.`};
  }
  // Independent success (or latest unaided success) -> application problem when available.
  if(last.correct===true&&last.mode==='unaided'){
    const app=applicationSkill[skillId];
    if(app){
      const item=unseen(app)[0];
      return {action:'application',skillId:app,item:item?publicItem({...item,answer:undefined,distractors:undefined}):null,
        explanation:`You answered ${skillTitles[skillId]} independently, so apply it to an unseen ${skillTitles[app]} problem.`};
    }
    try{
      const next=selectNextDerivative({skillId,solved:solved.concat([last.itemId])});
      return {action:next.item?'application':'exhausted',skillId,item:next.item?publicItem({...next.item,answer:undefined,distractors:undefined}):null,
        explanation:next.item?`Apply ${skillTitles[skillId]} to another unseen case without a hint.`:next.message};
    }catch{return {action:'exhausted',skillId,item:null,explanation:'No reviewed unseen item remains.'};}
  }
  // After a single miss or a fresh correct attempt, choose the next unseen same-skill item.
  const reason=last.correct===false
    ?`One miss on ${skillTitles[skillId]} is not called a lasting trait; try one more unseen ${skillTitles[skillId]} item.`
    :`Keep building independent evidence with another unseen ${skillTitles[skillId]} item.`;
  const item=unseen(skillId).find(i=>i.id!==last.itemId)??unseen(skillId)[0];
  return {action:item?'same-skill':'exhausted',skillId,item:item?publicItem({...item,answer:undefined,distractors:undefined}):null,explanation:reason};
}

// Skip must leave history untouched and return no penalty.
export function skipRecommendation(history){
  return {skipped:true,historyUnchanged:true,explanation:'Recommendation skipped. Progress history was not changed.'};
}
